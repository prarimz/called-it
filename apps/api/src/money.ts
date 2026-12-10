// Money actions for signed-in accounts: one request per action, each answered with the
// balance the server now holds. The app's ledger explains the money; this decides it.
//
//   POST /my/cash/deposit       { id, amount }  money in (daily allowance)  → { cash, credited }
//   POST /my/cash/withdraw      { id, amount }  money out                   → { cash } or 402
//   POST /my/cash/earnings      { id, amount }  backer earnings for a month → { cash, credited }
//   POST /my/takes/:id/invest   { id, amount }  double down                 → { cash, take } or 402
//   POST /my/takes/:id/sell     { id, share }   sell part (0–1) or all      → { cash, proceeds, sold }
//   POST /my/takes/:id/settle                   a call that reached its end → { cash, take }
//
// A new call's money still comes out in POST /my/takes (402 when short). PUT /my/cash and
// DELETE /my/takes/:id stay for older apps.
import type { Hono } from 'hono';
import { z } from 'zod';
import { getCaller } from './auth.js';
import { SLOW_DOWN, userMayWrite, type Env, type KV } from './limits.js';
import { getTake, kv, publicTake, putTake, removeId, type SavedTake } from './store.js';
import { dropFromAgent, livePrices, readState, writeState } from './agentRuns.js';
import { dropFromFeed, syncFeed } from './profile.js';
import { NOT_ENOUGH, OP_ID, addCash, addToCall, depositCash, once, payEarnings, readCash, resizeAgent, settledStatus, shrinkCall, valueNow, withdrawCash, writeCash, type MoneyAnswer } from './integrity.js';

type Sold = SavedTake & { soldAt?: string };
type Ctx = { store: KV; userId: string; prices: Record<string, number>; now?: Date };

const refuse = async (store: KV, userId: string, status: 402 | 404 | 409, error: string): Promise<MoneyAnswer<never>> => ({ ok: false, status, error, cash: await readCash(store, userId) });

/** Your own call, still live; or why it can't be used. */
async function ownLive(store: KV, userId: string, id: string): Promise<SavedTake | MoneyAnswer<never>> {
  const t = (await getTake(store, id)) as Sold | null;
  if (!t || t.ownerId !== userId) return refuse(store, userId, 404, 'No such call.');
  if (t.soldAt) return refuse(store, userId, 409, 'That call was sold.');
  if (t.status !== 'live') return refuse(store, userId, 409, 'That call has ended.');
  return t;
}
const isAnswer = (x: SavedTake | MoneyAnswer<never>): x is MoneyAnswer<never> => 'ok' in x;
/** The agent keeps its own numbers for a call; only touch them if it has any. */
const agentKnows = (s: { lastRunAt?: string; baseline?: unknown; valueUsd?: number }) => Boolean(s.lastRunAt || s.baseline || s.valueUsd);

export async function investInCall({ store, userId, prices, now = new Date() }: Ctx, takeId: string, opId: string, amount: number): Promise<MoneyAnswer<{ take: ReturnType<typeof publicTake> }>> {
  return once(store, `op:${userId}:inv:${opId}`, async () => {
    const t = await ownLive(store, userId, takeId);
    if (isAnswer(t)) return t;
    if (t.side === 'short') return refuse(store, userId, 409, 'Doubts can’t be doubled down.');
    const cash = (await readCash(store, userId)) ?? 0;
    if (amount > cash + 0.005) return { ok: false as const, status: 402 as const, error: NOT_ENOUGH, cash };
    const agent = await readState(store, t.id);
    const value = valueNow(t, agent, prices, now);
    const next = { ...addToCall(t, amount, value, prices), updatedAt: now.toISOString() };
    await putTake(store, next);
    const left = Math.round((cash - amount) * 100) / 100;
    await writeCash(store, userId, left);
    if (agentKnows(agent)) {
      const ids = ((next.portfolio as { holdings?: { assetId: string }[] }).holdings ?? []).map((h) => h.assetId);
      const allPriced = ids.every((id) => prices[id] > 0);
      const rebase = agent.baseline && allPriced ? { at: now.toISOString(), prices: Object.fromEntries(ids.map((id) => [id, prices[id]])), valueUsd: next.valueUsd } : undefined;
      await writeState(store, t.id, resizeAgent(agent, value > 0 ? next.valueUsd / value : 1, rebase));
    }
    return { ok: true as const, cash: left, take: publicTake(next) };
  });
}

