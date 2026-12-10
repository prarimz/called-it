// Foresia as an MCP server, so Claude, ChatGPT and other assistants can browse
// markets, read calls and draft a new call. Streamable HTTP, stateless: every
// POST /mcp is a JSON-RPC message answered with plain JSON (no sessions, no SSE).
//
// Read-only plus drafting: no tool can invest, trade or move money. Drafting a
// call costs an AI request, so it goes through the same limits as the app.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { anthropic, listMarkets } from './api.js';
import { generateTake, TakeError } from './ai/generateTake.js';
import { checkTakeLimits, type Env } from './limits.js';
import { getXStocks } from './market/xstocks.js';
import { getTake, kv, publicTake } from './store.js';
import { TAKE_TEXT, TRADEABLE } from './shared.js';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'foresia', title: 'Foresia', version: '0.1.0' };

type Ctx = Context<{ Bindings: Env }>;
type ToolResult = { content: { type: 'text'; text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };

const ok = (text: string, data?: Record<string, unknown>): ToolResult => ({ content: [{ type: 'text', text }], ...(data ? { structuredContent: data } : {}) });
const fail = (text: string): ToolResult => ({ content: [{ type: 'text', text }], isError: true });

const TOOLS = [
  {
    name: 'list_markets',
    title: 'List markets',
    description: 'Search what a Foresia call can hold (stocks, crypto, commodities, currencies), with live prices and 24h change. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Name, symbol or theme, e.g. "nvidia", "AI", "gold". Empty lists the biggest movers.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_call',
    title: 'Get a call',
    description: 'Read a public Foresia call by id: the thesis, its basket, what it returned so far and how many people back it. Read-only.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The call id, from a foresia share link (/t/<id> or /take/<id>).' } }, required: ['id'] },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'draft_call',
    title: 'Draft a call',
    description:
      'Turn a view about the world ("AI chip demand keeps growing for two years") into a Foresia basket: 3-8 real assets with weights and a reason for each. Only drafts it. Nothing is bought; the user opens Foresia to invest.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', minLength: TAKE_TEXT.minLength, maxLength: TAKE_TEXT.maxLength, description: 'The view, in the user’s words.' },
        horizon: { type: 'string', enum: ['3mo', '6mo', '1yr', '2yr'], default: '1yr' },
        risk: { type: 'string', enum: ['Steady', 'Balanced', 'Bold'], default: 'Balanced' },
      },
      required: ['text'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
] as const;

const DraftArgs = z.object({
  text: z.string().trim().min(TAKE_TEXT.minLength).max(TAKE_TEXT.maxLength),
  horizon: z.enum(['3mo', '6mo', '1yr', '2yr']).default('1yr'),
  risk: z.enum(['Steady', 'Balanced', 'Bold']).default('Balanced'),
});

async function callTool(c: Ctx, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  const origin = new URL(c.req.url).origin;

  if (name === 'list_markets') {
    const q = String(args.query ?? '').trim().toLowerCase();
    const limit = Math.min(50, Math.max(1, Number(args.limit) || 15));
    const all = await listMarkets(c.env);
    const hits = q
      ? all.filter((m) => [m.symbol, m.name, m.class, ...(m.tags ?? [])].some((x) => x.toLowerCase().includes(q)))
      : [...all].sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0));
    const markets = hits.slice(0, limit).map(({ id, symbol, name, class: cls, price, change24h }) => ({ id, symbol, name, class: cls, price, change24h }));
    if (!markets.length) return ok(`Nothing on Foresia matches “${q}”.`, { markets });
    const lines = markets.map((m) => `${m.symbol} (${m.name}, ${m.class}): $${m.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}${m.change24h == null ? '' : `, ${m.change24h >= 0 ? '+' : ''}${m.change24h.toFixed(1)}% today`}`);
    return ok(lines.join('\n'), { markets });
  }

  if (name === 'get_call') {
    const id = String(args.id ?? '').trim().replace(/^.*\/(t|take)\//, '');
    if (!/^[A-Za-z0-9_-]{3,80}$/.test(id)) return fail('That doesn’t look like a call id.');
    const t = await getTake(kv(c.env), id);
    if (!t) return fail(`No call with id ${id}.`);
    const pub = publicTake(t);
    const gain = t.investedUsd > 0 ? ((t.valueUsd - t.investedUsd) / t.investedUsd) * 100 : 0;
    const holdings = ((t.portfolio as { holdings: { assetId: string; weight: number }[] }).holdings).map((h) => `${h.assetId} ${h.weight}%`).join(', ');
    return ok(
      `@${t.authorHandle}: “${t.text}”\n${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)}% since called · ${t.copies} backing · ends ${t.resolvesAt.slice(0, 10)}\nBasket: ${holdings}\n${origin}/t/${id}`,
      { call: pub as unknown as Record<string, unknown>, url: `${origin}/t/${id}` },
    );
  }

  if (name === 'draft_call') {
    const a = DraftArgs.safeParse(args);
    if (!a.success) return fail(`Write the view in at least ${TAKE_TEXT.minLength} characters.`);
    if (!process.env.ANTHROPIC_API_KEY) return fail('Drafting is offline right now.');
    const blocked = await checkTakeLimits(c);
    if (blocked) return fail(blocked.error);
    try {
      const pool = [...TRADEABLE, ...(await getXStocks(kv(c.env)))];
      const p = await generateTake(anthropic(), a.data.text, a.data.horizon, a.data.risk, undefined, pool);
      const name = (id: string) => pool.find((x) => x.id === id)?.name ?? id;
      const lines = p.holdings.map((h) => `${h.weight}% ${name(h.assetId)}: ${h.reason}`);
      return ok(
        `Draft basket (${a.data.horizon}, ${a.data.risk}). Nothing has been bought.\n${lines.join('\n')}\nTo invest, open ${origin} and make the call there.`,
        { portfolio: p as unknown as Record<string, unknown>, url: origin },
      );
    } catch (e) {
      if (e instanceof TakeError) return fail(e.message);
      console.error('mcp draft_call', e);
      return fail('Couldn’t draft that right now. Try again in a minute.');
    }
  }

  return fail(`Unknown tool: ${name}`);
}

type Rpc = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };

async function handle(c: Ctx, msg: Rpc): Promise<object | null> {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id ?? null, result });
  const error = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  // Notifications (no id) get no reply.
  if (msg.id === undefined) return null;

  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion ?? '');
      return reply({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: 'Foresia turns a view about the world into a basket of real assets. Use list_markets to see what can be held, get_call to read a shared call, and draft_call to turn a view into a basket. Nothing here can invest or move money.',
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = String(msg.params?.name ?? '');
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        return reply(await callTool(c, name, args));
      } catch (e) {
        console.error('mcp tool', name, e);
        return reply(fail('Something went wrong. Try again.'));
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`);
  }
}

export const mcp = new Hono<{ Bindings: Env }>();

mcp.post('/', async (c) => {
  const body = await c.req.json().catch(() => undefined);
  if (body === undefined) return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as Rpc[];
  if (!msgs.length || msgs.some((m) => !m || m.jsonrpc !== '2.0' || typeof m.method !== 'string')) {
    return c.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }, 400);
  }
  const out = (await Promise.all(msgs.map((m) => handle(c, m)))).filter((r): r is object => r !== null);
  if (!out.length) return c.body(null, 202);
  return c.json(batch ? out : out[0]);
});

// Stateless server: no SSE stream to open and no session to end.
mcp.get('/', (c) => c.body(null, 405, { Allow: 'POST' }));
mcp.delete('/', (c) => c.body(null, 405, { Allow: 'POST' }));
