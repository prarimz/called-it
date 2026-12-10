// The server decides the numbers other people see and the balance you spend.
// The app still sends what it shows, but only as a request:
//  - Cash: spending is always allowed. Increases must come from a sale (credited here at
//    the server's own value) or from a daily top-up allowance.
//  - Calls: entry prices, value, status and backer count are set here. The amount
//    invested and the dates are locked after the first save.
//
// KV keys (TAKES namespace):
//   cash:<userId>           balance (dollars)
//   credit:<userId>         money from sales not yet reflected in the balance
//   topup:<userId>:<date>   money added today
//   op:<userId>:<opId>      the answer to a money action already done (see `once`)
import type { KV } from './limits.js';
import type { AgentState } from './shared.js';
import type { SavedTake } from './store.js';

/** Money anyone can add per day (top-ups and invite bonuses). */
export const DAILY_TOPUP = 10_000;
const MAX_CASH = 10_000_000;

const today = () => new Date().toISOString().slice(0, 10);
const num = async (store: KV, key: string) => {
  const raw = await store.get(key);
  const n = raw === null ? 0 : Number(raw);
  return Number.isFinite(n) ? n : 0;
};
const cents = (n: number) => Math.round(n * 100) / 100;

export async function readCash(store: KV, userId: string): Promise<number | null> {
  const raw = await store.get(`cash:${userId}`);
  return raw === null ? null : Number(raw);
}

/** Takes up to `want` from today's top-up allowance and returns what it got. */
async function useAllowance(store: KV, userId: string, want: number): Promise<number> {
  const topKey = `topup:${userId}:${today()}`;
  const used = await num(store, topKey);
  const got = cents(Math.min(Math.max(0, DAILY_TOPUP - used), Math.max(0, want)));
  if (got > 0) await store.put(topKey, String(cents(used + got)), { expirationTtl: 2 * 86_400 });
  return got;
}

/**
 * The app asks for a new balance. Decreases go through; increases are paid from sale
 * credits first, then today's top-up allowance, and anything beyond that is refused.
 * Returns the balance actually stored.
 */
export async function requestCash(store: KV, userId: string, wanted: number): Promise<number> {
  const current = (await readCash(store, userId)) ?? 0;
  wanted = Math.min(MAX_CASH, Math.max(0, cents(wanted)));
  let next = wanted;
  if (wanted > current) {
    let need = wanted - current;
    const credit = await num(store, `credit:${userId}`);
    const fromCredit = Math.min(credit, need);
    need -= fromCredit;
    need -= await useAllowance(store, userId, need);
    next = cents(wanted - need);
    if (fromCredit > 0) await store.put(`credit:${userId}`, String(cents(credit - fromCredit)));
  }
  if (wanted < current) {
    // The app spent money (usually on a call it's about to save): remember it, so saving
    // that call doesn't take the money a second time.
    const spent = await num(store, `spent:${userId}`);
    await store.put(`spent:${userId}`, String(cents(Math.min(MAX_CASH, spent + (current - wanted)))), { expirationTtl: 86_400 });
  }
  if (next !== current) await store.put(`cash:${userId}`, String(next));
  return next;
}

/**
 * A new call is saved: its money comes out of your balance here. Money the app
 * already took off (see requestCash) counts first, so it's never taken twice.
 * Returns the balance after, or null when there isn't enough.
 */
export async function spendOnCall(store: KV, userId: string, amount: number): Promise<number | null> {
  amount = cents(Math.max(0, amount));
  const spentKey = `spent:${userId}`;
  const spent = await num(store, spentKey);
  const fromSpent = Math.min(spent, amount);
  const rest = cents(amount - fromSpent);
  const cash = (await readCash(store, userId)) ?? 0;
  if (rest > cash + 0.005) return null;
  if (fromSpent > 0) await store.put(spentKey, String(cents(spent - fromSpent)), { expirationTtl: 86_400 });
  const next = cents(cash - rest);
  if (rest > 0) await store.put(`cash:${userId}`, String(next));
  return next;
}

