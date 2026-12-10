import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { RULES, type AssetClass, type AutopilotSettings } from '@called-it/shared';
import { Icon } from './Icon';
import { colors, fonts, radius, space, oneLine, row as rowH } from '@/lib/theme';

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
        <SwitchRow label="Let the agent manage it" value={a.enabled} onChange={(enabled) => onChange({ enabled })} />
        {a.enabled && (
          <>
            <SwitchRow label="Ask before every change" value={!!a.askEveryChange} onChange={(askEveryChange) => onChange({ askEveryChange })} />
            {!a.askEveryChange && (
              <CycleRow label="Changes on its own up to" value={`${move}%`} onPress={() => onChange({ maxMovePct: next(MOVES, move) })} />
            )}
            <CycleRow label="Pause if down in a day" value={`${drop}%`} onPress={() => onChange({ pauseOnDropPct: next(DROPS, drop) })} />
            <CycleRow label="Take profit at" value={tp ? `+${tp}%` : 'Off'} onPress={() => onChange({ takeProfitPct: next(PROFITS, tp) })} />
            <CycleRow label="Get out at" value={sl ? `−${sl}%` : 'Off'} spoken={sl ? `minus ${sl}%` : 'off'} onPress={() => onChange({ stopLossPct: next(LOSSES, sl) })} />
            <SwitchRow label="Alert on bad news" value={a.alertOnChallenge} onChange={(alertOnChallenge) => onChange({ alertOnChallenge })} />
            <View style={[s.row, s.rowLine, s.rowStack]}>
              <Text style={s.label}>Never buy</Text>
              <View style={s.chips}>
                {NEVER.map((n) => {
                  const on = never.includes(n.cls);
                  return (
                    <Pressable
                      key={n.cls}
                      onPress={() => toggleNever(n.cls)}
                      accessibilityRole="checkbox"
                      aria-checked={on}
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`Never buy ${n.word}`}
                      hitSlop={{ top: 4, bottom: 4 }}
                      style={({ pressed }) => [s.chip, on && s.chipOn, pressed && s.pressed]}
                    >
                      <Text style={[s.chipText, oneLine, on && { color: colors.onPrimary }]}>{n.word}</Text>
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

/** A settings row where the whole row is the control, like iOS Settings. */
function Row({ label, children, ...press }: { label: string; children: ReactNode; onPress: () => void; accessibilityRole: 'switch' | 'button'; accessibilityLabel: string; checked?: boolean }) {
  const { checked, ...rest } = press;
  return (
    <Pressable
      {...rest}
      {...(checked !== undefined ? { 'aria-checked': checked, accessibilityState: { checked } } : null)}
      style={({ pressed }) => [s.row, s.rowLine, pressed && s.rowPressed]}
    >
      <Text style={s.label}>{label}</Text>
      {children}
    </Pressable>
  );
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row label={label} onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityLabel={label} checked={value}>
      <View style={[s.track, value && s.trackOn]}>
        <View style={[s.knob, value && s.knobOn]} />
      </View>
    </Row>
  );
}

/** Tap to step through the options (5% → 10% → 20%). */
function CycleRow({ label, value, spoken, onPress }: { label: string; value: string; spoken?: string; onPress: () => void }) {
  return (
    <Row label={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${spoken ?? value}. Tap to change`}>
      <View style={s.cycle}>
        <Text style={[s.cycleText, oneLine]}>{value}</Text>
        <Icon name="chevron-right" size={14} color={colors.faint} />
      </View>
    </Row>
  );
}

const s = StyleSheet.create({
  list: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, ...rowH.compact },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowStack: { flexDirection: 'column', alignItems: 'stretch', gap: space.md },
  rowPressed: { opacity: 0.6 },
  pressed: { opacity: 0.7 },
  label: { flexShrink: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  cycle: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 },
  cycleText: { minWidth: 36, textAlign: 'right', fontFamily: fonts.bodySemi, fontSize: 16, color: colors.accent, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  fine: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  track: { flexShrink: 0, width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: colors.line },
  trackOn: { backgroundColor: colors.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, boxShadow: '0 1px 3px rgba(0,0,0,0.2)' },
  knobOn: { transform: [{ translateX: 20 }] },
});
