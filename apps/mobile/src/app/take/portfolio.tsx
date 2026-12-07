import { useCallback, useEffect, useRef, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById, RULES, type AutopilotSettings } from '@called-it/shared';
import { Avatar, Button, Chip, Group, Ring, Row, Screen, Toggle, TopBar, goBack } from '@/components/ui';
import { BrandMark } from '@/components/Brand';
import { AssetLogo } from '@/components/AssetLogo';
import { Icon } from '@/components/Icon';
import { ThemeBar, ThemeList } from '@/components/Themes';
import { groupThemes, titleOf } from '@/lib/themes';
import { useStore } from '@/state/store';
import { horizonLabel, usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';

// What building a portfolio does, in order. Each ticks off as it passes; the last waits for the answer.
const STEPS = ['Reading your call', 'Picking holdings', 'Checking rules'];
const STEP_MS = 2500;

function Portfolio() {
  const { generate: shouldGenerate } = useLocalSearchParams<{ generate?: string }>();
  const { draft, cash, generate, updateDraft, invest, quickCopyUsd, setQuickCopyUsd } = useStore();
  const [loading, setLoading] = useState(shouldGenerate === '1');
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const run = useCallback(() => {
    setError(null);
    setLoading(true);
    setLine(0);
    const tick = setInterval(() => setLine((l) => Math.min(l + 1, STEPS.length - 1)), STEP_MS);
    generate()
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        clearInterval(tick);
        setLoading(false);
      });
    return () => clearInterval(tick);
  }, [generate]);

  useEffect(() => {
    if (shouldGenerate !== '1' || started.current) return;
    started.current = true;
    return run();
  }, [shouldGenerate, run]);

  // Keep the invest amount inside what the user has.
  useEffect(() => {
    if (cash > 0 && draft.amount > cash) updateDraft({ amount: Math.floor(cash) });
  }, [cash, draft.amount, updateDraft]);

  if (loading) {
    return (
      <Screen>
        <TopBar />
        {/* The mark's rays light up as the build moves through its steps. */}
        <View style={s.buildArt} accessible accessibilityRole="progressbar" accessibilityLabel={`Building your portfolio. ${STEPS[line]}, step ${line + 1} of ${STEPS.length}`}>
          <View style={s.buildTile}><BrandMark size={64} color={colors.brandBright} lit={[2, 4, 5][line]} /></View>
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={type.h2}>Building your portfolio</Text>
          <Text style={[type.small, { textAlign: 'center' }]} numberOfLines={2}>“{draft.text}”</Text>
        </View>
        <Steps current={line} />
      </Screen>
    );
  }

  const p = draft.portfolio;
  if (error || !p) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>Couldn’t build a portfolio for this call</Text>
        <Text style={type.small}>{error ?? 'Add a bit more detail to your call and try again.'}</Text>
        {error ? <Button label="Try again" onPress={run} /> : null}
        <Button label="Edit call" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const groups = groupThemes(p.holdings);
  const title = titleOf(p, draft.text);
  const count = p.holdings.filter((h) => h.assetId !== 'usd').length;
  const cashPct = groups.find((g) => g.cash)?.weight ?? 0;
  const enough = cash >= draft.amount && draft.amount > 0;
  const amountOptions = [50, 100, 250].filter((a) => a <= cash);
  if (cash > 0 && !amountOptions.includes(Math.floor(cash))) amountOptions.push(Math.floor(cash));

  // The one decision: invest from here, then straight to the share card.
  const investNow = () => {
    const t = invest();
    router.dismissAll();
    router.replace('/home');
    router.push(`/take/share?id=${t.id}&fresh=1`);
  };

  return (
    <Screen
      footer={
        enough ? (
          <Button label={`Invest ${usd(draft.amount, { cents: false })}`} onPress={investNow} />
        ) : (
          <Button label="Add money to invest" icon="plus" onPress={() => router.push('/add-money')} />
        )
      }
    >
      <TopBar title={draft.copiedFrom ? 'Back this call' : 'Your portfolio'} />

      {draft.copiedFrom && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Avatar name={draft.copiedFrom.authorHandle} size={20} />
          <Text style={[type.small, s.num, { flex: 1 }]}>
            From <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>@{draft.copiedFrom.authorHandle}</Text> · {draft.copiedFrom.copies.toLocaleString()} others in
          </Text>
        </View>
      )}

      <View style={{ gap: space.sm }}>
        <Text style={s.take} accessibilityRole="header">{title}</Text>
        {draft.text.trim().toLowerCase() !== title.toLowerCase() ? <Text style={type.quote}>“{draft.text.trim()}”</Text> : null}
        <Text style={[type.label, s.num]}>{horizonLabel(p.horizon)} · {p.risk} · {count} {count === 1 ? 'holding' : 'holdings'}</Text>
        <Text style={[type.body, { marginTop: space.xs }]}>{p.thesis}</Text>
        {p.chat ? (
          <Text style={type.small}>
            {p.chat.question} <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>You said: {p.chat.answer}</Text>
          </Text>
        ) : null}
      </View>

      <View style={s.falsifier}>
        <Text style={[type.label, { color: colors.loss, fontFamily: fonts.bodySemi }]}>You’re wrong if</Text>
        <Text style={type.body}>{p.falsifier}</Text>
      </View>

      {cash > 0 && (
        <View style={{ gap: space.sm }}>
          <View style={s.amountHead}>
            <Text style={type.section} accessibilityRole="header">How much</Text>
            <Text style={[type.label, s.num, oneLine]} numberOfLines={1}>{usd(cash)} available</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {amountOptions.map((a) => (
              <Chip key={a} label={a === Math.floor(cash) && a > 250 ? `All · ${usd(a, { cents: false })}` : usd(a, { cents: false })} selected={draft.amount === a} onPress={() => updateDraft({ amount: a })} />
            ))}
          </View>
          {draft.copiedFrom ? (
            <Toggle
              label={`Use ${usd(draft.amount, { cents: false })} for quick copy`}
              hint="Next time, tapping Believe backs a call right away"
              value={quickCopyUsd > 0}
              onChange={(on) => setQuickCopyUsd(on ? draft.amount : 0)}
            />
          ) : null}
        </View>
      )}

      {/* The agent's settings in one line; Edit opens them and comes back here. */}
      <Pressable onPress={() => router.push('/take/autopilot')} accessibilityRole="button" accessibilityLabel={`${autopilotLine(draft.autopilot)}. Edit`} style={({ pressed }) => [s.autoRow, pressed && { opacity: 0.7 }]}>
        <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>{autopilotLine(draft.autopilot)}</Text>
        <Text style={s.edit}>Edit</Text>
      </Pressable>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>What you’d own</Text>
        {/* One segment says nothing a list doesn't. */}
        {groups.filter((g) => !g.cash).length > 1 && <ThemeBar groups={groups} />}
        <ThemeList groups={groups} />
        {groups.filter((g) => !g.cash).map((g) => (
          <View key={g.name} style={{ marginTop: space.sm }}>
            <Text style={[type.label, s.num, { color: colors.ink, marginBottom: 2 }]} accessibilityRole="header">{g.name} · {g.weight}%</Text>
            <View style={s.flat}>
              {g.holdings.map((h, i) => {
                const a = assetById(h.assetId)!;
                return (
                  <View key={h.assetId} style={[s.holding, i > 0 && s.divider]} accessible accessibilityLabel={`${a.name}, ${h.weight}%. ${h.reason}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <AssetLogo id={a.id} size={32} />
                      <Text style={[type.h3, oneLine, { flex: 1 }]} numberOfLines={1}>{a.name}</Text>
                      <Text style={s.weight}>{h.weight}%</Text>
                    </View>
                    <Text style={[type.small, { paddingLeft: 32 + space.md }]}>{h.reason}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
        {cashPct > 0 && <Text style={type.small}>{cashPct}% stays in cash so the agent can buy dips.</Text>}
        <Text style={[type.small, s.num]}>Max {RULES.maxHoldingWeight}% in any one holding.</Text>
      </View>

      {p.idea ? (
        <View style={{ gap: 4, marginTop: space.sm }}>
          <Text style={type.section}>Why this portfolio</Text>
          <Text style={type.body}>{p.idea}</Text>
        </View>
      ) : null}

    </Screen>
  );
}

/** "Autopilot: on · asks before moves over 10%", for the one-row summary. */
function autopilotLine(a: AutopilotSettings): string {
  if (!a.enabled) return 'Autopilot: off';
  return a.askEveryChange ? 'Autopilot: on · asks before every change' : `Autopilot: on · asks before moves over ${a.maxMovePct ?? RULES.askAboveMovePct}%`;
}

/** The build's steps: done ones ticked, the current one in ink, the rest faint. */
function Steps({ current }: { current: number }) {
  return (
    <Group>
      {STEPS.map((label, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <Row key={label} first={i === 0} style={{ minHeight: 52 }}>
            <Ring p={done ? 1 : now ? 0.6 : 0} color={done || now ? colors.accent : colors.faint} size={22} />
            <Text style={[type.body, { flex: 1, color: done || now ? colors.ink : colors.faint }, now && { fontFamily: fonts.bodySemi }]}>{now ? `${label}…` : label}</Text>
          </Row>
        );
      })}
    </Group>
  );
}

/** Grey placeholder rows in the shape of the holdings list, gently pulsing. */
function Skeleton() {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (!r) loop.start(); }).catch(() => loop.start());
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[s.flat, { opacity: pulse }]} accessible accessibilityRole="progressbar" accessibilityLabel="Loading portfolio">
      {[0.62, 0.48, 0.4, 0.3].map((w, i) => (
        <View key={i} style={[s.skRow, i > 0 && s.divider]}>
          <View style={s.skDot} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[s.skBar, { width: `${w * 100}%` }]} />
            <View style={[s.skBar, { width: '25%', height: 8 }]} />
          </View>
          <View style={[s.skBar, { width: 32 }]} />
        </View>
      ))}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  edit: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepMark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  stepDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  stepNow: { borderColor: colors.accent },
  buildArt: { height: 300, borderRadius: 32, backgroundColor: '#0E1D19', borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  buildTile: { width: 128, height: 128, borderRadius: 38, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 40px rgba(0,0,0,0.5)' },
  skRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  skDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.line },
  skBar: { height: 11, borderRadius: 4, backgroundColor: colors.line },
  take: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 35, letterSpacing: -0.5, color: colors.ink },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  holding: { gap: 8, paddingVertical: 12 },
  weight: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  amountHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },
  falsifier: { gap: 4, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
});

export default function PortfolioScreen() {
  return (
    <NeedsAccount>
      <Portfolio />
    </NeedsAccount>
  );
}
