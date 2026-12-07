import { StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { ThemeBar, ThemeList } from './Themes';
import { groupThemes, takeTitle } from '@/lib/themes';
import { gainPct } from '@/lib/format';
import { fonts } from '@/lib/theme';

export const CARD_STYLES = ['paper', 'navy', 'ink'] as const;
export type CardStyle = (typeof CARD_STYLES)[number];

const LOOK: Record<CardStyle, { bg: string; ink: string; sub: string; accent: string; gain: string; rule: string; dark: boolean }> = {
  paper: { bg: '#F1EFE8', ink: '#0E0E10', sub: '#5E5E62', accent: '#2D4BE0', gain: '#0F7B3F', rule: '#D6D4CB', dark: false },
  navy: { bg: '#0F1E4D', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.7)', accent: '#A9BBFF', gain: '#7DE0A6', rule: 'rgba(255,255,255,0.18)', dark: true },
  ink: { bg: '#0E0E10', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.65)', accent: '#8EA3F6', gain: '#5CD08B', rule: 'rgba(255,255,255,0.15)', dark: true },
};

/**
 * The image people post: headline, one-line idea, the theme mix, and either the
 * return so far or "Believer No. N" for a brand-new call.
 */
export function ShareCard({ take, style = 'paper' }: { take: Take; style?: CardStyle }) {
  const l = LOOK[style];
  const groups = groupThemes(take.portfolio.holdings);
  const g = gainPct(take.investedUsd, take.valueUsd);
  const since = new Date(take.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fresh = Math.abs(g) < 0.5;

  return (
    <View style={[s.card, { backgroundColor: l.bg }]}>
      <Text style={[s.brand, { color: l.ink }]}>called it<Text style={{ color: l.accent }}>.</Text></Text>
      <Text style={[s.title, { color: l.ink }]} numberOfLines={3}>{takeTitle(take)}</Text>
      <Text style={[s.idea, { color: l.sub }]} numberOfLines={3}>{take.text}</Text>

      <View style={{ gap: 12, marginTop: 18 }}>
        <ThemeBar groups={groups} height={18} onDark={l.dark} />
        <ThemeList groups={groups} onDark={l.dark} />
      </View>

      <View style={{ marginTop: 22 }}>
        {fresh ? (
          <>
            <Text style={[s.big, { color: l.ink }]}>Believer No. {take.copies + 1}</Text>
            <Text style={[s.since, { color: l.sub }]}>{take.copies.toLocaleString()} backing · @{take.authorHandle}</Text>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={[s.big, { color: g >= 0 ? l.gain : '#E0675C' }]}>{g >= 0 ? '+' : '−'}{Math.abs(g).toFixed(1)}%</Text>
            <Text style={[s.since, { color: l.sub }]}>since {since}</Text>
          </View>
        )}
      </View>

      <View style={[s.foot, { borderTopColor: l.rule }]}>
        <Text style={[s.cta, { color: l.accent }]}>Back it or make your own</Text>
        <Text style={[s.cta, { color: l.accent }]}>→</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, padding: 22, overflow: 'hidden' },
  brand: { alignSelf: 'flex-end', fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.4 },
  title: { fontFamily: fonts.heading, fontSize: 32, lineHeight: 35, letterSpacing: -1, marginTop: 10 },
  idea: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, marginTop: 8 },
  big: { fontFamily: fonts.bodyBold, fontSize: 30, lineHeight: 36, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  since: { fontFamily: fonts.body, fontSize: 14 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, marginTop: 16, paddingTop: 12 },
  cta: { fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.3 },
});
