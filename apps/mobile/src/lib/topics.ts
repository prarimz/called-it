import { assetById, type Take } from '@called-it/shared';
import type { IconName } from '@/components/Icon';
import { colors, isDark } from '@/lib/theme';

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

const TOPIC_LIST: Topic[] = [
  { key: 'ai', label: 'AI', icon: 'chip', words: ['ai', 'chips', 'data center', 'gpu', 'tech'], starter: 'AI keeps eating the world', tint: '#E2F2EF' },
  { key: 'energy', label: 'Energy', icon: 'zap', words: ['nuclear', 'power', 'energy', 'uranium', 'oil', 'electricity'], starter: 'Nuclear is back', tint: '#FFF1D6' },
  { key: 'rates', label: 'Rates', icon: 'percent', words: ['fed', 'rate', 'rates', 'inflation', 'recession'], starter: 'Rate cuts are coming', tint: '#E6F1EA' },
  { key: 'gold', label: 'Gold', icon: 'bar', words: ['gold', 'silver', 'dollar', 'safe haven'], starter: 'Gold beats the dollar', tint: '#F7EDD9' },
  { key: 'health', label: 'Health', icon: 'pill', words: ['weight', 'glp', 'ozempic', 'health', 'pharma', 'drugs'], starter: 'Weight-loss drugs go mainstream', tint: '#FBE3DE' },
  { key: 'evs', label: 'EVs', icon: 'car', words: ['ev', 'evs', 'electric', 'tesla', 'cars', 'self-driving'], starter: 'EVs cross the tipping point', tint: '#E3F2F7' },
  { key: 'crypto', label: 'Crypto', icon: 'coin', words: ['bitcoin', 'ethereum', 'solana', 'crypto'], starter: 'Bitcoin hits new highs', tint: '#F1E6FA' },
];

// Pastel tints are for light mode; dark mode uses the neutral fill so cards don't glow.
export const TOPICS: Topic[] = isDark ? TOPIC_LIST.map((t) => ({ ...t, tint: colors.fill })) : TOPIC_LIST;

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
export function topicOf(take: Take): Topic | undefined {
  const text = ` ${take.text.toLowerCase().replace(/[^a-z0-9-]+/g, ' ')} `;
  return TOPICS.find((t) => t.words.some((w) => hasWord(text, w))) ?? TOPICS.find((t) => takeMatches(take, t.key));
}

/** Mock share of people who agree, steady per take. Real numbers come with the API. */
export function believePct(take: Take): number {
  const seed = [...take.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return Math.max(18, Math.min(88, 52 + ((seed * 7) % 30) - 10));
}

export function daysLeft(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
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
  const day = Math.min(total, Math.max(1, Math.ceil((now - start) / DAY)));
  return { day, total, label: `Day ${day} of ${total}` };
}
