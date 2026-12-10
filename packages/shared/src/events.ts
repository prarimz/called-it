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
    | { type: 'rebalance.approval_requested'; proposalId: string; movePct: number; reasons: RuleCode[]; why?: string; from?: Holding[]; to?: Holding[]; source?: 'news'; names?: Record<string, string> }
    | { type: 'rebalance.approved'; proposalId: string }
    | { type: 'rebalance.declined'; proposalId: string }
    | { type: 'rebalance.executed'; proposalId: string; to: Holding[]; slippageBps: number; from?: Holding[]; why?: string; /** A change you asked for, in your words once done ("Sold Cameco, bought Gold · 24%"). */ said?: string }
    | { type: 'rebalance.failed'; proposalId: string; error: string }
    | { type: 'autopilot.paused'; by: 'user' | 'guard'; reason?: RuleCode }
    | { type: 'autopilot.resumed' }
    | { type: 'guard.hard_stop'; gainPct: number }
    | { type: 'guard.gain_lock'; gainPct: number; floorPct: number }
    | { type: 'guard.take_profit'; gainPct: number; targetPct: number }
    | { type: 'guard.stop_loss'; gainPct: number; limitPct: number }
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
  'guard.take_profit',
  'guard.stop_loss',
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
  take_not_live: 'this call has already finished',
  rebalance_cooldown: 'it already made a change in the last day',
  weekly_rebalance_limit: 'it already made 3 changes this week',
  asset_cooldown: 'it just sold that at a loss',
  drawdown_pause: 'your call dropped fast today',
  never_buy: 'you told it never to buy that kind of asset',
};

/** One line for the activity timeline. `name` maps an asset id to a display name. */
export function describeEvent(e: TakeEvent, name: (assetId: string) => string = (id) => id): string {
  switch (e.type) {
    case 'take.created': return e.copiedFromId ? 'You copied this call' : 'You made this call';
    case 'take.invested': return `Put in $${e.amountUsd.toLocaleString('en-US')}`;
    case 'take.copied': return `@${e.byUserHandle} copied your call`;
    case 'rebalance.proposed': return `The agent suggested moving ${e.movePct.toFixed(0)}%: ${e.why}`;
    case 'rebalance.blocked': return `The agent held back because ${REASON_TEXT[e.violations[0]?.code] ?? 'a safety rule said no'}`;
    case 'rebalance.approval_requested': return e.source === 'news' ? 'The agent suggests a new mix and needs your OK' : `The agent wants to move ${e.movePct.toFixed(0)}% and needs your OK`;
    case 'rebalance.approved': return 'You approved the change';
    case 'rebalance.declined': return 'You said no to the change';
    case 'rebalance.executed': return e.said ?? (e.from ? moved(e.from, e.to, name) : `Rebalanced: ${summarize(e.to, name)}`);
    case 'rebalance.failed': return 'A change didn’t go through. Nothing was lost; the agent will try again later';
    case 'autopilot.paused': return e.by === 'user' ? 'You paused the agent' : `The agent paused because ${e.reason ? REASON_TEXT[e.reason] : 'a safety rule tripped'}`;
    case 'autopilot.resumed': return 'The agent is back on';
    case 'guard.hard_stop': return `Down ${Math.abs(e.gainPct).toFixed(0)}% from what you put in. Want to exit?`;
    case 'guard.gain_lock': return `Your gain slipped below the ${e.floorPct}% you locked in`;
    case 'guard.take_profit': return `Up ${e.gainPct.toFixed(1)}%, past your +${e.targetPct}% target. Sell to lock it in?`;
    case 'guard.stop_loss': return `Down ${Math.abs(e.gainPct).toFixed(1)}%, past your −${e.limitPct}% exit. Sell now?`;
    case 'take.challenged': return `News went against your call: ${e.headline}`;
    case 'take.resolved': return e.status === 'called' ? `Called it ✓ ${e.gainPct >= 0 ? '+' : ''}${e.gainPct.toFixed(1)}%` : `Missed ✗ ${e.gainPct.toFixed(1)}%`;
  }
}

/** "Moved 14% from Bitcoin to Solana": the biggest shift, in one line. */
function moved(from: Holding[], to: Holding[], name: (id: string) => string): string {
  const ids = new Set([...from, ...to].map((h) => h.assetId));
  const d = [...ids].map((id) => ({ id, delta: (to.find((h) => h.assetId === id)?.weight ?? 0) - (from.find((h) => h.assetId === id)?.weight ?? 0) }));
  const up = d.reduce((a, b) => (b.delta > a.delta ? b : a), d[0]);
  const down = d.reduce((a, b) => (b.delta < a.delta ? b : a), d[0]);
  if (!up || up.delta <= 0) return 'Rebalanced';
  return `Moved ${up.delta}% from ${name(down.id)} to ${name(up.id)}`;
}

function summarize(holdings: Holding[], name: (id: string) => string): string {
  return [...holdings]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((h) => `${name(h.assetId)} ${h.weight}%`)
    .join(', ') + (holdings.length > 3 ? '…' : '');
}
