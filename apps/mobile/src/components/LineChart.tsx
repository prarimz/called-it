import { useId, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, Circle, Line } from 'react-native-svg';
import { colors } from '@/lib/theme';

/** `baseline` draws a dashed line at the first value (where you started). */
export function LineChart({ data, height = 120, color = colors.gain, fill = true, baseline = false }: { data: number[]; height?: number; color?: string; fill?: boolean; baseline?: boolean }) {
  const [width, setWidth] = useState(0);
  const gid = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  let line = '';
  let area = '';
  let last = { x: 0, y: 0 };
  let baseY = 0;
  // A brand-new call has one point; draw it as a flat line from day one.
  if (data.length === 1) data = [data[0], data[0]];
  if (width > 0 && data.length > 1) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const pad = 6;
    const span = max - min || 1;
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * (width - pad * 2) + pad,
      y: pad + (1 - (v - min) / span) * (height - pad * 2),
    }));
    line = pts.map((pt, i) => `${i ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    area = `${line} L${pts[pts.length - 1].x},${height} L${pts[0].x},${height} Z`;
    last = pts[pts.length - 1];
    baseY = pts[0].y;
  }

  return (
    <View style={{ height }} onLayout={onLayout}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.1} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {baseline && <Line x1={0} x2={width} y1={baseY} y2={baseY} stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />}
          {fill && <Path d={area} fill={`url(#${gid})`} />}
          <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={last.x} cy={last.y} r={4.5} fill={color} stroke={colors.card} strokeWidth={2} />
        </Svg>
      )}
    </View>
  );
}
