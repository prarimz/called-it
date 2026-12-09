import { StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { usd } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

const money = (n: number) => usd(n, { cents: false });

/**
 * Skin in the game: what the maker put in and what it's worth now. Shown on every
 * call so you can see they mean it (their own money, not just an opinion).
 */
export function Stake({ take }: { take: Take }) {
  const diff = take.valueUsd - take.investedUsd;
  const up = diff >= 0;
  return (
    <View style={s.stake} accessible accessibilityLabel={`@${take.authorHandle} put in ${money(take.investedUsd)}, now ${money(take.valueUsd)}, ${up ? 'up' : 'down'} ${money(Math.abs(diff))}`}>
      <View style={{ flex: 1 }}>
        <Text style={s.stakeLabel}>@{take.authorHandle} put in</Text>
        <Text style={s.stakeValue}>{money(take.investedUsd)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.stakeLabel}>Now</Text>
        <Text style={s.stakeValue}>{money(take.valueUsd)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={s.stakeLabel}>{up ? 'Up' : 'Down'}</Text>
        <Text style={[s.stakeValue, { color: up ? colors.gain : colors.loss }]}>{up ? '+' : '−'}{money(Math.abs(diff))}</Text>
      </View>
    </View>
  );
}

/** "3h", "2d": short age for updates. */
export function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${Math.max(1, m)}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

const s = StyleSheet.create({
  stake: { flexDirection: 'row', gap: space.md, backgroundColor: colors.fill, borderRadius: 10, paddingHorizontal: space.md, paddingVertical: 8, marginTop: 6 },
  stakeLabel: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  stakeValue: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
});
