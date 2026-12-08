import { useState } from 'react';
import { Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { AutopilotSettings } from '@called-it/shared';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Button, Screen, TopBar } from '@/components/ui';
import { GuardrailSettings } from '@/components/Guardrails';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { type } from '@/lib/theme';

/**
 * The agent's settings for one call you hold, your own or one you backed. Same controls
 * as when you invested; a backed call is your own copy, so the caller's call is untouched.
 */
function AgentSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { takes, setTakeAutopilot } = useStore();
  const take = takes.find((t) => t.id === id);
  const [a, setA] = useState<AutopilotSettings | null>(take?.autopilot ?? null);

  if (!take || !a) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h1} accessibilityRole="header">The agent</Text>
        <Text style={type.body}>That call isn’t in your list anymore.</Text>
      </Screen>
    );
  }

  const changed = JSON.stringify(a) !== JSON.stringify(take.autopilot);
  const save = () => {
    setTakeAutopilot(take.id, a);
    router.back();
  };

  return (
    <Screen footer={<Button label={changed ? 'Save' : 'Done'} onPress={changed ? save : () => router.back()} />}>
      <TopBar />
      <Text style={type.h1} accessibilityRole="header">The agent</Text>
      <Text style={type.small}>
        For {takeTitle(take)}
        {take.copiedFromId ? ' · your copy only' : ''}
      </Text>

      <GuardrailSettings value={a} onChange={(patch) => setA((cur) => (cur ? { ...cur, ...patch } : cur))} />

    </Screen>
  );
}

export default function AgentSettingsScreen() {
  return (
    <NeedsAccount>
      <AgentSettings />
    </NeedsAccount>
  );
}