/** A sale: the server's value of the call becomes spendable once the app asks for it. */
export async function creditSale(store: KV, userId: string, amount: number) {
  if (!(amount > 0)) return;
  const credit = await num(store, `credit:${userId}`);
  await store.put(`credit:${userId}`, String(cents(credit + Math.min(amount, MAX_CASH))));
}

type ServerHolding = { assetId: string; weight: number; basis?: number };

/**
 * Value of a call from its entry prices and today's prices. Holdings without both prices count
 * as flat. Once money has moved between holdings (`basis` set, as the app does), each holding
 * is valued from its own cost, the same way the app values it.
 */
export function serverValue(investedUsd: number, holdings: ServerHolding[], entry: Record<string, number>, prices: Record<string, number>): number {
  const total = holdings.reduce((a, h) => a + h.weight, 0) || 100;
  const ratio = (id: string) => (entry[id] > 0 && prices[id] > 0 ? prices[id] / entry[id] : 1);
  if (holdings.some((h) => h.basis !== undefined)) return cents(holdings.reduce((s, h) => s + (h.basis ?? (h.weight / total) * investedUsd) * ratio(h.assetId), 0));
  let growth = 0;
  for (const h of holdings) growth += (h.weight / total) * ratio(h.assetId);
  return cents(investedUsd * growth);
}

/** A doubt gains what the call loses, and can't go below zero (same as the app). */
const sided = (side: string | undefined, investedUsd: number, longValue: number) => (side === 'short' ? cents(Math.max(0, 2 * investedUsd - longValue)) : longValue);

const HOUR = 3_600_000;

/**
 * Build what gets stored from what the app sent and what was stored before.
 * `prices` are the server's live prices; `agentValue` is the agent's tracked value, if any
 * (it follows rebalances, so it's preferred when fresh).
 */
export function trustedTake(
  sent: Omit<SavedTake, 'ownerId' | 'updatedAt'>,
  existing: SavedTake | null,
  prices: Record<string, number>,
  now: Date,
  agentValue?: number,
): Omit<SavedTake, 'ownerId' | 'updatedAt' | 'hasImage'> & { historyAt?: string } {
  const holdings = ((sent.portfolio as { holdings?: { assetId: string; weight: number }[] })?.holdings ?? []).filter((h) => h.weight > 0);
  const nowIso = now.toISOString();
  const first = !existing;

  // Locked after the first save.
  const investedUsd = existing ? existing.investedUsd : sent.investedUsd;
  const createdAt = existing ? existing.createdAt : Math.abs(now.getTime() - Date.parse(sent.createdAt)) < 6 * HOUR ? sent.createdAt : nowIso;
  const resolvesAt = existing ? existing.resolvesAt : sent.resolvesAt;
  // Entry prices: the server's own, set once.
  const entry = existing?.entry ?? { at: nowIso, prices: Object.fromEntries([...holdings.map((h) => h.assetId), 'spy'].filter((id) => prices[id] > 0).map((id) => [id, prices[id]])) };

  // No live prices right now (feed down): keep the last value rather than resetting it.
  const priced = holdings.some((h) => entry.prices[h.assetId] > 0 && prices[h.assetId] > 0);
  const computed = priced ? sided(sent.side ?? existing?.side, investedUsd, serverValue(investedUsd, holdings, entry.prices, prices)) : (existing?.valueUsd ?? investedUsd);
  const valueUsd = agentValue && agentValue > 0 ? agentValue : first ? investedUsd : computed;
  // Only the server resolves a call.
  const status = existing?.status ?? 'live';
  const copies = existing?.copies ?? 0;
  const spy0 = entry.prices.spy;
  const marketPct = spy0 > 0 && prices.spy > 0 ? Math.round(((prices.spy - spy0) / spy0) * 1000) / 10 : existing?.marketPct;

  // History: the server's own points, at most one an hour.
  const prev = (existing as (SavedTake & { historyAt?: string }) | null)?.historyAt;
  const history = existing?.history?.length ? [...existing.history] : [investedUsd];
  let historyAt = prev;
  if (!first && (!prev || now.getTime() - Date.parse(prev) >= HOUR)) {
    history.push(valueUsd);
    historyAt = nowIso;
  }

  return {
    ...sent,
    investedUsd,
    createdAt,
    resolvesAt,
    entry,
    valueUsd,
    status,
    copies,
    marketPct,
    history: history.slice(-800),
    historyAt,
  };
}

