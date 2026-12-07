import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Screen } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { Icon } from '@/components/Icon';
import { LineChart } from '@/components/LineChart';
import { MarketCard } from '@/components/Markets';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { callProgress } from '@/lib/topics';
import { takeTitle } from '@/lib/themes';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

const RANGES = [
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 90 },
  { key: 'All', days: Infinity },
] as const;
type Range = (typeof RANGES)[number]['key'];

/** Balance over time: cash plus each call's value history, lined up by its last day. */
function balanceHistory(takes: Take[], cash: number): number[] {
  if (takes.length === 0) return [cash, cash];
  const n = Math.max(...takes.map((t) => t.history.length));
  return Array.from({ length: n }, (_, i) =>
    cash + takes.reduce((s, t) => s + t.history[Math.max(0, t.history.length - (n - i))], 0),
  );
}

export default function Home() {
  const { user, cash, takes, trending, totalValue, following, copyTake, resetDraft, updateDraft, notice, clearNotice, refreshValues } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('All');
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });

  // Value your calls on live prices now and every minute while Home is open.
  useEffect(() => {
    void refreshValues();
    const t = setInterval(() => void refreshValues(), 60_000);
    return () => clearInterval(t);
  }, [refreshValues]);

  useEffect(() => {
    if (!notice) return;
    setToast(notice);
    clearNotice();
  }, [notice, clearNotice]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = takes.reduce((s, t) => s + t.valueUsd, 0);
  const change = worth - invested;
  const g = gainPct(invested, worth);

  const history = useMemo(() => balanceHistory(takes, cash), [takes, cash]);
  const days = RANGES.find((r) => r.key === range)!.days;
  const chart = days === Infinity ? history : history.slice(-Math.max(2, days));
  const up = chart[chart.length - 1] >= chart[0];
  const [scrub, setScrub] = useState<number | null>(null);
  const counted = useCountUp(totalValue);
  const headline = scrub !== null ? chart[scrub] : counted;

  const fromFollowing = trending.filter((t) => following[t.authorHandle]);

  const newCall = () => {
    resetDraft();
    router.push('/take/new');
  };
  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = useBelieve();
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `${t.text}? I don't buy it` });
    router.push('/take/new');
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar>
        <View>
          <Text style={s.kicker}>Practice balance</Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Text style={[s.balance, { flex: 1 }]}>{usd(headline, { cents: true })}</Text>
            <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel="Add money" hitSlop={8} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
              <Icon name="plus" size={18} color={colors.ink} />
            </Pressable>
          </View>
          <Text style={[s.change, { color: invested === 0 ? colors.muted : change >= 0 ? colors.gain : colors.loss }]}>
            {invested === 0 ? `${usd(cash, { cents: true })} ready to invest` : `${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%) all time`}
          </Text>
          {usdc ? (
            <Pressable onPress={() => router.push('/add-money?method=usdc')} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [s.real, pressed && { opacity: 0.7 }]}>
              <View style={s.realDot} />
              <Text style={s.realText}>{usd(usdc, { cents: true })} real USDC on your account</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ gap: space.sm, marginTop: -space.sm }}>
          <LineChart data={chart} height={120} fill={false} color={invested === 0 ? colors.faint : up ? colors.gain : colors.loss} onScrub={setScrub} />
          <View style={{ flexDirection: 'row', gap: 22 }}>
            {RANGES.map((r) => {
              const on = r.key === range;
              return (
                <Pressable key={r.key} onPress={() => setRange(r.key)} hitSlop={8} accessibilityRole="button" aria-pressed={on}>
                  <Text style={[s.range, on && s.rangeOn]}>{r.key}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View>
          <View style={s.headRow}>
            <Text style={type.section}>Your calls</Text>
            <Pressable onPress={newCall} accessibilityRole="button" style={({ pressed }) => [s.newCall, pressed && { opacity: 0.8 }]}>
              <Icon name="plus" size={14} color={colors.white} />
              <Text style={s.newCallText}>New call</Text>
            </Pressable>
          </View>

          {takes.length === 0 ? (
            <Pressable onPress={newCall} accessibilityRole="button" style={({ pressed }) => [s.empty, pressed && { opacity: 0.8 }]}>
              <Text style={type.h3}>Make your first call</Text>
              <Text style={type.small}>Say what you think will happen. We build the portfolio and track whether it plays out.</Text>
            </Pressable>
          ) : (
            <View style={s.flat}>
              {takes.map((t, i) => {
                const tg = gainPct(t.investedUsd, t.valueUsd);
                const tUp = tg >= 0;
                return (
                  <Pressable key={t.id} onPress={() => open(t)} accessibilityRole="button" style={({ pressed }) => [s.call, i > 0 && s.divider, pressed && { opacity: 0.7 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.callTitle} numberOfLines={1}>{takeTitle(t)}</Text>
                      <Text style={s.callDay}>{callProgress(t).label}</Text>
                    </View>
                    <View style={{ width: 60 }}>
                      <LineChart data={t.history.length > 1 ? t.history : [t.investedUsd, t.valueUsd]} height={26} fill={false} color={tUp ? colors.gain : colors.loss} />
                    </View>
                    <View style={{ alignItems: 'flex-end', minWidth: 78 }}>
                      <Text style={s.callValue}>{usd(t.valueUsd, { cents: true })}</Text>
                      <Text style={[s.callPct, { color: tUp ? colors.gain : colors.loss }]}>{tUp ? '+' : '−'}{Math.abs(tg).toFixed(1)}%</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View>
          <View style={s.headRow}>
            <Text style={type.section}>From people you follow</Text>
            <Pressable onPress={() => router.push('/makers')} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Top callers</Text>
            </Pressable>
          </View>
          {fromFollowing.length === 0 ? (
            <Text style={[type.small, { paddingVertical: space.sm }]}>Follow top callers to see their new calls here.</Text>
          ) : (
            <View style={s.flat}>
              {fromFollowing.map((t, i) => <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />)}
            </View>
          )}
        </View>
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  kicker: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted, marginBottom: 2 },
  real: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 6 },
  realDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gain },
  realText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink, fontVariant: ['tabular-nums'] },
  balance: { fontFamily: fonts.bodyBold, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: colors.ink, fontVariant: ['tabular-nums'] },
  change: { fontFamily: fonts.bodySemi, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EBEBE4', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  range: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.faint, paddingBottom: 3 },
  rangeOn: { color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.ink },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  newCall: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.ink },
  newCallText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  call: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 13 },
  callTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  callDay: { fontFamily: fonts.body, fontSize: 12, color: colors.faint, fontVariant: ['tabular-nums'] },
  callValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  callPct: { fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  empty: { gap: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 16 },
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.ink, borderRadius: 10, padding: space.md + 2 },
});
