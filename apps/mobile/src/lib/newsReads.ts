import { useMemo } from 'react';
import { holdingName } from './assetInfo';
import { assetById, type AgentState, type Take } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';
import { sampleNewsFor } from './assetInfo';
import { gainPct } from './format';
import { sourceOf, vsMarket } from './perf';
import { AVG_BACKING_USD } from './rewards';
import { useAlerts } from './alerts';
import type { AgentStatus } from './sync';
import { useStore } from '@/state/store';

/**
 * The agent's daily news read on a call (apps/api/src/ai/newsCheck.ts, stored as
 * AgentState.news). Real reads come from /my/agent once the API returns them (see the
 * status page). Demo builds show deterministic sample reads, always labelled as samples.
 */
export type NewsStatus = 'on_track' | 'watching' | 'at_risk';
export interface NewsSignal {
  good: boolean;
  text: string;
  /** Real reads: the page the finding came from (http(s) only; checked before it's opened). */
  url?: string | null;
  /** Sample reads only: what the headline is about, where it's from, and when. */
  assetId?: string;
  source?: string;
  at?: string;
}
export type NewsRead = Omit<NonNullable<AgentState['news']>, 'signals'> & { signals: NewsSignal[] };

/** On track: ahead of the S&P. Behind: up to 10 pts behind it. Off track: more than 10 pts behind. */
export const STATUS_LABEL: Record<NewsStatus, string> = { on_track: 'On track', watching: 'Behind', at_risk: 'Off track' };

/**
 * How a read looks to you. For a doubt it's the other way round: the maker's call being
 * on track is bad news for you, so the words and the dot flip.
 */
export function readView(status: NewsStatus, against?: boolean): { label: string; dot: NewsStatus } {
  if (!against || status === 'watching') return { label: STATUS_LABEL[status], dot: status };
  return status === 'on_track' ? { label: 'Going against you', dot: 'at_risk' } : { label: 'Going your way', dot: 'on_track' };
}

/** Calls younger than this have no read yet: the agent reads the news once a day. */
const FIRST_READ_MS = 20 * 3_600_000;
const HOUR = 3_600_000;

