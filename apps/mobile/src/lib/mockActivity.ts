import { topicOf } from './topics';
import { holdingName } from './assetInfo';
import { explainMove, moveSize, type Holding, type Take, type TakeEvent } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';

/**
 * Stand-in for the take_events feed until the API exists (step 5).
 * Builds a believable timeline from the user's real (mock) takes, in order
 * right after each take was made.
 */
const nameOf = holdingName;

/** A plausible story against each kind of call; calls on other topics get no sample news. */
const AGAINST: Record<string, string> = {
  ai: 'chip export limits hit the sector',
  energy: 'a reactor delay pushes back new nuclear power',
  rates: 'inflation came in hotter than expected',
  gold: 'a strong dollar pulls gold lower',
  health: 'a pricing deal cuts weight-loss drug margins',
  evs: 'robotaxi permits are delayed again',
  crypto: 'new rules slow crypto fund inflows',
};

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
    const days = age / (24 * 60);
    const against = AGAINST[topicOf(t)?.key ?? ''];
    if (t.autopilot.alertOnChallenge && against && age > 20 * 60) {
      events.push({ id: `${t.id}-ch`, takeId: t.id, at: recent(t.createdAt, 3 + (t.id.length % 9)), type: 'take.challenged', headline: against, source: 'Market news' });
    }
    if (t.autopilot.enabled && t.side !== 'short' && age > 26 * 60) {
      pastTrades(t.portfolio.holdings, Math.min(4, 1 + Math.floor(days / 16))).forEach((w, j) => {
        const at = new Date(Math.max(new Date(t.createdAt).getTime() + 26 * 3_600_000, now - (5 + j * 16) * 86_400_000)).toISOString();
        events.push({ id: `${t.id}-rx${j}`, takeId: t.id, at, type: 'rebalance.executed', proposalId: `${t.id}-p${j + 2}`, from: w.from, to: w.to, slippageBps: 14 + j * 3, why: explainMove(w.from, w.to, nameOf) });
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
function pastTrades(current: Holding[], count: number): { from: Holding[]; to: Holding[] }[] {
  const legs = current.filter((h) => h.assetId !== 'usd' && !h.assetId.startsWith('pm-'));
  const out: { from: Holding[]; to: Holding[] }[] = [];
  if (legs.length < 2) return out;
  let to = current;
  for (let j = 0; j < count; j++) {
    const into = legs[j % legs.length].assetId;
    const outOf = legs[(j + 1) % legs.length].assetId;
    const pts = 3 + (j % 3);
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
