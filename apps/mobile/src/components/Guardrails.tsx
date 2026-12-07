import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RULES, type AssetClass, type AutopilotSettings } from '@called-it/shared';
import { Card, TextTabs, Toggle } from './ui';
import { Icon } from './Icon';
import { glassStyle } from './Glass';
import { colors, fonts, space, type } from '@/lib/theme';

/**
 * The agent's guardrails. What you set here goes to the rules engine
 * (decideRebalance), which enforces it in plain code: the AI proposes, the rules decide.
 */

const NEVER: { cls: AssetClass; label: string }[] = [
  { cls: 'Crypto', label: 'Crypto' },
  { cls: 'Prediction', label: 'Prediction markets' },
  { cls: 'Commodity', label: 'Commodities' },
];

/** Settings the user picks. */
export function GuardrailSettings({ value, onChange }: { value: AutopilotSettings; onChange: (patch: Partial<AutopilotSettings>) => void }) {
  const a = value;
  const off = !a.enabled;
  const never = a.neverBuy ?? [];
  const toggleNever = (cls: AssetClass) => onChange({ neverBuy: never.includes(cls) ? never.filter((c) => c !== cls) : [...never, cls] });

  return (
    <View style={{ gap: space.lg }}>
      <Card style={{ paddingVertical: space.sm }}>
        <Toggle icon="bolt" label="Autopilot" hint="Watches your call and suggests or makes changes" value={a.enabled} onChange={(enabled) => onChange({ enabled })} />
      </Card>

      <View style={[{ gap: space.md }, off && { opacity: 0.4 }]} pointerEvents={off ? 'none' : 'auto'}>
        <Text style={type.section}>How it acts</Text>
        <View style={s.modes} accessibilityRole="radiogroup">
          <Mode on={!!a.askEveryChange} title="Ask me first" body="Every change waits for your OK." onPress={() => onChange({ askEveryChange: true })} />
          <Mode on={!a.askEveryChange} title="Within my limits" body="Small changes happen; bigger ones ask." onPress={() => onChange({ askEveryChange: false })} />
        </View>

        <Text style={[type.section, { marginTop: space.sm }]}>Your guardrails</Text>
        <Card style={{ gap: space.lg }}>
          <Row title="Biggest change without asking" hint="Share of the call it can move on its own" disabled={!!a.askEveryChange}>
            <TextTabs size={15} options={[5, 10, 20].map((p) => ({ key: p, label: `${p}%` }))} value={a.maxMovePct ?? RULES.askAboveMovePct} onChange={(maxMovePct) => onChange({ maxMovePct })} />
          </Row>
          <View style={s.line} />
          <Row title="Pause if it drops in a day" hint="Stops and asks you before doing anything">
            <TextTabs size={15} options={[5, 8, 15].map((p) => ({ key: p, label: `${p}%` }))} value={a.pauseOnDropPct ?? RULES.dailyDrawdownPausePct} onChange={(pauseOnDropPct) => onChange({ pauseOnDropPct })} />
          </Row>
          <View style={s.line} />
          <Row title="Never buy" hint="It can still sell these if you already hold them">
            <View style={s.chips}>
              {NEVER.map((n) => {
                const on = never.includes(n.cls);
                return (
                  <Pressable key={n.cls} onPress={() => toggleNever(n.cls)} accessibilityRole="checkbox" aria-checked={on} style={({ pressed }) => [s.chip, on ? s.chipOn : glassStyle('thin'), pressed && { transform: [{ scale: 0.96 }] }]}>
                    {on ? <Icon name="x" size={12} color={colors.white} /> : null}
                    <Text style={[s.chipText, on && { color: colors.white }]}>{n.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Row>
        </Card>

        <Card style={{ paddingVertical: space.sm }}>
          <Toggle icon="check" label={`Cap any one holding at ${RULES.maxHoldingWeight}%`} hint="Keeps one bad pick from sinking the call" value={a.capHoldings} onChange={(capHoldings) => onChange({ capHoldings })} />
          <View style={s.line} />
          <Toggle icon="bell" label="Tell me when my call is challenged" hint="News or prices that point the other way" value={a.alertOnChallenge} onChange={(alertOnChallenge) => onChange({ alertOnChallenge })} />
        </Card>
      </View>

      <AlwaysOn />
    </View>
  );
}

/** Limits that are always on, whatever you pick. */
export function AlwaysOn() {
  const items = [
    'Never moves money out of your account or withdraws anything',
    `At most ${RULES.maxRebalancesPerWeek} changes a week, at least ${RULES.rebalanceCooldownHours}h apart`,
    `Won’t buy back something it sold at a loss for ${RULES.assetCooldownHours / 24} days`,
    `Never puts more than ${RULES.maxHoldingWeight}% in one holding or ${RULES.maxPredictionWeight}% in prediction markets`,
    'Every change passes our safety rules first; the AI can’t override them',
  ];
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>Always on</Text>
      {items.map((t) => (
        <View key={t} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Icon name="shield" size={15} color={colors.accent} />
          <Text style={[type.small, { flex: 1, color: colors.ink }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

/** One-line summary of a call's guardrails, for the call page. */
export function guardrailSummary(a: AutopilotSettings): string {
  if (!a.enabled) return 'Off. Nothing changes unless you do it.';
  const parts = [
    a.askEveryChange ? 'Asks before every change' : `Moves up to ${a.maxMovePct ?? RULES.askAboveMovePct}% on its own`,
    `pauses on a ${a.pauseOnDropPct ?? RULES.dailyDrawdownPausePct}% drop`,
  ];
  if (a.neverBuy?.length) parts.push(`never buys ${a.neverBuy.map((c) => (c === 'Prediction' ? 'prediction markets' : c.toLowerCase())).join(' or ')}`);
  return parts.join(' · ');
}

function Mode({ on, title, body, onPress }: { on: boolean; title: string; body: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" aria-checked={on} style={({ pressed }) => [s.mode, on && s.modeOn, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
      <Text style={s.modeTitle}>{title}</Text>
      <Text style={type.small}>{body}</Text>
    </Pressable>
  );
}

function Row({ title, hint, children, disabled }: { title: string; hint: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <View style={[{ gap: space.sm }, disabled && { opacity: 0.4 }]} pointerEvents={disabled ? 'none' : 'auto'}>
      <View style={{ gap: 2 }}>
        <Text style={type.h3}>{title}</Text>
        <Text style={type.small}>{hint}</Text>
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  modes: { flexDirection: 'row', gap: space.sm },
  mode: { flex: 1, gap: 4, padding: space.md, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  modeOn: { borderColor: colors.accent, borderWidth: 1.5, backgroundColor: colors.accentSoft },
  modeTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  line: { height: 1, backgroundColor: colors.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17 },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
});