function seedOf(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

const nameOf = holdingName;

/** A believable read for a sample call, built from the sample headlines of what it holds. Demo only. */
export function sampleRead(take: Take, now = Date.now()): NewsRead | null {
  if (!DEMO_CONTENT || take.status !== 'live') return null;
  const age = now - Date.parse(take.createdAt);
  if (age < FIRST_READ_MS) return null;
  const seed = seedOf(take.id);
  const held = [...take.portfolio.holdings].filter((h) => h.assetId !== 'usd').sort((a, b) => b.weight - a.weight);
  const signals: NewsSignal[] = [];
  for (const h of held) {
    const item = sampleNewsFor(h.assetId)[0];
    if (!item || signals.length >= 3) continue;
    signals.push({ good: !item.bad, text: item.title, assetId: h.assetId, source: item.source, at: new Date(now - item.hoursAgo * HOUR).toISOString() });
  }
  // Add a plain price fact so every read has at least two signals.
  for (const h of held) {
    if (signals.length >= 2) break;
    const a = assetById(h.assetId);
    if (!a || signals.some((s) => s.assetId === a.id)) continue;
    const up = a.change24h >= 0;
    signals.push({ good: up, text: `${a.name} ${up ? 'rose' : 'fell'} ${Math.abs(a.change24h).toFixed(1)}% in the last day`, assetId: a.id });
  }
  const goods = signals.filter((s) => s.good).length;
  const bads = signals.length - goods;
  const g = gainPct(take.investedUsd, take.valueUsd);
  // The word follows the rule on STATUS_LABEL; without an S&P figure, the news and the return decide.
  const v = vsMarket(take);
  const status: NewsStatus = v ? (v.ahead ? 'on_track' : v.pts > -10 ? 'watching' : 'at_risk') : bads > goods && g < 0 ? 'at_risk' : bads >= goods || g < 0 ? 'watching' : 'on_track';
  const good = signals.find((s) => s.good);
  const bad = signals.find((s) => !s.good);
  const summary =
    status === 'on_track'
      ? good && goods >= bads ? `News mostly backs this call, led by ${nameOf(good.assetId ?? held[0].assetId)}.` : `Ahead of the S&P${v ? ` by ${v.pts.toFixed(1)} pts` : ''}, though the news is mixed.`
      : status === 'watching'
        ? good && bad
          ? `Mixed so far: ${nameOf(good.assetId!)} helps, ${nameOf(bad.assetId!)} cuts against it.`
          : v
            ? `${Math.abs(v.pts).toFixed(1)} pts behind the S&P, and the news is quiet.`
            : `Down ${Math.abs(g).toFixed(1)}%, and the news is quiet.`
        : bad ? `${v ? 'More than 10 pts behind the S&P, and r' : 'R'}ecent news cuts against it, mostly around ${nameOf(bad.assetId ?? held[0].assetId)}.` : `${v ? `${Math.abs(v.pts).toFixed(1)} pts` : 'Well'} behind the S&P.`;
  const hours = Math.min(1 + (seed % 17), Math.max(1, Math.floor(age / HOUR) - 1));
  return { at: new Date(now - hours * HOUR).toISOString(), status, summary, signals };
}

export interface ReadResult {
  read: NewsRead;
  sample: boolean;
}

/**
 * The read for a call. Backed and doubted calls share the read of the call they came
 * from (same holdings). Real reads first; samples only in demo builds.
 */
export function readFor(take: Take, real: Record<string, AgentStatus> | null, all: Take[], now = Date.now()): ReadResult | null {
  const base = sourceOf(take, all) ?? take;
  const r = (real?.[take.id]?.news ?? (base !== take ? real?.[base.id]?.news : null)) as NewsRead | null | undefined;
  if (r) return { read: r, sample: false };
  const s = sampleRead(base.status === 'live' ? base : take, now);
  return s ? { read: s, sample: true } : null;
}

/** Every call the app knows about, once each. */
export function allTakes(s: { takes: Take[]; trending: Take[]; resolved: Take[]; remote: Record<string, Take> }): Take[] {
  const seen = new Set<string>();
  return [...s.takes, ...s.trending, ...s.resolved, ...Object.values(s.remote)].filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

export function useNewsRead(take: Take | undefined): ReadResult | null {
  const alerts = useAlerts();
  const store = useStore();
  const all = useMemo(() => allTakes(store), [store.takes, store.trending, store.resolved, store.remote]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (take ? readFor(take, alerts.real ? alerts.status : null, all) : null), [take, alerts.real, alerts.status, all]);
}

export interface CallRead extends ReadResult {
  take: Take;
}

/** Reads for every live call we know, newest first. Your own backs/doubts are included. */
export function useAllReads(): CallRead[] {
  const alerts = useAlerts();
  const store = useStore();
  return useMemo(() => {
    const all = allTakes(store);
    return all
      .filter((t) => t.status === 'live')
      .map((take) => {
        const r = readFor(take, alerts.real ? alerts.status : null, all);
        return r ? { take, ...r } : null;
      })
      .filter((x): x is CallRead => x !== null)
      .sort((a, b) => b.read.at.localeCompare(a.read.at));
  }, [store.takes, store.trending, store.resolved, store.remote, alerts.real, alerts.status]); // eslint-disable-line react-hooks/exhaustive-deps
}

export interface Story {
  key: string;
  headline: string;
  good: boolean;
  source?: string;
  at?: string;
  assetId?: string;
  /** One line on why it matters. */
  why: string;
  takeIds: string[];
  money: number;
  sample: boolean;
}

/**
 * Major stories: signals grouped by headline (or same asset, same day), ranked by how
 * many live calls they touch × the money in them. Needs at least two calls to count.
 */
export function featuredNews(reads: CallRead[], max = 3): Story[] {
  const map = new Map<string, Story>();
  for (const { take, read, sample } of reads) {
    for (const s of read.signals) {
      // Price facts ("rose 2% in the last day") aren't stories.
      if (!s.source && sample) continue;
      const key = s.assetId && s.at ? `${s.assetId}|${s.at.slice(0, 10)}` : s.text.trim().toLowerCase();
      const name = s.assetId ? nameOf(s.assetId) : null;
      const st = map.get(key) ?? {
        key,
        headline: s.text,
        good: s.good,
        source: s.source,
        at: s.at ?? read.at,
        assetId: s.assetId,
        why: name ? (s.good ? `Good news for calls that hold ${name}.` : `It cuts against calls that hold ${name}.`) : s.good ? 'It supports the calls it touches.' : 'It cuts against the calls it touches.',
        takeIds: [],
        money: 0,
        sample,
      };
      if (!st.takeIds.includes(take.id)) {
        st.takeIds.push(take.id);
        st.money += take.valueUsd + take.copies * AVG_BACKING_USD;
      }
      map.set(key, st);
    }
  }
  return [...map.values()]
    .filter((s) => s.takeIds.length >= 2)
    .sort((a, b) => b.takeIds.length * b.money - a.takeIds.length * a.money)
    .slice(0, max);
}