export async function sellCall({ store, userId, prices, now = new Date() }: Ctx, takeId: string, opId: string, share: number): Promise<MoneyAnswer<{ proceeds: number; sold: boolean }>> {
  return once(store, `op:${userId}:sell:${opId}`, async () => {
    const t = await ownLive(store, userId, takeId);
    if (isAnswer(t)) return t;
    const agent = await readState(store, t.id);
    const value = valueNow(t, agent, prices, now);
    const all = share >= 0.9999;
    const proceeds = Math.round(value * (all ? 1 : share) * 100) / 100;
    if (all) {
      await putTake(store, { ...t, valueUsd: value, soldAt: now.toISOString(), updatedAt: now.toISOString() } as Sold);
      await removeId(store, userId, t.id);
      await dropFromAgent(store, t.id);
      await dropFromFeed(store, t.id);
    } else {
      await putTake(store, { ...shrinkCall(t, 1 - share, value), updatedAt: now.toISOString() });
      if (agentKnows(agent)) await writeState(store, t.id, resizeAgent(agent, 1 - share));
    }
    return { ok: true as const, cash: await addCash(store, userId, proceeds), proceeds, sold: all };
  });
}

export async function settleCall({ store, userId, prices, now = new Date() }: Ctx, takeId: string): Promise<MoneyAnswer<{ take: ReturnType<typeof publicTake> }>> {
  const t = (await getTake(store, takeId)) as Sold | null;
  if (!t || t.ownerId !== userId || t.soldAt) return refuse(store, userId, 404, 'No such call.');
  // Already settled: nothing more to pay.
  if (t.status !== 'live') return { ok: true, cash: (await readCash(store, userId)) ?? 0, take: publicTake(t) };
  if (now.getTime() < Date.parse(t.resolvesAt)) return refuse(store, userId, 409, 'That call hasn’t ended yet.');
  const value = valueNow(t, await readState(store, t.id), prices, now);
  const spy0 = t.entry?.prices.spy;
  const marketPct = spy0 && prices.spy > 0 ? Math.round(((prices.spy - spy0) / spy0) * 1000) / 10 : t.marketPct;
  const next: SavedTake = { ...t, valueUsd: value, marketPct, status: settledStatus(value, t.investedUsd, marketPct), history: [...t.history, value].slice(-800), updatedAt: now.toISOString() };
  await putTake(store, next);
  await dropFromAgent(store, t.id);
  await syncFeed(store, next);
  return { ok: true, cash: await addCash(store, userId, value), take: publicTake(next) };
}

const Amount = z.object({ id: z.string().regex(OP_ID), amount: z.number().positive().max(10_000_000) });
const Share = z.object({ id: z.string().regex(OP_ID), share: z.number().positive().max(1) });

export function registerMoneyRoutes(app: Hono<{ Bindings: Env }>) {
  const reply = (c: { json: (b: unknown, s?: number) => Response }, a: MoneyAnswer<object>) => (a.ok ? c.json(a) : c.json({ error: a.error, cash: a.cash }, a.status));

  app.post('/my/cash/deposit', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    const body = Amount.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Bad amount.' }, 400);
    return reply(c, await depositCash(kv(c.env), me.userId, body.data.id, body.data.amount));
  });

  app.post('/my/cash/withdraw', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const body = Amount.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Bad amount.' }, 400);
    return reply(c, await withdrawCash(kv(c.env), me.userId, body.data.id, body.data.amount));
  });

  app.post('/my/cash/earnings', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    const body = Amount.safeParse(await c.req.json().catch(() => null));
    if (!body.success || !/^earn-\d{4}-\d{2}$/.test(body.data.id)) return c.json({ error: 'Bad amount.' }, 400);
    return reply(c, await payEarnings(kv(c.env), me.userId, body.data.id, body.data.amount));
  });

  /** Prices for a call's holdings and the market, from the server's own feeds. */
  const pricesOf = async (env: Env | undefined, store: KV, id: string) => {
    const t = await getTake(store, id);
    const ids = ((t?.portfolio as { holdings?: { assetId: string }[] } | undefined)?.holdings ?? []).map((h) => h.assetId);
    return livePrices(env, [...ids, 'spy']);
  };

  app.post('/my/takes/:id/invest', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const body = Amount.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Bad amount.' }, 400);
    const store = kv(c.env);
    const prices = await pricesOf(c.env, store, c.req.param('id'));
    return reply(c, await investInCall({ store, userId: me.userId, prices }, c.req.param('id'), body.data.id, body.data.amount));
  });

  app.post('/my/takes/:id/sell', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const body = Share.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Bad amount.' }, 400);
    const store = kv(c.env);
    const prices = await pricesOf(c.env, store, c.req.param('id'));
    return reply(c, await sellCall({ store, userId: me.userId, prices }, c.req.param('id'), body.data.id, body.data.share));
  });

  app.post('/my/takes/:id/settle', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const prices = await pricesOf(c.env, store, c.req.param('id'));
    return reply(c, await settleCall({ store, userId: me.userId, prices }, c.req.param('id')));
  });
}
