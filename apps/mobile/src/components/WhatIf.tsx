import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { Holding } from '@called-it/shared';
import { assetById } from '@called-it/shared';
import { FadeIn, Gain, TextTabs } from './ui';
import { fetchBacktest, type Backtest } from '@/lib/sync';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';
import { scrubProps } from '@/lib/scrub';
import { LineChart } from './LineChart';
import { shortDate } from '@/lib/format';

const RANGES = [
  { label: '1M', days: 30 },
  { label: '3M', days: 91 },
  { label: '6M', days: 182 },
  { label: '1Y', days: 365 },
] as const;

const pct = (x: number) => (x - 1) * 100;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;

/** Two lines on one scale: the basket (solid) and the S&P 500 (dashed). */
function CompareChart({ a, b, height = 130, label, onScrub }: { a: number[]; b: number[]; height?: number; label: string; onScrub: (i: number | null) => void }) {
  const [width, setWidth] = useState(0);
  const [idx, setIdx] = useState<number | null>(null);
  const set = (i: number | null) => {
    setIdx(i);
    onScrub(i);
  };
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const all = [...a, ...b, 1];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const pad = 6;
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const path = (d: number[]) =>
    d.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(d.length - 1, 1)) * (width - pad * 2) + pad).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const up = a[a.length - 1] >= 1;
  const cx = idx !== null ? (idx / Math.max(a.length - 1, 1)) * (width - pad * 2) + pad : null;
  return (
    <View style={{ height }} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} {...scrubProps(width, a.length, pad, set)}>
      {width > 0 && a.length > 1 && (
        <Svg width={width} height={height} pointerEvents="none">
          <Line x1={0} x2={width} y1={y(1)} y2={y(1)} stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />
          <Path d={path(b)} stroke={colors.faint} strokeWidth={1.25} fill="none" strokeLinejoin="round" />
          <Path d={path(a)} stroke={up ? colors.gain : colors.loss} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {cx !== null && idx !== null && (
            <>
              <Line x1={cx} x2={cx} y1={0} y2={height} stroke={colors.faint} strokeWidth={1} />
              <Circle cx={cx} cy={y(b[idx])} r={3.5} fill={colors.faint} stroke={colors.bg} strokeWidth={1.5} />
              <Circle cx={cx} cy={y(a[idx])} r={4.5} fill={up ? colors.gain : colors.loss} stroke={colors.bg} strokeWidth={2} />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}

/**
 * The basket over the last year, in one line and a small chart, before you invest.
 * Real daily prices from the API; hidden when there's no history (never invented).
 */
export function PastYear({ holdings }: { holdings: Holding[] }) {
  const [bt, setBt] = useState<Backtest | null | 'error'>(null);
  const key = holdings.map((h) => `${h.assetId}:${h.weight}`).join(',');
  useEffect(() => {
    let live = true;
    setBt(null);
    fetchBacktest(holdings.map((h) => ({ assetId: h.assetId, weight: h.weight })), 365).then((r) => live && setBt(r ?? 'error'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!bt || bt === 'error' || bt.points.length < 2) return null;
  const last = bt.points[bt.points.length - 1];
  const g = pct(last.basket);
  const m = pct(last.market);
  return (
    <View style={{ gap: space.sm }}>
      <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>
        This mix over the last {bt.days >= 360 ? 'year' : `${bt.days} days`}: <Text style={{ color: g >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{signedPct(g)}</Text> · S&amp;P {signedPct(m)}
      </Text>
      <LineChart data={bt.points.map((p) => p.basket)} height={56} color={g >= 0 ? colors.gain : colors.loss} fill={false} baseline />
      <Text style={type.meta}>Past performance on real prices, not a forecast.</Text>
    </View>
  );
}
const signedPct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

/**
 * "What if you'd made this call earlier?" The same basket on real daily
 * prices over a past window, next to the S&P 500. Cached per range.
 */
export function WhatIf({ holdings }: { holdings: Holding[] }) {
  const [days, setDays] = useState<number>(365);
  const [data, setData] = useState<Record<number, Backtest | 'error'>>({});
  const [scrub, setScrub] = useState<number | null>(null);
  const key = holdings.map((h) => `${h.assetId}:${h.weight}`).join(',');

  useEffect(() => {
    if (data[days]) return;
    let live = true;
    fetchBacktest(holdings.map((h) => ({ assetId: h.assetId, weight: h.weight })), days).then((r) => {
      if (live) setData((d) => ({ ...d, [days]: r ?? 'error' }));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, key]);

  const r = data[days];
  const bt = r && r !== 'error' ? r : null;
  const basket = bt?.points.map((p) => p.basket) ?? [];
  const market = bt?.points.map((p) => p.market) ?? [];
  const at = scrub !== null && scrub < basket.length ? scrub : basket.length - 1;
  const g = basket.length ? pct(basket[at]) : 0;
  const m = market.length ? pct(market[at]) : 0;
  // Line and legend take the colour of the whole window, not the scrubbed point.
  const up = basket.length ? basket[basket.length - 1] >= 1 : true;
  const shortWindow = bt && bt.days < days - 3;
  const skippedNames = bt?.skipped.map((id) => assetById(id)?.name ?? id) ?? [];

  const anyLoaded = Object.values(data).some((v) => v !== 'error');
  if (r === 'error' && !anyLoaded) return null;

  return (
    <View style={{ gap: space.md }}>
      <Text style={type.section}>What if</Text>
      {r === 'error' ? (
        <Text style={type.small}>No price history for this range. Try another.</Text>
      ) : !bt ? (
        <View style={{ gap: space.md }} accessible accessibilityRole="progressbar" accessibilityLabel="Loading price history">
          <View style={{ gap: 6 }}>
            <View style={[s.bone, { width: 140, height: 13 }]} />
            <View style={[s.bone, { width: 88, height: 26 }]} />
          </View>
          <View style={[s.bone, { height: 130 }]} />
          <View style={[s.bone, { width: 150, height: 12 }]} />
        </View>
      ) : (
        <FadeIn style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ gap: 2, flexShrink: 1 }}>
              <Text style={[type.small, s.tnum]} numberOfLines={1}>{scrub !== null && bt.points[at] ? `By ${shortDate(new Date(bt.points[at].t).toISOString())}` : `If called ${bt.days} days ago`}</Text>
              <Gain value={g} style={s.big} />
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
              <Text style={[type.small, oneLine]} numberOfLines={1}>S&amp;P 500</Text>
              <Text style={[s.mkt, oneLine, { color: m >= 0 ? colors.gain : colors.loss }]} numberOfLines={1}>{signed(m)}</Text>
            </View>
          </View>
          <CompareChart a={basket} b={market} label={`This call ${signed(pct(basket[basket.length - 1]))}, S&P 500 ${signed(pct(market[market.length - 1]))} over ${bt.days} days`} onScrub={setScrub} />
          <View style={{ flexDirection: 'row', gap: space.lg }} aria-hidden>
            <View style={s.key}><View style={[s.swatch, { backgroundColor: up ? colors.gain : colors.loss }]} /><Text style={[s.keyText, oneLine]}>This call</Text></View>
            <View style={s.key}><View style={[s.swatch, { backgroundColor: colors.faint }]} /><Text style={[s.keyText, oneLine]}>S&amp;P 500</Text></View>
          </View>
        </FadeIn>
      )}
      <TextTabs options={RANGES.map((x) => ({ key: x.days, label: x.label }))} value={days} onChange={setDays} />
      {bt ? (
        <Text style={s.note}>
          Real daily prices, same weights throughout. Past moves, not a promise.
          {shortWindow ? ` Some holdings have only ${bt.days} days of history.` : ''}
          {skippedNames.length ? ` Left out, no history: ${skippedNames.join(', ')}.` : ''}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  bone: { backgroundColor: colors.line, borderRadius: 8, opacity: 0.6 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 2, borderRadius: 1 },
  keyText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  mkt: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  big: { fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  tnum: { fontVariant: ['tabular-nums'] },
  note: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.muted },
});
