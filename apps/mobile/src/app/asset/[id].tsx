import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById } from '@called-it/shared';
import { Button, EmptyState, Group, Row, Screen, TextTabs, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { LineChart } from '@/components/LineChart';
import { Icon } from '@/components/Icon';
import { OtherCalls, SectionHead } from '@/components/CallList';
import { useStore } from '@/state/store';
import { seedText, useMarkets } from '@/lib/markets';
import { aboutAsset, newsFor, priceHistory, RANGES, type RangeKey } from '@/lib/assetInfo';
import { DEMO_CONTENT } from '@/lib/demo';
import { usd } from '@/lib/format';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

const price = (p: number) => (p >= 1000 ? `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toPrecision(3)}`);
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
const ago = (h: number) => (h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`);

/** One stock, coin, metal or market: price, chart, news, and the calls that hold it. */
function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const live = useMarkets();
  const { trending, takes, watchingAssets, toggleWatchAsset, resetDraft, updateDraft } = useStore();
  const [range, setRange] = useState<RangeKey>('1M');
  const a = live?.find((x) => x.id === id) ?? assetById(id);

  const series = useMemo(() => {
    if (!a) return [];
    const r = RANGES.find((x) => x.key === range)!;
    return priceHistory(a, r.points, r.vol, r.key);
  }, [a, range]);
  const day = useMemo(() => (a ? priceHistory(a, 48, 0.5, '1D') : []), [a]);
  const year = useMemo(() => (a ? priceHistory(a, 120, 6, '1Y') : []), [a]);

  if (!a) return <Screen><TopBar /><EmptyState title="We couldn’t find that market" /></Screen>;

  const prediction = a.class === 'Prediction';
  const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
  const move = range === '1D' ? a.change24h : ((series[series.length - 1] - series[0]) / series[0]) * 100;
  const up = move >= 0;
  const starred = Boolean(watchingAssets[a.id]);
  const holding = trending.filter((t) => t.status === 'live' && t.portfolio.holdings.some((h) => h.assetId === a.id))
    .sort((x, y) => (y.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0) - (x.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0));
  const mine = takes.filter((t) => t.status === 'live' && t.portfolio.holdings.some((h) => h.assetId === a.id));
  const myExposure = mine.reduce((s, t) => s + t.valueUsd * ((t.portfolio.holdings.find((h) => h.assetId === a.id)?.weight ?? 0) / 100), 0);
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
          <Text style={s.price}>{prediction ? `${Math.round(a.price * 100)}% chance` : price(a.price)}</Text>
          {known && !prediction && (
            <Text style={[s.move, { color: up ? colors.gain : colors.loss }]}>
              {pct(move)} <Text style={{ color: colors.muted, fontFamily: fonts.body }}>{range === '1D' ? 'today' : range === '1W' ? 'this week' : range === '1M' ? 'this month' : 'this year'}</Text>
            </Text>
          )}
        </View>
      </View>

      {!prediction && (
        <View style={{ gap: space.sm }}>
          <View style={{ marginHorizontal: -space.xl }}>
            <LineChart data={series} height={150} color={up ? colors.gain : colors.loss} fill />
          </View>
          <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
        </View>
      )}

      {mine.length > 0 && (
        <Group style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Text style={type.meta}>You hold it in {mine.length === 1 ? '1 call' : `${mine.length} calls`}</Text>
            <Text style={s.cellValue}>{usd(myExposure, { cents: true })}</Text>
          </View>
        </Group>
      )}

      {!prediction && (
        <Group style={{ flexDirection: 'row' }}>
          <Cell label="Today’s range" value={`${price(Math.min(...day))} – ${price(Math.max(...day))}`} />
          <Cell label="1-year range" value={`${price(Math.min(...year))} – ${price(Math.max(...year))}`} line />
        </Group>
      )}

      <View>
        <SectionHead title="About" />
        <Group style={{ padding: space.lg }}>
          <Text style={[type.body, { color: colors.ink }]}>{aboutAsset(a)}</Text>
        </Group>
      </View>

      <View>
        <SectionHead title="News" />
        <Group>
          {newsFor(a).map((n, i) => (
            <Row key={n.title} first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.news}>{n.title}</Text>
                <Text style={type.meta}>{n.source} · {ago(n.hoursAgo)}</Text>
              </View>
            </Row>
          ))}
        </Group>
        {DEMO_CONTENT && <Text style={[type.meta, { marginTop: space.sm }]}>Sample headlines in this preview.</Text>}
      </View>

      <View>
        <SectionHead title={holding.length ? `In ${holding.length} ${holding.length === 1 ? 'call' : 'calls'} on Foresia` : 'Calls on Foresia'} />
        {holding.length ? <OtherCalls takes={holding} /> : <EmptyState title={`No calls hold ${a.name} yet`} body="Make the first one." />}
      </View>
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
  price: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  move: { fontFamily: fonts.bodySemi, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  news: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
});

export default function AssetPage() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <AssetScreen />;
}
