import { holdingName } from './assetInfo';
import { explainMove, moveSize, type Holding, type Take, type TakeEvent } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';

/**
 * Stand-in for the take_events feed until the API exists (step 5).
 * Builds a believable timeline from the user's real (mock) takes, in order
 * right after each take was made.
 */
const nameOf = holdingName;

/** Sample stories against a holding. A call only gets one about something it holds. */
const AGAINST: { assets: string[]; headline: string }[] = [
  { assets: ['nvda', 'tsm'], headline: 'chip export limits hit the sector' },
  { assets: ['ccj', 'vst'], headline: 'a reactor delay pushes back new nuclear power' },
  { assets: ['gold', 'silver'], headline: 'a strong dollar pulls gold lower' },
  { assets: ['lly', 'nvo'], headline: 'a pricing deal cuts weight-loss drug margins' },
  { assets: ['tsla'], headline: 'robotaxi permits are delayed again' },
  { assets: ['btc', 'eth', 'sol', 'coin'], headline: 'new rules slow crypto fund inflows' },
  { assets: ['copper'], headline: 'copper orders from China cool' },
  { assets: ['oil'], headline: 'oil supply rises as demand comes in soft' },
];

/** The story about the call's lead holding, else its biggest one that has a story, or none. */
const storyFor = (t: Take) =>
  [t.portfolio.holdings[0], ...[...t.portfolio.holdings].sort((a, b) => b.weight - a.weight)].map((h) => AGAINST.find((x) => x.assets.includes(h.assetId))).find(Boolean)?.headline;

/** A small seeded number generator per call, so the sample timeline is the same on every load. */
function seeded(key: string) {
  let x = 0;
  for (const ch of key) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

export function mockActivity(takes: Take[]): TakeEvent[] {
  const events: TakeEvent[] = [];
  const now = Date.now();
  const ageMin = (iso: string) => (now - new Date(iso).getTime()) / 60000;
  // The agent's sample doings land in the last week (N days ago), never before the call existed.
  const recent = (created: string, days: number) => new Date(Math.max(new Date(created).getTime() + 60 * 60000, now - days * 86_400_000)).toISOString();

  // The agent's one sample request goes to your newest live call it manages, once it's past the first day's
  // cooldown (never a doubt: those don't rebalance).
  const asked = takes.filter((t) => t.status === 'live' && t.side !== 'short' && t.autopilot.enabled && ageMin(t.createdAt) > 26 * 60).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  takes.forEach((t) => {
    events.push({ id: `${t.id}-c`, takeId: t.id, at: t.createdAt, type: 'take.created', text: t.text, copiedFromId: t.copiedFromId });
    events.push({ id: `${t.id}-i`, takeId: t.id, at: new Date(new Date(t.createdAt).getTime() + 1000).toISOString(), type: 'take.invested', amountUsd: t.investedUsd, holdings: t.portfolio.holdings });

    // The rest is invented (news, agent moves): demo builds only.
    if (!DEMO_CONTENT || t.status !== 'live') return;
    const age = ageMin(t.createdAt);

    // Only things that could have happened by now: news after ~a day, changes after the cooldown.
    // Older calls have a few weeks of it: a trade every couple of weeks, news now and then.
    const rand = seeded(t.id);
    // News against it: only a story about something it holds (a doubt is on the other side of it).
    const against = t.side === 'short' ? undefined : storyFor(t);
    if (t.autopilot.alertOnChallenge && against && age > 20 * 60) {
      events.push({ id: `${t.id}-ch`, takeId: t.id, at: recent(t.createdAt, 2 + Math.floor(rand() * 12)), type: 'take.challenged', headline: against, source: 'Market news' });
    }
    // Trades: not every call trades; those that do, at most once a week over the last six weeks,
    // on their own days and in their own sizes (2–6 points).
    const trades = rand() < 0.2 ? 0 : 1 + Math.floor(rand() * 4);
    if (t.autopilot.enabled && t.side !== 'short' && age > 26 * 60 && trades > 0) {
      const earliest = new Date(t.createdAt).getTime() + 26 * 3_600_000;
      let ago = 1 + rand() * 9;
      const times: number[] = [];
      for (let j = 0; j < trades && ago < 42; j++) {
        const at = now - ago * 86_400_000;
        if (at < earliest) break;
        times.push(at);
        ago += 7 + rand() * 10;
      }
      pastTrades(t.portfolio.holdings, times.length, rand).forEach((w, j) => {
        events.push({ id: `${t.id}-rx${j}`, takeId: t.id, at: new Date(times[j]).toISOString(), type: 'rebalance.executed', proposalId: `${t.id}-p${j + 2}`, from: w.from, to: w.to, slippageBps: 9 + Math.floor(rand() * 12), why: explainMove(w.from, w.to, nameOf) });
      });
    }
    // Newest call: the agent's first suggestion, waiting for the user.
    if (t === asked) {
      const to = proposalFor(t);
      events.push({
        id: `${t.id}-ask`,
        takeId: t.id,
        // Asked a couple of hours ago (or just after the call was made), so it reads as current.
        at: new Date(Math.max(new Date(t.createdAt).getTime() + 60_000, now - 2 * 3_600_000)).toISOString(),
        type: 'rebalance.approval_requested',
        proposalId: `${t.id}-p1`,
        movePct: moveSize(t.portfolio.holdings, to),
        reasons: [],
        why: explainMove(t.portfolio.holdings, to, nameOf),
      });
    }
  });

  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * The agent's past trades on a call, newest first, chained so the last one ends at the
 * holdings the call has now. Each moves a few points between two holdings.
 */
function pastTrades(current: Holding[], count: number, rand: () => number): { from: Holding[]; to: Holding[] }[] {
  const legs = current.filter((h) => h.assetId !== 'usd' && !h.assetId.startsWith('pm-'));
  const out: { from: Holding[]; to: Holding[] }[] = [];
  if (legs.length < 2) return out;
  let to = current;
  for (let j = 0; j < count; j++) {
    const k = Math.floor(rand() * legs.length);
    const into = legs[k].assetId;
    const outOf = legs[(k + 1 + Math.floor(rand() * (legs.length - 1))) % legs.length].assetId;
    const pts = 2 + Math.floor(rand() * 5);
    const from = to.map((h) => (h.assetId === into ? { ...h, weight: h.weight - pts } : h.assetId === outOf ? { ...h, weight: h.weight + pts } : h));
    if (from.some((h) => h.weight < 2)) break;
    out.push({ from, to });
    to = from;
  }
  return out;
}

/** The proposed basket behind an approval request, for showing before → after. */
export function proposalFor(take: Take): Holding[] {
  return shift(take.portfolio.holdings, 14);
}

/**
 * Trim the biggest holding into the smallest non-prediction one (a typical "take some
 * profit, add to the laggard" move), staying under the 35% cap.
 */
function shift(holdings: Holding[], pts: number): Holding[] {
  const sorted = [...holdings].sort((a, b) => b.weight - a.weight).map((h) => ({ ...h }));
  const from = sorted[0];
  const to = [...sorted].reverse().find((h) => h !== from && !h.assetId.startsWith('pm-')) ?? sorted[sorted.length - 1];
  const n = Math.max(0, Math.min(pts, from.weight - 10, 35 - to.weight));
  from.weight -= n;
  to.weight += n;
  return sorted;
}

export function timeAgo(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}
