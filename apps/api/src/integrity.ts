// The server decides the numbers other people see and the balance you spend.
// The app still sends what it shows, but only as a request:
//  - Cash: spending is always allowed. Increases must come from a sale (credited here at
//    the server's own value) or from a daily practice top-up allowance.
//  - Calls: entry prices, value, status and backer count are set here. The amount
//    invested and the dates are locked after the first save.
//
// KV keys (TAKES namespace):
//   cash:<userId>           practice balance (dollars)
//   credit:<userId>         money from sales not yet reflected in the balance
//   topup:<userId>:<date>   practice money added today
import type { KV } from './limits.js';
import type { SavedTake } from './store.js';

/** Practice money anyone can add per day (top-ups and invite bonuses). */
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
    const topKey = `topup:${userId}:${today()}`;
    const used = await num(store, topKey);
    const fromTopup = Math.min(Math.max(0, DAILY_TOPUP - used), need);
    need -= fromTopup;
    next = cents(wanted - need);
    if (fromCredit > 0) await store.put(`credit:${userId}`, String(cents(credit - fromCredit)));
    if (fromTopup > 0) await store.put(topKey, String(cents(used + fromTopup)), { expirationTtl: 2 * 86_400 });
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
 * A new call is saved: its practice money comes out of your balance here. Money the app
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

/** Value of a call from its entry prices and today's prices. Holdings without both prices count as flat. */
export function serverValue(investedUsd: number, holdings: { assetId: string; weight: number }[], entry: Record<string, number>, prices: Record<string, number>): number {
  const total = holdings.reduce((a, h) => a + h.weight, 0) || 100;
  let growth = 0;
  for (const h of holdings) {
    const p0 = entry[h.assetId];
    const p1 = prices[h.assetId];
    growth += (h.weight / total) * (p0 > 0 && p1 > 0 ? p1 / p0 : 1);
  }
  return cents(investedUsd * growth);
}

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
  const computed = priced ? serverValue(investedUsd, holdings, entry.prices, prices) : (existing?.valueUsd ?? investedUsd);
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
