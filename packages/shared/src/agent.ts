import type { Asset, AutopilotSettings, Holding, TakeStatus } from './types';
import type { TakeEvent } from './events';
import { checkStops, decideRebalance, toCappedWeights, type ValuePoint } from './rules';
import { explainMove } from './adjust';

/**
 * One run of the agent for one call. Pure: the API feeds it live prices and the
 * call's saved agent state, then stores what comes back.
 *
 * What it does today (rule-based, no AI):
 *  - Tracks the call's value from live prices.
 *  - Exit rules and hard stops: alerts once when one is crossed (never sells).
 *  - Drift: prices move the mix away from the weights you set. Once any holding is
 *    off by DRIFT_PTS or more, it proposes going back to your weights. The rules
 *    engine decides: run it, ask you first, or don't (cooldowns, weekly limit…).
 * Rebalancing restores your target weights, so the call's holdings never change
 * here; only the baseline the drift is measured from does.
 */
export const DRIFT_PTS = 5;
const LOG_MAX = 12;
const DAY = 86_400_000;
/** After you say no, don't ask again for this long. */
const QUIET_AFTER_DECLINE_MS = DAY;

export interface PendingProposal {
  id: string;
  at: string;
  from: Holding[];
  to: Holding[];
  movePct: number;
  why: string;
  /** 'news': the agent's own idea from reading the news, which changes your target weights if you approve. */
  source?: 'news';
}

export interface AgentState {
  /** Prices and value the current mix is measured from (reset after each rebalance). */
  baseline?: { at: string; prices: Record<string, number>; valueUsd: number };
  rebalanceTimes: string[];
  /** Recent values (last 48h), for the daily-drop guard. */
  values: ValuePoint[];
  pending?: PendingProposal;
  /** The stop/exit already alerted, so it isn't repeated every run. */
  lastStop?: string;
  quietUntil?: string;
  lastRunAt?: string;
  valueUsd?: number;
  peakValueUsd?: number;
  seq: number;
  /** What each run looked at, in plain words, newest last (for the agent panel). */
  log?: { at: string; text: string }[];
  /** Last news check (AI with web search), see apps/api/src/ai/newsCheck.ts. */
  news?: {
    at: string;
    status: 'on_track' | 'watching' | 'at_risk';
    summary: string;
    signals: { good: boolean; text: string; url?: string | null }[];
    /** Prices and value when it was read, so a later big move can trigger a fresh read. */
    prices?: Record<string, number>;
    valueUsd?: number;
    /** What changed since the read before, in one sentence (null on the first read or when nothing did). */
    changed?: string | null;
  };
  /** A price level that would show the call going wrong, set by the news check, checked free on every run. */
  watch?: Watch;
  /** What the agent remembers between news reads (fed back to the next read). */
  memory?: AgentMemory;
}

export interface AgentMemory {
  /** Recent reads, newest last. */
  reads: { at: string; status: 'on_track' | 'watching' | 'at_risk'; summary: string }[];
  /** Its own suggestions the owner said no to, newest last. */
  declined: { at: string; to: { assetId: string; weight: number }[]; why: string }[];
}

const MEMORY_READS = 5;
const MEMORY_DECLINED = 5;
/** Don't bring back a suggestion close to one the owner turned down this recently. */
export const DECLINED_MEMORY_MS = 14 * DAY;
/** How close counts as "the same idea", in points moved between the two mixes. */
const SAME_IDEA_PTS = 5;

/** Add a finished news read to memory. */
export function rememberRead(state: AgentState, read: { at: string; status: AgentMemory['reads'][number]['status']; summary: string }): AgentState {
  const m = state.memory ?? { reads: [], declined: [] };
  return { ...state, memory: { ...m, reads: [...m.reads, read].slice(-MEMORY_READS) } };
}

/** Points moved between two mixes (half the sum of weight differences). */
function distance(a: { assetId: string; weight: number }[], b: { assetId: string; weight: number }[]) {
  const ids = new Set([...a, ...b].map((h) => h.assetId));
  let d = 0;
  for (const id of ids) d += Math.abs((a.find((h) => h.assetId === id)?.weight ?? 0) - (b.find((h) => h.assetId === id)?.weight ?? 0));
  return d / 2;
}

