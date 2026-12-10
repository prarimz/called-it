import { useMemo, useSyncExternalStore } from 'react';
import { holdingName } from '@/lib/assetInfo';
import { StyleSheet, Text, View } from 'react-native';
import { RULES, type Take, type TakeEvent } from '@called-it/shared';
import { Button, Group } from './ui';
import { BrandMark } from './Brand';
import { Icon } from './Icon';
import { refreshAlerts, useAlerts } from '@/lib/alerts';
import { answerAgent } from '@/lib/sync';
import { proposalFor, timeAgo } from '@/lib/mockActivity';
import { useCallEvents } from '@/lib/events';
import { wantsNotify } from '@/lib/prefs';
import { socialEvents, type SocialKind } from '@/lib/social';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { usd } from '@/lib/format';
import { pricesFor } from '@/lib/perf';
import { track } from '@/lib/telemetry';
import { colors, fonts, oneLine, radius, space, type } from '@/lib/theme';

export type Ask = Extract<TakeEvent, { type: 'rebalance.approval_requested' }>;
type Answer = 'approved' | 'declined';

const nameOf = holdingName;

// Answers given on this device, shared by Activity and the call page (the API's next refresh confirms them).
let answers: Record<string, Answer> = {};
let busy: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => ({ answers, busy });
let last = snapshot();
const read = () => (last.answers === answers && last.busy === busy ? last : (last = snapshot()));

/** The agent's requests and your answers to them: which are still waiting, and a way to answer. */
export function useApprovals() {
  const alerts = useAlerts();
  const state = useSyncExternalStore(subscribe, read, read);
  const waiting = (pid: string) => (alerts.real ? alerts.pending.has(pid) : true) && !state.answers[pid];
  const { takes, setTakeHoldings } = useStore();
  const answer = async (takeId: string, pid: string, approve: boolean) => {
    track(approve ? 'agent_approve' : 'agent_decline');
    if (alerts.real) {
      busy = pid;
      emit();
      const r = await answerAgent(takeId, pid, approve);
      busy = null;
      emit();
      if (!r) return;
      // Approving one of the agent's own ideas: the server sends back the call's new mix.
      const take = takes.find((t) => t.id === takeId);
      if (r.holdings && take) setTakeHoldings(takeId, r.holdings, pricesFor({ ...take, portfolio: { ...take.portfolio, holdings: r.holdings } }, null), undefined, 'You approved the agent’s idea');
      void refreshAlerts();
    }
    answers = { ...answers, [pid]: approve ? 'approved' : 'declined' };
    emit();
  };
  return { answers: state.answers, busy: state.busy, waiting, answer };
}

/**
 * The agent's requests still waiting for your answer, newest first. The one source Home,
 * Activity and the call page all read, so answering in one place clears it everywhere.
 */
export function usePendingAsks(): Ask[] {
  const events = useCallEvents();
  const { waiting } = useApprovals();
  return events.filter((e): e is Ask => e.type === 'rebalance.approval_requested' && waiting(e.proposalId));
}

/** People events worth a dot: someone backed your call or started following you. */
const ALERT_KINDS = new Set<SocialKind>(['backed', 'followed']);

/**
 * The Activity dot: alert-worthy things since Activity was last opened (agent events you get
 * alerts for, new backers and followers), and any agent request still waiting for you, which
 * keeps the dot on until it's answered.
 */
export function useUnread(): number {
  const { user, takes, trending, resolved, following, watching } = useStore();
  const alerts = useAlerts();
  const events = useCallEvents();
  const asks = usePendingAsks();
  const social = useMemo(() => socialEvents({ me: user?.handle, takes, trending, resolved, following, watching }), [user?.handle, takes, trending, resolved, following, watching]);
  const since = (at: string) => !alerts.seenAt || at > alerts.seenAt;
  const waitingIds = new Set(asks.map((a) => a.id));
  const agent = alerts.real ? alerts.unread : events.filter((e) => wantsNotify(e.type) && since(e.at) && !waitingIds.has(e.id)).length;
  return agent + social.filter((e) => ALERT_KINDS.has(e.kind) && since(e.at)).length + asks.length;
}

