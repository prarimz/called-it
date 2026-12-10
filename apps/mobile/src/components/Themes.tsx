import { StyleSheet, Text, View } from 'react-native';
import { assetById } from '@called-it/shared';
import { AssetLogo } from './AssetLogo';
import { THEME_SHADES, type ThemeGroup } from '@/lib/themes';
import { colors, fonts, space, oneLine } from '@/lib/theme';
import { useThemeMode } from '@/lib/themeMode';

// On dark cards the ramp runs light to mid, so the biggest theme still stands out.
const DARK_SHADES = ['#DDF3EF', '#B3E3DB', '#7FD0C3', '#4DBCAB', '#1AAA96', '#0B7366'];
// Cash is an outlined box, not a fill.
const cashBorder = (onDark: boolean) => (onDark ? 'rgba(255,255,255,0.45)' : colors.lineStrong);
export const shade = (i: number, onDark = false) => {
  const ramp = onDark ? DARK_SHADES : THEME_SHADES;
  return ramp[Math.min(i, ramp.length - 1)];
};

/** One stacked bar: a deep-to-light blue block per theme, cash as an empty box. */
export function ThemeBar({ groups, height = 14, gap = 3, onDark: forced }: { groups: ThemeGroup[]; height?: number; gap?: number; onDark?: boolean }) {
  // On a dark card or in dark mode the ramp runs light to mid, or the deep blocks vanish.
  const [, scheme] = useThemeMode();
  const onDark = forced ?? scheme === 'dark';
  let i = 0;
  return (
    // Decorative: ThemeList beside it carries the same numbers for screen readers.
    <View style={{ flexDirection: 'row', gap, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {groups.map((g) => {
        const color = g.cash ? 'transparent' : shade(i++, onDark);
        return (
          <View
            key={g.name}
            style={{ flex: g.weight, borderRadius: 3, backgroundColor: color, borderWidth: g.cash ? 1.5 : 0, borderColor: cashBorder(onDark) }}
          />
        );
      })}
    </View>
  );
}

/** Legend under the bar. With `holdings`, each theme lists what it owns. */
export function ThemeList({ groups, holdings = false, onDark = false }: { groups: ThemeGroup[]; holdings?: boolean; onDark?: boolean }) {
  const ink = onDark ? '#FFFFFF' : colors.ink;
  const sub = onDark ? 'rgba(255,255,255,0.65)' : colors.muted;
  let i = 0;
  return (
    <View style={{ gap: holdings ? space.md : 5 }}>
      {groups.map((g) => {
        const color = g.cash ? 'transparent' : shade(i++, onDark);
        return (
          <View key={g.name} style={{ gap: 6 }}>
            <View style={s.row} accessible accessibilityLabel={`${g.name}, ${g.weight}%`}>
              <View style={[s.swatch, { backgroundColor: color, borderWidth: g.cash ? 1.5 : 0, borderColor: cashBorder(onDark) }]} />
              <Text style={[s.name, oneLine, { color: g.cash ? sub : ink }]} numberOfLines={1}>{g.name}</Text>
              <Text style={[s.pct, { color: g.cash ? sub : ink }]}>{g.weight}%</Text>
            </View>
            {holdings && !g.cash && (
              <View style={{ gap: 6, paddingLeft: 22 }}>
                {g.holdings.map((h) => {
                  const a = assetById(h.assetId);
                  return (
                    <View key={h.assetId} style={s.holding} accessible accessibilityLabel={`${a?.name ?? h.assetId}, ${h.weight}%`}>
                      <AssetLogo id={h.assetId} size={22} />
                      <Text style={[s.holdName, oneLine, { color: ink }]} numberOfLines={1}>{a?.name ?? h.assetId}</Text>
                      <Text style={[s.holdPct, { color: sub }]}>{h.weight}%</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 12, height: 12, borderRadius: 2 },
  name: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15 },
  pct: { fontFamily: fonts.bodySemi, fontSize: 15, fontVariant: ['tabular-nums'] },
  holding: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  holdName: { flex: 1, fontFamily: fonts.body, fontSize: 13 },
  holdPct: { fontFamily: fonts.bodyMedium, fontSize: 13, fontVariant: ['tabular-nums'] },
});