/** Is this suggestion basically one the owner already said no to recently? */
export function alreadyDeclined(state: AgentState, to: { assetId: string; weight: number }[], now: Date): boolean {
  return (state.memory?.declined ?? []).some((d) => now.getTime() - new Date(d.at).getTime() < DECLINED_MEMORY_MS && distance(d.to, to.filter((h) => h.weight > 0)) < SAME_IDEA_PTS);
}

export interface Watch {
  assetId: string;
  direction: 'above' | 'below';
  level: number;
  /** Plain words, e.g. "Below $95 would mean chip demand is cooling". */
  why: string;
  /** When it was crossed (alerted once until the next news read sets a new one). */
  hitAt?: string;
}

/** A holding moving this much since the last news read triggers a fresh read. */
export const SHOCK_ASSET_PCT = 6;
/** The whole call moving this much does too. */
export const SHOCK_CALL_PCT = 3;
/** Prediction markets move in chance points, not percent. */
export const SHOCK_PREDICTION_PTS = 8;
/** Triggered reads wait at least this long after the last read. */
export const NEWS_MIN_GAP_MS = 4 * 3_600_000;
/** Without a trigger, read once a day. */
export const NEWS_EVERY_MS = DAY;

const isPrediction = (id: string) => /^(jp|pm)-/.test(id);
const signed = (n: number, unit: string) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}${unit}`;

/** Did a watch level get crossed at these prices? */
export function watchCrossed(w: Watch, prices: Record<string, number>): boolean {
  const p = prices[w.assetId];
  if (!(p > 0)) return false;
  return w.direction === 'below' ? p < w.level : p > w.level;
}

/**
 * Should the agent read the news now, and why. Cheap: compares prices, no AI.
 * Returns the reason in plain words (shown in the agent panel), or null.
 */
export function newsTrigger(
  state: AgentState,
  holdings: Holding[],
  prices: Record<string, number>,
  now: Date,
  name: (assetId: string) => string = (id) => id,
): { reason: string; scheduled: boolean } | null {
  const n = state.news;
  if (!n) return { reason: 'First look at the news', scheduled: true };
  const since = now.getTime() - new Date(n.at).getTime();
  if (since < NEWS_MIN_GAP_MS) return null;

  if (state.watch?.hitAt && new Date(state.watch.hitAt).getTime() > new Date(n.at).getTime()) {
    return { reason: `${name(state.watch.assetId)} crossed your warning level`, scheduled: false };
  }
  if (n.prices) {
    let worst: { id: string; move: number; unit: string; size: number } | null = null;
    for (const h of holdings) {
      const p0 = n.prices[h.assetId];
      const p1 = prices[h.assetId];
      if (!(p0 > 0) || !(p1 > 0)) continue;
      const pred = isPrediction(h.assetId);
      const move = pred ? (p1 - p0) * 100 : ((p1 - p0) / p0) * 100;
      const size = Math.abs(move) / (pred ? SHOCK_PREDICTION_PTS : SHOCK_ASSET_PCT);
      if (size >= 1 && (!worst || size > worst.size)) worst = { id: h.assetId, move, unit: pred ? ' pts' : '%', size };
    }
    if (worst) return { reason: `${name(worst.id)} ${signed(worst.move, worst.unit)} since the last read`, scheduled: false };
  }
  if (n.valueUsd && state.valueUsd) {
    const move = ((state.valueUsd - n.valueUsd) / n.valueUsd) * 100;
    if (Math.abs(move) >= SHOCK_CALL_PCT) return { reason: `Your call ${signed(move, '%')} since the last read`, scheduled: false };
  }
  if (since >= NEWS_EVERY_MS) return { reason: 'Daily news check', scheduled: true };
  return null;
}

export const emptyAgentState = (): AgentState => ({ rebalanceTimes: [], values: [], seq: 0 });

export interface AgentInput {
  takeId: string;
  status: TakeStatus;
  investedUsd: number;
  /** The weights the user set (targets). */
  holdings: Holding[];
  autopilot: AutopilotSettings;
  /** Prices when the call was bought, if known. */
  entry?: { at: string; prices: Record<string, number> };
  prices: Record<string, number>;
  allowlist: Asset[];
  now: Date;
  state?: AgentState;
  name?: (assetId: string) => string;
}

export interface AgentResult {
  state: AgentState;
  events: TakeEvent[];
  /** Why nothing happened, for logs. */
  note?: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function runAgent(input: AgentInput): AgentResult {
  const now = input.now;
  const iso = now.toISOString();
  const st: AgentState = { ...emptyAgentState(), ...input.state, values: [...(input.state?.values ?? [])], rebalanceTimes: [...(input.state?.rebalanceTimes ?? [])] };
  const events: TakeEvent[] = [];
  const name = input.name ?? ((id: string) => id);
  const id = () => `${input.takeId}-a${++st.seq}`;
  const done = (note?: string, line?: string): AgentResult => {
    const log = line ? [...(st.log ?? []), { at: iso, text: line }].slice(-LOG_MAX) : st.log;
    return { state: { ...st, lastRunAt: iso, log }, events, note };
  };

  const held = input.holdings.filter((h) => h.weight > 0);
  if (!held.length) return done('no holdings');
  if (held.some((h) => !(input.prices[h.assetId] > 0))) return done('missing prices', 'Prices were unavailable. Trying again next check.');

  if (!st.baseline) {
    const fromEntry = input.entry && held.every((h) => input.entry!.prices[h.assetId] > 0);
    st.baseline = fromEntry
      ? { at: input.entry!.at, prices: { ...input.entry!.prices }, valueUsd: input.investedUsd }
      : { at: iso, prices: Object.fromEntries(held.map((h) => [h.assetId, input.prices[h.assetId]])), valueUsd: input.investedUsd };
  }
  const base = st.baseline;
  // A holding added after the baseline (the user changed the mix): start measuring it from now.
  for (const h of held) if (!(base.prices[h.assetId] > 0)) base.prices[h.assetId] = input.prices[h.assetId];

  const grown = held.map((h) => (h.weight * input.prices[h.assetId]) / base.prices[h.assetId]);
  const total = grown.reduce((a, b) => a + b, 0);
  const valueUsd = round2((base.valueUsd * total) / 100);
  st.valueUsd = valueUsd;
  st.peakValueUsd = Math.max(st.peakValueUsd ?? input.investedUsd, valueUsd);
  st.values = [...st.values.filter((v) => now.getTime() - new Date(v.at).getTime() < 2 * DAY), { at: iso, valueUsd }];

  if (input.status !== 'live') return done('not live');
  if (!input.autopilot.enabled) return done('agent off');

  // Exit rules and stops: tell the user once per crossing.
  const stop = checkStops({
    investedUsd: input.investedUsd,
    valueUsd,
    peakValueUsd: st.peakValueUsd,
    protectGains: Boolean(input.autopilot.protectGains),
    takeProfitPct: input.autopilot.takeProfitPct,
    stopLossPct: input.autopilot.stopLossPct,
  });
  if (stop && stop.kind !== st.lastStop) {
    const gainPct = round2(stop.gainPct);
    if (stop.kind === 'hard_stop') events.push({ id: id(), takeId: input.takeId, at: iso, type: 'guard.hard_stop', gainPct });
    if (stop.kind === 'stop_loss') events.push({ id: id(), takeId: input.takeId, at: iso, type: 'guard.stop_loss', gainPct, limitPct: stop.limitPct });
    if (stop.kind === 'take_profit') events.push({ id: id(), takeId: input.takeId, at: iso, type: 'guard.take_profit', gainPct, targetPct: stop.targetPct });
    if (stop.kind === 'gain_lock') events.push({ id: id(), takeId: input.takeId, at: iso, type: 'guard.gain_lock', gainPct, floorPct: stop.floorPct });
  }
  st.lastStop = stop?.kind;

  // The warning level from the last news read: alert once when it's crossed.
  let watchLine: string | undefined;
  if (st.watch && !st.watch.hitAt && watchCrossed(st.watch, input.prices)) {
    st.watch = { ...st.watch, hitAt: iso };
    events.push({ id: id(), takeId: input.takeId, at: iso, type: 'take.challenged', headline: st.watch.why });
    watchLine = `${name(st.watch.assetId)} crossed your warning level. ${st.watch.why}`;
  }

  const stopLine = (stop && events.some((e) => e.type.startsWith('guard.')) ? `${stop.message}. Sell is your call.` : undefined) ?? watchLine;
  if (st.pending) return done('waiting for you', stopLine ?? 'Waiting for your OK on a change.');
  if (st.quietUntil && now.getTime() < new Date(st.quietUntil).getTime()) return done('quiet after a no', stopLine ?? 'You said no to a change. Holding off until tomorrow.');

  // Drift from the weights the user set.
  const current = held.map((h, i) => (grown[i] / total) * 100);
  const drift = Math.max(...held.map((h, i) => Math.abs(current[i] - h.weight)));
  const worst = held.reduce((w, h, i) => (Math.abs(current[i] - h.weight) > Math.abs(current[w] - held[w].weight) ? i : w), 0);
  const off = current[worst] - held[worst].weight;
  const checked = `Checked ${held.length} holdings. ${name(held[worst].assetId)} is ${off >= 0 ? '+' : '−'}${Math.abs(off).toFixed(1)} pts off your mix`;
  if (drift < DRIFT_PTS) return done(`drift ${drift.toFixed(1)}`, stopLine ?? `${checked}; acts at ${DRIFT_PTS}.`);

  const ints = toCappedWeights(current, 100);
  const from: Holding[] = held.map((h, i) => ({ ...h, weight: ints[i] }));
  const to: Holding[] = held.map((h) => ({ ...h }));
  const a = input.autopilot;
  const decision = decideRebalance({
    now,
    takeStatus: input.status,
    autopilotEnabled: a.enabled,
    askBeforeBigMoves: a.askBeforeBigMoves,
    current: from,
    proposed: to,
    allowlist: input.allowlist,
    rebalanceTimes: st.rebalanceTimes,
    lossExits: [],
    values: st.values,
    askEveryChange: a.askEveryChange,
    maxMovePct: a.maxMovePct,
    neverBuy: a.neverBuy,
    pauseOnDropPct: a.pauseOnDropPct,
  });
  if (decision.action === 'blocked') {
    const code = decision.violations[0]?.code;
    const why = code === 'rebalance_cooldown' ? 'last change was under a day ago' : code === 'weekly_rebalance_limit' ? 'already made the most changes for this week' : code === 'never_buy' ? 'it would buy something on your never-buy list' : 'a safety rule said no';
    return done(`blocked: ${decision.violations.map((v) => v.code).join(',')}`, `${checked}. Holding off: ${why}.`);
  }

  const why = explainMove(from, to, name);
  const proposalId = `${input.takeId}-p${st.seq + 1}`;
  if (decision.action === 'execute') {
    events.push({ id: id(), takeId: input.takeId, at: iso, type: 'rebalance.executed', proposalId, from, to, slippageBps: 0, why });
    rebase(st, input.prices, held, valueUsd, iso);
    return done('rebalanced', `${checked}. Moved it back to your weights.`);
  }
  st.pending = { id: proposalId, at: iso, from, to, movePct: decision.movePct, why };
  events.push({ id: id(), takeId: input.takeId, at: iso, type: 'rebalance.approval_requested', proposalId, movePct: round2(decision.movePct), reasons: decision.violations.map((v) => v.code), why, from, to });
  return done('asked', `${checked}. Asked you before moving ${Math.round(decision.movePct)}%.`);
}

function rebase(st: AgentState, prices: Record<string, number>, held: Holding[], valueUsd: number, iso: string) {
  st.baseline = { at: iso, prices: Object.fromEntries(held.map((h) => [h.assetId, prices[h.assetId]])), valueUsd };
  st.rebalanceTimes = [...st.rebalanceTimes.filter((t) => new Date(iso).getTime() - new Date(t).getTime() < 8 * DAY), iso];
}

/** The user answered a pending proposal. Approve runs it now; no keeps quiet for a day. */
export function answerProposal(
  input: { takeId: string; holdings: Holding[]; prices: Record<string, number>; now: Date; state: AgentState },
  proposalId: string,
  approve: boolean,
): AgentResult | { error: string } {
  const st: AgentState = { ...input.state };
  const p = st.pending;
  if (!p || p.id !== proposalId) return { error: 'That change is no longer waiting.' };
  const iso = input.now.toISOString();
  const events: TakeEvent[] = [];
  const id = () => `${input.takeId}-a${++st.seq}`;
  st.pending = undefined;
  if (!approve) {
    events.push({ id: id(), takeId: input.takeId, at: iso, type: 'rebalance.declined', proposalId });
    if (p.source === 'news') {
      const m = st.memory ?? { reads: [], declined: [] };
      const no = { at: iso, to: p.to.map((h) => ({ assetId: h.assetId, weight: h.weight })), why: p.why };
      st.memory = { ...m, declined: [...m.declined, no].slice(-MEMORY_DECLINED) };
    }
    st.quietUntil = new Date(input.now.getTime() + QUIET_AFTER_DECLINE_MS).toISOString();
    return { state: st, events };
  }
  const held = input.holdings.filter((h) => h.weight > 0);
  if (held.some((h) => !(input.prices[h.assetId] > 0))) return { error: 'Prices are unavailable right now. Try again in a minute.' };
  events.push({ id: id(), takeId: input.takeId, at: iso, type: 'rebalance.approved', proposalId });
  events.push({ id: id(), takeId: input.takeId, at: iso, type: 'rebalance.executed', proposalId, from: p.from, to: p.to, slippageBps: 0, why: p.why });
  rebase(st, input.prices, held, st.valueUsd ?? 0, iso);
  return { state: st, events };
}

/**
 * The news read suggested a new mix. Never trades on its own: the rules engine checks it,
 * and if it passes it waits for the owner's OK (approving makes it the call's new weights).
 * Returns the line for the agent panel, or null when nothing was asked.
 */
export function proposeFromNews(
  input: Omit<AgentInput, 'entry' | 'investedUsd' | 'prices'> & { state: AgentState; suggest: { holdings: { assetId: string; weight: number }[]; why: string } },
): { result: AgentResult; line: string } | null {
  const st: AgentState = { ...input.state };
  const iso = input.now.toISOString();
  if (st.pending || (st.quietUntil && input.now.getTime() < new Date(st.quietUntil).getTime())) return null;
  if (alreadyDeclined(st, input.suggest.holdings, input.now)) return null;
  const from = input.holdings.filter((h) => h.weight > 0);
  const to: Holding[] = input.suggest.holdings
    .filter((h) => h.weight > 0)
    .map((h) => ({ ...(from.find((f) => f.assetId === h.assetId) ?? { reason: '' }), assetId: h.assetId, weight: h.weight }));
  const a = input.autopilot;
  const decision = decideRebalance({
    now: input.now,
    takeStatus: input.status,
    autopilotEnabled: a.enabled,
    askBeforeBigMoves: true,
    askEveryChange: true,
    current: from,
    proposed: to,
    allowlist: input.allowlist,
    rebalanceTimes: st.rebalanceTimes,
    lossExits: [],
    values: st.values,
    maxMovePct: a.maxMovePct,
    neverBuy: a.neverBuy,
    pauseOnDropPct: a.pauseOnDropPct,
  });
  if (decision.action === 'blocked') return null;
  const proposalId = `${input.takeId}-p${st.seq + 1}`;
  const why = input.suggest.why;
  st.pending = { id: proposalId, at: iso, from, to, movePct: decision.movePct, why, source: 'news' };
  const event: TakeEvent = { id: `${input.takeId}-a${++st.seq}`, takeId: input.takeId, at: iso, type: 'rebalance.approval_requested', proposalId, movePct: round2(decision.movePct), reasons: decision.violations.map((v) => v.code), why, from, to, source: 'news' };
  return { result: { state: st, events: [event] }, line: `Suggested a new mix and asked you first. ${why}` };
}
