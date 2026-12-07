import { moveSize, type Holding, type Take, type TakeEvent } from '@called-it/shared';

/**
 * Stand-in for the take_events feed until the API exists (step 5).
 * Builds a believable timeline from the user's real (mock) takes, in order
 * right after each take was made.
 */
export function mockActivity(takes: Take[]): TakeEvent[] {
  const events: TakeEvent[] = [];
  const ago = (iso: string, mins: number) => new Date(new Date(iso).getTime() + mins * 60000).toISOString();

  takes.forEach((t, i) => {
    events.push({ id: `${t.id}-c`, takeId: t.id, at: t.createdAt, type: 'take.created', text: t.text, copiedFromId: t.copiedFromId });
    events.push({ id: `${t.id}-i`, takeId: t.id, at: ago(t.createdAt, 1), type: 'take.invested', amountUsd: t.investedUsd, holdings: t.portfolio.holdings });

    if (t.status !== 'live') return;

    // Newest take: Autopilot wants a big move and is waiting for the user.
    if (i === 0 && t.autopilot.enabled) {
      const to = shift(t.portfolio.holdings, 14);
      events.push({
        id: `${t.id}-ask`,
        takeId: t.id,
        at: ago(t.createdAt, 4),
        type: 'rebalance.approval_requested',
        proposalId: `${t.id}-p1`,
        movePct: moveSize(t.portfolio.holdings, to),
        reasons: [],
      });
    }
    if (t.autopilot.alertOnChallenge) {
      events.push({ id: `${t.id}-ch`, takeId: t.id, at: ago(t.createdAt, 3), type: 'take.challenged', headline: 'new numbers today point the other way', source: 'Market news' });
    }
    if (t.autopilot.enabled) {
      events.push({ id: `${t.id}-rx`, takeId: t.id, at: ago(t.createdAt, 2), type: 'rebalance.executed', proposalId: `${t.id}-p0`, to: shift(t.portfolio.holdings, 4), slippageBps: 18 });
    }
  });

  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/** The proposed basket behind an approval request, for showing before → after. */
export function proposalFor(take: Take): Holding[] {
  return shift(take.portfolio.holdings, 14);
}

/** Move `pts` points from the smallest holding to the largest one that has room under 35%. */
function shift(holdings: Holding[], pts: number): Holding[] {
  const sorted = [...holdings].sort((a, b) => b.weight - a.weight).map((h) => ({ ...h }));
  const from = sorted[sorted.length - 1];
  const to = sorted.find((h) => h !== from && h.weight + pts <= 35) ?? sorted[1];
  const n = Math.min(pts, from.weight - 1, 35 - to.weight);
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
