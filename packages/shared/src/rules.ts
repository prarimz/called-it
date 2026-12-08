import type { Asset, AssetClass, Holding } from './types';

/** How long a take (the user's own thesis) can be, in characters. */
export const TAKE_TEXT = { minLength: 8, maxLength: 2000 } as const;

/**
 * Rules engine. Plain code, never the AI: every basket the model proposes
 * (new take, autopilot rebalance, copy) must pass this before money moves.
 * "The AI proposes, the rules decide."
 */
export const RULES = {
  totalWeight: 100,
  maxHoldingWeight: 35,
  minHoldings: 3,
  maxHoldings: 8,
  /** Prediction markets settle at $1 or $0, so cap their share of a basket. */
  maxPredictionWeight: 25,
  /** Max slippage allowed on any single swap, in basis points. */
  maxSlippageBps: 100,
  /** Changes bigger than this share of the basket need the user's OK. */
  askAboveMovePct: 10,
  /** Ignore rebalances that move less than this; not worth the fees. */
  minMovePct: 2,

  // Guard rails for Autopilot
  /** At most this many executed rebalances in any rolling 7 days. */
  maxRebalancesPerWeek: 3,
  /** Wait at least this long between rebalances. */
  rebalanceCooldownHours: 24,
  /** After selling an asset at a loss, don't buy it back for this long. */
  assetCooldownHours: 72,
  /** If the take falls this much within 24h, Autopilot pauses and asks. */
  dailyDrawdownPausePct: 8,
  /** If the take is down this much from what was invested, alert and offer to exit. */
  hardStopPct: 30,
  /**
   * "Protect my gains": once the take's peak gain reaches `atGainPct`,
   * its value may not fall back below `lockPct` gain without an alert.
   * Highest reached tier wins.
   */
  gainLockTiers: [
    { atGainPct: 15, lockPct: 5 },
    { atGainPct: 30, lockPct: 15 },
    { atGainPct: 60, lockPct: 35 },
  ],
} as const;

/**
 * What each risk level means for a new call: how much stays in cash (the AI is told the
 * same ranges in apps/api/src/ai/generateTake.ts) and what kind of holdings it leans to.
 * Plain words, shown to users under the risk choice.
 */
export const RISK_PROFILE = {
  Steady: { cashPct: [15, 20], leansTo: 'bigger, steadier names and gold' },
  Balanced: { cashPct: [10, 10], leansTo: 'a mix of steady and fast movers' },
  Bold: { cashPct: [0, 5], leansTo: 'fast movers, more crypto, little cash' },
} as const satisfies Record<'Steady' | 'Balanced' | 'Bold', { cashPct: readonly [number, number]; leansTo: string }>;

/** Machine-readable reasons, so the app can explain "Autopilot held back because…". */
export type RuleCode =
  | 'too_few_holdings'
  | 'too_many_holdings'
  | 'not_allowlisted'
  | 'duplicate_holding'
  | 'bad_weight'
  | 'over_holding_cap'
  | 'over_prediction_cap'
  | 'weights_not_100'
  | 'slippage_too_high'
  | 'move_too_small'
  | 'autopilot_off'
  | 'take_not_live'
  | 'rebalance_cooldown'
  | 'weekly_rebalance_limit'
  | 'asset_cooldown'
  | 'drawdown_pause'
  | 'never_buy';

export interface Violation {
  code: RuleCode;
  message: string;
  assetId?: string;
}

export interface RuleResult {
  ok: boolean;
  violations: Violation[];
  /** Same as violations' messages; kept for simple callers. */
  errors: string[];
}

function result(violations: Violation[]): RuleResult {
  return { ok: violations.length === 0, violations, errors: violations.map((v) => v.message) };
}

