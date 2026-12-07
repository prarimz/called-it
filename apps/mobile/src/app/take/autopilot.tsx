import { router } from 'expo-router';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Text } from 'react-native';
import { Button, Screen, TopBar } from '@/components/ui';
import { GuardrailSettings } from '@/components/Guardrails';
import { useStore } from '@/state/store';
import { type } from '@/lib/theme';

/** Edits the agent's settings for the call being made, then goes back to the portfolio. */
function Autopilot() {
  const { draft, updateDraft } = useStore();
  const a = draft.autopilot;

  return (
    <Screen footer={<Button label="Done" onPress={() => router.back()} />}>
      <TopBar />

      <Text style={type.h1} accessibilityRole="header">Autopilot</Text>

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
