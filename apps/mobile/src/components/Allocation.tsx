import { assetKind } from '@/lib/assetInfo';
import { Fragment } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { assetById, RULES, type Holding } from '@called-it/shared';
import { AssetLogo } from './AssetLogo';
import { Icon } from './Icon';
import { Gain, Group, Row } from './ui';
import { shade as shadeOf, ThemeBar } from './Themes';
import { groupThemes } from '@/lib/themes';
import { useThemeMode } from '@/lib/themeMode';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

/**
 * What a portfolio owns, in one grouped list: a bar of its themes, then each theme as a
 * small label (with its share) over its holdings, cash last. Each holding shows its weight
 * and why it's there, and opens its asset page. Used on Review and on the call page.
 */
export function Allocation({ holdings, today = false, note }: { holdings: Holding[]; today?: boolean; note?: string }) {
  const groups = groupThemes(holdings);
  const themed = groups.filter((g) => !g.cash);
  const labels = themed.length > 1;
  const [, scheme] = useThemeMode();
  let shade = 0;
  return (
    <View style={{ gap: space.md }}>
      {labels && <ThemeBar groups={groups} height={10} />}
      <Group>
        {groups.map((g, gi) => {
          const swatch = g.cash ? null : shadeOf(shade++, scheme === 'dark');
          if (g.cash) {
            return (
              <Row key="cash" first={gi === 0} accessibilityLabel={`Cash, ${g.weight}%. Kept back so the agent can buy dips.`} style={{ alignItems: 'flex-start' }}>
                <View style={s.cashMark}><Icon name="dollar" size={16} color={colors.muted} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={s.name}>Cash</Text>
                  <Text style={type.small}>Kept back so the agent can buy dips.</Text>
                </View>
                <Text style={[s.weight, { color: colors.muted }]}>{g.weight}%</Text>
              </Row>
            );
          }
          return (
            <Fragment key={g.name}>
              {labels && (
                <View style={[s.label, gi > 0 && s.line]} accessible accessibilityRole="header" accessibilityLabel={`${g.name}, ${g.weight}%`}>
                  <View style={[s.swatch, { backgroundColor: swatch! }]} />
                  <Text style={[s.labelText, oneLine, { flex: 1 }]} numberOfLines={1}>{g.name}</Text>
                  <Text style={[s.labelText, s.num]}>{g.weight}%</Text>
                </View>
              )}
              {[...g.holdings].sort((x, y) => y.weight - x.weight).map((h, hi) => {
                const a = assetById(h.assetId);
                const name = a?.name ?? h.assetId;
                const kind = a ? (a.class === 'Prediction' ? `${Math.round(a.price * 100)}% chance` : assetKind(a)) : '';
                return (
                  <Row
                    key={h.assetId}
                    first={labels ? hi === 0 : gi === 0 && hi === 0}
                    onPress={() => router.push(`/asset/${encodeURIComponent(h.assetId)}`)}
                    accessibilityLabel={`${name}, ${h.weight}%. ${h.reason}`}
                    style={{ alignItems: 'flex-start' }}
                  >
                    <AssetLogo id={h.assetId} size={32} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                        <Text style={[s.name, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
                        {kind ? <Text style={[type.meta, oneLine, s.num, { flexShrink: 0 }]} numberOfLines={1}>{kind}</Text> : null}
                      </View>
                      {h.reason ? <Text style={type.small} numberOfLines={3}>{h.reason}</Text> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 44 }}>
                      <Text style={s.weight}>{h.weight}%</Text>
                      {today && a ? <Gain value={a.change24h} style={{ fontSize: 12, lineHeight: 16 }} /> : null}
                    </View>
                  </Row>
                );
              })}
            </Fragment>
          );
        })}
      </Group>
      <Text style={type.meta}>{note ?? `Never more than ${RULES.maxHoldingWeight}% in one holding.`}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  label: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 2 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  labelText: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted },
  name: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  weight: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  cashMark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
});