export function validateBasket(holdings: Holding[], allowlist: Asset[]): RuleResult {
  const v: Violation[] = [];
  const allowed = new Set(allowlist.map((a) => a.id));
  const seen = new Set<string>();

  if (holdings.length < RULES.minHoldings) v.push({ code: 'too_few_holdings', message: `Needs at least ${RULES.minHoldings} holdings` });
  if (holdings.length > RULES.maxHoldings) v.push({ code: 'too_many_holdings', message: `At most ${RULES.maxHoldings} holdings` });

  let total = 0;
  for (const h of holdings) {
    const assetId = h.assetId;
    if (!allowed.has(assetId)) v.push({ code: 'not_allowlisted', assetId, message: `${assetId} is not on the allowlist` });
    if (seen.has(assetId)) v.push({ code: 'duplicate_holding', assetId, message: `${assetId} appears twice` });
    seen.add(assetId);
    if (!Number.isInteger(h.weight) || h.weight <= 0) v.push({ code: 'bad_weight', assetId, message: `${assetId} weight must be a positive whole number` });
    if (h.weight > RULES.maxHoldingWeight) v.push({ code: 'over_holding_cap', assetId, message: `${assetId} is ${h.weight}%, over the ${RULES.maxHoldingWeight}% cap` });
    total += h.weight;
  }
  if (total !== RULES.totalWeight) v.push({ code: 'weights_not_100', message: `Weights add to ${total}, not ${RULES.totalWeight}` });

  const byId = new Map(allowlist.map((a) => [a.id, a]));
  const predicted = holdings.filter((h) => byId.get(h.assetId)?.class === 'Prediction').reduce((s, h) => s + h.weight, 0);
  if (predicted > RULES.maxPredictionWeight) v.push({ code: 'over_prediction_cap', message: `Prediction markets are ${predicted}% of the basket, over the ${RULES.maxPredictionWeight}% cap` });

  return result(v);
}

export function validateSlippage(quotedBps: number): RuleResult {
  return quotedBps <= RULES.maxSlippageBps
    ? result([])
    : result([{ code: 'slippage_too_high', message: `Slippage ${quotedBps}bps is over the ${RULES.maxSlippageBps}bps limit` }]);
}

/** Share of the basket that moves between two weight sets (0-100). */
export function moveSize(from: Holding[], to: Holding[]): number {
  const ids = new Set([...from, ...to].map((h) => h.assetId));
  let diff = 0;
  for (const id of ids) {
    const a = from.find((h) => h.assetId === id)?.weight ?? 0;
    const b = to.find((h) => h.assetId === id)?.weight ?? 0;
    diff += Math.abs(a - b);
  }
  return diff / 2;
}

export function needsApproval(from: Holding[], to: Holding[]): boolean {
  return moveSize(from, to) > RULES.askAboveMovePct;
}

// ---------------------------------------------------------------------------
// Autopilot guard rails

export interface ValuePoint {
  at: string; // ISO time
  valueUsd: number;
}

export interface RebalanceContext {
  now: Date;
  takeStatus: 'live' | 'called' | 'missed';
  autopilotEnabled: boolean;
  askBeforeBigMoves: boolean;
  current: Holding[];
  proposed: Holding[];
  allowlist: Asset[];
  /** Times of executed rebalances for this take, any order. */
  rebalanceTimes: string[];
  /** Assets this take sold at a loss, with when. */
  lossExits: { assetId: string; at: string }[];
  /** Recent value history for this take, any order. At least the last 24h. */
  values: ValuePoint[];
  /** Worst slippage quoted across the swaps this rebalance needs, if known. */
  quotedSlippageBps?: number;
  /** The user's guardrails (see AutopilotSettings). */
  askEveryChange?: boolean;
  maxMovePct?: number;
  neverBuy?: AssetClass[];
  pauseOnDropPct?: number;
}

export type RebalanceDecision =
  /** Passes every rule and is small enough to run on its own. */
  | { action: 'execute'; movePct: number; violations: [] }
  /** Passes every rule but is a big move, or a guard rail wants a human. */
  | { action: 'ask_user'; movePct: number; violations: Violation[] }
  /** Breaks a hard rule. Never runs, even with the user's OK. */
  | { action: 'blocked'; movePct: number; violations: Violation[] };

const HOUR = 3_600_000;

/**
 * Decide what to do with a rebalance the model proposed.
 * Hard rules → blocked. Guard rails that pause → ask_user. Otherwise
 * execute, or ask_user if the move is over the approval threshold.
 */
