import { verdictOf } from './perf';
import type { Take } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';
import { makerRecord, SAMPLE_PEOPLE } from './rewards';

/** Following a maker. autoCopyUsd > 0 backs each new call with that much, up to monthlyCapUsd a month (null: no limit). */
export interface Follow {
  autoCopyUsd: number;
  monthlyCapUsd: number | null;
}
export const NO_AUTO_BACK: Follow = { autoCopyUsd: 0, monthlyCapUsd: null };

/**
 * The social side: who follows you, who to follow, and what people did.
 * Sample data until the API has follows; real builds get empty lists.
 */

export type SocialKind = 'followed' | 'backed' | 'new-call' | 'update' | 'settled';
export interface SocialEvent {
  id: string;
  kind: SocialKind;
  /** The person it's about, by handle. */
  who: string;
  text: string;
  takeId?: string;
  at: string;
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

const FOLLOWERS = ['noor', 'jess.l', 'kai.t', 'kofi.a', 'rina.w', 'leo.m', 'anapark', 'devonk'];
/** When each sample follower followed you, newest first, in hours ago. */
const FOLLOWED_HOURS = [6, 26, 9 * 24, 23 * 24, 41 * 24, 66 * 24, 90 * 24, 120 * 24];

/**
 * People who follow you. Sample followers only arrive once you've made a call (nobody
 * follows an empty profile), and more come as you make more.
 */
export function followersOf(handle: string | undefined, takes: Take[]): string[] {
  const own = takes.filter((t) => !t.copiedFromId).length;
  if (!DEMO_CONTENT || !handle || own === 0) return [];
  return FOLLOWERS.filter((h) => h !== handle).slice(0, Math.min(FOLLOWERS.length, 1 + own * 2));
}

/** People you might follow: the best records you don't follow yet. */
export function suggestedPeople(following: Record<string, unknown>, me?: string, n = 3): string[] {
  return SAMPLE_PEOPLE.filter((h) => !following[h] && h !== me)
    .sort((a, b) => makerRecord(b).followers - makerRecord(a).followers)
    .slice(0, n);
}

/** Calls from people you follow, newest first. */
export function followingFeed(trending: Take[], following: Record<string, unknown>): Take[] {
  return trending.filter((t) => following[t.authorHandle]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What people did around you: follows, backers, new calls and updates. */
export function socialEvents(opts: { me?: string; takes: Take[]; trending: Take[]; resolved: Take[]; following: Record<string, unknown>; watching: Record<string, unknown> }): SocialEvent[] {
  if (!DEMO_CONTENT) return [];
  const { me, takes, trending, resolved, following, watching } = opts;
  const out: SocialEvent[] = [];
  // Nobody followed you before your first call.
  const first = Math.min(...takes.map((t) => Date.parse(t.createdAt)));
  followersOf(me, takes).forEach((h, i) => out.push({ id: `f-${h}`, kind: 'followed', who: h, text: 'started following you', at: new Date(Math.max(first + (i + 1) * 3600000, Date.parse(hoursAgo(FOLLOWED_HOURS[i])))).toISOString() }));
  takes.filter((t) => t.status === 'live' && !t.copiedFromId).slice(0, 2).forEach((t, i) => {
    const who = ['kofi.a', 'noor'][i];
    out.push({ id: `b-${t.id}`, kind: 'backed', who, text: 'backed your call', takeId: t.id, at: hoursAgo(2 + i * 11) });
  });
  for (const t of trending) {
    if (following[t.authorHandle] && Date.now() - Date.parse(t.createdAt) < 14 * 86400000) {
      out.push({ id: `n-${t.id}`, kind: 'new-call', who: t.authorHandle, text: 'made a new call', takeId: t.id, at: t.createdAt });
    }
    if (following[t.authorHandle] || watching[t.id]) {
      for (const u of t.updates ?? []) out.push({ id: `u-${t.id}-${u.at}`, kind: 'update', who: t.authorHandle, text: `posted an update: “${u.text}”`, takeId: t.id, at: u.at });
    }
  }
  // Results from the last three months; older ones live on each maker's page.
  for (const t of resolved) {
    if (Date.now() - Date.parse(t.resolvesAt) > 90 * 86400000) continue;
    if (following[t.authorHandle] || watching[t.id]) out.push({ id: `s-${t.id}`, kind: 'settled', who: t.authorHandle, text: verdictOf(t) ? 'called it' : 'missed this one', takeId: t.id, at: t.resolvesAt });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
