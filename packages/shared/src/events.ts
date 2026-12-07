import type { Holding, TakeStatus } from './types';
import type { RuleCode, Violation } from './rules';

/**
 * Append-only log per take (Postgres table `take_events` in the API).
 * Feeds the activity timeline, "your take was challenged" alerts, and
 * later reviews of how well Autopilot did. Never edit or delete rows.
 */
interface Base {
  id: string;
  takeId: string;
  at: string; // ISO time
}

export type TakeEvent = Base &
  (
    | { type: 'take.created'; text: string; copiedFromId?: string }
    | { type: 'take.invested'; amountUsd: number; holdings: Holding[] }
    | { type: 'take.copied'; byUserHandle: string }
    | { type: 'rebalance.proposed'; proposalId: string; from: Holding[]; to: Holding[]; movePct: number; why: string }
    | { type: 'rebalance.blocked'; proposalId: string; violations: Violation[] }
    | { type: 'rebalance.approval_requested'; proposalId: string; movePct: number; reasons: RuleCode[] }
    | { type: 'rebalance.approved'; proposalId: string }
    | { type: 'rebalance.declined'; proposalId: string }
    | { type: 'rebalance.executed'; proposalId: string; to: Holding[]; slippageBps: number }
    | { type: 'rebalance.failed'; proposalId: string; error: string }
    | { type: 'autopilot.paused'; by: 'user' | 'guard'; reason?: RuleCode }
    | { type: 'autopilot.resumed' }
    | { type: 'guard.hard_stop'; gainPct: number }
    | { type: 'guard.gain_lock'; gainPct: number; floorPct: number }
    | { type: 'take.challenged'; headline: string; source?: string }
    | { type: 'take.resolved'; status: Exclude<TakeStatus, 'live'>; gainPct: number }
  );

export type TakeEventType = TakeEvent['type'];

/** Events that should notify the user, not just show in the timeline. */
export const NOTIFY_EVENTS: ReadonlySet<TakeEventType> = new Set([
  'rebalance.approval_requested',
  'rebalance.executed',
  'rebalance.failed',
  'autopilot.paused',
  'guard.hard_stop',
  'guard.gain_lock',
  'take.challenged',
  'take.resolved',
  'take.copied',
]);

/** Plain-English reason for a rule code. Shown to users, so no jargon. */
export const REASON_TEXT: Record<RuleCode, string> = {
  too_few_holdings: 'the mix would be too concentrated',
  too_many_holdings: 'the mix would be spread too thin',
  not_allowlisted: 'it picked something we don’t offer',
  duplicate_holding: 'it listed the same thing twice',
  bad_weight: 'the amounts didn’t add up',
  over_holding_cap: 'one holding would be over 35%',
  over_prediction_cap: 'prediction markets would be over 25% of it',
  weights_not_100: 'the amounts didn’t add up',
  slippage_too_high: 'prices were moving too fast to trade well',
  move_too_small: 'the change was too small to be worth it',
  autopilot_off: 'Autopilot is off',
  take_not_live: 'this take has already finished',
  rebalance_cooldown: 'it already made a change in the last day',
  weekly_rebalance_limit: 'it already made 3 changes this week',
  asset_cooldown: 'it just sold that at a loss',
  drawdown_pause: 'your take dropped fast today',
  never_buy: 'you told it never to buy that kind of asset',
};

/** One line for the activity timeline. `name` maps an asset id to a display name. */
export function describeEvent(e: TakeEvent, name: (assetId: string) => string = (id) => id): string {
  switch (e.type) {
    case 'take.created': return e.copiedFromId ? 'You copied this take' : 'You made this take';
    case 'take.invested': return `Invested $${e.amountUsd.toLocaleString('en-US')}`;
    case 'take.copied': return `@${e.byUserHandle} copied your take`;
    case 'rebalance.proposed': return `Autopilot suggested moving ${e.movePct.toFixed(0)}%: ${e.why}`;
    case 'rebalance.blocked': return `Autopilot held back because ${REASON_TEXT[e.violations[0]?.code] ?? 'a safety rule said no'}`;
    case 'rebalance.approval_requested': return `Autopilot wants to move ${e.movePct.toFixed(0)}% and needs your OK`;
    case 'rebalance.approved': return 'You approved the change';
    case 'rebalance.declined': return 'You said no to the change';
    case 'rebalance.executed': return `Rebalanced: ${summarize(e.to, name)}`;
    case 'rebalance.failed': return 'A change didn’t go through. Nothing was lost; Autopilot will try again later';
    case 'autopilot.paused': return e.by === 'user' ? 'You paused Autopilot' : `Autopilot paused because ${e.reason ? REASON_TEXT[e.reason] : 'a safety rule tripped'}`;
    case 'autopilot.resumed': return 'Autopilot is back on';
    case 'guard.hard_stop': return `Down ${Math.abs(e.gainPct).toFixed(0)}% from what you put in. Want to exit?`;
    case 'guard.gain_lock': return `Your gain slipped below the ${e.floorPct}% you locked in`;
    case 'take.challenged': return `Your take was challenged: ${e.headline}`;
    case 'take.resolved': return e.status === 'called' ? `Called it ✓ ${e.gainPct >= 0 ? '+' : ''}${e.gainPct.toFixed(1)}%` : `Missed ✗ ${e.gainPct.toFixed(1)}%`;
  }
}

function summarize(holdings: Holding[], name: (id: string) => string): string {
  return [...holdings]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((h) => `${name(h.assetId)} ${h.weight}%`)
    .join(', ') + (holdings.length > 3 ? '…' : '');
}
