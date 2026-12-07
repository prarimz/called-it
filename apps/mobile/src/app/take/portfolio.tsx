import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { assetById, RULES } from '@called-it/shared';
import { Avatar, Button, Chip, Screen, Toggle, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { ThemeBar, ThemeList } from '@/components/Themes';
import { groupThemes, titleOf } from '@/lib/themes';
import { useStore } from '@/state/store';
import { horizonLabel, usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

const LOADING_LINES = ['Reading your take…', 'Searching what moves if you are right…', 'Checking prices…', 'Weighing how bold to go…', 'Balancing the mix…', 'Running our safety checks…', 'Almost there…'];

export default function Portfolio() {
  const { generate: shouldGenerate } = useLocalSearchParams<{ generate?: string }>();
  const { draft, cash, generate, updateDraft, quickCopyUsd, setQuickCopyUsd } = useStore();
  const [loading, setLoading] = useState(shouldGenerate === '1');
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (shouldGenerate !== '1' || started.current) return;
    started.current = true;
    const tick = setInterval(() => setLine((l) => Math.min(l + 1, LOADING_LINES.length - 1)), 3500);
    generate()
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        clearInterval(tick);
        setLoading(false);
      });
    return () => clearInterval(tick);
  }, [shouldGenerate, generate]);

  // Keep the invest amount inside what the user has.
  useEffect(() => {
    if (cash > 0 && draft.amount > cash) updateDraft({ amount: Math.floor(cash) });
  }, [cash, draft.amount, updateDraft]);

  if (loading) {
    return (
      <Screen>
        <TopBar />
        <View style={{ gap: space.sm }}>
          <Text style={s.take}>{draft.text}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <ActivityIndicator size="small" color={colors.muted} />
            <Text style={type.small}>{LOADING_LINES[line]}</Text>
          </View>
        </View>
        <Skeleton />
      </Screen>
    );
  }

  const p = draft.portfolio;
  if (error || !p) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>Could not build that one</Text>
        <Text style={type.small}>{error ?? 'Go back and try a take with a bit more detail.'}</Text>
        <Button label="Edit my take" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const groups = groupThemes(p.holdings);
  const cashPct = groups.find((g) => g.cash)?.weight ?? 0;
  const enough = cash >= draft.amount && draft.amount > 0;
  const amountOptions = [50, 100, 250].filter((a) => a <= cash);
  if (cash > 0 && !amountOptions.includes(Math.floor(cash))) amountOptions.push(Math.floor(cash));

  return (
    <Screen
      footer={
        enough ? (
          <Button label={`Invest ${usd(draft.amount, { cents: false })}`} onPress={() => router.push('/take/autopilot')} />
        ) : (
          <Button label="Add money to invest" icon="plus" onPress={() => router.push('/add-money')} />
        )
      }
    >
      <TopBar title={draft.copiedFrom ? 'Copy this take' : 'Your portfolio'} />

      {draft.copiedFrom && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Avatar name={draft.copiedFrom.authorName} size={20} />
          <Text style={type.small}>
            From <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>@{draft.copiedFrom.authorHandle}</Text> · {draft.copiedFrom.copies.toLocaleString()} others in
          </Text>
        </View>
      )}

      <View style={{ gap: space.sm }}>
        <Text style={s.take}>{titleOf(p, draft.text)}</Text>
        <Text style={type.small}>{draft.text}</Text>
        <Text style={type.small}>{horizonLabel(p.horizon)} · {p.risk} · {p.holdings.filter((h) => h.assetId !== 'usd').length} holdings</Text>
        <Text style={[type.body, { marginTop: space.xs }]}>{p.thesis}</Text>
        {p.chat ? (
          <Text style={type.small}>
            {p.chat.question} <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>You said: {p.chat.answer}</Text>
          </Text>
        ) : null}
        {p.idea ? (
          <View style={{ gap: 4, marginTop: space.sm }}>
            <Text style={type.section}>The idea</Text>
            <Text style={type.body}>{p.idea}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>What you’d own</Text>
        <ThemeBar groups={groups} />
        <ThemeList groups={groups} />
        {groups.filter((g) => !g.cash).map((g) => (
          <View key={g.name} style={{ marginTop: space.sm }}>
            <Text style={[type.label, { color: colors.ink, marginBottom: 2 }]}>{g.name} · {g.weight}%</Text>
            <View style={s.flat}>
              {g.holdings.map((h, i) => {
                const a = assetById(h.assetId)!;
                return (
                  <View key={h.assetId} style={[s.holding, i > 0 && s.divider]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <AssetLogo id={a.id} size={32} />
                      <Text style={[type.h3, { flex: 1 }]} numberOfLines={1}>{a.name}</Text>
                      <Text style={s.weight}>{h.weight}%</Text>
                    </View>
                    <Text style={type.small}>{h.reason}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
        {cashPct > 0 && <Text style={type.small}>{cashPct}% stays in cash so Autopilot can buy dips.</Text>}
        <Text style={[type.small, { fontSize: 12 }]}>Max {RULES.maxHoldingWeight}% in any one holding.</Text>
      </View>

      <View style={s.falsifier}>
        <Text style={[type.label, { color: colors.loss }]}>You’re wrong if</Text>
        <Text style={type.body}>{p.falsifier}</Text>
      </View>

      {cash > 0 && (
        <View style={{ gap: space.sm }}>
          <Text style={type.section}>How much <Text style={type.label}>· {usd(cash)} available</Text></Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {amountOptions.map((a) => (
              <Chip key={a} label={a === Math.floor(cash) && a > 250 ? `All · $${a}` : `$${a}`} selected={draft.amount === a} onPress={() => updateDraft({ amount: a })} />
            ))}
          </View>
          {draft.copiedFrom ? (
            <Toggle
              label={`Use ${usd(draft.amount, { cents: false })} for quick copy`}
              hint="Next time, Believe backs a take in one tap"
              value={quickCopyUsd > 0}
              onChange={(on) => setQuickCopyUsd(on ? draft.amount : 0)}
            />
          ) : null}
        </View>
      )}
    </Screen>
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
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[s.flat, { opacity: pulse }]} accessibilityLabel="Loading portfolio">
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
  skRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  skDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E6E6DF' },
  skBar: { height: 11, borderRadius: 4, backgroundColor: '#E6E6DF' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingBottom: 80, paddingHorizontal: space.md },
  take: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: colors.ink },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  holding: { gap: 8, paddingVertical: 12 },
  weight: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  barTrack: { height: 3, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden' },
  barFill: { height: 3, borderRadius: 2, backgroundColor: colors.ink },
  falsifier: { gap: 4, borderLeftWidth: 2, borderLeftColor: colors.loss, paddingLeft: space.md },
});