// Money actions, one request each (apps/api/src/money.ts). The app names each action with an
// id (its ledger entry), so a retried request never applies twice: the first answer is kept
// and sent back again.

/** Ids the app may name an action with. */
export const OP_ID = /^[A-Za-z0-9:._-]{3,120}$/;

/** Done, with the balance after; or refused, with the balance as it stands (when known). */
export type MoneyAnswer<T = object> = ({ ok: true; cash: number } & T) | { ok: false; status: 402 | 404 | 409; error: string; cash: number | null };

export const NOT_ENOUGH = 'Not enough cash for that.';

/** Run a money action once per id. Only successful answers are kept, so a refused one can be tried again. */
export async function once<T extends { ok: boolean }>(store: KV, key: string, run: () => Promise<T>, ttl: number | null = 30 * 86_400): Promise<T> {
  const done = await store.get(key);
  if (done) {
    try {
      return JSON.parse(done) as T;
    } catch {
      // Unreadable: run it again.
    }
  }
  const r = await run();
  if (r.ok) await store.put(key, JSON.stringify(r), ttl ? { expirationTtl: ttl } : undefined);
  return r;
}

export const writeCash = (store: KV, userId: string, n: number) => store.put(`cash:${userId}`, String(cents(Math.min(MAX_CASH, Math.max(0, n)))));

/** Money added from a funding source (or an invite bonus): paid from today's allowance. */
export async function depositCash(store: KV, userId: string, opId: string, amount: number): Promise<MoneyAnswer<{ credited: number }>> {
  return once(store, `op:${userId}:dep:${opId}`, async () => {
    const cash = (await readCash(store, userId)) ?? 0;
    const credited = await useAllowance(store, userId, Math.min(cents(amount), MAX_CASH - cash));
    if (credited > 0) await writeCash(store, userId, cash + credited);
    return { ok: true as const, cash: cents(cash + credited), credited };
  });
}

/** Money out to a bank account: refused when the balance is short. */
export async function withdrawCash(store: KV, userId: string, opId: string, amount: number): Promise<MoneyAnswer> {
  return once(store, `op:${userId}:wd:${opId}`, async (): Promise<MoneyAnswer> => {
    const cash = (await readCash(store, userId)) ?? 0;
    amount = cents(amount);
    if (amount > cash + 0.005) return { ok: false, status: 402, error: NOT_ENOUGH, cash };
    await writeCash(store, userId, cash - amount);
    return { ok: true, cash: cents(Math.max(0, cash - amount)) };
  });
}

/**
 * Backer earnings for one month (`month` is the app's entry id, "earn-2026-11"). Paid once per
 * month, ever, and from the same daily allowance as top-ups: the server can't yet work out
 * earnings itself, so it only caps them.
 */
export async function payEarnings(store: KV, userId: string, month: string, amount: number): Promise<MoneyAnswer<{ credited: number }>> {
  return once(
    store,
    `op:${userId}:${month}`,
    async () => {
      const cash = (await readCash(store, userId)) ?? 0;
      const credited = await useAllowance(store, userId, Math.min(cents(amount), MAX_CASH - cash));
      if (credited > 0) await writeCash(store, userId, cash + credited);
      return { ok: true as const, cash: cents(cash + credited), credited };
    },
    null,
  );
}

/** Add money to a stored balance (sales and settled calls), capped like every balance. */
export async function addCash(store: KV, userId: string, amount: number): Promise<number> {
  const next = cents(Math.min(MAX_CASH, ((await readCash(store, userId)) ?? 0) + Math.max(0, amount)));
  await writeCash(store, userId, next);
  return next;
}

type StoredHolding = ServerHolding & Record<string, unknown>;
const holdingsOfSaved = (t: SavedTake): StoredHolding[] => ((t.portfolio as { holdings?: StoredHolding[] } | null)?.holdings ?? []).filter((h) => h.weight > 0);
const withHoldings = (t: SavedTake, holdings: StoredHolding[]) => ({ ...(t.portfolio as object), holdings });

