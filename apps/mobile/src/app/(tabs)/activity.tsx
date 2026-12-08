import { useCallback, useMemo, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RULES, assetById, type TakeEvent } from '@called-it/shared';
import { takeTitle } from '@/lib/themes';
import { Avatar, Group, Button, Card, EmptyState, SectionLabel, Screen, TabHeader, TextTabs } from '@/components/ui';
import { socialEvents, type SocialEvent } from '@/lib/social';
import { Icon } from '@/components/Icon';
import { DayGroups } from '@/components/DayGroups';
import { EventRow, EventSheet, hasDetail } from '@/components/EventRow';
import { useCallEvents } from '@/lib/events';
import { useStore } from '@/state/store';
import { proposalFor, timeAgo } from '@/lib/mockActivity';
import { askForNotifications, eventText, markAlertsSeen, notificationPermission, refreshAlerts, useAlerts } from '@/lib/alerts';
import { answerAgent } from '@/lib/sync';
import { WeeklyRecap } from '@/components/WeeklyRecap';
import { colors, fonts, radius, space, type, oneLine, row as rowH } from '@/lib/theme';

const nameOf = (id: string) => assetById(id)?.name ?? id;

type Answer = 'approved' | 'declined';

type Filter = 'all' | 'agent' | 'people';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'agent', label: 'Agent' },
  { key: 'people', label: 'People' },
];

type Item = { kind: 'agent'; e: TakeEvent; at: string } | { kind: 'people'; e: SocialEvent; at: string };

