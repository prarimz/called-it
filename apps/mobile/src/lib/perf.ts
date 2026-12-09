import { assetById, holdingCost, type Holding, type Take } from '@called-it/shared';
import { holdingName } from './assetInfo';
import { gainPct, priceText, usd } from './format';
import { BENCHMARK } from './prices';
import { daysLeft } from './topics';

/**
 * How a call is doing, piece by piece. Pure functions: screens pass in the take and a
 * price map, and get back numbers and plain words. Nothing here invents data: a holding
 * without an entry price has no "since called" move.
 */

const DAY = 86_400_000;

/**
 * Sample calls (demo only, see mockData): their entry prices were backed out of the asset
 * table, so they're valued on the table's prices as they were then (live data can replace
 * the table later). Keyed by call id.
 */
export const SAMPLE_ENTRIES = new Map<string, Record<string, number>>();

/**
 * The prices to value a call on: live ones when we have them, else the asset table.
 * Sample calls always use the table, because their entry prices were made from it.
 */
export function pricesFor(take: Take, live: Record<string, number> | null | undefined): Record<string, number> {
  const sample = SAMPLE_ENTRIES.get(take.id);
  const out: Record<string, number> = {};
  for (const h of take.portfolio.holdings) {
    // A holding added to a sample call later is valued on the table too.
    const p = (sample ? undefined : live?.[h.assetId]) || assetById(h.assetId)?.price;
    if (p) out[h.assetId] = p;
  }
  const spy = live?.[BENCHMARK] || assetById(BENCHMARK)?.price;
  if (spy) out[BENCHMARK] = spy;
  return sample ? { ...out, ...sample } : out;
}

export interface HoldingPerf {
  holding: Holding;
  /** % move since the call was made; null without an entry price. */
  movePct: number | null;
  /** Dollars this holding added to (or took from) the call; null without an entry price. */
  usd: number | null;
}

/** Each holding's move since the call was made and its dollar part in the call's change. Cash is left out. */
export function holdingPerf(take: Take, prices: Record<string, number>): HoldingPerf[] {
  const entry = take.entry?.prices ?? {};
  return take.portfolio.holdings
    .filter((h) => h.assetId !== 'usd')
    .map((h) => {
      const p0 = entry[h.assetId];
      const p1 = prices[h.assetId];
      if (!p0 || !p1) return { holding: h, movePct: null, usd: null };
      const move = (p1 - p0) / p0;
      return { holding: h, movePct: move * 100, usd: holdingCost(h, take.investedUsd) * move };
    });
}

/** True when at least one holding has a since-called move. */
export const hasPerf = (rows: HoldingPerf[]) => rows.some((r) => r.movePct !== null);

