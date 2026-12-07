import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { glassStyle } from '@/components/Glass';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { EmptyState, Screen, TextTabs } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { useReferrals } from '@/lib/referrals';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { Icon } from '@/components/Icon';
import { Wordmark } from '@/components/Brand';
import { LineChart } from '@/components/LineChart';
import { MarketCard } from '@/components/Markets';
import { CallTicker, HotNow, MoverStrip, todayMove } from '@/components/ExploreFeed';
import { MoverList, TwoColumn } from '@/components/SidePanel';
import { LogoStack } from '@/components/AssetLogo';
import { Avatar } from '@/components/ui';
import { IDEAS } from '@/lib/ideas';
import { rankMakers } from '@/lib/rewards';
import { seedText, useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { callProgress } from '@/lib/topics';
import { takeTitle } from '@/lib/themes';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine, row } from '@/lib/theme';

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
  const desktop = useDesktop();
  const { user, cash, takes, trending, resolved, remote, watching, totalValue, following, toggleFollow, copyTake, resetDraft, updateDraft, notice, clearNotice, refreshValues } = useStore();
  const markets = useMarkets();
  // Credits practice money when friends join through your link (toast via notice).
  useReferrals();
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
  // Until you follow anyone: the top three callers, so the section has something to do.
  const suggested = useMemo(() => rankMakers('earned', trending).slice(0, 3), [trending]);
  const hot = useMemo(() => [...trending].sort((a, b) => b.copies - a.copies).slice(0, 3), [trending]);
  const watched = useMemo(() => {
    const mine = new Set(takes.map((t) => t.id));
    const all = new Map([...Object.values(remote), ...resolved, ...trending].map((t) => [t.id, t]));
    return Object.keys(watching).filter((id) => !mine.has(id)).map((id) => all.get(id)).filter((t): t is Take => !!t);
  }, [watching, takes, trending, resolved, remote]);
  // HotNow renders nothing when the day is quiet; skip its header too.
  const anyHot = useMemo(() => trending.some((t) => Math.abs(todayMove(t)) >= 0.5 || (t.updates?.length ?? 0) > 0), [trending]);

  const newCall = () => {
    resetDraft();
    router.push('/take/new');
  };
  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = useBelieve();
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `I doubt it: ${t.text}` });
    router.push('/take/new');
  };

  const top = (
    <>
        <View>
          <Text style={s.kicker}>Practice balance</Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Text style={[s.balance, { flex: 1 }]}>{usd(headline, { cents: true })}</Text>
            <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel="Add money" hitSlop={8} style={({ pressed }) => [s.round, pressed && { transform: [{ scale: 0.96 }] }]}>
              <Text style={s.roundText}>Add money</Text>
            </Pressable>
          </View>
          <Text style={[s.change, { color: invested === 0 ? colors.muted : change >= 0 ? colors.gain : colors.loss }]}>
            {invested === 0 ? 'Nothing invested yet' : `${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%) all time`}
          </Text>
          {usdc ? (
            <Pressable onPress={() => router.push('/add-money?method=usdc')} accessibilityRole="button" accessibilityLabel={`${usd(usdc, { cents: true })} real USDC. Add more`} hitSlop={12} style={({ pressed }) => [s.real, pressed && { opacity: 0.7 }]}>
              <View style={s.realDot} />
              <Text style={[s.realText, oneLine]} numberOfLines={1}>{usd(usdc, { cents: true })} real USDC</Text>
            </Pressable>
          ) : null}
        </View>

        {invested > 0 && (
          <View style={{ gap: space.sm, marginTop: -space.sm }}>
            <LineChart data={chart} height={120} fill={false} color={up ? colors.gain : colors.loss} onScrub={setScrub} />
            <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
          </View>
        )}
    </>
  );
  const yourCalls = (
    <>
        <View>
          <View style={s.headRow}>
            <Text style={type.section} accessibilityRole="header">{takes.length ? 'Your calls' : 'Start a call'}</Text>
            <Pressable onPress={newCall} accessibilityRole="button" accessibilityLabel="New call" hitSlop={6} style={({ pressed }) => [s.newCall, pressed && { transform: [{ scale: 0.96 }] }]}>
              <Icon name="plus" size={14} color={colors.white} />
              <Text style={s.newCallText}>New call</Text>
            </Pressable>
          </View>

          {takes.length === 0 ? (
            <View>
              {IDEAS.map((idea, i) => (
                <Pressable
                  key={idea.text}
                  onPress={() => { resetDraft(); updateDraft({ text: idea.text }); router.push('/take/new'); }}
                  accessibilityRole="button"
                  accessibilityLabel={`Start a call: ${idea.text}`}
                  style={({ pressed }) => [s.idea, i > 0 && s.divider, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ width: 52 }}><LogoStack ids={idea.ids} size={22} max={3} ring={colors.bg} /></View>
                  <Text style={[s.ideaText, oneLine]} numberOfLines={1}>{idea.text}</Text>
                  <Icon name="chevron-right" size={16} color={colors.faint} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={s.flat}>
              {takes.map((t, i) => {
                const tg = gainPct(t.investedUsd, t.valueUsd);
                const tUp = tg >= 0;
                const pct = `${tUp ? '+' : '−'}${Math.abs(tg).toFixed(1)}%`;
                return (
                  <Pressable key={t.id} onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={`${takeTitle(t)}, ${usd(t.valueUsd, { cents: true })}, ${pct}`} style={({ pressed }) => [s.call, i > 0 && s.divider, pressed && { opacity: 0.7 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[s.callTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
                      <Text style={[s.callDay, oneLine]} numberOfLines={1}>{callProgress(t).label}</Text>
                    </View>
                    <View style={{ width: 60 }}>
                      <LineChart data={t.history.length > 1 ? t.history : [t.investedUsd, t.valueUsd]} height={26} fill={false} color={tUp ? colors.gain : colors.loss} />
                    </View>
                    <View style={{ alignItems: 'flex-end', minWidth: 78 }}>
                      <Text style={s.callValue}>{usd(t.valueUsd, { cents: true })}</Text>
                      <Text style={[s.callPct, { color: tUp ? colors.gain : colors.loss }]}>{pct}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
    </>
  );
  const watchingSection = watched.length > 0 ? (
    <>
        <View>
          <View style={s.headRow}>
            <Text style={type.section} accessibilityRole="header">Watching</Text>
          </View>
          <CallTicker takes={watched} onOpen={open} showRank={false} />
        </View>
    </>
  ) : null;
  const fromPeople = (
    <>
        <View>
          <View style={s.headRow}>
            <Text style={type.section} accessibilityRole="header">{fromFollowing.length === 0 && suggested.length > 0 ? 'Callers to follow' : 'From people you follow'}</Text>
            {(fromFollowing.length > 0 || suggested.length > 0) && (
              <Pressable onPress={() => router.push('/makers')} hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }} accessibilityRole="link" accessibilityLabel="See top callers">
                <Text style={s.link}>Top callers</Text>
              </Pressable>
            )}
          </View>
          {fromFollowing.length === 0 && suggested.length === 0 ? (
            <EmptyState title="No one followed yet" body="Follow top callers to see their new calls here." action={{ label: 'See top callers', onPress: () => router.push('/makers') }} />
          ) : fromFollowing.length === 0 ? (
            <View>
              {suggested.map((m, i) => (
                <View key={m.handle} style={[s.idea, i > 0 && s.divider]}>
                  <Pressable onPress={() => router.push(`/maker/${m.handle}`)} accessibilityRole="button" accessibilityLabel={`@${m.handle}'s page`} style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }, pressed && { opacity: 0.7 }]}>
                    <Avatar name={m.handle} size={34} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={[s.ideaText, oneLine]} numberOfLines={1}>@{m.handle}</Text>
                      <Text style={[type.small, s.num, oneLine]} numberOfLines={1}>{m.called} of {m.called + m.missed} called</Text>
                    </View>
                  </Pressable>
                  <Pressable onPress={() => toggleFollow(m.handle)} accessibilityRole="button" accessibilityLabel={`Follow @${m.handle}`} hitSlop={6} style={({ pressed }) => [s.follow, pressed && { transform: [{ scale: 0.96 }] }]}>
                    <Text style={s.followText}>Follow</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <View style={s.flat}>
              {fromFollowing.map((t, i) => <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />)}
            </View>
          )}
        </View>
    </>
  );
  // Nothing trending (real builds before anyone else has called): no header with nothing under it.
  const trendingSection = hot.length === 0 ? null : (
    <>
        <View>
          <View style={s.headRow}>
            <Text style={type.section} accessibilityRole="header">Trending now</Text>
            <Pressable onPress={() => router.push('/discover')} hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }} accessibilityRole="link" accessibilityLabel="Explore all calls">
              <Text style={s.link}>Explore</Text>
            </Pressable>
          </View>
          <CallTicker takes={hot} onOpen={open} startRank={1} />
        </View>
    </>
  );
  const pickMover = (a: Parameters<typeof seedText>[0]) => { resetDraft(); updateDraft({ text: seedText(a) }); router.push('/take/new'); };

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar wide={desktop}>
        {/* Desktop shows the wordmark in the sidebar. */}
        {!desktop && (
          <View style={s.nav}>
            <Wordmark size={19} />
          </View>
        )}

        {desktop ? (
          <TwoColumn
            main={<>{top}{yourCalls}{watchingSection}{fromPeople}{trendingSection}</>}
            rail={
              <>
                {anyHot && (
                  <View>
                    <Text style={[type.section, s.railHead]} accessibilityRole="header">Hot now</Text>
                    <HotNow takes={trending} onOpen={open} />
                  </View>
                )}
                <View>
                  <Text style={[type.section, s.railHead]} accessibilityRole="header">Moving today</Text>
                  <MoverList assets={markets} onPick={pickMover} />
                </View>
              </>
            }
          />
        ) : (
          <>
            {top}
            {yourCalls}
            {watchingSection}
            {fromPeople}
            {trendingSection}
            <View style={{ gap: space.sm }}>
              <Text style={type.section} accessibilityRole="header">Moving today</Text>
              <MoverStrip assets={markets} onPick={pickMover} />
            </View>
          </>
        )}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  // Pulls the balance up a little so the nav reads as a bar, not a section.
  nav: { flexDirection: 'row', alignItems: 'center', height: 32, marginBottom: -space.sm },
  kicker: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted, marginBottom: 2 },
  real: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 6 },
  realDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gain },
  realText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink, fontVariant: ['tabular-nums'] },
  balance: { fontFamily: fonts.bodyBold, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: colors.ink, fontVariant: ['tabular-nums'] },
  change: { fontFamily: fonts.bodySemi, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  round: { height: 34, paddingHorizontal: 14, borderRadius: 17, ...glassStyle('thin'), alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  roundText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  newCall: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.ink },
  newCallText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  call: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.twoLine },
  callTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  callDay: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  callValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  callPct: { fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  idea: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  ideaText: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  follow: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  followText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  num: { fontVariant: ['tabular-nums'] },
  railHead: { marginBottom: space.xs },
});
