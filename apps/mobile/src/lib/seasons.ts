import type { Take } from '@called-it/shared';
import { RESOLVED, TRENDING, walk } from './mockData';
import { makerRecord, rankMakers } from './rewards';
import { gainPct } from './format';

/**
 * Seasons: one calendar month each. Rankings reset on the 1st.
 * Per-season numbers are mock until resolved takes are tracked by month.
 */
export type SeasonKey = 'this' | 'last' | 'all';

export interface Season {
  key: SeasonKey;
  /** "December", or null for all time. */
  month: string | null;
  start: Date | null;
  end: Date | null;
  /** Whole days until the season closes (this season only). */
  daysLeft: number | null;
}

const DAY = 86400000;
const monthName = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });

export function season(key: SeasonKey, now = new Date()): Season {
  if (key === 'all') return { key, month: null, start: null, end: null, daysLeft: null };
  const offset = key === 'this' ? 0 : -1;
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
  const daysLeft = key === 'this' ? Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY)) : null;
  return { key, month: monthName(start), start, end, daysLeft };
}

export interface SeasonStat {
  handle: string;
  name: string;
  /** Percent, e.g. 8.4. */
  returnPct: number;
  calls: number;
  /** 0..1, or null when nothing settled in the season. */
  hitRate: number | null;
  backersGained: number;
  /** Value of 100 through the season, for the sparkline. */
  series: number[];
}

// Monthly form for the sample callers. Big all-time earners stay near the top
// without being untouchable; Devon's bold rate call swings month to month.
const MONTHLY: Record<string, { this: [number, number, number, number]; last: [number, number, number, number] }> = {
  //                 return  calls  called/settled→hit  backers
  samo: { this: [7.8, 2, 1, 214], last: [5.1, 3, 0.67, 388] },
  mayar_: { this: [6.4, 2, 1, 171], last: [3.9, 2, 0.5, 246] },
  '0xpriya': { this: [3.2, 1, -1, 58], last: [4.7, 2, 1, 133] },
  'leo.m': { this: [4.5, 1, 1, 37], last: [2.2, 1, -1, 61] },
  devonk: { this: [-1.9, 2, 0.5, 44], last: [8.3, 2, 1, 152] },
  anapark: { this: [0.8, 1, -1, 9], last: [-5.6, 1, 0, 14] },
};

function hashSeed(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 233280;
  return h;
}

/** A seeded walk from 100 that lands exactly on `returnPct`. */
export function seasonSeries(seed: number, n: number, returnPct: number): number[] {
  const raw = walk(seed, Math.max(2, n), 100, returnPct / 100, 0.012);
  const factor = (100 * (1 + returnPct / 100)) / raw[raw.length - 1];
  return raw.map((v, i) => v * Math.pow(factor, i / (raw.length - 1)));
}

function daysElapsed(sz: Season, now: Date): number {
  if (!sz.start || !sz.end) return 60;
  return Math.round((Math.min(now.getTime(), sz.end.getTime()) - sz.start.getTime()) / DAY) + 1;
}

const SAMPLE_TAKES: Take[] = [...TRENDING, ...RESOLVED];

/** Every sample caller's numbers for a season, best return first. */
export function seasonBoard(key: SeasonKey, liveTakes: Take[] = TRENDING, now = new Date()): SeasonStat[] {
  const sz = season(key, now);
  const n = daysElapsed(sz, now);
  const takes = [...liveTakes, ...RESOLVED.filter((r) => !liveTakes.some((t) => t.id === r.id))];
  const rows = rankMakers('earned', liveTakes).map(({ handle }) => {
    const rec = makerRecord(handle);
    if (key === 'all') {
      // All time: straight from their takes and settled record.
      const own = takes.filter((t) => t.authorHandle === handle);
      const invested = own.reduce((s, t) => s + t.investedUsd, 0);
      const value = own.reduce((s, t) => s + t.valueUsd, 0);
      const returnPct = gainPct(invested, value);
      const settled = rec.called + rec.missed;
      const lead = own[0] ?? SAMPLE_TAKES.find((t) => t.authorHandle === handle);
      const hist = lead?.history ?? [];
      return {
        handle,
        name: rec.name,
        returnPct,
        calls: settled + own.filter((t) => t.status === 'live').length,
        hitRate: settled ? rec.called / settled : null,
        backersGained: own.reduce((s, t) => s + t.copies, 0),
        series: hist.length > 1 ? hist : seasonSeries(hashSeed(handle), n, returnPct),
      };
    }
    const m = MONTHLY[handle]?.[key] ?? [0, 0, -1, 0];
    const [returnPct, calls, hit, backersGained] = m;
    const seed = hashSeed(`${handle}:${sz.month}`);
    return { handle, name: rec.name, returnPct, calls, hitRate: hit < 0 ? null : hit, backersGained, series: seasonSeries(seed, n, returnPct) };
  });
  // Nobody is ranked on nothing: makers with no calls in the season sit out (their line would be invented).
  return rows.filter((r) => r.calls > 0).sort((a, b) => b.returnPct - a.returnPct);
}

/** Value of a take on a given day, read off its daily history (last point is now). */
function valueAt(t: Take, at: number, now: number): number {
  const h = t.history.length ? t.history : [t.investedUsd, t.valueUsd];
  const created = new Date(t.createdAt).getTime();
  if (at <= created) return t.investedUsd;
  const back = Math.round((now - at) / DAY);
  if (back <= 0) return t.valueUsd;
  const i = h.length - 1 - back;
  return i <= 0 ? h[0] : h[i];
}

export interface MyStanding {
  rank: number;
  returnPct: number;
  calls: number;
  series: number[];
}

/**
 * Where your own calls (not ones you backed) would rank this season.
 * Null when you have no calls live during it.
 */
export function myStanding(key: SeasonKey, takes: Take[], board: SeasonStat[], now = new Date()): MyStanding | null {
  const mine = takes.filter((t) => !t.copiedFromId);
  const sz = season(key, now);
  const t0 = sz.start?.getTime() ?? -Infinity;
  const t1 = Math.min(sz.end?.getTime() ?? Infinity, now.getTime());
  const active = mine.filter((t) => new Date(t.createdAt).getTime() < t1 && (t.status === 'live' || new Date(t.resolvesAt).getTime() >= t0));
  if (!active.length) return null;

  const first = Math.max(t0, Math.min(...active.map((t) => new Date(t.createdAt).getTime())));
  const steps = Math.max(2, Math.min(60, Math.round((t1 - first) / DAY) + 1));
  const at = (k: number) => first + ((t1 - first) * k) / (steps - 1);
  const startVals = active.map((t) => valueAt(t, Math.max(first, new Date(t.createdAt).getTime()), now.getTime()));
  const base = startVals.reduce((s, v) => s + v, 0);
  const series: number[] = [];
  for (let k = 0; k < steps; k++) {
    const v = active.reduce((s, t, i) => s + (at(k) < new Date(t.createdAt).getTime() ? startVals[i] : valueAt(t, at(k), now.getTime())), 0);
    series.push((v / base) * 100);
  }
  const returnPct = series[series.length - 1] - 100;
  const rank = board.filter((r) => r.returnPct > returnPct).length + 1;
  return { rank, returnPct, calls: active.length, series };
}