const nameOf = holdingName;
const signedPct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(Math.abs(n) >= 10 ? 0 : 1)}%`;

export interface Drivers {
  top: HoldingPerf | null;
  bottom: HoldingPerf | null;
  /** One line, e.g. "Cameco +18% did most of the work." */
  line: string | null;
}

/** The biggest helper and the biggest drag, and one line that sums them up. */
export function drivers(rows: HoldingPerf[]): Drivers {
  const known = rows.filter((r) => r.usd !== null).sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
  if (!known.length) return { top: null, bottom: null, line: null };
  const top = known[0].usd! > 0 ? known[0] : null;
  const last = known[known.length - 1];
  const bottom = last.usd! < 0 ? last : null;
  let line: string | null = null;
  if (top && (!bottom || top.usd! >= Math.abs(bottom.usd!))) line = `${nameOf(top.holding.assetId)} ${signedPct(top.movePct!)} did most of the work.`;
  else if (bottom) line = `${nameOf(bottom.holding.assetId)} ${signedPct(bottom.movePct!)} is the biggest drag.`;
  return { top, bottom, line };
}

/** Rows sorted by what they added, biggest first; holdings without a move go last. */
export const byContribution = (rows: HoldingPerf[]) => [...rows].sort((a, b) => (b.usd ?? -Infinity) - (a.usd ?? -Infinity));

export interface VsMarket {
  /** Call % minus S&P %, in points. */
  pts: number;
  ahead: boolean;
  /** "Ahead of the S&P by 3.2 pts" */
  label: string;
}

/** The call against the S&P 500 since it was made. Null when the market move is unknown or for doubts. */
export function vsMarket(take: Take): VsMarket | null {
  if (take.marketPct === undefined || take.marketPct === null || take.side === 'short') return null;
  const pts = gainPct(take.investedUsd, take.valueUsd) - take.marketPct;
  const ahead = pts >= 0;
  return { pts, ahead, label: `${ahead ? 'Ahead of' : 'Behind'} the S&P by ${Math.abs(pts).toFixed(1)} pts` };
}

/** Short form for list rows: "beat the S&P by 35 pts", or null without a market figure. */
export function vsShort(take: Take): string | null {
  const v = vsMarket(take);
  return v ? `${v.ahead ? 'beat' : 'trailed'} the S&P by ${Math.abs(v.pts).toFixed(0)} pts` : null;
}

/**
 * "Called it": the call ended above what was put in and beat the S&P 500 over the same
 * time (user decision, 2026-12-09). Without a market figure, ending up is enough.
 * Live calls are neither, so this returns null for them.
 */
export function verdictOf(take: Take): boolean | null {
  if (take.status === 'live') return null;
  const g = gainPct(take.investedUsd, take.valueUsd);
  if (take.marketPct === undefined || take.marketPct === null) return g > 0;
  return g > 0 && g > take.marketPct;
}

/** The words for why it settled the way it did. */
export function verdictReason(take: Take): string {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const m = take.marketPct;
  const up = `${g >= 0 ? 'Up' : 'Down'} ${Math.abs(g).toFixed(1)}%`;
  if (m === undefined || m === null) return g > 0 ? `${up} on what was put in.` : `${up}, so it ended below what was put in.`;
  const pts = Math.abs(g - m).toFixed(1);
  if (g > 0 && g > m) return `${up} and ${pts} pts ahead of the S&P.`;
  if (g > 0) return `${up}, but ${pts} pts behind the S&P.`;
  return `${up}, below what was put in.`;
}

export interface Recap {
  called: boolean;
  finalPct: number;
  marketPct: number | null;
  days: number;
  best: HoldingPerf | null;
  worst: HoldingPerf | null;
  reason: string;
}

/**
 * A settled call in one block. Best and worst need settlement prices; pass `rows` only when
 * they mean "at the end" (sample calls), otherwise leave them out and the recap skips them.
 */
export function settledRecap(take: Take, rows?: HoldingPerf[]): Recap {
  const known = (rows ?? []).filter((r) => r.movePct !== null).sort((a, b) => b.movePct! - a.movePct!);
  return {
    called: Boolean(verdictOf(take)),
    finalPct: gainPct(take.investedUsd, take.valueUsd),
    marketPct: take.marketPct ?? null,
    days: Math.max(1, Math.round((Date.parse(take.resolvesAt) - Date.parse(take.createdAt)) / DAY)),
    best: known[0] ?? null,
    worst: known.length > 1 ? known[known.length - 1] : null,
    reason: verdictReason(take),
  };
}

/**
 * Roughly what a call made or lost today, from its holdings' 24h moves.
 * `change` gives an asset's 24h % (live when we have it); sample calls use the sample
 * table, as they do for prices. Doubts move the other way.
 */
export function todayChange(take: Take, change: (assetId: string) => number | undefined, /** Money put in during the last day (a double down): bought at today's price, it adds nothing to Today. */ newMoney = 0): number {
  // A position sold in the last day still had today's move up to the sale.
  if (take.status !== 'live' && !soldToday(take)) return 0;
  // A call made in the last day didn't hold anything yesterday: its whole move is "since called".
  if (Date.now() - Date.parse(take.entry?.at ?? take.createdAt) < 86_400_000) return 0;
  let f = 0;
  for (const h of take.portfolio.holdings) {
    const c = h.assetId === 'usd' ? 0 : (SAMPLE_ENTRIES.has(take.id) ? assetById(h.assetId)?.change24h : change(h.assetId)) ?? 0;
    f += (h.weight / 100) * (c / 100);
  }
  const held = take.valueUsd - newMoney;
  const before = held / (1 + (take.side === 'short' ? -f : f));
  return held - before;
}

/** Sold within the last day: its move today still counts in Today, so a sale never changes it. */
export const soldToday = (take: Take, now = Date.now()) => Boolean(take.sold) && now - Date.parse(take.resolvesAt) < DAY;

/**
 * A trade in money, one line per leg: "Sold $19.21 of Cameco at $78.20 · Bought $19.21 of
 * Vistra at $164.00". Sizes are the weight moved on the call's value; prices are read on
 * the call's own path from entry to now at the trade's time.
 */
export function tradeLegs(take: Take, changes: { id: string; from: number; to: number }[], at: number, now = Date.now()): string {
  const p1 = pricesFor(take, null);
  const start = Date.parse(take.entry?.at ?? take.createdAt);
  const f = Math.min(1, Math.max(0, (at - start) / Math.max(1, now - start)));
  const priceAt = (id: string) => {
    const p0 = take.entry?.prices[id] ?? p1[id];
    return p0 && p1[id] ? p0 + (p1[id] - p0) * f : null;
  };
  const leg = (c: { id: string; from: number; to: number }) => {
    const p = priceAt(c.id);
    return `${c.to < c.from ? 'Sold' : 'Bought'} ${usd((Math.abs(c.to - c.from) / 100) * take.valueUsd, { cents: true })} of ${holdingName(c.id)}${p ? ` at ${priceText(p)}` : ''}`;
  };
  // Sells first, then buys, as the trade happens.
  return [...changes.filter((c) => c.to < c.from), ...changes.filter((c) => c.to > c.from)].map(leg).join(' · ');
}

/** The call a backed or doubted call came from, when we have it. */
export function sourceOf(take: Take, all: Take[]): Take | undefined {
  return take.copiedFromId ? all.find((t) => t.id === take.copiedFromId) : undefined;
}

/** Who made the call behind this one: the source's maker for backs and doubts. */
export function makerOf(take: Take, all: Take[]): string {
  return sourceOf(take, all)?.authorHandle ?? take.authorHandle;
}

/** Days until a live call settles (0 = today). The same count as "N days left" and "Day N of M". */
export const settlesIn = (take: Take, now = Date.now()) => daysLeft(take.resolvesAt, now);

export interface MyRecord {
  called: number;
  missed: number;
  /** Each settled call's result, newest first (square N is call N). */
  results: boolean[];
  /** Average lead over the S&P on settled calls, in points; null without any. */
  avgVs: number | null;
}

/** Your record: your own settled calls (not backs, doubts or sold ones), by the "Called it" rule. Profile and Portfolio. */
export function myRecord(takes: Take[]): MyRecord {
  // Sold calls stay on the list, but the record counts only calls that ran to the end.
  const settled = takes.filter((t) => !t.copiedFromId && t.status !== 'live' && !t.sold).sort((a, b) => b.resolvesAt.localeCompare(a.resolvesAt));
  const results = settled.map((t) => Boolean(verdictOf(t)));
  const leads = settled.map((t) => vsMarket(t)?.pts).filter((x): x is number => typeof x === 'number');
  const called = results.filter(Boolean).length;
  return { called, missed: results.length - called, results, avgVs: leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null };
}
