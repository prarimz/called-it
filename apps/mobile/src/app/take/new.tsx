import { useEffect, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useCanGoBack } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { TAKE_TEXT, type Horizon, type Risk } from '@called-it/shared';
import { Button, ModalHeader, Screen, goBack } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { LogoStack } from '@/components/AssetLogo';
import { useStore } from '@/state/store';
import { resolveDate } from '@/lib/format';
import { clarifyTake } from '@/lib/api';
import { colors, fonts, radius, space, type as t, oneLine, row } from '@/lib/theme';
import { IDEAS } from '@/lib/ideas';

const HORIZONS: { key: Horizon; label: string }[] = [
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1yr', label: '1Y' },
  { key: '2yr', label: '2Y' },
];
const RISKS: Risk[] = ['Steady', 'Balanced', 'Bold'];

function NewTake() {
  const { draft, updateDraft } = useStore();
  const canGoBack = useCanGoBack();
  const ready = draft.text.trim().length >= TAKE_TEXT.minLength;
  const ends = resolveDate(new Date(), draft.horizon).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const [asking, setAsking] = useState(false);
  const [q, setQ] = useState<{ question: string; options: string[] } | null>(null);

  // Editing the take or its settings drops a question asked about the old version.
  useEffect(() => setQ(null), [draft.text, draft.horizon, draft.risk]);

  const go = (answer?: string) => {
    updateDraft({ chat: answer && q ? { question: q.question, answer } : undefined });
    router.push('/take/portfolio?generate=1');
  };
  // Ask first: one quick question when the take could go several ways.
  const build = async () => {
    setAsking(true);
    const r = await clarifyTake(draft.text, draft.horizon, draft.risk);
    setAsking(false);
    if (r.question) setQ(r);
    else go();
  };

  return (
    <Screen
      footer={
        q ? (
          <Button label="Build it now" variant="secondary" onPress={() => go()} />
        ) : (
          <Button label={asking ? 'Thinking…' : 'Build portfolio'} disabled={!ready || asking} onPress={build} />
        )
      }
    >
      <ModalHeader title="New call" onClose={canGoBack ? () => router.back() : null} />

      <View>
        <TextInput
          value={draft.text}
          onChangeText={(text) => updateDraft({ text })}
          placeholder="What do you think will happen?"
          placeholderTextColor={colors.faint}
          multiline
          autoFocus
          maxLength={TAKE_TEXT.maxLength}
          style={s.input}
          accessibilityLabel="Your call"
        />
        {draft.text.length > 0 && <Text style={s.count} accessibilityLabel={`${draft.text.length} of ${TAKE_TEXT.maxLength} characters`}>{draft.text.length.toLocaleString()}/{TAKE_TEXT.maxLength.toLocaleString()}</Text>}
      </View>

      <View style={s.settings}>
        <View style={s.setRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.setLabel}>Ends</Text>
            <Text style={s.setHint}>{ends}</Text>
          </View>
          <Seg label="Ends" options={HORIZONS} value={draft.horizon} onChange={(horizon) => updateDraft({ horizon })} />
        </View>
        <View style={[s.setRow, s.divider]}>
          <View style={{ flex: 1 }}>
            <Text style={s.setLabel}>Risk</Text>
          </View>
          <Seg label="Risk" options={RISKS.map((r) => ({ key: r, label: r }))} value={draft.risk} onChange={(risk) => updateDraft({ risk })} />
        </View>
      </View>

      {q && (
        <View style={s.ask}>
          <Text style={s.askQ} accessibilityRole="header" accessibilityLiveRegion="polite">{q.question}</Text>
          {[...q.options, 'Spread it across all of them'].map((o) => (
            <Pressable key={o} onPress={() => go(o)} accessibilityRole="button" style={({ pressed }) => [s.askOpt, pressed && { backgroundColor: colors.fill }]}>
              <Text style={s.askOptText}>{o}</Text>
              <Icon name="arrow-right" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      )}

      {!ready && (
        <View>
          <Text style={s.listHead} accessibilityRole="header">People are calling</Text>
          {IDEAS.map((idea, i) => (
            <Pressable key={idea.text} onPress={() => updateDraft({ text: idea.text })} accessibilityRole="button" accessibilityLabel={`${idea.text}, ${idea.backing.toLocaleString()} backing`} accessibilityHint="Fills in your call" style={({ pressed }) => [s.idea, i > 0 && s.divider, pressed && { opacity: 0.6 }]}>
              <View style={{ width: 52 }}><LogoStack ids={idea.ids} size={22} max={3} ring={colors.bg} /></View>
              <Text style={[s.ideaText, oneLine]} numberOfLines={1}>{idea.text}</Text>
              <Text style={[s.ideaCount, oneLine]}>{idea.backing.toLocaleString()} backing</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

/** Small inline text segments, right-aligned in a settings row. */
function Seg<T extends string>({ label, options, value, onChange }: { label: string; options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => [s.segItem, pressed && !on && { opacity: 0.6 }]} hitSlop={{ left: 6, right: 6 }}>
            <Text style={[s.segText, on && s.segTextOn]}>{o.label}</Text>
            <View style={[s.segLine, on && { backgroundColor: colors.ink }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  ask: { gap: 8 },
  askQ: { ...t.h2, marginBottom: space.xs },
  askOpt: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  askOptText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.ink },
  input: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 33, letterSpacing: -0.6, color: colors.ink, minHeight: 140, padding: 0, textAlignVertical: 'top', outlineStyle: 'none' } as object,
  count: { alignSelf: 'flex-end', fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  settings: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs, minHeight: 60 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  setLabel: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  setHint: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  seg: { flexDirection: 'row', gap: space.lg },
  segItem: { minHeight: 44, minWidth: 28, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingTop: 6 },
  segText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  segTextOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  segLine: { height: 2, width: 14, borderRadius: 1, backgroundColor: 'transparent' },
  listHead: { ...t.label, marginBottom: space.xs },
  idea: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  ideaText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  ideaCount: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
});

export default function NewTakeScreen() {
  return (
    <NeedsAccount>
      <NewTake />
    </NeedsAccount>
  );
}
