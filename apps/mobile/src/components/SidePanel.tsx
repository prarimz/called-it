import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { ASSETS, type Asset } from '@called-it/shared';
import { AssetLogo } from './AssetLogo';
import { colors, fonts, space, oneLine, row } from '@/lib/theme';

export const RAIL_W = 320;
const MAIN_MAX = 680;
const GAP = 48;

// The rail stays in view while the main column scrolls (web only; desktop is web-only).
const sticky: ViewStyle = Platform.OS === 'web' ? ({ position: 'sticky', top: space.xxl } as unknown as ViewStyle) : {};

/** Desktop two-column page: the main content plus a right rail. Use inside `<Screen wide>`. */
export function TwoColumn({ main, rail }: { main: ReactNode; rail: ReactNode }) {
  return (
    <View style={s.cols}>
      <View style={s.main}>{main}</View>
      <View style={[s.rail, sticky]}>{rail}</View>
    </View>
  );
}

const MOVER_FALLBACK = ['sol', 'coin', 'ccj', 'tsla', 'nvda', 'btc', 'gold', 'oil'];
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

/** Today's biggest movers as a compact vertical list, for the rail. */
export function MoverList({ assets, onPick, max = 6 }: { assets?: Asset[] | null; onPick: (a: Asset) => void; max?: number }) {
  const live = assets?.filter((a) => a.class !== 'Prediction' && Number.isFinite(a.change24h));
  const pool = live?.length ? live : MOVER_FALLBACK.map((id) => ASSETS.find((a) => a.id === id)).filter((a): a is Asset => !!a);
  const movers = [...pool].sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, max);
  return (
    <View>
      {movers.map((a, i) => (
        <Pressable
          key={a.id}
          onPress={() => onPick(a)}
          accessibilityRole="button"
          accessibilityLabel={`${a.name}, ${a.change24h >= 0 ? 'up' : 'down'} ${Math.abs(a.change24h).toFixed(1)}% today. Make a call`}
          style={({ pressed }) => [s.mover, i > 0 && s.line, pressed && { opacity: 0.6 }]}
        >
          <AssetLogo id={a.id} size={26} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.sym, oneLine]} numberOfLines={1}>{a.symbol}</Text>
            <Text style={[s.name, oneLine]} numberOfLines={1}>{a.name}</Text>
          </View>
          <Text style={[s.pct, { color: a.change24h >= 0 ? colors.gain : colors.loss }]}>{signed(a.change24h)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: GAP },
  main: { flex: 1, minWidth: 0, maxWidth: MAIN_MAX, gap: space.xl },
  rail: { width: RAIL_W, flexShrink: 0, gap: space.xl },
  mover: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  sym: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  name: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  pct: { fontFamily: fonts.bodySemi, fontSize: 14, fontVariant: ['tabular-nums'] },
});
