import type { Take, TakeEvent } from '@called-it/shared';

/**
 * Your money over time, from what actually happened: deposits, what you put into calls,
 * what calls were worth day by day, what settled calls and sales paid back. Pure functions;
 * Home, Portfolio, Activity, Profile and Settings all read their numbers from here, so
 * they can't disagree.
 *
 *   cash    = deposits − withdrawals − everything put into calls + what settled calls and sales paid back
 *             + backer earnings + balance corrections (signed-in accounts)
 *   balance = cash + what live calls are worth now
 */

const DAY = 86_400_000;

import type { SourceKind } from './funding';
import { earningsBetween } from './rewards';

/** `account`: the balance your account already held on the server when this device first saw it. */
export type DepositMethod = SourceKind | 'bonus' | 'account';

export type CashEntry =
  /** Money in; `from` names the account it came from ("Chase checking ••4821"). */
  | { id: string; at: string; kind: 'deposit'; amount: number; method: DepositMethod; from?: string }
  /** Money out to a bank account. */
  | { id: string; at: string; kind: 'withdrawal'; amount: number; to: string }
  /** A call you sold before it ended. Keeps the call as it was, so its history still counts. */
  /**
   * Part of a call sold: `take` is the slice that was sold, as its own position that ended at
   * the sale (see `soldSlice`), with its share of any double downs in `adds`.
   */
  | { id: string; at: string; kind: 'sale'; amount: number; take: Take; adds?: { at: string; amount: number }[] }
  /** Backer earnings for the month before `at`, paid into cash on the 1st. A return, not a deposit. */
  | { id: string; at: string; kind: 'earnings'; amount: number }
  /**
   * Signed-in accounts: a correction so cash matches the balance the server holds, for money
   * this device's history can't explain (a balance from another device, a request that was
   * lost). Neither money in or out nor a gain: it moves cash and the amount returns are
   * measured against, never net deposits, so it changes neither deposits nor the return.
   * Not shown in Activity. (lib/moneySync)
   */
  | { id: string; at: string; kind: 'adjustment'; amount: number };

export const DEPOSIT_LABEL: Record<DepositMethod, string> = {
  bank: 'Bank transfer',
  card: 'Debit card',
  apple_pay: 'Apple Pay',
  usdc: 'USDC deposit',
  bonus: 'Invite bonus',
  account: 'Account balance',
};

/** Double-down events carry this in their id, so the timeline can word them. */
export const DOUBLE_DOWN_TAG = ':dd:';

/** Double downs into a call (money added after it was made), from the event list. */
export const topUps = (events: TakeEvent[], id: string) =>
  events.filter((e): e is Extract<TakeEvent, { type: 'take.invested' }> => e.type === 'take.invested' && e.takeId === id && e.id.includes(DOUBLE_DOWN_TAG));

/** When the account opened: its first deposit, or its first call if that came earlier. */
export function openedAt(ledger: CashEntry[], takes: Take[]): number {
  const times = [...ledger.map((e) => Date.parse(e.at)), ...takes.map((t) => Date.parse(t.createdAt))];
  return times.length ? Math.min(...times) : Date.now();
}

/** Everything you hold or held: your calls plus the ones you sold (they ended at the sale). */
interface Position {
  take: Take;
  start: number;
  /** When it stopped being a live position: settled, sold, or never (still live). */
  end: number | null;
  /** What it paid back to cash at the end. */
  payout: number;
  /** Top-ups after the start, oldest first. */
  adds: { at: number; amount: number }[];
}

function positions(takes: Take[], ledger: CashEntry[], events: TakeEvent[]): Position[] {
  const live: Position[] = takes.map((t) => ({
    take: t,
    start: Date.parse(t.createdAt),
    end: t.status === 'live' ? null : Date.parse(t.resolvesAt),
    payout: t.status === 'live' ? 0 : t.valueUsd,
    adds: topUps(events, t.id).map((e) => ({ at: Date.parse(e.at), amount: e.amountUsd })).sort((a, b) => a.at - b.at),
  }));
  const sold: Position[] = ledger.flatMap((e) => (e.kind === 'sale' ? [{ take: e.take, start: Date.parse(e.take.createdAt), end: Date.parse(e.at), payout: e.amount, adds: (e.adds ?? []).map((a) => ({ at: Date.parse(a.at), amount: a.amount })) }] : []));
  return [...live, ...sold];
}

/** What a position had put in by time `t` (its first amount plus top-ups so far). */
function putInAt(p: Position, t: number): number {
  if (t < p.start) return 0;
  const later = p.adds.reduce((s, a) => s + a.amount, 0);
  return p.take.investedUsd - later + p.adds.filter((a) => a.at <= t).reduce((s, a) => s + a.amount, 0);
}

/**
 * A call's value at time `t`, read off its daily history (spread evenly from the day it
 * was made to today, or to the day it ended). Histories are kept at the call's full size,
 * so before a double down the value is scaled back to what was in then.
 */
