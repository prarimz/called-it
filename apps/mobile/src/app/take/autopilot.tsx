import { router } from 'expo-router';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Text } from 'react-native';
import { Button, Screen, TopBar } from '@/components/ui';
import { GuardrailSettings } from '@/components/Guardrails';
import { useStore } from '@/state/store';
import { usd } from '@/lib/format';
import { type } from '@/lib/theme';

/** Last step before investing: how the agent may act on this call, and its limits. */
function Autopilot() {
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
      <TopBar />

      <Text style={type.h1} accessibilityRole="header">The agent</Text>

      <GuardrailSettings value={a} onChange={(patch) => updateDraft({ autopilot: { ...a, ...patch } })} />
    </Screen>
  );
}

export default function AutopilotScreen() {
  return (
    <NeedsAccount>
      <Autopilot />
    </NeedsAccount>
  );
}