export function decideRebalance(ctx: RebalanceContext): RebalanceDecision {
  const movePct = moveSize(ctx.current, ctx.proposed);
  const now = ctx.now.getTime();
  const hard: Violation[] = [];
  const soft: Violation[] = [];

  if (ctx.takeStatus !== 'live') hard.push({ code: 'take_not_live', message: 'This take has already resolved' });
  if (!ctx.autopilotEnabled) hard.push({ code: 'autopilot_off', message: 'Autopilot is off for this take' });

  hard.push(...validateBasket(ctx.proposed, ctx.allowlist).violations);
  if (ctx.quotedSlippageBps !== undefined) hard.push(...validateSlippage(ctx.quotedSlippageBps).violations);

  if (movePct < RULES.minMovePct) hard.push({ code: 'move_too_small', message: `Only ${movePct.toFixed(1)}% would move; not worth the fees` });

  const times = ctx.rebalanceTimes.map((t) => new Date(t).getTime());
  const last = times.length ? Math.max(...times) : -Infinity;
  if (now - last < RULES.rebalanceCooldownHours * HOUR) {
    hard.push({ code: 'rebalance_cooldown', message: `Last change was under ${RULES.rebalanceCooldownHours}h ago` });
  }
  const thisWeek = times.filter((t) => now - t < 7 * 24 * HOUR).length;
  if (thisWeek >= RULES.maxRebalancesPerWeek) {
    hard.push({ code: 'weekly_rebalance_limit', message: `Already changed ${thisWeek} times this week (limit ${RULES.maxRebalancesPerWeek})` });
  }

  // Buying back something we just sold at a loss.
  for (const exit of ctx.lossExits) {
    if (now - new Date(exit.at).getTime() >= RULES.assetCooldownHours * HOUR) continue;
    const before = ctx.current.find((h) => h.assetId === exit.assetId)?.weight ?? 0;
    const after = ctx.proposed.find((h) => h.assetId === exit.assetId)?.weight ?? 0;
    if (after > before) {
      hard.push({ code: 'asset_cooldown', assetId: exit.assetId, message: `${exit.assetId} was sold at a loss under ${RULES.assetCooldownHours}h ago` });
    }
  }

  // Deny list: never add to a kind of asset the user ruled out (trimming is fine).
  if (ctx.neverBuy?.length) {
    const blocked = new Set(ctx.neverBuy);
    const classOf = new Map(ctx.allowlist.map((a) => [a.id, a.class]));
    for (const h of ctx.proposed) {
      const cls = classOf.get(h.assetId);
      if (!cls || !blocked.has(cls)) continue;
      const before = ctx.current.find((c) => c.assetId === h.assetId)?.weight ?? 0;
      if (h.weight > before) hard.push({ code: 'never_buy', assetId: h.assetId, message: `You told Autopilot never to buy ${cls.toLowerCase()}` });
    }
  }

  const dd = drawdown24h(ctx.values, ctx.now);
  if (dd >= (ctx.pauseOnDropPct ?? RULES.dailyDrawdownPausePct)) {
    soft.push({ code: 'drawdown_pause', message: `Down ${dd.toFixed(1)}% in the last 24h; pausing for your call` });
  }

  if (hard.length) return { action: 'blocked', movePct, violations: hard };
  const askAbove = ctx.maxMovePct ?? RULES.askAboveMovePct;
  if (soft.length || ctx.askEveryChange || (ctx.askBeforeBigMoves && movePct > askAbove)) {
    return { action: 'ask_user', movePct, violations: soft };
  }
  return { action: 'execute', movePct, violations: [] };
}

/** Largest fall from a 24h high to the latest value, in percent (0 if none). */
export function drawdown24h(values: ValuePoint[], now: Date): number {
  const cutoff = now.getTime() - 24 * HOUR;
  const recent = values
    .map((p) => ({ t: new Date(p.at).getTime(), v: p.valueUsd }))
    .filter((p) => p.t >= cutoff && p.t <= now.getTime())
    .sort((a, b) => a.t - b.t);
  if (recent.length < 2) return 0;
  const peak = Math.max(...recent.map((p) => p.v));
  const latest = recent[recent.length - 1].v;
  return peak > 0 ? Math.max(0, ((peak - latest) / peak) * 100) : 0;
}

/** Gain floor (percent) locked in by the highest tier the peak gain reached, or null. */
export function gainLockFloor(peakGainPct: number): number | null {
  let floor: number | null = null;
  for (const t of RULES.gainLockTiers) if (peakGainPct >= t.atGainPct) floor = t.lockPct;
  return floor;
}

