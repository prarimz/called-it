import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ASSETS, assetById } from '@called-it/shared';
import { fetchBacktest } from '@/lib/sync';
import { Button, EmptyState, Group, Row, Screen, TextTabs, TopBar, OfflineBanner } from '@/components/ui';
import { AssetLogo, CallLogo } from '@/components/AssetLogo';
import { LineChart } from '@/components/LineChart';
import { Icon } from '@/components/Icon';
import { OtherCalls, SectionHead, WatchedMarkets } from '@/components/CallList';
import { useStore } from '@/state/store';
import { seedText, useLivePrices, useMarkets } from '@/lib/markets';
import { aboutAsset, assetKind, keyStats, newsFor, dailyPrices, rangePrices, RANGES, type RangeKey } from '@/lib/assetInfo';
import { currentWeight, holdingValues } from '@/lib/allocation';
import { holdingPerf, pricesFor } from '@/lib/perf';
import { takeTitle } from '@/lib/themes';
import { DEMO_CONTENT } from '@/lib/demo';
import { priceText, usd } from '@/lib/format';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { colors, fonts, gainTone, oneLine, space, type } from '@/lib/theme';

/** A low – high range that fits one cell: big prices in thousands ("$94.9k – $104.2k"). */
const priceRange = (lo: number, hi: number) => (hi >= 10_000 ? `$${(lo / 1000).toFixed(1)}k – $${(hi / 1000).toFixed(1)}k` : `${priceText(lo)} – ${priceText(hi)}`);
/** A price move in dollars at the price's own precision: "+$2.21", "−$1,840". */
/** A price change, in the asset's own precision: cents for anything priced at $1 or more ("+$0.21"), more only below. */
const signedUsdPrice = (v: number, price: number) => `${v >= 0 ? '+' : '−'}${price >= 1 ? `$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : priceText(Math.abs(v))}`;
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
const ago = (h: number) => (h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`);

