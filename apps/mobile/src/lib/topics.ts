import { assetById, type Take } from '@called-it/shared';
import type { IconName } from '@/components/Icon';
import { DEMO_CONTENT } from './demo';

export interface Topic {
  key: string;
  label: string;
  icon: IconName;
  /** Matched against take text and the tags of its holdings. */
  words: string[];
  /** Starter text when someone taps this topic to make their own take. */
  starter: string;
  tint: string;
}

export const TOPICS: Topic[] = [
  { key: 'ai', label: 'AI', icon: 'chip', words: ['ai', 'chips', 'data center', 'gpu', 'tech'], starter: 'AI keeps eating the world', tint: '#E2F2EF' },
  { key: 'energy', label: 'Energy', icon: 'zap', words: ['nuclear', 'power', 'energy', 'uranium', 'oil', 'electricity'], starter: 'Nuclear is back', tint: '#FFF1D6' },
  { key: 'rates', label: 'Rates', icon: 'percent', words: ['fed', 'rate', 'rates', 'inflation', 'recession'], starter: 'Rate cuts are coming', tint: '#E6F1EA' },
  { key: 'gold', label: 'Gold', icon: 'bar', words: ['gold', 'silver', 'dollar', 'safe haven'], starter: 'Gold beats the dollar', tint: '#F7EDD9' },
  { key: 'health', label: 'Health', icon: 'pill', words: ['weight', 'glp', 'ozempic', 'health', 'pharma', 'drugs'], starter: 'Weight-loss drugs go mainstream', tint: '#FBE3DE' },
  { key: 'evs', label: 'EVs', icon: 'car', words: ['ev', 'evs', 'electric', 'tesla', 'cars', 'self-driving'], starter: 'EVs cross the tipping point', tint: '#E3F2F7' },
  { key: 'crypto', label: 'Crypto', icon: 'coin', words: ['bitcoin', 'ethereum', 'solana', 'crypto'], starter: 'Bitcoin hits new highs', tint: '#F1E6FA' },
];

export const FOR_YOU = 'for-you';

/** Whole word (or its plural), so 'ev' doesn't match 'every'. */
const hasWord = (text: string, w: string) => text.includes(` ${w} `) || text.includes(` ${w}s `);

export function takeMatches(take: Take, topicKey: string): boolean {
  if (topicKey === FOR_YOU) return true;
  const topic = TOPICS.find((t) => t.key === topicKey);
  if (!topic) return true;
  const text = ` ${take.text.toLowerCase().replace(/[^a-z0-9-]+/g, ' ')} `;
  if (topic.words.some((w) => hasWord(text, w))) return true;
  const tags = take.portfolio.holdings.slice(0, 2).flatMap((h) => assetById(h.assetId)?.tags ?? []);
  return topic.words.some((w) => tags.includes(w));
}

/** Best single topic for a take: its own words first, holdings' tags only as a fallback. */
/** The topics on your profile: the ones you picked, else the ones your own calls are on (up to 4). */
export function myTopics(user: { topics?: string[] }, takes: Take[]): Topic[] {
  if (user.topics) return user.topics.map((k) => TOPICS.find((t) => t.key === k)).filter((t): t is Topic => Boolean(t));
  const own = takes.filter((t) => !t.copiedFromId);
  return [...new Set(own.map(topicOf).filter((t): t is Topic => Boolean(t)))].slice(0, 4);
}

export function topicOf(take: Take): Topic | undefined {
  // The title names what the call is about ("Nuclear Renaissance"); the words can mention more than one thing.
  const words = (x?: string) => ` ${(x ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ')} `;
  const title = words(take.portfolio.title);
  const text = words(take.text);
  return TOPICS.find((t) => t.words.some((w) => hasWord(title, w))) ?? TOPICS.find((t) => t.words.some((w) => hasWord(text, w))) ?? TOPICS.find((t) => takeMatches(take, t.key));
}

/** Mock share of people who agree, steady per take; null outside demo builds, since no one has voted. */
export function believePct(take: Take): number | null {
  if (!DEMO_CONTENT) return null;
  const seed = [...take.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return Math.max(18, Math.min(88, 52 + ((seed * 7) % 30) - 10));
}

export function daysLeft(iso: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86400000));
}

/** "3 days left", "5 weeks left", or "Ends Oct 2028" for anything far off. */
export function timeLeft(iso: string): string {
  const d = daysLeft(iso);
  if (d <= 1) return d === 1 ? '1 day left' : 'Ends today';
  if (d <= 14) return `${d} days left`;
  if (d <= 60) return `${Math.round(d / 7)} weeks left`;
  return `Ends ${new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
}

/** "Day 62 of 365": how far a call is through its time frame. */
export function callProgress(t: Take, now = Date.now()) {
  const DAY = 86400000;
  const start = new Date(t.createdAt).getTime();
  const total = Math.max(1, Math.round((new Date(t.resolvesAt).getTime() - start) / DAY));
  // Counted back from the days left, so "Day N of M", "Settles in N days" and "N days left" always agree.
  const day = Math.min(total, Math.max(1, total - daysLeft(t.resolvesAt, now)));
  return { day, total, label: `Day ${day} of ${total}` };
}

const STOP = new Set(['this', 'that', 'will', 'with', 'from', 'they', 'their', 'than', 'more', 'next', 'year', 'over', 'into', 'keeps', 'gets', 'becomes', 'every', 'part', 'before', 'after']);
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));

/**
 * A live call that looks like the one being written: same topic and at least one shared
 * word, or two shared words. Best-backed first. Null when nothing is close.
 */
export function similarCall(text: string, pool: Take[]): Take | null {
  if (text.trim().length < 20) return null;
  const mine = words(text);
  const probe = { text, portfolio: { holdings: [] } } as unknown as Take;
  const topic = topicOf(probe)?.key;
  let best: { t: Take; score: number } | null = null;
  for (const t of pool) {
    if (t.status !== 'live') continue;
    const shared = [...words(t.text)].filter((w) => mine.has(w) || mine.has(w.replace(/s$/, '')) || mine.has(`${w}s`)).length;
    const same = topic && topicOf(t)?.key === topic;
    const score = shared * 2 + (same ? 1 : 0);
    if ((same && shared >= 1) || shared >= 2) if (!best || score > best.score || (score === best.score && t.copies > best.t.copies)) best = { t, score };
  }
  return best?.t ?? null;
}
