import { useEffect, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useCanGoBack } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { RISK_PROFILE, TAKE_TEXT, type Horizon, type Risk, type Take } from '@called-it/shared';
import { Button, Group, ModalHeader, Screen } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { LogoStack } from '@/components/AssetLogo';
import { useStore } from '@/state/store';
import { gainPct, nearestHorizon, resolveDate, statedEnd } from '@/lib/format';
import { getPrefs } from '@/lib/prefs';
import { clarifyTake, draftFromLink } from '@/lib/api';
import { track } from '@/lib/telemetry';
import { colors, fonts, radius, space, type as t, oneLine, row } from '@/lib/theme';
import { IDEAS, IDEA_TOPICS } from '@/lib/ideas';
import { Avatar } from '@/components/ui';
import { similarCall } from '@/lib/topics';
import { useBelieve } from '@/lib/useBelieve';
import { takeTitle } from '@/lib/themes';
import { Fragment } from 'react';

/** "About 15–20% stays in cash · bigger, steadier names and gold", from the shared rule. */
function riskLine(r: Risk): string {
  const [lo, hi]: readonly number[] = RISK_PROFILE[r].cashPct;
  const cash = hi === 0 ? 'No cash kept back' : lo === hi ? `About ${lo}% stays in cash` : lo === 0 ? `Up to ${hi}% in cash` : `About ${lo}–${hi}% stays in cash`;
  return `${cash} · ${RISK_PROFILE[r].leansTo}`;
}

const HORIZONS: { key: Horizon; label: string }[] = [
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1yr', label: '1Y' },
  { key: '2yr', label: '2Y' },
];
const RISKS: Risk[] = ['Steady', 'Balanced', 'Bold'];