export function valueAt(take: Take, t: number, now = Date.now(), invested = take.investedUsd): number {
  const start = Date.parse(take.createdAt);
  if (t < start) return 0;
  const end = take.status === 'live' ? now : Date.parse(take.resolvesAt);
  const h = take.history.length > 1 ? take.history : [take.investedUsd, take.valueUsd];
  if (t >= end) return take.valueUsd * (invested / take.investedUsd);
  const x = ((t - start) / Math.max(1, end - start)) * (h.length - 1);
  const i = Math.floor(x);
  const v = h[i] + (h[Math.min(h.length - 1, i + 1)] - h[i]) * (x - i);
  // The last point is the call's value now; earlier points are history.
  return v * (invested / take.investedUsd);
}

/** Money moved in, less money moved out: the amount a return is measured against. */
export const flowOf = (e: CashEntry) => (e.kind === 'deposit' ? e.amount : e.kind === 'withdrawal' ? -e.amount : 0);

/** Net deposits (deposits and bonuses, less withdrawals) up to time `t`. */
export function depositsAt(ledger: CashEntry[], t: number): number {
  return ledger.reduce((s, e) => s + (Date.parse(e.at) <= t ? flowOf(e) : 0), 0);
}

/** Balance corrections (see the `adjustment` entry) up to time `t`. */
export function adjustmentsAt(ledger: CashEntry[], t: number): number {
  return ledger.reduce((s, e) => s + (e.kind === 'adjustment' && Date.parse(e.at) <= t ? e.amount : 0), 0);
}

/** Deposits and withdrawals so far, for the Portfolio summary. */
export function flows(ledger: CashEntry[]): { deposits: number; withdrawals: number; net: number } {
  const deposits = ledger.reduce((s, e) => s + (e.kind === 'deposit' ? e.amount : 0), 0);
  const withdrawals = ledger.reduce((s, e) => s + (e.kind === 'withdrawal' ? e.amount : 0), 0);
  return { deposits, withdrawals, net: deposits - withdrawals };
}

export interface MoneyAt {
  cash: number;
  /** What live positions are worth. */
  inCalls: number;
  balance: number;
  /** What returns are measured against: net deposits, plus any balance corrections. */
  deposits: number;
}

/** Cash, calls and balance at any moment, rebuilt from the events. */
export function moneyAt(takes: Take[], ledger: CashEntry[], events: TakeEvent[], t: number, now = Date.now()): MoneyAt {
  const deposits = depositsAt(ledger, t) + adjustmentsAt(ledger, t);
  let cash = deposits + ledger.reduce((sum, e) => sum + (e.kind === 'earnings' && Date.parse(e.at) <= t ? e.amount : 0), 0);
  let inCalls = 0;
  for (const p of positions(takes, ledger, events)) {
    const put = putInAt(p, t);
    cash -= put;
    if (p.end !== null && t >= p.end) cash += p.payout;
    else if (t >= p.start) inCalls += valueAt(p.take, t, now, put);
  }
  return { cash, inCalls, balance: cash + inCalls, deposits };
}

export interface BalancePoint {
  t: number;
  balance: number;
  /** Net deposits plus balance corrections so far: the part of the balance that isn't a return. */
  deposits: number;
}

/** One point a day from the day the account opened to now (the last point is exactly now). */
export function balanceSeries(takes: Take[], ledger: CashEntry[], events: TakeEvent[], now = Date.now()): BalancePoint[] {
  const opened = openedAt(ledger, takes);
  const days = Math.max(1, Math.ceil((now - opened) / DAY));
  const out: BalancePoint[] = [];
  for (let i = days; i >= 0; i--) {
    const t = i === days ? opened : now - i * DAY;
    const m = moneyAt(takes, ledger, events, t, now);
    out.push({ t, balance: m.balance, deposits: m.deposits });
  }
  return out;
}

/** The chart ranges used on Home and Portfolio, and the words for each period. */
export const RANGES = [
  { key: '1W', days: 7, label: 'Past week' },
  { key: '1M', days: 30, label: 'Past month' },
  { key: '3M', days: 90, label: 'Past 3 months' },
  {
    key: 'YTD',
    /** Days since January 1st, worked out when asked so it's right on any day. */
    get days() {
      const now = new Date();
      return Math.max(1, Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / DAY));
    },
    label: 'Year to date',
  },
  { key: '1Y', days: 365, label: 'Past year' },
  { key: 'All', days: Infinity, label: 'All time' },
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];
export const rangeOf = (k: RangeKey) => RANGES.find((r) => r.key === k)!;

export interface RangeReturn {
  points: BalancePoint[];
  /** Gain or loss over the range, leaving out money you added. */
  usd: number;
  /** That gain on what was there at the start plus what you added. */
  pct: number;
}

