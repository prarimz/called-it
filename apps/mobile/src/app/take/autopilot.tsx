import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Screen, TopBar } from '@/components/ui';
import { GuardrailSettings } from '@/components/Guardrails';
import { useStore } from '@/state/store';
import { usd } from '@/lib/format';
import { colors, space, type } from '@/lib/theme';

/** Last step before investing: how the agent may act on this call, and its limits. */
export default function Autopilot() {
  const { draft, updateDraft, invest } = useStore();
  const a = draft.autopilot;

  const start = () => {
    const t = invest();
    router.dismissAll();
    router.replace('/home');
    // Straight to the share card, like a receipt you want to show off.
    router.push(`/take/share?id=${t.id}&fresh=1`);
  };

  return (
    <Screen footer={<Button label={`Invest ${usd(draft.amount, { cents: false })} practice money`} onPress={start} />}>
      <TopBar title="Autopilot" />

      <View style={{ gap: space.sm }}>
        <Text style={type.h1}>Set its guardrails</Text>
        <Text style={[type.body, { color: colors.muted }]}>
          The agent reads the news and checks your call every day. You decide how far it can go; our rules hold it to that.
        </Text>
      </View>

      <GuardrailSettings value={a} onChange={(patch) => updateDraft({ autopilot: { ...a, ...patch } })} />
    </Screen>
  );
}