/** One stock, coin, metal or market: price, chart, news, and the calls that hold it. */
function AssetScreen() {
  const { id, call } = useLocalSearchParams<{ id: string; call?: string }>();
  const live = useMarkets();
  const liveMap = useLivePrices();
  const { trending, takes, resolved, remote, watchingAssets, toggleWatchAsset, resetDraft, updateDraft, totalValue } = useStore();
  // Today first, as every broker opens. The real app has no intraday history yet, so it opens on the month.
  const [range, setRange] = useState<RangeKey>(DEMO_CONTENT ? '1D' : '1M');
  const rangeInfo = RANGES.find((x) => x.key === range)!;
  const a = live?.find((x) => x.id === id) ?? assetById(id);

  // Real daily prices from the API (a one-holding back-test), scaled to today's price.
  // Without them: the preview draws a labelled sample; the real app draws nothing.
  const [real, setReal] = useState<Record<string, number[] | 'none'>>({});
  const days = rangeInfo.days;
  useEffect(() => {
    if (!a || a.class === 'Prediction' || !days || real[`${a.id}:${days}`]) return;
    let on = true;
    fetchBacktest([{ assetId: a.id, weight: 100 }], days).then((bt) => {
      if (!on || !a) return;
      const pts = bt && !bt.skipped.length && bt.points.length > 2 ? bt.points.map((p) => p.basket) : null;
      const last = pts?.[pts.length - 1];
      setReal((r) => ({ ...r, [`${a.id}:${days}`]: pts && last ? pts.map((v) => (v / last) * a.price) : 'none' }));
    });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.id, days]);
  const got = a && days ? real[`${a.id}:${days}`] : undefined;
  const realSeries = Array.isArray(got) ? got : null;
  const sample = !realSeries && DEMO_CONTENT;
  const series = useMemo(() => {
    if (!a) return [];
    if (realSeries) return realSeries;
    if (!DEMO_CONTENT) return [];
    return rangePrices(a, rangeInfo.key);
  }, [a, rangeInfo, realSeries]);
  // Today's range comes from the same day the 1D chart draws.
  const day = useMemo(() => (a && DEMO_CONTENT ? rangePrices(a, '1D') : []), [a]);
  const year = useMemo(() => {
    const y = a ? real[`${a.id}:365`] : undefined;
    if (Array.isArray(y)) return y;
    return a && DEMO_CONTENT ? dailyPrices(a).slice(-366) : [];
  }, [a, real]);
  const [scrub, setScrub] = useState<number | null>(null);

  if (!a) return <Screen><TopBar /><EmptyState title="We couldn’t find that market" /></Screen>;

  const prediction = a.class === 'Prediction';
  const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
  const move = range === '1D' || series.length < 2 ? a.change24h : ((series[series.length - 1] - series[0]) / series[0]) * 100;
  // The same move in dollars, from the price at the start of the range.
  const moveUsd = a.price - a.price / (1 + move / 100);
  const shown = scrub !== null && series[scrub] !== undefined ? series[scrub] : a.price;
  const scrubWhen = scrub !== null && series.length > 1 ? (() => {
    const span = (days ?? 1) * 86_400_000;
    const at = Date.now() - span + (span * scrub) / (series.length - 1);
    return new Date(at).toLocaleDateString('en-US', range === '1D' ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', year: range === '1Y' || range === 'All' ? 'numeric' : undefined });
  })() : null;
  const holding = trending.filter((t) => t.status === 'live' && t.portfolio.holdings.some((h) => h.assetId === a.id))
    .sort((x, y) => (y.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0) - (x.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0));
  // Your position: what of this asset sits in each of your live calls (doubts hold it the other way, so they're left out).
  const mine = takes
    .filter((t) => t.status === 'live' && t.side !== 'short' && t.portfolio.holdings.some((h) => h.assetId === a.id))
    .map((t) => {
      const value = holdingValues(t, liveMap)[a.id] ?? 0;
      const perf = holdingPerf(t, pricesFor(t, liveMap)).find((r) => r.holding.assetId === a.id);
      return { take: t, value, share: t.valueUsd > 0 ? (value / t.valueUsd) * 100 : 0, movePct: perf?.movePct ?? null };
    })
    .sort((x, y) => y.value - x.value);
  const myExposure = mine.reduce((sum, m) => sum + m.value, 0);
  const ownCalls = mine.filter((m) => !m.take.copiedFromId).length;
  const stats = keyStats(a);
  // What callers think: how many live calls hold it and how much they put on it.
  // Today's weights (as each row shows them), over every call the sentence counts.
  const weights = [...holding, ...mine.filter((m) => !m.take.copiedFromId).map((m) => m.take)].map((t) => currentWeight(t, a.id, liveMap));
  const avgW = weights.length ? Math.round(weights.reduce((x, y) => x + y, 0) / weights.length) : 0;
  const backers = holding.reduce((x, t) => x + t.copies, 0);
  // Prediction markets that share its tags (or, for a market, stocks and coins it moves).
  const related = ASSETS.filter((x) => x.id !== a.id && (x.class === 'Prediction') !== prediction && x.tags?.some((tg) => a.tags?.includes(tg))).slice(0, 3);
  const up = move >= 0;
  const starred = Boolean(watchingAssets[a.id]);
  const startCall = () => {
    resetDraft();
    updateDraft({ text: seedText(a) });
    router.push('/take/new');
  };

  return (
    <Screen footer={<Button label={`Make a call on ${a.name}`} onPress={startCall} />}>
      <TopBar
        right={
          <Pressable onPress={() => toggleWatchAsset(a.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={starred ? 'Remove from watchlist' : 'Add to watchlist'} accessibilityState={{ selected: starred }} style={({ pressed }) => [s.watch, starred && s.watching, pressed && { opacity: 0.7 }]}>
            <Icon name="star" size={15} color={starred ? colors.accent : colors.ink} weight={starred ? 'fill' : 'regular'} />
            <Text style={[s.watchText, starred && { color: colors.accent }]}>{starred ? 'Watching' : 'Watch'}</Text>
          </Pressable>
        }
      />
      <OfflineBanner style={{ marginTop: -space.md }} />

      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <AssetLogo id={a.id} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.h2, oneLine]} numberOfLines={prediction ? 2 : 1} accessibilityRole="header">{a.name}</Text>
            <Text style={type.small}>{prediction ? 'Prediction market' : `${a.symbol} · ${assetKind(a)}`}</Text>
          </View>
        </View>
        <View>
          <Text style={s.price}>{prediction ? `${Math.round(a.price * 100)}% chance` : priceText(shown)}</Text>
          {scrubWhen ? (
            <Text style={[s.move, { color: colors.muted, fontFamily: fonts.bodyMedium }]} accessibilityLiveRegion="polite">{scrubWhen}</Text>
          ) : known && !prediction && (
            <Text style={[s.move, { color: up ? colors.gain : colors.loss }]}>
              {signedUsdPrice(moveUsd, a.price)} ({pct(move)}) <Text style={{ color: colors.muted, fontFamily: fonts.body }}>{series.length < 2 ? 'Today' : rangeInfo.label}</Text>
            </Text>
          )}
        </View>
      </View>

      {/* "Why this?": opened from a call's holdings, the reason it's in that call (written when it was built). */}
      {(() => {
        const from = call ? [...takes, ...trending, ...resolved].find((t) => t.id === call) ?? remote[call] : undefined;
        const why = from?.portfolio.holdings.find((h) => h.assetId === a.id)?.reason;
        if (!from || !why) return null;
        return (
          <Group style={{ padding: space.lg, gap: 4 }}>
            <Text style={[type.label, oneLine]} numberOfLines={1}>Why it’s in {takeTitle(from)}</Text>
            <Text style={type.body}>{why}</Text>
          </Group>
        );
      })()}

      {!prediction && (series.length > 1 || got === undefined) && (
        <View style={{ gap: space.sm }}>
          <View style={{ marginLeft: -space.xl, marginRight: -space.xs, height: 150 }}>
            {series.length > 1 && <LineChart data={series} height={150} color={up ? colors.gain : colors.loss} fill onScrub={setScrub} />}
          </View>
          <TextTabs options={RANGES.filter((r) => DEMO_CONTENT || r.key !== '1D').map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={(k) => { setScrub(null); setRange(k); }} />
          {sample && <Text style={type.meta}>Sample prices in this preview.</Text>}
        </View>
      )}

      {!prediction && (stats.length > 0 || (day.length > 0 && year.length > 0)) && (
        <View>
          <SectionHead title="Key stats" />
          <Group style={{ paddingHorizontal: space.lg }}>
            {[
              ...(day.length > 0 ? [{ label: 'Today’s range', value: priceRange(Math.min(...day), Math.max(...day)) }] : []),
              // The past year includes today, so today's high and low sit inside it.
              ...(year.length > 0 ? [{ label: '52-week range', value: priceRange(Math.min(...year, ...day), Math.max(...year, ...day)) }] : []),
              ...stats,
            ].map((k, i) => (
              <View key={k.label} style={[s.stat, i > 0 && s.statLine]} accessible accessibilityLabel={`${k.label}, ${k.value}`}>
                <Text style={[type.body, { flex: 1, fontSize: 15 }]}>{k.label}</Text>
                <Text style={s.statValue}>{k.value}</Text>
              </View>
            ))}
          </Group>
          {DEMO_CONTENT && stats.length > 0 && <Text style={[type.meta, { marginTop: space.sm }]}>Sample figures in this preview.</Text>}
        </View>
      )}

      {mine.length > 0 && (
        <View>
          <SectionHead title="Your position" />
          <Text style={[type.small, s.num, { marginTop: -space.sm, marginBottom: space.md }]}>
            {usd(myExposure, { cents: true })} · {totalValue > 0 ? `${((myExposure / totalValue) * 100).toFixed(1)}% of your portfolio` : ''}
          </Text>
          <Group>
            {mine.map((m, i) => (
              <Row key={m.take.id} first={i === 0} onPress={() => router.push(`/take/${m.take.id}`)} accessibilityLabel={`${takeTitle(m.take)}: ${a.name} ${usd(m.value, { cents: true })}, ${Math.round(m.share)}% of this call${m.movePct === null ? '' : `, ${pct(m.movePct)} for you`}`}>
                <CallLogo take={m.take} size={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.h3, oneLine, { fontSize: 15 }]} numberOfLines={1}>{takeTitle(m.take)}</Text>
                  <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{a.name} {usd(m.value, { cents: true })} · {Math.round(m.share)}% of this call</Text>
                </View>
                {m.movePct !== null && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[s.rowValue, { color: gainTone(m.movePct) }]}>{pct(m.movePct)}</Text>
                    <Text style={type.meta}>for you</Text>
                  </View>
                )}
              </Row>
            ))}
          </Group>
        </View>
      )}

      <View>
        <SectionHead title="About" />
        <Group style={{ padding: space.lg }}>
          <Text style={[type.body, { color: colors.ink }]}>{aboutAsset(a)}</Text>
        </Group>
      </View>

      <View>
        <SectionHead title={`Calls that hold ${a.name}`} />
        {holding.length + ownCalls > 0 && (
          <Text style={[type.small, { marginTop: -space.sm, marginBottom: space.md }]}>
            {holding.length + ownCalls} live {holding.length + ownCalls === 1 ? 'call holds' : 'calls hold'} it{ownCalls ? `, including ${ownCalls} of yours` : ''}{holding.length > 1 ? `. On average ${avgW}% of the call, with ${backers.toLocaleString()} people backing them.` : '.'}
          </Text>
        )}
        {holding.length ? <OtherCalls takes={holding} caption="since called" meta={(t) => `@${t.authorHandle} · ${Math.round(currentWeight(t, a.id, liveMap))}% of the call`} /> : <EmptyState title={ownCalls ? 'No one else’s calls hold it yet' : `No calls hold ${a.name} yet`} body="Make the first one." />}
      </View>
      <View>
        {DEMO_CONTENT && <SectionHead title="News" />}
        {DEMO_CONTENT && <Group>
          {newsFor(a).map((n, i) => (
            <Row key={n.title} first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.news}>{n.title}</Text>
                <Text style={type.meta}>{n.source} · {ago(n.hoursAgo)}</Text>
              </View>
            </Row>
          ))}
        </Group>}
        {DEMO_CONTENT && <Text style={[type.meta, { marginTop: space.sm }]}>Sample headlines in this preview.</Text>}
      </View>

      {related.length > 0 && (
        <View>
          <SectionHead title={prediction ? 'Related markets' : 'Prediction markets'} />
          <WatchedMarkets ids={related.map((x) => x.id)} live={live} />
        </View>
      )}
    </Screen>
  );
}


const s = StyleSheet.create({
  watch: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.fill },
  watching: { backgroundColor: colors.accentSoft },
  watchText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  price: type.money,
  move: { fontFamily: fonts.bodySemi, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.sm },
  statLine: { borderTopWidth: 1, borderTopColor: colors.line },
  statValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  news: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
});

export default function AssetPage() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <AssetScreen />;
}
