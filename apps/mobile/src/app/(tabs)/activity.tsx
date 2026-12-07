import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RULES, assetById, describeEvent, type TakeEvent } from '@called-it/shared';
import { takeTitle } from '@/lib/themes';
import { Button, Card, SectionLabel, Screen, TabHeader } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { useStore } from '@/state/store';
import { mockActivity, proposalFor, timeAgo } from '@/lib/mockActivity';
import { colors, radius, space, type } from '@/lib/theme';

const nameOf = (id: string) => assetById(id)?.name ?? id;

type Answer = 'approved' | 'declined';

export default function Activity() {
  const { takes, resetDraft } = useStore();
  const events = useMemo(() => mockActivity(takes), [takes]);
  // Mock only: answers live here until /autopilot approvals exist (step 5).
  const [answers, setAnswers] = useState<Record<string, Answer>>({});

  const asks = events.filter((e): e is Extract<TakeEvent, { type: 'rebalance.approval_requested' }> => e.type === 'rebalance.approval_requested' && !answers[e.proposalId]);
  const timeline = events.filter((e) => e.type !== 'rebalance.approval_requested' || answers[e.proposalId]);

  return (
    <Screen tabBar>
      <TabHeader title="Activity" />

      {takes.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: space.xxl }}>
          <View style={s.emptyIcon}><Icon name="bell" size={24} color={colors.muted} /></View>
          <Text style={type.h3}>Nothing yet</Text>
          <Text style={[type.small, { textAlign: 'center' }]}>Once you make a call, every move the agent makes shows up here.</Text>
          <Button label="Make a call" style={{ alignSelf: 'stretch', marginTop: space.sm }} onPress={() => { resetDraft(); router.push('/take/new'); }} />
        </Card>
      ) : (
        <>
          {asks.length > 0 && (
            <View style={{ gap: space.md }}>
              <SectionLabel>Needs you</SectionLabel>
              {asks.map((e) => {
                const take = takes.find((t) => t.id === e.takeId)!;
                const before = take.portfolio.holdings;
                const after = proposalFor(take);
                const changes = after
                  .map((h) => ({ id: h.assetId, from: before.find((b) => b.assetId === h.assetId)?.weight ?? 0, to: h.weight }))
                  .filter((c) => c.from !== c.to);
                return (
                  <Card key={e.id} style={{ borderColor: colors.accent, borderWidth: 1.5, borderRadius: 24 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <Icon name="bolt" size={16} color={colors.accent} />
                      <Text style={[type.label, { color: colors.accent, fontSize: 12 }]}>Agent · {timeAgo(e.at)}</Text>
                    </View>
                    <Text style={type.h3} numberOfLines={2}>Move {e.movePct.toFixed(0)}% of {takeTitle(take)}?</Text>
                    <View style={{ gap: 6 }}>
                      {changes.map((c) => (
                        <View key={c.id} style={s.changeRow}>
                          <Text style={[type.body, { flex: 1 }]}>{nameOf(c.id)}</Text>
                          <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{c.from}%</Text>
                          <Icon name="arrow-right" size={14} color={colors.faint} />
                          <Text style={[type.h3, { fontSize: 14, fontVariant: ['tabular-nums'] }]}>{c.to}%</Text>
                        </View>
                      ))}
                    </View>
                    {e.why && <Text style={type.body}>{e.why}</Text>}
                    <Text style={type.small}>
                      Passed the safety rules.{' '}
                      {take.autopilot.askEveryChange
                        ? 'You asked to approve every change.'
                        : `It’s over your ${take.autopilot.maxMovePct ?? RULES.askAboveMovePct}% limit, so it needs your OK.`}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: space.sm }}>
                      <Button label="Not now" variant="secondary" style={{ flex: 1, height: 46 }} onPress={() => setAnswers((a) => ({ ...a, [e.proposalId]: 'declined' }))} />
                      <Button label="Approve" style={{ flex: 1, height: 46 }} onPress={() => setAnswers((a) => ({ ...a, [e.proposalId]: 'approved' }))} />
                    </View>
                  </Card>
                );
              })}
            </View>
          )}

          <View style={{ gap: space.md }}>
            <SectionLabel>Timeline</SectionLabel>
            <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
              {timeline.map((e, i) => {
                const take = takes.find((t) => t.id === e.takeId);
                const answered = e.type === 'rebalance.approval_requested' ? answers[e.proposalId] : undefined;
                const text = answered === 'approved' ? 'You approved the change. Rebalancing now.' : answered === 'declined' ? 'You said no to the change' : describeEvent(e, nameOf);
                const look = LOOK[e.type] ?? LOOK.default;
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => take && router.push(`/take/${take.id}`)}
                    disabled={!take}
                    accessibilityRole="button"
                    accessibilityLabel={`${text}${take ? `, ${takeTitle(take)}` : ''}, ${timeAgo(e.at)}`}
                    style={({ pressed }) => [s.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}
                  >
                    <View style={s.dot}><Icon name={look.icon} size={17} color={look.fg} /></View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.body, { fontSize: 14 }]}>{text}</Text>
                      {'why' in e && e.why && !answered && <Text style={[type.small, { color: colors.muted }]}>{e.why}</Text>}
                      {take && <Text style={type.small} numberOfLines={1}>{takeTitle(take)}</Text>}
                    </View>
                    <Text style={[type.small, { fontSize: 12, fontVariant: ['tabular-nums'] }]}>{timeAgo(e.at)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const LOOK: Record<string, { icon: IconName; bg: string; fg: string }> = {
  'take.created': { icon: 'flag', bg: colors.accentSoft, fg: colors.accent },
  'take.invested': { icon: 'dollar', bg: colors.gainSoft, fg: colors.gain },
  'rebalance.executed': { icon: 'bolt', bg: colors.accentSoft, fg: colors.accent },
  'rebalance.approval_requested': { icon: 'check', bg: colors.gainSoft, fg: colors.gain },
  'take.challenged': { icon: 'flag', bg: colors.lossSoft, fg: colors.loss },
  default: { icon: 'bell', bg: colors.bg, fg: colors.muted },
};

const s = StyleSheet.create({
  emptyIcon: { alignItems: 'center', justifyContent: 'center' },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.bg, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  dot: { width: 22, alignItems: 'center', justifyContent: 'center' },
});
