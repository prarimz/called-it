// The agent, for real: runs on a schedule (Cloudflare cron, see wrangler.jsonc and
// worker.ts) over every live call with the agent on, using live prices and the
// rules engine (packages/shared/src/agent.ts). Its events feed the Activity tab;
// approvals come back through POST /my/takes/:id/proposals/:pid.
//
// KV keys (TAKES namespace):
//   agent:index      JSON string[] of take ids whose agent is on
//   agent:<takeId>   JSON AgentState
//   ev:<takeId>      JSON TakeEvent[] (newest last, capped)
import type { Hono } from 'hono';
import { getCaller } from './auth.js';
import type { Env, KV } from './limits.js';
import { getAllLivePrices } from './market/prices.js';
import { predictionPrices } from './market/jupPredict.js';
import { getXStocks } from './market/xstocks.js';
import { getTake, kv, listIds, type SavedTake } from './store.js';
import { TRADEABLE, answerProposal, emptyAgentState, runAgent, type AgentState, type Asset, type AutopilotSettings, type Holding, type TakeEvent } from './shared.js';

// Calls saved before the app sent its agent settings: leave them alone (off) until the owner saves again.
const SERVER_DEFAULT: AutopilotSettings = { enabled: false, askBeforeBigMoves: true, capHoldings: true, alertOnChallenge: true };

const INDEX = 'agent:index';
const MAX_EVENTS = 100;
const MAX_PER_RUN = 300;
/** Matches the cron in wrangler.jsonc. */
const RUN_EVERY_MS = 30 * 60_000;

