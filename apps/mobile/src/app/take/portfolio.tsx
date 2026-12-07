import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { assetById, RULES } from '@called-it/shared';
import { Avatar, Button, Chip, Screen, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { useStore } from '@/state/store';
import { horizonLabel, usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

const LOADING_LINES = ['Reading your take…', 'Searching what moves if you are right…', 'Checking prices…', 'Weighing how bold to go…', 'Balancing the mix…', 'Running our safety checks…', 'Almost there…'];

export default function Portfolio() {
  const { generate: shouldGenerate } = useLocalSearchParams<{ generate?: string }>();
  const { draft, cash, generate, updateDraft } = useStore();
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
      <Screen scroll={false}>
        <TopBar />
        <View style={s.loading}>
          <ActivityIndicator color={colors.ink} style={{ marginBottom: space.md }} />
          <Text style={[type.h2, { textAlign: 'center' }]}>{draft.text}</Text>
          <Text style={[type.small, { textAlign: 'center', fontVariant: ['tabular-nums'] }]}>{LOADING_LINES[line]}</Text>
        </View>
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
        <Text style={s.take}>{draft.text}</Text>
        <Text style={type.small}>{horizonLabel(p.horizon)} · {p.risk}</Text>
        <Text style={[type.body, { marginTop: space.xs }]}>{p.thesis}</Text>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>What you’d own</Text>
        <View style={s.flat}>
          {p.holdings.map((h, i) => {
            const a = assetById(h.assetId)!;
            return (
              <View key={h.assetId} style={[s.holding, i > 0 && s.divider]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <AssetLogo id={a.id} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={type.h3} numberOfLines={1}>{a.name}</Text>
                    <Text style={[type.small, { fontSize: 12 }]}>{a.class}</Text>
                  </View>
                  <Text style={s.weight}>{h.weight}%</Text>
                </View>
                <View style={s.barTrack}>
                  <View style={[s.barFill, { width: `${(h.weight / RULES.maxHoldingWeight) * 100}%` }]} />
                </View>
                <Text style={type.small}>{h.reason}</Text>
              </View>
            );
          })}
        </View>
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
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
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