function Activity() {
  const { takes, resetDraft, user, trending, resolved, following, watching } = useStore();
  const params = useLocalSearchParams<{ filter?: string; call?: string }>();
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.key === params.filter) ? (params.filter as Filter) : 'all');
  const social = useMemo(() => socialEvents({ me: user?.handle, takes, trending, resolved, following, watching }), [user?.handle, takes, trending, resolved, following, watching]);
  const alerts = useAlerts();
  // Signed in: the real agent's events from the API, plus when each call was made and funded.
  // Demo/offline: a sample timeline built from your calls.
  const allEvents = useCallEvents();
  // Opened from a call's History: just that call, with a chip to clear it.
  const [callId, setCallId] = useState<string | undefined>(params.call);
  const callTake = callId ? takes.find((t) => t.id === callId) : undefined;
  const events = callTake ? allEvents.filter((e) => e.takeId === callTake.id) : allEvents;
  const [open, setOpen] = useState<TakeEvent | null>(null);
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
  const agentItems: Item[] = events.filter((e) => e.type !== 'rebalance.approval_requested' || !waiting(e.proposalId)).map((e) => ({ kind: 'agent', e, at: e.at }));
  const peopleItems: Item[] = callTake ? [] : social.map((e) => ({ kind: 'people', e, at: e.at }));
  const timeline = (filter === 'agent' ? agentItems : filter === 'people' ? peopleItems : [...agentItems, ...peopleItems]).sort((a, b) => b.at.localeCompare(a.at));

  const answer = async (takeId: string, pid: string, approve: boolean) => {
    if (alerts.real) {
      setBusy(pid);
      const ok = await answerAgent(takeId, pid, approve);
      setBusy(null);
      if (!ok) return;
      void refreshAlerts();
    }
    setAnswers((a) => ({ ...a, [pid]: approve ? 'approved' : 'declined' }));
  };

  return (
    <Screen tabBar>
      <TabHeader title="Activity" />

      {takes.length === 0 && social.length === 0 ? (
        <EmptyState icon="bell" title="Nothing yet" body="Moves from your agent, new backers and calls from people you follow show up here." action={{ label: 'Make a call', onPress: () => { resetDraft(); router.push('/take/new'); } }} />
      ) : (
        <>
          {callTake ? (
            <Pressable onPress={() => { setCallId(undefined); router.setParams({ call: undefined }); }} accessibilityRole="button" accessibilityLabel={`Showing ${takeTitle(callTake)} only. Show everything`} style={({ pressed }) => [s.chip, pressed && { opacity: 0.6 }]}>
              <Text style={[s.chipText, oneLine]} numberOfLines={1}>{takeTitle(callTake)}</Text>
              <Icon name="x" size={14} color={colors.accent} />
            </Pressable>
          ) : (
            <TextTabs size={15} options={FILTERS} value={filter} onChange={setFilter} />
          )}

          {filter === 'all' && !callTake && takes.length > 0 && <WeeklyRecap takes={takes} />}

          {filter !== 'people' && asks.length > 0 && (
            <View style={{ gap: space.md }}>
              <SectionLabel>Needs you</SectionLabel>
              {asks.map((e) => {
                const take = takes.find((t) => t.id === e.takeId);
                if (!take) return null;
                const before = e.from ?? take.portfolio.holdings;
                const after = e.to ?? proposalFor(take);
                const changes = after
                  .map((h) => ({ id: h.assetId, from: before.find((b) => b.assetId === h.assetId)?.weight ?? 0, to: h.weight }))
                  .filter((c) => c.from !== c.to);
                return (
                  <Card key={e.id} style={{ borderColor: colors.accent, borderWidth: 1.5, borderRadius: 24 }}>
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
                        <View key={c.id} style={s.changeRow} accessible accessibilityLabel={`${nameOf(c.id)}, ${c.from}% to ${c.to}%`}>
                          <Text style={[type.body, oneLine, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{nameOf(c.id)}</Text>
                          <Text style={[type.small, s.pct]}>{c.from}%</Text>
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
                      <Button label="Not now" variant="secondary" disabled={busy === e.proposalId} style={{ flex: 1, height: 46 }} onPress={() => answer(take.id, e.proposalId, false)} />
                      <Button label={busy === e.proposalId ? 'Working…' : 'Approve'} disabled={busy === e.proposalId} style={{ flex: 1, height: 46 }} onPress={() => answer(take.id, e.proposalId, true)} />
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

          <DayGroups
            items={timeline}
            at={(item) => item.at}
            empty={<Text style={[type.small, { padding: space.lg }]}>{filter === 'people' ? 'Follow people to see their new calls and updates here.' : 'Nothing from the agent yet.'}</Text>}
            render={(item, first) => {
              if (item.kind === 'people') {
                const e = item.e;
                const take = e.takeId ? [...takes, ...trending, ...resolved].find((t) => t.id === e.takeId) : undefined;
                const go = () => (take ? router.push(`/take/${take.id}`) : router.push(`/maker/${e.who}`));
                return (
                  <Pressable key={e.id} onPress={go} accessibilityRole="button" accessibilityLabel={`@${e.who} ${e.text}${take ? `, ${takeTitle(take)}` : ''}, ${timeAgo(e.at)}`} style={({ pressed }) => [s.row, !first && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}>
                    <Avatar name={e.who} size={24} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]} numberOfLines={3}><Text style={{ fontFamily: fonts.bodySemi }}>@{e.who}</Text> {e.text}</Text>
                      {take && e.kind !== 'update' && <Text style={[type.small, oneLine]} numberOfLines={1}>{takeTitle(take)}</Text>}
                    </View>
                    <Text style={[type.small, s.meta, oneLine]}>{timeAgo(e.at)}</Text>
                  </Pressable>
                );
              }
              const e = item.e;
              const take = takes.find((t) => t.id === e.takeId);
              const answered = e.type === 'rebalance.approval_requested' ? answers[e.proposalId] : undefined;
              const text = answered === 'approved' ? 'You approved the change' : answered === 'declined' ? 'You declined the change' : eventText(e, nameOf, take);
              return (
                <EventRow key={e.id} e={e} take={take} first={first} text={text} showCall={!callTake} onPress={() => (hasDetail(e) ? setOpen(e) : take && router.push(`/take/${take.id}`))} />
              );
            }}
          />
          <EventSheet e={open} take={open ? takes.find((t) => t.id === open.takeId) : undefined} onClose={() => setOpen(null)} />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  alertsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.bg, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.lg, ...rowH.twoLine },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '100%', height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.accentSoft },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent, flexShrink: 1 },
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
