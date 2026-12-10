import type { Take } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';

/**
 * Creator rewards. The person who makes a take earns a small yearly share of
 * the money other people put behind it. Mock numbers until payouts exist.
 *
 * Product knob: change this one value to change the split everywhere.
 */
export const MAKER_SHARE_PCT = 0.25; // % a year of backers' money

/** Average amount one backer puts in. Mock until we track real amounts. */
export const AVG_BACKING_USD = 120;

export interface MakerRecord {
  name: string;
  followers: number;
  called: number;
  missed: number;
  /** Paid out on takes that already resolved. */
  pastEarnedUsd: number;
}

// Track records for the sample makers, demo builds only. Real ones come from resolved takes.
const SAMPLE_RECORDS: Record<string, MakerRecord> = {
  mayar_: { name: 'Maya R.', followers: 2391, called: 7, missed: 2, pastEarnedUsd: 412.18 },
  devonk: { name: 'Devon K.', followers: 618, called: 4, missed: 3, pastEarnedUsd: 96.4 },
  '0xpriya': { name: 'Priya S.', followers: 1487, called: 5, missed: 1, pastEarnedUsd: 233.75 },
  samo: { name: 'Sam O.', followers: 4812, called: 9, missed: 4, pastEarnedUsd: 1088.52 },
  'leo.m': { name: 'Leo M.', followers: 342, called: 3, missed: 1, pastEarnedUsd: 61.2 },
  anapark: { name: 'Ana P.', followers: 127, called: 1, missed: 2, pastEarnedUsd: 8.9 },
  'kofi.a': { name: 'Kofi A.', followers: 1906, called: 6, missed: 2, pastEarnedUsd: 318.4 },
  'rina.w': { name: 'Rina W.', followers: 512, called: 2, missed: 2, pastEarnedUsd: 44.1 },
  noor: { name: 'Noor H.', followers: 803, called: 4, missed: 1, pastEarnedUsd: 152.0 },
  'kai.t': { name: 'Kai T.', followers: 64, called: 0, missed: 0, pastEarnedUsd: 0 },
  'jess.l': { name: 'Jess L.', followers: 211, called: 1, missed: 0, pastEarnedUsd: 12.3 },
};
/** Everyone with a sample record, for people lists and suggestions. */
export const SAMPLE_PEOPLE = DEMO_CONTENT ? Object.keys(SAMPLE_RECORDS) : [];
const RECORDS: Record<string, MakerRecord> = DEMO_CONTENT ? SAMPLE_RECORDS : {};

export function makerRecord(handle: string): MakerRecord {
  return RECORDS[handle] ?? { name: handle, followers: 0, called: 0, missed: 0, pastEarnedUsd: 0 };
}

/** "Called 7 of 9", or "No calls settled yet". */
export function recordLabel(r: MakerRecord): string {
  const total = r.called + r.missed;
  return total === 0 ? 'No calls settled yet' : `Called ${r.called} of ${total}`;
}

/** What a take has earned its maker so far from backers. */
export function takeEarnings(take: Take, now = Date.now()): number {
  return earningsBetween(take, 0, now, Infinity);
}

/** What a take earned its maker from backers between two times, while it was live (until `end`). */
export function earningsBetween(take: Take, from: number, to: number, end = take.status === 'live' ? Infinity : Date.parse(take.resolvesAt)): number {
  const years = Math.max(0, Math.min(to, end) - Math.max(from, Date.parse(take.createdAt))) / (365 * 86400000);
  return take.copies * AVG_BACKING_USD * (MAKER_SHARE_PCT / 100) * years;
}

/** Everything a maker has earned: settled takes plus the live ones given. */
export function makerEarnings(handle: string, liveTakes: Take[]): number {
  const live = liveTakes.filter((t) => t.authorHandle === handle).reduce((s, t) => s + takeEarnings(t), 0);
  return makerRecord(handle).pastEarnedUsd + live;
}

export type MakerSort = 'earned' | 'hitRate' | 'rising';

export interface MakerRow extends MakerRecord {
  handle: string;
  earnedUsd: number;
  hitRate: number;
}

/** Every known maker, ranked. Rising = best hit rate among newer makers (6 calls or fewer). */
export function rankMakers(sort: MakerSort, liveTakes: Take[]): MakerRow[] {
  const rows = Object.keys(RECORDS).map((handle) => {
    const r = RECORDS[handle];
    const total = r.called + r.missed;
    return { handle, ...r, earnedUsd: makerEarnings(handle, liveTakes), hitRate: total ? r.called / total : 0 };
  });
  if (sort === 'earned') return rows.sort((a, b) => b.earnedUsd - a.earnedUsd);
  if (sort === 'hitRate') return rows.sort((a, b) => b.hitRate - a.hitRate || b.called - a.called);
  return rows.filter((r) => r.called + r.missed <= 6).sort((a, b) => b.hitRate - a.hitRate);
}