/** "2h ago" for the last week, a date after that. */
const when = (iso: string) => (Date.now() - Date.parse(iso) < 7 * 86_400_000 ? `${timeAgo(iso)} ago`.replace('now ago', 'just now') : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

/** Why it asks, naming the holding and the guardrail the way Guardrails does. */
function reason(take: Take, changes: { id: string; from: number; to: number }[]): string {
  if (take.autopilot.askEveryChange) return 'You asked it to check with you before every change.';
  const limit = take.autopilot.maxMovePct ?? RULES.askAboveMovePct;
  const big = [...changes].sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0];
  if (!big) return `It’s more than your ${limit}% “changes on its own” limit.`;
  return `Moving ${nameOf(big.id)} ${Math.abs(big.to - big.from)} pts is past your ${limit}% “changes on its own” limit.`;
}

/**
 * One request from the agent that needs you: what it wants to move, why, before → after,
 * and Not now / Approve. The same card in Activity's Needs you and, `inline`, inside the call
 * page's Agent card (which already says who's asking, so no header of its own).
 */
export function ApprovalCard({ e, take, showCall = true, inline }: { e: Ask; take: Take; showCall?: boolean; inline?: boolean }) {
  const { busy: working, answer } = useApprovals();
  const before = e.from ?? take.portfolio.holdings;
  const after = e.to ?? proposalFor(take);
  // Everything in either mix, so added and dropped holdings both show.
  const changes = [...after, ...before.filter((b) => !after.some((h) => h.assetId === b.assetId))]
    .map((h) => ({ id: h.assetId, from: before.find((b) => b.assetId === h.assetId)?.weight ?? 0, to: after.find((a) => a.assetId === h.assetId)?.weight ?? 0 }))
    .filter((c) => c.from !== c.to);
  // New holdings the agent found carry their names on the request.
  const label = (id: string) => e.names?.[id] || nameOf(id);
  const firstSentence = (e.why ?? '').match(/^.*?[.!?](?=\s|$)/)?.[0] ?? e.why;
  const pending = working === e.proposalId;
  const body = (
    <>
      {!inline && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={s.badge}><BrandMark size={12} color={colors.accent} /></View>
          <Text style={[type.meta, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Agent · {when(e.at)}</Text>
        </View>
      )}
      <Text style={type.h3} accessibilityRole="header">{showCall ? `Move ${e.movePct.toFixed(0)}% of ${takeTitle(take)}?` : `Move ${e.movePct.toFixed(0)}% of this call?`}</Text>
      {firstSentence ? <Text style={[type.small, { color: colors.ink }]}>{firstSentence}</Text> : null}
      <View style={s.changes}>
        {changes.map((c, i) => (
          <View key={c.id} style={[s.change, i > 0 && s.line]} accessible accessibilityLabel={`${label(c.id)}, ${c.from === 0 ? 'new' : `${c.from}%`} to ${c.to}%`}>
            <Text style={[s.name, oneLine]} numberOfLines={1}>{label(c.id)}</Text>
            <Text style={[type.small, s.pct]}>{c.from === 0 ? 'New' : `${c.from}%`}</Text>
            <Icon name="arrow-right" size={12} color={colors.faint} />
            <Text style={[s.to, s.pct, { color: c.to > c.from ? colors.gain : colors.loss }]}>{c.to}%</Text>
          </View>
        ))}
      </View>
      <Text style={type.meta}>About {usd((e.movePct / 100) * take.valueUsd, { cents: false })} moves. {reason(take, changes)}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Not now" variant="secondary" disabled={pending} style={s.button} onPress={() => answer(take.id, e.proposalId, false)} />
        <Button label={pending ? 'Working…' : 'Approve'} disabled={pending} style={s.button} onPress={() => answer(take.id, e.proposalId, true)} />
      </View>
    </>
  );
  if (inline) return <View style={s.inline}>{body}</View>;
  return (
    <Group style={s.card}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.accentSoft }]} />
      {body}
    </Group>
  );
}

const s = StyleSheet.create({
  card: { padding: space.lg, gap: space.sm, borderColor: colors.accentEdge },
  inline: { padding: space.md, gap: space.sm, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  badge: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  changes: { backgroundColor: colors.card, borderRadius: radius.sm, paddingHorizontal: space.md },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  pct: { minWidth: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
  to: { fontFamily: fonts.bodySemi, fontSize: 14 },
  button: { flex: 1, height: 44, borderRadius: radius.md },
});