/**
 * What a call is worth right now on the server's prices: from the agent's baseline after it
 * rebalanced, else from the entry prices. Without prices it falls back to a fresh agent value,
 * then the stored value.
 */
export function valueNow(t: SavedTake, agent: AgentState | null, prices: Record<string, number>, now: Date): number {
  const holdings = holdingsOfSaved(t);
  const priced = (entry: Record<string, number>) => holdings.some((h) => entry[h.assetId] > 0 && prices[h.assetId] > 0);
  const b = agent?.baseline;
  let long: number | null = null;
  if (b && priced(b.prices)) long = serverValue(b.valueUsd, holdings.map(({ basis: _b, ...h }) => h), b.prices, prices);
  else if (!b && t.entry && priced(t.entry.prices)) long = serverValue(t.investedUsd, holdings, t.entry.prices, prices);
  if (long !== null) return sided(t.side, t.investedUsd, long);
  const fresh = agent?.lastRunAt && now.getTime() - Date.parse(agent.lastRunAt) < 2 * HOUR && (agent.valueUsd ?? 0) > 0;
  return fresh ? cents(agent!.valueUsd!) : t.valueUsd;
}

/**
 * Double down: `amount` more into a call worth `value`, bought at today's prices. Each
 * holding's entry price becomes the average paid (as the app does), so the call's value
 * stays right from here on.
 */
export function addToCall(t: SavedTake, amount: number, value: number, prices: Record<string, number>): SavedTake {
  const old = t.investedUsd;
  const holdings = holdingsOfSaved(t);
  const total = holdings.reduce((a, h) => a + h.weight, 0) || 100;
  const entry = { ...(t.entry?.prices ?? {}) };
  const next = holdings.map((h) => {
    const cost = h.basis ?? (h.weight / total) * old;
    const add = (h.weight / total) * amount;
    const p0 = entry[h.assetId];
    const p1 = prices[h.assetId];
    if (p0 > 0 && p1 > 0) entry[h.assetId] = (cost + add) / (cost / p0 + add / p1);
    return h.basis === undefined ? h : { ...h, basis: h.basis + add };
  });
  const valueUsd = cents(value + amount);
  const scale = old > 0 ? (old + amount) / old : 1;
  return {
    ...t,
    investedUsd: cents(old + amount),
    valueUsd,
    entry: t.entry ? { ...t.entry, prices: entry } : t.entry,
    portfolio: withHoldings(t, next),
    history: [...t.history.slice(0, -1).map((v) => cents(v * scale)), valueUsd],
  };
}

/** What's left after selling part of a call: the same call, `keep` (0–1) of the size. */
export function shrinkCall(t: SavedTake, keep: number, value: number): SavedTake {
  return {
    ...t,
    investedUsd: cents(t.investedUsd * keep),
    valueUsd: cents(value * keep),
    history: t.history.map((v) => cents(v * keep)),
    portfolio: withHoldings(t, holdingsOfSaved(t).map((h) => (h.basis === undefined ? h : { ...h, basis: h.basis * keep }))),
  };
}

/** Called when it gained and beat the market over the same time (same rule as the app). */
export function settledStatus(value: number, investedUsd: number, marketPct: number | undefined): 'called' | 'missed' {
  const gain = investedUsd > 0 ? value / investedUsd - 1 : 0;
  return gain > 0 && (marketPct === undefined || gain * 100 > marketPct) ? 'called' : 'missed';
}

/**
 * The agent's numbers after the call changed size (`ratio` = new value / old value). After a
 * double down with every holding priced, its baseline restarts now, since the new money was
 * bought at today's prices.
 */
export function resizeAgent(s: AgentState, ratio: number, rebase?: { at: string; prices: Record<string, number>; valueUsd: number }): AgentState {
  const scale = (v: number | undefined) => (v === undefined ? v : cents(v * ratio));
  const baseline = s.baseline && (rebase ?? { ...s.baseline, valueUsd: cents(s.baseline.valueUsd * ratio) });
  return { ...s, baseline, valueUsd: scale(s.valueUsd), peakValueUsd: scale(s.peakValueUsd), values: s.values.map((p) => ({ ...p, valueUsd: cents(p.valueUsd * ratio) })) };
}
