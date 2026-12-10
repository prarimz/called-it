import { router, useLocalSearchParams } from 'expo-router';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Text } from 'react-native';
import { Button, Screen, TopBar } from '@/components/ui';
import { GuardrailSettings } from '@/components/Guardrails';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { type } from '@/lib/theme';

/**
 * The agent's guardrails. With `?id=` it edits that live call; otherwise the call
 * being made (from the review screen), then goes back.
 */
function Autopilot() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { draft, updateDraft, takes, setTakeAutopilot } = useStore();
  const take = id ? takes.find((t) => t.id === id) : undefined;
  const a = take ? take.autopilot : draft.autopilot;

  return (
    <Screen footer={<Button label="Done" onPress={() => router.back()} />}>
      <TopBar />

      <Text style={type.h1} accessibilityRole="header">{take ? 'Guardrails' : 'Autopilot'}</Text>
      {take ? <Text style={type.small}>For {takeTitle(take)}. Changes apply from the agent’s next check.</Text> : null}

      <GuardrailSettings value={a} onChange={(patch) => (take ? setTakeAutopilot(take.id, { ...a, ...patch }) : updateDraft({ autopilot: { ...a, ...patch } }))} />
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