function NewTake() {
  const { draft, updateDraft, trending } = useStore();
  const believe = useBelieve();
  // Someone may already have made this call: suggest backing it (after a pause in typing).
  const [similar, setSimilar] = useState<Take | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSimilar(similarCall(draft.text, trending)), 450);
    return () => clearTimeout(t);
  }, [draft.text, trending]);
  const canGoBack = useCanGoBack();
  // A pasted link (news story or X post) is turned into a call first, not built as-is.
  const isLink = /^https?:\/\/\S+$/i.test(draft.text.trim());
  const ready = draft.text.trim().length >= TAKE_TEXT.minLength && !isLink;
  const [reading, setReading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [source, setSource] = useState<{ title: string; site: string } | null>(null);
  const fromLink = async () => {
    track('link_draft');
    setReading(true);
    setLinkError(null);
    try {
      const d = await draftFromLink(draft.text.trim());
      updateDraft({ text: d.call, horizon: d.horizon, risk: d.risk });
      setSource(d.source);
    } catch (e) {
      setLinkError((e as Error).message);
    } finally {
      setReading(false);
    }
  };
  // A period in the words ("within eighteen months") sets the end: the nearest option, and its date.
  useEffect(() => {
    if (draft.endsAt === null) return;
    const end = statedEnd(draft.text);
    if (end) {
      if (draft.endsAt?.slice(0, 10) !== end.toISOString().slice(0, 10)) updateDraft({ endsAt: end.toISOString(), horizon: nearestHorizon(end) });
    // The words no longer name a period: back to your usual end (Settings → New calls).
    } else if (draft.endsAt) updateDraft({ endsAt: undefined, horizon: getPrefs().horizon });
  }, [draft.text, draft.endsAt, updateDraft]);
  const ends = draft.endsAt
    ? `${new Date(draft.endsAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}, as you said`
    : resolveDate(new Date(), draft.horizon).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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
    track('call_build');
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
          onChangeText={(text) => {
            updateDraft({ text });
            setLinkError(null);
          }}
          placeholder="What do you think will happen? Or paste a news link"
          placeholderTextColor={colors.faint}
          multiline
          autoFocus
          maxLength={TAKE_TEXT.maxLength}
          style={s.input}
          accessibilityLabel="Your call"
        />
        {isLink && (
          <Pressable onPress={fromLink} disabled={reading} accessibilityRole="button" style={({ pressed }) => [s.linkBtn, pressed && { opacity: 0.8 }]}>
            <Icon name="globe" size={15} color={colors.onPrimary} />
            <Text style={s.linkBtnText}>{reading ? 'Reading the story…' : 'Turn this link into a call'}</Text>
          </Pressable>
        )}
        {linkError ? <Text style={s.linkError} accessibilityLiveRegion="polite">{linkError}</Text> : null}
        {source && !isLink ? (
          <View style={s.source}>
            <Icon name="globe" size={13} color={colors.muted} />
            <Text style={[s.sourceText, oneLine]} numberOfLines={1}>From {source.site} · {source.title}</Text>
          </View>
        ) : null}
        {/* The limit only matters near it. */}
        {draft.text.length > TAKE_TEXT.maxLength - 200 && <Text style={s.count} accessibilityLabel={`${draft.text.length} of ${TAKE_TEXT.maxLength} characters`}>{draft.text.length.toLocaleString()}/{TAKE_TEXT.maxLength.toLocaleString()}</Text>}
      </View>

      <Group style={{ paddingHorizontal: space.lg }}>
        <View style={s.setRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.setLabel}>Ends</Text>
            <Text style={s.setHint}>{ends}</Text>
          </View>
          <Seg label="Ends" options={HORIZONS} value={draft.horizon} onChange={(horizon) => updateDraft({ horizon, endsAt: null })} />
        </View>
        <View style={s.divider}>
          <View style={s.setRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.setLabel}>Risk</Text>
            </View>
            <Seg label="Risk" options={RISKS.map((r) => ({ key: r, label: r }))} value={draft.risk} onChange={(risk) => updateDraft({ risk })} />
          </View>
          <Text style={[s.setHint, { marginTop: -space.xs, paddingBottom: space.md }]} accessibilityLiveRegion="polite">{riskLine(draft.risk)}</Text>
        </View>
      </Group>

      {similar && !q && (() => {
        const g = gainPct(similar.investedUsd, similar.valueUsd);
        return (
          <Group>
            <Pressable onPress={() => believe(similar)} accessibilityRole="button" accessibilityLabel={`@${similar.authorHandle} has a similar call, ${takeTitle(similar)}, ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}%, ${similar.copies} backing. Back it instead`} style={({ pressed }) => [s.similar, pressed && { backgroundColor: colors.fill }]}>
              <Avatar name={similar.authorHandle} size={30} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.ideaText, oneLine]} numberOfLines={1}>@{similar.authorHandle} has a similar call</Text>
                <Text style={[s.setHint, oneLine]} numberOfLines={1}>{takeTitle(similar)} · {g >= 0 ? '+' : '−'}{Math.abs(g).toFixed(1)}% · {similar.copies.toLocaleString()} backing</Text>
              </View>
              <Text style={s.backIt}>Back it</Text>
            </Pressable>
          </Group>
        );
      })()}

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

      {!ready && !isLink && (
        <View>
          <Text style={s.listHead} accessibilityRole="header">Try one</Text>
          <Group style={{ paddingHorizontal: space.lg }}>
          {/* One list, small topic labels: easier to scan than one long run of ideas. */}
          {IDEA_TOPICS.map((topic, ti) => (
            <Fragment key={topic}>
              <Text style={[s.topic, ti > 0 && s.divider]} accessibilityRole="header">{topic}</Text>
              {IDEAS.filter((i) => i.topic === topic).map((idea) => (
                <Pressable key={idea.text} onPress={() => updateDraft({ text: idea.text })} accessibilityRole="button" accessibilityLabel={idea.text} accessibilityHint="Fills in your call" style={({ pressed }) => [s.idea, pressed && { opacity: 0.6 }]}>
                  <View style={{ width: 52 }}><LogoStack ids={idea.ids} size={22} max={3} ring={colors.card} /></View>
                  <Text style={s.ideaText}>{idea.text}</Text>
                </Pressable>
              ))}
            </Fragment>
          ))}
          </Group>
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
  linkBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.sm, height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.primary, marginTop: space.sm },
  linkBtnText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.onPrimary },
  linkError: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.loss, marginTop: space.sm },
  source: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  sourceText: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  ask: { gap: 8 },
  askQ: { ...t.h2, marginBottom: space.xs },
  askOpt: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  askOptText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.ink },
  input: { fontFamily: fonts.bodyMedium, fontSize: 22, lineHeight: 28, letterSpacing: -0.2, color: colors.ink, minHeight: 84, padding: 0, textAlignVertical: 'top', outlineStyle: 'none' } as object,
  count: { alignSelf: 'flex-end', fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs, minHeight: 60 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  setLabel: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  setHint: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  seg: { flexDirection: 'row', gap: space.lg },
  segItem: { minHeight: 44, minWidth: 28, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingTop: 6 },
  segText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  segTextOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  segLine: { height: 2, width: 14, borderRadius: 1, backgroundColor: 'transparent' },
  listHead: { ...t.label, marginBottom: space.sm },
  idea: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  topic: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted, paddingTop: space.md },
  similar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 },
  backIt: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  ideaText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
});

export default function NewTakeScreen() {
  return (
    <NeedsAccount>
      <NewTake />
    </NeedsAccount>
  );
}