/**
 * Return over a range: the change in balance less the deposits made during it, on the
 * balance at the start plus those deposits. "All time" is balance less all deposits.
 */
export function rangeReturn(series: BalancePoint[], days: number): RangeReturn {
  const points = days === Infinity || series.length <= days + 1 ? series : series.slice(-(days + 1));
  const first = points[0];
  const last = points[points.length - 1];
  const whole = points.length === series.length;
  const startBal = whole ? 0 : first.balance;
  const added = last.deposits - (whole ? 0 : first.deposits);
  const usd = last.balance - startBal - added;
  const base = startBal + added;
  return { points, usd, pct: base > 0 ? (usd / base) * 100 : 0 };
}

/** The gains split the way brokers do: what's locked in, and what's still moving. */
export function gains(takes: Take[], ledger: CashEntry[]): { realised: number; unrealised: number; invested: number } {
  let realised = 0;
  let unrealised = 0;
  let invested = 0;
  for (const t of takes) {
    if (t.status === 'live') {
      unrealised += t.valueUsd - t.investedUsd;
      invested += t.investedUsd;
    } else realised += t.valueUsd - t.investedUsd;
  }
  for (const e of ledger) {
    if (e.kind === 'sale') realised += e.amount - e.take.investedUsd;
    if (e.kind === 'earnings') realised += e.amount;
  }
  return { realised, unrealised, invested };
}

/** Cash right now (the same sum as `moneyAt(...).cash` at the present). */
export function cashNow(takes: Take[], ledger: CashEntry[]): number {
  let cash = ledger.reduce((s, e) => s + (e.kind === 'sale' || e.kind === 'earnings' || e.kind === 'adjustment' ? e.amount : flowOf(e)), 0);
  for (const t of takes) cash -= t.investedUsd - (t.status === 'live' ? 0 : t.valueUsd);
  for (const e of ledger) if (e.kind === 'sale') cash -= e.take.investedUsd;
  return cash;
}

/**
 * `share` (0–1) of a call, sold at `at`: the same call at that size, ended at the sale for
 * what it was worth, and marked sold. Selling all of it is the whole call; selling part
 * leaves the rest live at `1 − share` (see `keepShare`).
 */
export function soldSlice(t: Take, share: number, at: string, id = t.id): Take {
  const valueUsd = t.valueUsd * share;
  const investedUsd = t.investedUsd * share;
  const g = valueUsd / investedUsd - 1;
  const ahead = g > 0 && (t.marketPct === undefined || g * 100 > t.marketPct);
  return { ...t, id, investedUsd, valueUsd, history: t.history.map((v) => v * share), resolvesAt: at, status: ahead ? 'called' : 'missed', sold: true };
}

/** What stays live after selling `share` of a call: the same call, smaller by that share. */
export function keepShare(t: Take, share: number): Take {
  const k = 1 - share;
  const holdings = t.portfolio.holdings.map((h) => (h.basis === undefined ? h : { ...h, basis: h.basis * k }));
  return { ...t, investedUsd: t.investedUsd * k, valueUsd: t.valueUsd * k, history: t.history.map((v) => v * k), portfolio: { ...t.portfolio, holdings } };
}

/** Backer earnings paid so far. */
export const backerEarnings = (ledger: CashEntry[]) => ledger.reduce((s, e) => s + (e.kind === 'earnings' ? e.amount : 0), 0);

/** The month a payout on the 1st is for ("November"). */
export function earningsMonth(at: string): string {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth() - 1, 1).toLocaleDateString('en-US', { month: 'long' });
}

/**
 * Backer earnings not paid yet: on the 1st of each month, what your own calls (live, settled
 * or sold) earned from backers the month before. One entry per month, so it's safe to run again.
 */
export function payoutsDue(takes: Take[], ledger: CashEntry[], now = Date.now()): CashEntry[] {
  // A part sale doesn't change what backers have in: the call that's left keeps earning.
  const mine = takes.filter((t) => !t.copiedFromId).map((t) => ({ take: t, end: t.status === 'live' ? Infinity : Date.parse(t.resolvesAt) }));
  if (!mine.length) return [];
  const paid = new Set(ledger.filter((e) => e.kind === 'earnings').map((e) => e.id));
  const first = new Date(Math.min(...mine.map((m) => Date.parse(m.take.createdAt))));
  const out: CashEntry[] = [];
  for (let m = new Date(first.getFullYear(), first.getMonth() + 1, 1); m.getTime() <= now; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const id = `earn-${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    if (paid.has(id)) continue;
    const from = new Date(m.getFullYear(), m.getMonth() - 1, 1).getTime();
    const amount = Math.round(mine.reduce((s, x) => s + earningsBetween(x.take, from, m.getTime(), x.end), 0) * 100) / 100;
    if (amount >= 0.01) out.push({ id, at: m.toISOString(), kind: 'earnings', amount });
  }
  return out;
}
