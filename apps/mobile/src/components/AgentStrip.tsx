import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Take } from '@called-it/shared';
import { Pulse } from './AskAgent';
import { Icon } from './Icon';
import { useAlerts } from '@/lib/alerts';
import { colors, fonts, space, oneLine } from '@/lib/theme';

const EVERY = 30 * 60_000;

/** One line on Home: the agent is watching your calls, when it last looked, and if anything needs you. */
export function AgentStrip({ takes }: { takes: Take[] }) {
  const alerts = useAlerts();
  const watching = takes.filter((t) => t.status === 'live' && t.autopilot.enabled);
  if (!watching.length) return null;
  const runs = alerts.real ? watching.map((t) => alerts.status[t.id]?.lastRunAt).filter((x): x is string => Boolean(x)) : [new Date(Math.floor(Date.now() / EVERY) * EVERY).toISOString()];
  const last = runs.sort().at(-1);
  const mins = last ? Math.max(0, Math.round((Date.now() - new Date(last).getTime()) / 60000)) : null;
  const needs = alerts.real ? watching.filter((t) => alerts.status[t.id]?.waiting).length : 0;
  const label = `Agent watching ${watching.length} call${watching.length === 1 ? '' : 's'}${mins === null ? '' : ` · checked ${mins < 1 ? 'just now' : `${mins}m ago`}`}`;

  return (
    <Pressable onPress={() => router.navigate('/activity')} accessibilityRole="button" accessibilityLabel={needs ? `${label}. ${needs} need you` : label} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
      <Pulse on />
      <Text style={[s.text, oneLine]} numberOfLines={1}>{label}</Text>
      {needs > 0 && (
        <View style={s.needs}>
          <Text style={s.needsText}>{needs} need{needs === 1 ? 's' : ''} you</Text>
        </View>
      )}
      <Icon name="chevron-right" size={16} color={colors.faint} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  text: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  needs: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: colors.accentSoft },
  needsText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
});
