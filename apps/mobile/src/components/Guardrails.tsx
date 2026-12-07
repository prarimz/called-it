import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { RULES, type AssetClass, type AutopilotSettings } from '@called-it/shared';
import { Icon } from './Icon';
import { colors, fonts, space } from '@/lib/theme';

/**
 * The agent's guardrails as a short settings list. What you set goes to the rules
 * engine (decideRebalance), which enforces it in code: the AI proposes, the rules decide.
 */

const NEVER: { cls: AssetClass; word: string }[] = [
  { cls: 'Crypto', word: 'Crypto' },
  { cls: 'Prediction', word: 'Predictions' },
  { cls: 'Commodity', word: 'Commodities' },
];
const MOVES = [5, 10, 20];
const DROPS = [5, 8, 15];
// Exit rules: 0 = off.
const PROFITS = [0, 25, 50, 100];
const LOSSES = [0, 10, 20, 30];
const next = <T,>(list: T[], v: T) => list[(list.indexOf(v) + 1) % list.length];

export function GuardrailSettings({ value, onChange }: { value: AutopilotSettings; onChange: (patch: Partial<AutopilotSettings>) => void }) {
  const a = value;
  const move = a.maxMovePct ?? RULES.askAboveMovePct;
  const drop = a.pauseOnDropPct ?? RULES.dailyDrawdownPausePct;
  const tp = a.takeProfitPct ?? 0;
  const sl = a.stopLossPct ?? 0;
  const never = a.neverBuy ?? [];
  const toggleNever = (cls: AssetClass) => onChange({ neverBuy: never.includes(cls) ? never.filter((c) => c !== cls) : [...never, cls] });

  return (
    <View style={{ gap: space.lg }}>
      <View style={s.list}>
        <Row label="Turn on"><Switch value={a.enabled} onChange={(enabled) => onChange({ enabled })} label="Autopilot" /></Row>
        {a.enabled && (
          <>
            <Row label="Ask before every change"><Switch value={!!a.askEveryChange} onChange={(askEveryChange) => onChange({ askEveryChange })} label="Ask before every change" /></Row>
            {!a.askEveryChange && (
              <Row label="Changes on its own up to"><Cycle value={`${move}%`} onPress={() => onChange({ maxMovePct: next(MOVES, move) })} label={`Changes on its own up to ${move}%`} /></Row>
            )}
            <Row label="Pause if down in a day"><Cycle value={`${drop}%`} onPress={() => onChange({ pauseOnDropPct: next(DROPS, drop) })} label={`Pause if down ${drop}% in a day`} /></Row>
            <Row label="Take profit at"><Cycle value={tp ? `+${tp}%` : 'Off'} onPress={() => onChange({ takeProfitPct: next(PROFITS, tp) })} label={`Take profit at ${tp ? `+${tp}%` : 'off'}`} /></Row>
            <Row label="Get out at"><Cycle value={sl ? `−${sl}%` : 'Off'} onPress={() => onChange({ stopLossPct: next(LOSSES, sl) })} label={`Get out at ${sl ? `minus ${sl}%` : 'off'}`} /></Row>
            <Row label="Alert on bad news"><Switch value={a.alertOnChallenge} onChange={(alertOnChallenge) => onChange({ alertOnChallenge })} label="Alert on bad news" /></Row>
            <View style={[s.row, s.rowLine, { flexDirection: 'column', alignItems: 'stretch', gap: space.sm }]}>
              <Text style={s.label}>Never buy</Text>
              <View style={s.chips}>
                {NEVER.map((n) => {
                  const on = never.includes(n.cls);
                  return (
                    <Pressable key={n.cls} onPress={() => toggleNever(n.cls)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`Never buy ${n.word}`} style={[s.chip, on && s.chipOn]}>
                      <Text style={[s.chipText, on && { color: colors.white }]}>{n.word}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}
      </View>

      <AlwaysOn />
    </View>
  );
}

/** The fixed limits, in one line. */
export function AlwaysOn() {
  return (
    <Text style={s.fine}>
      It can never withdraw money, and makes at most {RULES.maxRebalancesPerWeek} changes a week.{' '}
      <Text onPress={() => router.push('/agent')} accessibilityRole="link" style={{ color: colors.accent, fontFamily: fonts.bodySemi }}>What it can do</Text>
    </Text>
  );
}

/** One-line summary of a call's guardrails, for the call page. */
export function guardrailSummary(a: AutopilotSettings): string {
  if (!a.enabled) return 'Off';
  const parts = [
    a.askEveryChange ? 'Asks first' : `Up to ${a.maxMovePct ?? RULES.askAboveMovePct}% on its own`,
    `pauses at −${a.pauseOnDropPct ?? RULES.dailyDrawdownPausePct}%`,
  ];
  const never = (a.neverBuy ?? []).map((c) => NEVER.find((n) => n.cls === c)?.word.toLowerCase() ?? c.toLowerCase());
  if (never.length) parts.push(`no ${never.join(', ')}`);
  if (a.takeProfitPct) parts.push(`sell at +${a.takeProfitPct}%`);
  if (a.stopLossPct) parts.push(`out at −${a.stopLossPct}%`);
  return parts.join(' · ');
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={[s.row, s.rowLine]}>
      <Text style={s.label}>{label}</Text>
      {children}
    </View>
  );
}

/** Tap to step through the options (5% → 10% → 20%). */
function Cycle({ value, onPress, label }: { value: string; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}. Tap to change`} hitSlop={10} style={({ pressed }) => [s.cycle, pressed && { opacity: 0.6 }]}>
      <Text style={s.cycleText}>{value}</Text>
      <Icon name="chevron-right" size={14} color={colors.faint} />
    </Pressable>
  );
}

function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" aria-checked={value} accessibilityLabel={label} hitSlop={8} style={[s.track, value && s.trackOn]}>
      <View style={[s.knob, value && { transform: [{ translateX: 20 }] }]} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 56, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  label: { fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  cycle: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  cycleText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.accent, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', gap: space.sm },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  fine: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: colors.line },
  trackOn: { backgroundColor: colors.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, boxShadow: '0 1px 3px rgba(0,0,0,0.2)' },
});