const readJson = async <T>(store: KV, key: string, fallback: T): Promise<T> => {
  const raw = await store.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export async function readEvents(store: KV, takeId: string): Promise<TakeEvent[]> {
  return readJson<TakeEvent[]>(store, `ev:${takeId}`, []);
}
async function appendEvents(store: KV, takeId: string, events: TakeEvent[]) {
  if (!events.length) return;
  const all = [...(await readEvents(store, takeId)), ...events].slice(-MAX_EVENTS);
  await store.put(`ev:${takeId}`, JSON.stringify(all));
}
export async function readState(store: KV, takeId: string): Promise<AgentState> {
  return readJson<AgentState>(store, `agent:${takeId}`, emptyAgentState());
}

/** Keep the run list in step with what the owner saved. Called on every save. */
export async function syncAgentIndex(store: KV, t: SavedTake) {
  const ids = await readJson<string[]>(store, INDEX, []);
  const on = t.status === 'live' && autopilotOf(t).enabled;
  const has = ids.includes(t.id);
  if (on && !has) await store.put(INDEX, JSON.stringify([t.id, ...ids].slice(0, 5000)));
  if (!on && has) await store.put(INDEX, JSON.stringify(ids.filter((x) => x !== t.id)));
}
export async function dropFromAgent(store: KV, takeId: string) {
  const ids = await readJson<string[]>(store, INDEX, []);
  if (ids.includes(takeId)) await store.put(INDEX, JSON.stringify(ids.filter((x) => x !== takeId)));
}

const autopilotOf = (t: SavedTake): AutopilotSettings => ({ ...SERVER_DEFAULT, ...((t.autopilot as AutopilotSettings | undefined) ?? {}) });
const holdingsOf = (t: SavedTake): Holding[] => ((t.portfolio as { holdings?: Holding[] })?.holdings ?? []).map((h) => ({ ...h, reason: h.reason ?? '' }));

/** Held assets missing from the market list (live prediction markets) still count as allowed. */
function allowlistFor(pool: Asset[], holdings: Holding[]): Asset[] {
  const extra = holdings
    .filter((h) => !pool.some((a) => a.id === h.assetId))
    .map((h): Asset => ({ id: h.assetId, symbol: h.assetId.toUpperCase(), name: h.assetId, class: /^(jp|pm)-/.test(h.assetId) ? 'Prediction' : 'Stock', price: 0, change24h: 0, tags: [] }));
  return [...pool, ...extra];
}

async function pricesFor(env: Env | undefined, ids: string[]) {
  const xs = await getXStocks(kv(env));
  const live = await getAllLivePrices(xs);
  const prices: Record<string, number> = {};
  for (const [id, p] of live) if (p.price > 0) prices[id] = p.price;
  const predictions = ids.filter((id) => id.startsWith('jp-'));
  if (predictions.length) for (const [id, p] of await predictionPrices(predictions)) if (p.price > 0) prices[id] = p.price;
  return { prices, pool: [...TRADEABLE, ...xs] as Asset[] };
}

/** Run the agent once for one call. Returns what happened, for logs and the Run now button. */
export async function runOne(env: Env | undefined, t: SavedTake, now = new Date(), cached?: { prices: Record<string, number>; pool: Asset[] }) {
  const store = kv(env);
  const holdings = holdingsOf(t);
  const { prices, pool } = cached ?? (await pricesFor(env, holdings.map((h) => h.assetId)));
  const missing = holdings.filter((h) => h.assetId.startsWith('jp-') && !(prices[h.assetId] > 0)).map((h) => h.assetId);
  if (missing.length) Object.assign(prices, Object.fromEntries([...(await predictionPrices(missing))].map(([id, p]) => [id, p.price])));
  const allowlist = allowlistFor(pool, holdings);
  const r = runAgent({
    takeId: t.id,
    status: t.status,
    investedUsd: t.investedUsd,
    holdings,
    autopilot: autopilotOf(t),
    entry: t.entry,
    prices,
    allowlist,
    now,
    state: await readState(store, t.id),
    name: (id) => allowlist.find((a) => a.id === id)?.name ?? id,
  });
  await store.put(`agent:${t.id}`, JSON.stringify(r.state));
  await appendEvents(store, t.id, r.events);
  return { note: r.note, events: r.events.length };
}

/** The scheduled run over every call with the agent on. */
export async function runAgents(env: Env | undefined, now = new Date()) {
  const store = kv(env);
  const ids = (await readJson<string[]>(store, INDEX, [])).slice(0, MAX_PER_RUN);
  if (!ids.length) return { ran: 0 };
  const cached = await pricesFor(env, []);
  let ran = 0;
  for (const id of ids) {
    const t = await getTake(store, id);
    if (!t) {
      await dropFromAgent(store, id);
      continue;
    }
    try {
      const r = await runOne(env, t, now, cached);
      ran += 1;
      if (r.events) console.log(`agent ${id}: ${r.note} (${r.events} events)`);
    } catch (e) {
      console.error(`agent ${id} failed`, e);
    }
  }
  return { ran };
}

export function registerAgentRoutes(app: Hono<{ Bindings: Env }>) {
  // Everything the agent did across your calls, newest first, plus what's waiting for you.
  app.get('/my/events', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const ids = await listIds(store, me.userId);
    const lists = await Promise.all(ids.slice(0, 60).map((id) => readEvents(store, id)));
    const events = lists.flat().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200);
    // An ask stays in "Needs you" only while it is still pending.
    const states = await Promise.all(ids.slice(0, 60).map((id) => readState(store, id)));
    const pending = states.map((s) => s.pending?.id).filter((x): x is string => Boolean(x));
    return c.json({ events, pending });
  });

  // What the agent is doing on each of your calls: last check, next check, its recent log.
  app.get('/my/agent', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const ids = (await listIds(store, me.userId)).slice(0, 60);
    const states = await Promise.all(ids.map((id) => readState(store, id)));
    const now = Date.now();
    const next = new Date(Math.ceil(now / RUN_EVERY_MS) * RUN_EVERY_MS).toISOString();
    const calls = ids.map((takeId, i) => ({
      takeId,
      lastRunAt: states[i].lastRunAt ?? null,
      nextRunAt: next,
      log: (states[i].log ?? []).slice(-6).reverse(),
      waiting: Boolean(states[i].pending),
    }));
    return c.json({ calls, everyMinutes: RUN_EVERY_MS / 60_000 });
  });

  // Approve or turn down a change the agent asked about.
  app.post('/my/takes/:id/proposals/:pid', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const t = await getTake(store, c.req.param('id'));
    if (!t || t.ownerId !== me.userId) return c.json({ error: 'Not your call.' }, 403);
    const { approve } = (await c.req.json().catch(() => ({}))) as { approve?: boolean };
    const holdings = holdingsOf(t);
    const { prices } = approve ? await pricesFor(c.env, holdings.map((h) => h.assetId)) : { prices: {} };
    const r = answerProposal({ takeId: t.id, holdings, prices, now: new Date(), state: await readState(store, t.id) }, c.req.param('pid'), Boolean(approve));
    if ('error' in r) return c.json({ error: r.error }, 409);
    await store.put(`agent:${t.id}`, JSON.stringify(r.state));
    await appendEvents(store, t.id, r.events);
    return c.json({ ok: true, events: r.events });
  });

  // Run the agent on one of your calls now instead of waiting for the schedule.
  app.post('/my/takes/:id/agent/run', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const t = await getTake(kv(c.env), c.req.param('id'));
    if (!t || t.ownerId !== me.userId) return c.json({ error: 'Not your call.' }, 403);
    try {
      return c.json(await runOne(c.env, t));
    } catch (e) {
      console.error('agent run', e);
      return c.json({ error: 'The agent couldn’t run right now.' }, 502);
    }
  });
}
