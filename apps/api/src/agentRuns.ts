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
import Anthropic from '@anthropic-ai/sdk';
import { checkTake } from './ai/newsCheck.js';
import { addAiUsage } from './telemetry.js';
import { getCaller } from './auth.js';
import type { Env, KV } from './limits.js';
import { getAllLivePrices } from './market/prices.js';
import { predictionPrices } from './market/jupPredict.js';
import { getXStocks } from './market/xstocks.js';
import { getTake, kv, listIds, putTake, type SavedTake } from './store.js';
import { TRADEABLE, answerProposal, assetById, emptyAgentState, ideaAssetIds, newsTrigger, proposeFromNews, rememberRead, runAgent, scoreIdeas, type AgentState, type Asset, type AutopilotSettings, type Holding, type TakeEvent } from './shared.js';

// Calls saved before the app sent its agent settings: leave them alone (off) until the owner saves again.
const SERVER_DEFAULT: AutopilotSettings = { enabled: false, askBeforeBigMoves: true, capHoldings: true, alertOnChallenge: true };

const INDEX = 'agent:index';
const MAX_EVENTS = 100;
const MAX_PER_RUN = 300;
// News check: once a day per call, sooner when prices jump or a warning level is crossed
// (newsTrigger in packages/shared/src/agent.ts). A few per run and a hard cap per day across
// everyone, because each one is an AI call with web search (see newsCheck.ts).
const NEWS_PER_RUN = 8;
const NEWS_PER_DAY_DEFAULT = 150;
let ai: Anthropic | null = null;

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
export async function writeState(store: KV, takeId: string, state: AgentState): Promise<void> {
  await store.put(`agent:${takeId}`, JSON.stringify(state));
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
function allowlistFor(pool: Asset[], holdings: Holding[], saved: Asset[] = []): Asset[] {
  // Use the names the call saved when it was made (live prediction markets aren't in the pool).
  const extra = holdings
    .filter((h) => !pool.some((a) => a.id === h.assetId))
    .map((h): Asset => saved.find((a) => a.id === h.assetId) ?? assetById(h.assetId) ?? { id: h.assetId, symbol: h.assetId.toUpperCase(), name: h.assetId, class: /^(jp|pm)-/.test(h.assetId) ? 'Prediction' : 'Stock', price: 0, change24h: 0, tags: [] });
  return [...pool, ...extra];
}

const savedAssets = (t: SavedTake): Asset[] => ((t.portfolio as { assets?: Asset[] } | null)?.assets ?? []).filter((a) => a && typeof a.id === 'string');

/**
 * Built-in sample assets with no live feed (e.g. the sample prediction markets) keep their
 * fixed table price, so a call holding one still gets checked. Real assets with a feed are
 * never filled in: if their price is missing, the check waits for a real one.
 */
function fillFixedPrices(prices: Record<string, number>, ids: string[]) {
  for (const id of ids) {
    if (prices[id] > 0 || id.startsWith('jp-')) continue;
    const a = assetById(id);
    if (a && !a.source?.pythId && !a.source?.mint && a.price > 0) prices[id] = a.price;
  }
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

/** The server's live prices for these assets (plus everything in the main price list). Never throws. */
export async function livePrices(env: Env | undefined, ids: string[]): Promise<Record<string, number>> {
  try {
    const { prices } = await pricesFor(env, ids);
    await fillPredictionPrices(prices, ids);
    fillFixedPrices(prices, ids);
    return prices;
  } catch (e) {
    console.warn('live prices', e);
    return {};
  }
}

/** Run the agent once for one call. Returns what happened, for logs and the Run now button. */
export async function runOne(env: Env | undefined, t: SavedTake, now = new Date(), cached?: { prices: Record<string, number>; pool: Asset[] }, news?: { allow(scheduled?: boolean): boolean; spend(): Promise<void> }) {
  const store = kv(env);
  const holdings = holdingsOf(t);
  const { prices, pool } = cached ?? (await pricesFor(env, holdings.map((h) => h.assetId)));
  const missing = holdings.filter((h) => h.assetId.startsWith('jp-') && !(prices[h.assetId] > 0)).map((h) => h.assetId);
  if (missing.length) Object.assign(prices, Object.fromEntries([...(await predictionPrices(missing))].map(([id, p]) => [id, p.price])));
  fillFixedPrices(prices, holdings.map((h) => h.assetId));
  const allowlist = allowlistFor(pool, holdings, savedAssets(t));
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
  let state = r.state;
  const events = [...r.events];
  let read = false;
  const name = (id: string) => allowlist.find((a) => a.id === id)?.name ?? id;
  const trigger = newsOn(t) ? newsTrigger(state, holdings, prices, now, name) : null;
  if (trigger && news?.allow(trigger.scheduled)) {
    // Judge its past ideas first, so this read knows how they did.
    await fillPredictionPrices(prices, ideaAssetIds(state));
    fillFixedPrices(prices, ideaAssetIds(state));
    state = scoreIdeas(state, prices, now);
    const n = await readNews(t, holdings, prices, allowlist, now, store, state.memory, trigger.scheduled ? 'low' : 'medium');
    await news.spend();
    if (n) {
      read = true;
      const line = trigger.scheduled ? n.line : `${trigger.reason}, so it read the news: ${n.line.replace(/^Read the news: /, '')}`;
      state = {
        ...rememberRead(state, { at: n.news.at, status: n.news.status, summary: n.news.summary }),
        news: { ...n.news, prices: { ...prices }, valueUsd: state.valueUsd },
        watch: n.watch ?? undefined,
        log: [...(state.log ?? []), { at: n.news.at, text: line }].slice(-12),
      };
      if (n.event) events.push({ ...n.event, id: `${t.id}-a${++state.seq}` });
      if (n.suggest) {
        // New holdings it found: allow and price them for this proposal.
        const wider = [...allowlist, ...n.added.filter((a) => !allowlist.some((x) => x.id === a.id))];
        await fillPredictionPrices(prices, n.added.map((a) => a.id));
        const named = (id: string) => wider.find((a) => a.id === id)?.name ?? id;
        const asked = proposeFromNews({ takeId: t.id, status: t.status, holdings, autopilot: autopilotOf(t), allowlist: wider, prices, now, state, suggest: n.suggest, name: named });
        if (asked) {
          state = { ...asked.result.state, log: [...(asked.result.state.log ?? []), { at: n.news.at, text: asked.line }].slice(-12) };
          events.push(...asked.result.events);
        }
      }
    }
  }
  await store.put(`agent:${t.id}`, JSON.stringify(state));
  await appendEvents(store, t.id, events);
  return { note: r.note, events: events.length, read };
}

/** Add live prices for prediction markets that aren't priced yet (others come with the run's price list). */
async function fillPredictionPrices(prices: Record<string, number>, ids: string[]) {
  const missing = ids.filter((id) => id.startsWith('jp-') && !(prices[id] > 0));
  if (!missing.length) return;
  try {
    for (const [id, p] of await predictionPrices(missing)) if (p.price > 0) prices[id] = p.price;
  } catch {
    // Unpriced ideas just aren't scored (or proposed) this time.
  }
}

function newsOn(t: SavedTake) {
  const a = autopilotOf(t);
  return t.status === 'live' && a.enabled && a.alertOnChallenge !== false && Boolean(process.env.ANTHROPIC_API_KEY);
}

/** One AI news read for a call. Never throws: a failed read just tries again next run. */
async function readNews(t: SavedTake, holdings: Holding[], prices: Record<string, number>, allowlist: Asset[], now: Date, store: KV, memory?: AgentState['memory'], effort: 'low' | 'medium' = 'medium') {
  // allowlist: also what search_assets can find.
  try {
    const p = t.portfolio as { title?: string; falsifier?: string };
    const moves: Record<string, number> = {};
    for (const h of holdings) {
      const p0 = t.entry?.prices[h.assetId];
      const p1 = prices[h.assetId];
      if (p0 && p1) moves[h.assetId] = ((p1 - p0) / p0) * 100;
    }
    const check = await checkTake((ai ??= new Anthropic()), { title: p.title, text: t.text, falsifier: p.falsifier, holdings, moves, prices, memory, allowlist, effort }, store);
    await addAiUsage(store, check.usage).catch(() => {});
    console.log(`news read ${t.id} (${effort}): $${check.usage.usd.toFixed(3)}, ${check.usage.input}+${check.usage.cacheRead} cached in, ${check.usage.output} out, ${check.usage.searches} searches`);
    const word = check.status === 'on_track' ? 'on track' : check.status === 'at_risk' ? 'at risk' : 'mixed';
    const news = { at: now.toISOString(), status: check.status, summary: check.summary, signals: check.signals, changed: check.changed };
    const event = check.status === 'at_risk' ? ({ takeId: t.id, at: news.at, type: 'take.challenged' as const, headline: check.summary }) : undefined;
    return { news, watch: check.watch, suggest: check.suggest, added: check.added, line: `Read the news: ${word}. ${check.changed ?? check.summary}`, event };
  } catch (e) {
    console.warn(`news check ${t.id} failed`, e);
    return null;
  }
}

/** How many news checks this run may still do: a per-run cap and a per-day cap in KV. */
async function newsBudget(env: Env | undefined) {
  const store = kv(env);
  const day = `news:${new Date().toISOString().slice(0, 10)}`;
  const max = Number((env as { NEWS_PER_DAY?: string } | undefined)?.NEWS_PER_DAY ?? NEWS_PER_DAY_DEFAULT);
  let used = Number((await store.get(day)) ?? '0');
  let thisRun = 0;
  return {
    // Routine daily reads stop at 80% of the cap, leaving room for reads that prices triggered.
    allow: (scheduled = true) => thisRun < NEWS_PER_RUN && used < (scheduled ? max * 0.8 : max),
    async spend() {
      thisRun += 1;
      used += 1;
      await store.put(day, String(used), { expirationTtl: 2 * 86_400 });
    },
  };
}

/** The scheduled run over every call with the agent on. */
export async function runAgents(env: Env | undefined, now = new Date()) {
  const store = kv(env);
  const ids = (await readJson<string[]>(store, INDEX, [])).slice(0, MAX_PER_RUN);
  if (!ids.length) return { ran: 0 };
  const cached = await pricesFor(env, []);
  const news = await newsBudget(env);
  let ran = 0;
  for (const id of ids) {
    const t = await getTake(store, id);
    if (!t) {
      await dropFromAgent(store, id);
      continue;
    }
    try {
      const r = await runOne(env, t, now, cached, news);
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
      // What the agent measures the call's value from (after its last change), so the app shows the same number.
      baseline: states[i].baseline ?? null,
      // The last news read, with where each finding came from.
      news: states[i].news ? { at: states[i].news!.at, status: states[i].news!.status, summary: states[i].news!.summary, signals: states[i].news!.signals, changed: states[i].news!.changed ?? null } : null,
      // How its own ideas have done so far.
      record: states[i].memory?.record ?? null,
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
    const before = await readState(store, t.id);
    const ids = [...holdings, ...(before.pending?.to ?? [])].map((h) => h.assetId);
    const { prices } = approve ? await pricesFor(c.env, ids) : { prices: {} as Record<string, number> };
    if (approve) {
      await fillPredictionPrices(prices, ids);
      fillFixedPrices(prices, ids);
    }
    const suggestion = before.pending?.id === c.req.param('pid') && before.pending.source === 'news' ? before.pending : undefined;
    // An approved suggestion becomes the call's new weights, so price the holdings it ends with.
    const target = approve && suggestion ? suggestion.to : holdings;
    const r = answerProposal({ takeId: t.id, holdings: target, prices, now: new Date(), state: before }, c.req.param('pid'), Boolean(approve));
    if ('error' in r) return c.json({ error: r.error }, 409);
    if (approve && suggestion) {
      const portfolio = { ...((t.portfolio as object | null) ?? {}), holdings: suggestion.to };
      await putTake(store, { ...t, portfolio, updatedAt: new Date().toISOString() });
    }
    await store.put(`agent:${t.id}`, JSON.stringify(r.state));
    await appendEvents(store, t.id, r.events);
    return c.json({ ok: true, events: r.events, holdings: approve && suggestion ? suggestion.to : undefined });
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
