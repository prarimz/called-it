import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ASSETS, assetById } from '@called-it/shared';
import { fetchBacktest } from '@/lib/sync';
import { Button, EmptyState, Group, Row, Screen, TextTabs, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { LineChart } from '@/components/LineChart';
import { Icon } from '@/components/Icon';
import { MyCalls, OtherCalls, SectionHead, WatchedMarkets } from '@/components/CallList';
import { useStore } from '@/state/store';
import { seedText, useMarkets } from '@/lib/markets';
import { aboutAsset, newsFor, priceHistory, RANGES, type RangeKey } from '@/lib/assetInfo';
import { DEMO_CONTENT } from '@/lib/demo';
import { usd } from '@/lib/format';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

/** A low – high range that fits one cell: big prices in thousands ("$94.9k – $104.2k"). */
const priceRange = (lo: number, hi: number) => (hi >= 10_000 ? `$${(lo / 1000).toFixed(1)}k – $${(hi / 1000).toFixed(1)}k` : `${price(lo)} – ${price(hi)}`);
const price = (p: number) => (p >= 1000 ? `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toPrecision(3)}`);
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
const DAYS: Record<RangeKey, number | null> = { '1D': null, '1W': 7, '1M': 30, '1Y': 365 };
const ago = (h: number) => (h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`);

/** One stock, coin, metal or market: price, chart, news, and the calls that hold it. */
function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const live = useMarkets();
  const { trending, takes, watchingAssets, toggleWatchAsset, resetDraft, updateDraft } = useStore();
  const [range, setRange] = useState<RangeKey>('1M');
  const a = live?.find((x) => x.id === id) ?? assetById(id);

  // Real daily prices from the API (a one-holding back-test), scaled to today's price.
  // Without them: the preview draws a labelled sample; the real app draws nothing.
  const [real, setReal] = useState<Record<string, number[] | 'none'>>({});
  const days = DAYS[range];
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
    const r = RANGES.find((x) => x.key === range)!;
    return priceHistory(a, r.points, r.vol, r.key);
  }, [a, range, realSeries]);
  const day = useMemo(() => (a && DEMO_CONTENT ? priceHistory(a, 48, 0.5, '1D') : []), [a]);
  const year = useMemo(() => {
    const y = a ? real[`${a.id}:365`] : undefined;
    if (Array.isArray(y)) return y;
    return a && DEMO_CONTENT ? priceHistory(a, 120, 6, '1Y') : [];
  }, [a, real]);
  const [scrub, setScrub] = useState<number | null>(null);

  if (!a) return <Screen><TopBar /><EmptyState title="We couldn’t find that market" /></Screen>;

  const prediction = a.class === 'Prediction';
  const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
  const move = range === '1D' || series.length < 2 ? a.change24h : ((series[series.length - 1] - series[0]) / series[0]) * 100;
  const shown = scrub !== null && series[scrub] !== undefined ? series[scrub] : a.price;
  const scrubWhen = scrub !== null && series.length > 1 ? (() => {
    const span = (days ?? 1) * 86_400_000;
    const at = Date.now() - span + (span * scrub) / (series.length - 1);
    return new Date(at).toLocaleDateString('en-US', range === '1D' ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', year: range === '1Y' ? 'numeric' : undefined });
  })() : null;
  const holding = trending.filter((t) => t.status === 'live' && t.portfolio.holdings.some((h) => h.assetId === a.id))
    .sort((x, y) => (y.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0) - (x.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0));
  const mine = takes.filter((t) => t.status === 'live' && t.portfolio.holdings.some((h) => h.assetId === a.id));
  const myExposure = mine.reduce((s, t) => s + t.valueUsd * ((t.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0) / 100), 0);
  // What callers think: how many live calls hold it and how much they put on it.
  const weights = holding.map((t) => t.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0);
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

      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <AssetLogo id={a.id} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.h2, oneLine]} numberOfLines={prediction ? 2 : 1} accessibilityRole="header">{a.name}</Text>
            <Text style={type.small}>{prediction ? 'Prediction market' : `${a.symbol} · ${a.class}`}</Text>
          </View>
        </View>
        <View>
          <Text style={s.price}>{prediction ? `${Math.round(a.price * 100)}% chance` : price(shown)}</Text>
          {scrubWhen ? (
            <Text style={[s.move, { color: colors.muted, fontFamily: fonts.bodyMedium }]} accessibilityLiveRegion="polite">{scrubWhen}</Text>
          ) : known && !prediction && (
            <Text style={[s.move, { color: up ? colors.gain : colors.loss }]}>
              {pct(move)} <Text style={{ color: colors.muted, fontFamily: fonts.body }}>{range === '1D' || series.length < 2 ? 'today' : range === '1W' ? 'this week' : range === '1M' ? 'this month' : 'this year'}</Text>
            </Text>
          )}
        </View>
      </View>

      {!prediction && (series.length > 1 || got === undefined) && (
        <View style={{ gap: space.sm }}>
          <View style={{ marginLeft: -space.xl, marginRight: -space.xs, height: 150 }}>
            {series.length > 1 && <LineChart data={series} height={150} color={up ? colors.gain : colors.loss} fill onScrub={setScrub} />}
          </View>
          <TextTabs options={RANGES.filter((r) => DEMO_CONTENT || r.key !== '1D').map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={(k) => { setScrub(null); setRange(k); }} />
          {sample && <Text style={type.meta}>Sample prices in this preview.</Text>}
        </View>
      )}

      {mine.length > 0 && (
        <View style={{ gap: space.sm }}>
          <Group style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text style={type.meta}>You hold it in {mine.length === 1 ? '1 call' : `${mine.length} calls`}</Text>
              <Text style={s.cellValue}>{usd(myExposure, { cents: true })}</Text>
            </View>
          </Group>
          <MyCalls takes={mine} />
        </View>
      )}

      {!prediction && day.length > 0 && year.length > 0 && (
        <Group style={{ flexDirection: 'row' }}>
          <Cell label="Today’s range" value={priceRange(Math.min(...day), Math.max(...day))} />
          <Cell label="1-year range" value={priceRange(Math.min(...year), Math.max(...year))} line />
        </Group>
      )}

      <View>
        <SectionHead title="About" />
        <Group style={{ padding: space.lg }}>
          <Text style={[type.body, { color: colors.ink }]}>{aboutAsset(a)}</Text>
        </Group>
      </View>

      <View>
        <SectionHead title={holding.length ? `In ${holding.length} ${holding.length === 1 ? 'call' : 'calls'} on Foresia` : 'Calls on Foresia'} />
        {holding.length > 1 && (
          <Text style={[type.small, { marginBottom: space.md }]}>
            {holding.length} live calls hold it, at {avgW}% on average, with {backers.toLocaleString()} people backing them.
          </Text>
        )}
        {holding.length ? <OtherCalls takes={holding} /> : <EmptyState title={`No calls hold ${a.name} yet`} body="Make the first one." />}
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

function Cell({ label, value, line }: { label: string; value: string; line?: boolean }) {
  return (
    <View style={[s.cell, line && { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
      <Text style={type.meta}>{label}</Text>
      <Text style={[s.cellValue, { fontSize: 15 }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  watch: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.fill },
  watching: { backgroundColor: colors.accentSoft },
  watchText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  price: type.money,
  move: { fontFamily: fonts.bodySemi, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  news: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
});

export default function AssetPage() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <AssetScreen />;
}
