import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { RULES } from '@called-it/shared';
import { Button, Card, Screen, TopBar, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, space, type } from '@/lib/theme';

export default function Autopilot() {
  const { draft, updateDraft, invest } = useStore();
  const a = draft.autopilot;
  const set = (patch: Partial<typeof a>) => updateDraft({ autopilot: { ...a, ...patch } });

  const start = () => {
    const t = invest();
    router.dismissAll();
    router.replace('/home');
    // Straight to the share card, like a receipt you want to show off.
    router.push(`/take/share?id=${t.id}&fresh=1`);
  };

  return (
    <Screen footer={<Button label={`Confirm and invest ${usd(draft.amount, { cents: false })}`} onPress={start} />}>
      <TopBar title="Autopilot" />

      <View style={{ gap: space.sm }}>
        <Text style={type.h1}>Let it run itself</Text>
        <Text style={[type.body, { color: colors.muted }]}>
          Autopilot checks your call every day and rebalances when the facts change. Every move passes our safety rules first.
        </Text>
      </View>

      <Card style={{ paddingVertical: space.sm }}>
        <Toggle icon="bolt" label="Autopilot" hint="Rebalance as news and prices change" value={a.enabled} onChange={(enabled) => set({ enabled })} />
        <View style={{ height: 1, backgroundColor: colors.line }} />
        <Toggle icon="shield" label={`Ask me before moves over ${RULES.askAboveMovePct}%`} hint="Small tweaks happen on their own" value={a.askBeforeBigMoves} onChange={(askBeforeBigMoves) => set({ askBeforeBigMoves })} disabled={!a.enabled} />
        <View style={{ height: 1, backgroundColor: colors.line }} />
        <Toggle icon="check" label={`Cap any one holding at ${RULES.maxHoldingWeight}%`} hint="Keeps one bad pick from sinking the call" value={a.capHoldings} onChange={(capHoldings) => set({ capHoldings })} />
        <View style={{ height: 1, backgroundColor: colors.line }} />
        <Toggle icon="bell" label="Alert me when my take is challenged" hint="News or prices that point the other way" value={a.alertOnChallenge} onChange={(alertOnChallenge) => set({ alertOnChallenge })} />
      </Card>

      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <Icon name="shield" size={16} color={colors.muted} />
        <Text style={[type.small, { flex: 1 }]}>You can change these or sell anytime. Your money stays in your name.</Text>
      </View>
    </Screen>
  );
}
