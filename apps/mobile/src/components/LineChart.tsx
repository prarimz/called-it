import { useId, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, Circle, Line } from 'react-native-svg';
import { colors, fonts, space, type } from '@/lib/theme';
import { scrubProps } from '@/lib/scrub';

/**
 * `baseline` draws a dashed line at the first value (where you started).
 * `onScrub` makes the chart draggable (hover on web): it gets the index under
 * the finger, or null when let go, and the chart draws a cursor there.
 * `compare` draws a second series on the same scale, dashed and quiet (the S&P 500 over
 * the same days); the screen names it in a legend (`ChartLegend`).
 */
export function LineChart({
  data,
  height = 120,
  color = colors.gain,
  fill = true,
  baseline = false,
  onScrub,
  compare,
}: {
  data: number[];
  height?: number;
  color?: string;
  fill?: boolean;
  baseline?: boolean;
  onScrub?: (i: number | null) => void;
  compare?: number[] | null;
}) {
  const [width, setWidth] = useState(0);
  const [idx, setIdx] = useState<number | null>(null);
  const gid = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  // Room for the end dot's halo, so it never touches the edge.
  const pad = 8;

  let line = '';
  let area = '';
  let last = { x: 0, y: 0 };
  let baseY = 0;
  let pts: { x: number; y: number }[] = [];
  let cmp = '';
  // A brand-new call has one point; draw it as a flat line from day one.
  if (data.length === 1) data = [data[0], data[0]];
  if (width > 0 && data.length > 1) {
    const other = compare && compare.length > 1 ? compare : null;
    const min = Math.min(...data, ...(other ?? []));
    const max = Math.max(...data, ...(other ?? []));
    const span = max - min || 1;
    const at = (v: number, i: number, n: number) => ({
      x: (i / (n - 1)) * (width - pad * 2) + pad,
      y: pad + (1 - (v - min) / span) * (height - pad * 2),
    });
    pts = data.map((v, i) => at(v, i, data.length));
    if (other) {
      const c = other.map((v, i) => at(v, i, other.length));
      cmp = c.map((pt, i) => `${i ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    }
    line = pts.map((pt, i) => `${i ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    area = `${line} L${pts[pts.length - 1].x},${height} L${pts[0].x},${height} Z`;
    last = pts[pts.length - 1];
    baseY = pts[0].y;
  }

  const set = (i: number | null) => {
    setIdx(i);
    onScrub?.(i);
  };
  const cursor = idx !== null ? pts[idx] : undefined;
  const dot = cursor ?? last;

  return (
    <View style={{ height }} onLayout={onLayout} {...(onScrub ? scrubProps(width, data.length, pad, set) : {})}>
      {width > 0 && (
        <Svg width={width} height={height} pointerEvents="none">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.1} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {baseline && <Line x1={0} x2={width} y1={baseY} y2={baseY} stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />}
          {cmp ? <Path d={cmp} stroke={colors.faint} strokeWidth={1.5} strokeDasharray="5 4" fill="none" strokeLinejoin="round" /> : null}
          {fill && <Path d={area} fill={`url(#${gid})`} />}
          <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {cursor && <Line x1={cursor.x} x2={cursor.x} y1={0} y2={height} stroke={colors.faint} strokeWidth={1} />}
          {pts.length > 0 && !cursor && <Circle cx={dot.x} cy={dot.y} r={6} fill={color} opacity={0.2} />}
          {pts.length > 0 && <Circle cx={dot.x} cy={dot.y} r={3} fill={color} />}
        </Svg>
      )}
    </View>
  );
}

/** The key under a chart with a comparison: a solid swatch for the line, a dashed one for `compare`. */
export function ChartLegend({ items }: { items: { label: string; value: string; tone: string; dashed?: boolean }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: 4 }} accessible accessibilityLabel={items.map((i) => `${i.label} ${i.value}`).join(', ')}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: i.dashed ? 'dashed' : 'solid', borderColor: i.dashed ? colors.faint : i.tone }} />
          <Text style={[type.meta, { fontVariant: ['tabular-nums'] }]}>
            {i.label} <Text style={{ color: i.dashed ? colors.muted : i.tone, fontFamily: fonts.bodySemi }}>{i.value}</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}