export type StopSignal =
  | { kind: 'hard_stop'; gainPct: number; message: string }
  | { kind: 'stop_loss'; gainPct: number; limitPct: number; message: string }
  | { kind: 'take_profit'; gainPct: number; targetPct: number; message: string }
  | { kind: 'gain_lock'; gainPct: number; floorPct: number; message: string };

/**
 * Checked on every price update. Never sells on its own: a signal means
 * "alert the user and offer to exit". Hard stop wins over gain lock.
 */
export function checkStops(p: {
  investedUsd: number;
  valueUsd: number;
  peakValueUsd: number;
  protectGains: boolean;
  /** The user's exit rules (AutopilotSettings). 0 or missing = off. */
  takeProfitPct?: number;
  stopLossPct?: number;
}): StopSignal | null {
  if (p.investedUsd <= 0) return null;
  const gainPct = ((p.valueUsd - p.investedUsd) / p.investedUsd) * 100;
  if (gainPct <= -RULES.hardStopPct) {
    return { kind: 'hard_stop', gainPct, message: `Down ${Math.abs(gainPct).toFixed(0)}% from what you put in` };
  }
  // The user's own exit rules come before the automatic gain lock.
  if (p.stopLossPct && gainPct <= -p.stopLossPct) {
    return { kind: 'stop_loss', gainPct, limitPct: p.stopLossPct, message: `Down ${Math.abs(gainPct).toFixed(1)}%, past your −${p.stopLossPct}% exit` };
  }
  if (p.takeProfitPct && gainPct >= p.takeProfitPct) {
    return { kind: 'take_profit', gainPct, targetPct: p.takeProfitPct, message: `Up ${gainPct.toFixed(1)}%, past your +${p.takeProfitPct}% target` };
  }
  if (p.protectGains) {
    const peakGain = ((p.peakValueUsd - p.investedUsd) / p.investedUsd) * 100;
    const floor = gainLockFloor(peakGain);
    if (floor !== null && gainPct < floor) {
      return { kind: 'gain_lock', gainPct, floorPct: floor, message: `Gain fell below the ${floor}% you locked in` };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Permissions: Autopilot can trade inside the user's account, never move money out.

export const AUTOPILOT_ACTIONS = ['rebalance', 'pause', 'alert'] as const;
export type AutopilotAction = (typeof AUTOPILOT_ACTIONS)[number];

/** Throws for anything Autopilot may not do (withdraw, send, change settings…). */
export function assertAutopilotAllowed(action: string): asserts action is AutopilotAction {
  if (!(AUTOPILOT_ACTIONS as readonly string[]).includes(action)) {
    throw new Error(`Autopilot is not allowed to "${action}". Only the user can move money out.`);
  }
}

/**
 * Turns raw scores into whole-percent weights that add to 100 with none
 * over the cap. Used by mocks now; the API can use it to repair near-misses.
 */
export function toCappedWeights(scores: number[], cap: number = RULES.maxHoldingWeight): number[] {
  const n = scores.length;
  if (n === 0) return [];
  if (n * cap < 100) throw new Error(`Cannot fit ${n} holdings under a ${cap}% cap`);
  let w = scores.map((s) => Math.max(s, 0.0001));
  // Water-fill: clamp to cap and redistribute the excess.
  for (let i = 0; i < 20; i++) {
    const sum = w.reduce((a, b) => a + b, 0);
    w = w.map((x) => (x / sum) * 100);
    if (w.every((x) => x <= cap + 1e-9)) break;
    w = w.map((x) => Math.min(x, cap));
    const free = w.filter((x) => x < cap).reduce((a, b) => a + b, 0);
    const room = 100 - w.filter((x) => x >= cap).length * cap;
    w = w.map((x) => (x >= cap ? cap : (x / free) * room));
  }
  // Round down, then hand leftover points to the largest remainders under the cap.
  const floored = w.map((x) => Math.floor(x));
  let left = 100 - floored.reduce((a, b) => a + b, 0);
  const order = w.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    if (floored[i] < cap) {
      floored[i] += 1;
      left -= 1;
    }
  }
  return floored;
}
