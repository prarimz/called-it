import { useCallback, useMemo, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RULES, assetById, describeEvent, type TakeEvent } from '@called-it/shared';
import { takeTitle } from '@/lib/themes';
import { Button, Card, SectionLabel, Screen, TabHeader } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { useStore } from '@/state/store';
import { mockActivity, proposalFor, timeAgo } from '@/lib/mockActivity';
import { askForNotifications, markAlertsSeen, notificationPermission, refreshAlerts, useAlerts } from '@/lib/alerts';
import { answerAgent } from '@/lib/sync';
import { WeeklyRecap } from '@/components/WeeklyRecap';
import { track } from '@/lib/telemetry';
import { colors, fonts, radius, space, type, oneLine, row as rowH } from '@/lib/theme';

const nameOf = (id: string) => assetById(id)?.name ?? id;

type Answer = 'approved' | 'declined';

function Activity() {
  const { takes, resetDraft, setTakeHoldings } = useStore();
  const alerts = useAlerts();
  // Signed in: the real agent's events from the API, plus when each call was made and funded.
  // Demo/offline: a sample timeline built from your calls.
  const events = useMemo<TakeEvent[]>(() => {
    if (!alerts.real) return mockActivity(takes);
    const own = alerts.events.filter((e) => takes.some((t) => t.id === e.takeId));
    const made = takes.flatMap((t): TakeEvent[] => [
      { id: `${t.id}-c`, takeId: t.id, at: t.createdAt, type: 'take.created', text: t.text, copiedFromId: t.copiedFromId },
      { id: `${t.id}-i`, takeId: t.id, at: t.entry?.at ?? t.createdAt, type: 'take.invested', amountUsd: t.investedUsd, holdings: t.portfolio.holdings },
    ]);
    return [...own, ...made].sort((a, b) => b.at.localeCompare(a.at));
  }, [alerts.real, alerts.events, takes]);
  // Answers given on this screen (the API's next refresh confirms them).
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [perm, setPerm] = useState(notificationPermission);

  useFocusEffect(
    useCallback(() => {
      void refreshAlerts();
      markAlertsSeen();
    }, []),
  );

  const waiting = (pid: string) => (alerts.real ? alerts.pending.has(pid) : true) && !answers[pid];
  const asks = events.filter((e): e is Extract<TakeEvent, { type: 'rebalance.approval_requested' }> => e.type === 'rebalance.approval_requested' && waiting(e.proposalId));
  const timeline = events.filter((e) => e.type !== 'rebalance.approval_requested' || !waiting(e.proposalId));

  const answer = async (takeId: string, pid: string, approve: boolean) => {
    track(approve ? 'agent_approve' : 'agent_decline');
    if (alerts.real) {
      setBusy(pid);
      const r = await answerAgent(takeId, pid, approve);
      setBusy(null);
      if (!r) return;
      if (r.holdings) setTakeHoldings(takeId, r.holdings);
      void refreshAlerts();
    }
    setAnswers((a) => ({ ...a, [pid]: approve ? 'approved' : 'declined' }));
  };

  return (
    <Screen tabBar>
      <TabHeader title="Activity" />

      {takes.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: space.xxl }}>
          <View style={s.emptyIcon}><Icon name="bell" size={24} color={colors.muted} /></View>
          <Text style={type.h3}>Nothing yet</Text>
          <Text style={[type.small, { textAlign: 'center' }]}>Every move the agent makes shows up here.</Text>
          <Button label="Make a call" style={{ alignSelf: 'stretch', marginTop: space.sm }} onPress={() => { resetDraft(); router.push('/take/new'); }} />
        </Card>
      ) : (
        <>
          <WeeklyRecap takes={takes} />

          {asks.length > 0 && (
            <View style={{ gap: space.md }}>
              <SectionLabel>Needs you</SectionLabel>
              {asks.map((e) => {
                const take = takes.find((t) => t.id === e.takeId);
                if (!take) return null;
                const before = e.from ?? take.portfolio.holdings;
                const after = e.to ?? proposalFor(take);
                // Everything in either mix, so added and dropped holdings both show.
                const changes = [...after, ...before.filter((b) => !after.some((h) => h.assetId === b.assetId))]
                  .map((h) => ({ id: h.assetId, from: before.find((b) => b.assetId === h.assetId)?.weight ?? 0, to: after.find((a) => a.assetId === h.assetId)?.weight ?? 0 }))
                  .filter((c) => c.from !== c.to);
                const label = (id: string) => (e.type === 'rebalance.approval_requested' && e.names?.[id]) || nameOf(id);
                return (
                  <Card key={e.id} style={{ borderRadius: 20 }}>
                    <View style={{ gap: space.xs }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Icon name="bolt" size={14} color={colors.accent} />
                        <Text style={[type.label, s.meta, { color: colors.accent }]}>Agent · {timeAgo(e.at)}</Text>
                      </View>
                      <Text style={type.h3} numberOfLines={2} accessibilityRole="header">Move {e.movePct.toFixed(0)}% of {takeTitle(take)}?</Text>
                      {e.why && <Text style={[type.small, { color: colors.ink }]}>{e.why}</Text>}
                    </View>
                    <View style={{ gap: space.xs }}>
                      {changes.map((c) => (
                        <View key={c.id} style={s.changeRow} accessible accessibilityLabel={`${label(c.id)}, ${c.from === 0 ? 'new' : `${c.from}%`} to ${c.to}%`}>
                          <Text style={[type.body, oneLine, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{label(c.id)}</Text>
                          <Text style={[type.small, s.pct]}>{c.from === 0 ? "New" : `${c.from}%`}</Text>
                          <Icon name="arrow-right" size={14} color={colors.faint} />
                          <Text style={[type.h3, s.pct, { fontSize: 14 }]}>{c.to}%</Text>
                        </View>
                      ))}
                    </View>
                    <Text style={type.small}>
                      {take.autopilot.askEveryChange
                        ? 'You approve every change.'
                        : `Over your ${take.autopilot.maxMovePct ?? RULES.askAboveMovePct}% limit.`}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: space.sm }}>
                      <Pressable disabled={busy === e.proposalId} onPress={() => answer(take.id, e.proposalId, false)} accessibilityRole="button" style={({ pressed }) => [s.notNow, pressed && { opacity: 0.7 }]}>
                        <Text style={[type.h3, { fontSize: 15 }]}>Not now</Text>
                      </Pressable>
                      <Button label={busy === e.proposalId ? 'Working…' : 'Approve'} disabled={busy === e.proposalId} style={{ flex: 1, flexBasis: 0, height: 46, borderRadius: radius.md }} onPress={() => answer(take.id, e.proposalId, true)} />
                    </View>
                  </Card>
                );
              })}
            </View>
          )}

          {alerts.real && perm === 'default' && (
            <Pressable
              onPress={async () => setPerm(await askForNotifications())}
              accessibilityRole="button"
              style={({ pressed }) => [s.alertsRow, pressed && { opacity: 0.7 }]}
            >
              <Icon name="bell" size={18} color={colors.accent} />
              <Text style={[type.body, { flex: 1, fontSize: 15 }]}>Get alerts in this browser</Text>
              <Text style={[type.small, { color: colors.accent }]}>Turn on</Text>
            </Pressable>
          )}

          <View style={{ gap: space.md }}>
            <SectionLabel>Timeline</SectionLabel>
            {byDay(timeline).map(([day, items]) => (
              <View key={day} style={{ gap: space.xs }}>
                <Text style={s.day}>{day}</Text>
                <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
              {items.map((e, i) => {
                const take = takes.find((t) => t.id === e.takeId);
                const answered = e.type === 'rebalance.approval_requested' ? answers[e.proposalId] : undefined;
                const text = answered === 'approved' ? 'You approved the change' : answered === 'declined' ? 'You declined the change' : describeEvent(e, nameOf);
                const look = LOOK[e.type] ?? LOOK.default;
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => take && router.push(`/take/${take.id}`)}
                    disabled={!take}
                    accessibilityRole={take ? 'button' : undefined}
                    accessibilityLabel={`${text}${take ? `, ${takeTitle(take)}` : ''}, ${timeAgo(e.at)}`}
                    style={({ pressed }) => [s.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}
                  >
                    <View style={[s.dot, { backgroundColor: look.bg }]}><Icon name={look.icon} size={14} color={look.fg} /></View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]}>{text}</Text>
                      {'why' in e && e.why && !answered && <Text style={[type.small, { color: colors.muted }]}>{e.why}</Text>}
                      {take && <Text style={[type.small, oneLine]} numberOfLines={1}>{takeTitle(take)}</Text>}
                    </View>
                    <Text style={[type.small, s.meta, oneLine]}>{timeOf(e.at)}</Text>
                  </Pressable>
                );
              })}
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

/** Groups events (newest first) under Today, Yesterday, or the date. */
function byDay(events: TakeEvent[]): [string, TakeEvent[]][] {
  const groups = new Map<string, TakeEvent[]>();
  const key = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  for (const e of events) {
    const k = key(e.at);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups];
}

/** Time of day for today/yesterday rows; the day header already says which day. */
function timeOf(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return timeAgo(iso);
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const LOOK: Record<string, { icon: IconName; bg: string; fg: string }> = {
  'take.created': { icon: 'flag', bg: colors.accentSoft, fg: colors.accent },
  'take.invested': { icon: 'dollar', bg: colors.gainSoft, fg: colors.gain },
  'rebalance.executed': { icon: 'bolt', bg: colors.accentSoft, fg: colors.accent },
  'rebalance.approval_requested': { icon: 'check', bg: colors.gainSoft, fg: colors.gain },
  'take.challenged': { icon: 'flag', bg: colors.lossSoft, fg: colors.loss },
  'rebalance.approved': { icon: 'check', bg: colors.accentSoft, fg: colors.accent },
  'rebalance.declined': { icon: 'x', bg: colors.bg, fg: colors.muted },
  'guard.take_profit': { icon: 'flag', bg: colors.gainSoft, fg: colors.gain },
  'guard.gain_lock': { icon: 'shield', bg: colors.gainSoft, fg: colors.gain },
  'guard.stop_loss': { icon: 'trend-down', bg: colors.lossSoft, fg: colors.loss },
  'guard.hard_stop': { icon: 'trend-down', bg: colors.lossSoft, fg: colors.loss },
  default: { icon: 'bell', bg: colors.bg, fg: colors.muted },
};

const s = StyleSheet.create({
  emptyIcon: { alignItems: 'center', justifyContent: 'center' },
  alertsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.bg, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, ...rowH.twoLine },
  // Same height as the first text line so the icon sits on it when the text wraps.
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  day: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, color: colors.muted },
  notNow: { flex: 1, flexBasis: 0, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  meta: { fontSize: 12, lineHeight: 20, fontVariant: ['tabular-nums'] },
  pct: { minWidth: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

export default function ActivityScreen() {
  return (
    <NeedsAccount>
      <Activity />
    </NeedsAccount>
  );
}
