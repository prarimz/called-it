import { useRef, useState, type ComponentRef } from 'react';
import { useDesktop } from '@/lib/layout';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { Take } from '@called-it/shared';
import { CallLogo } from './AssetLogo';
import { Gauge } from './Markets';
import { Icon } from './Icon';
import { glassStyle } from './Glass';
import { takeTitle } from '@/lib/themes';
import { believePct, FOR_YOU, TOPICS, timeLeft } from '@/lib/topics';
import { compact, gainPct, usd } from '@/lib/format';
import { colors, fonts, radius, space, oneLine } from '@/lib/theme';

/**
 * Explore in the shape of a prediction market (featured carousel, filter chips,
 * one card per call with a gauge and two big vote buttons) in Foresia's colours:
 * teal Believe, neutral Doubt, green/red only for money.
 */

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const tone = (n: number) => (n >= 0 ? colors.gain : colors.loss);

/** Topic filter as pills: ink when chosen, glass otherwise. */
export function TopicChips({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'All' }, ...TOPICS.map((t) => ({ key: t.key, label: t.label }))];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginVertical: -10 }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingVertical: 10, gap: 22 }} accessibilityRole="tablist">
      {items.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} hitSlop={{ top: 5, bottom: 5 }} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} style={({ pressed }) => [s.chip, on && s.chipOn, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[s.chipText, oneLine, on && { color: colors.ink, fontFamily: fonts.bodySemi }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Swipeable featured calls with paging dots. */
export function FeaturedCarousel({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  // Desktop: all featured cards side by side, no swiping. Phone: one card with a peek of the next.
  const desktop = useDesktop();
  const cardW = desktop ? Math.max(0, (width - space.md * (takes.length - 1)) / Math.max(1, takes.length)) : Math.max(0, width - 28);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!cardW) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + space.md));
    if (i !== index) setIndex(i);
  };
  if (!takes.length) return null;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: space.md }}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={desktop ? undefined : cardW + space.md}
        scrollEnabled={!desktop}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={desktop ? undefined : { marginHorizontal: -space.xl }}
        contentContainerStyle={{ paddingHorizontal: desktop ? 0 : space.xl, gap: space.md }}
      >
        {cardW > 0 &&
          takes.map((t) => {
            const g = gainPct(t.investedUsd, t.valueUsd);
            const yes = believePct(t);
            return (
              <Pressable key={t.id} onPress={() => onOpen(t)} accessibilityRole="button" accessibilityLabel={`${takeTitle(t)}, ${signed(g)} since called${yes !== null ? `, ${yes}% believe` : ''}`} style={({ pressed }) => [s.card, { width: cardW }, pressed && { opacity: 0.9 }]}>
                <View style={s.head}>
                  <CallLogo take={t} size={40} />
                  <Text style={s.title} numberOfLines={2}>{takeTitle(t)}</Text>
                </View>
                <View style={s.outcome}>
                  <Text style={s.outcomeLabel}>Since called</Text>
                  <View style={[s.pill, { backgroundColor: g >= 0 ? colors.gainSoft : colors.lossSoft }]}>
                    <Text style={[s.pillText, { color: tone(g) }]}>{signed(g)}</Text>
                  </View>
                </View>
                {yes !== null && (
                  <View style={[s.outcome, s.outcomeLine]}>
                    <Text style={s.outcomeLabel}>Believe</Text>
                    <View style={[s.pill, { backgroundColor: colors.accentSoft }]}>
                      <Text style={[s.pillText, { color: colors.accent }]}>{yes}%</Text>
                    </View>
                  </View>
                )}
                <Text style={[s.foot, oneLine]} numberOfLines={1}>@{t.authorHandle} · {compact(t.copies)} backing · {timeLeft(t.resolvesAt)}</Text>
              </Pressable>
            );
          })}
      </ScrollView>
      {!desktop && <View style={s.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {takes.map((t, i) => <View key={t.id} style={[s.dot, i === index && s.dotOn]} />)}
      </View>}
    </View>
  );
}

/** One call, market-card style: gauge, stake line, two big vote buttons, footer. */
export function CallMarketCard({ take, onOpen, onBelieve, onDoubt, onShare }: { take: Take; onOpen: () => void; onBelieve: () => void; onDoubt: () => void; onShare: () => void }) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const yes = believePct(take);
  return (
    <View style={s.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${takeTitle(take)}, ${signed(g)} since called${yes !== null ? `, ${yes}% believe` : ''}`} style={({ pressed }) => [s.head, pressed && { opacity: 0.8 }]}>
        <CallLogo take={take} size={40} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.title} numberOfLines={2}>{takeTitle(take)}</Text>
          <Text style={[s.stake, oneLine]} numberOfLines={1}>
            {usd(take.investedUsd, { cents: false })} in · <Text style={{ color: tone(g), fontFamily: fonts.bodySemi }}>{signed(g)}</Text>
          </Text>
        </View>
        {yes !== null && <Gauge pct={yes} size={52} />}
      </Pressable>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Pressable onPress={onBelieve} accessibilityRole="button" accessibilityLabel={`Believe ${takeTitle(take)}`} style={({ pressed }) => [s.vote, { backgroundColor: colors.accentSoft }, pressed && s.pressed]}>
          <Text style={[s.voteText, { color: colors.accent }]}>Believe</Text>
        </Pressable>
        <Pressable onPress={onDoubt} accessibilityRole="button" accessibilityLabel={`Doubt ${takeTitle(take)}`} style={({ pressed }) => [s.vote, { backgroundColor: colors.fill }, pressed && s.pressed]}>
          <Text style={[s.voteText, { color: colors.ink }]}>Doubt</Text>
        </Pressable>
      </View>

      <View style={s.footRow}>
        <Text style={[s.foot, { flex: 1 }, oneLine]} numberOfLines={1}>@{take.authorHandle} · {compact(take.copies)} backing · {timeLeft(take.resolvesAt)}</Text>
        <Pressable onPress={onShare} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Share ${takeTitle(take)}`} style={({ pressed }) => [s.share, pressed && { backgroundColor: colors.fill }]}>
          <Icon name="share" size={16} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  chip: { height: 34, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  chipOn: { borderBottomColor: colors.accent },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, padding: space.lg, gap: space.md, boxShadow: '0 1px 2px rgba(8,60,56,0.05), 0 6px 18px rgba(8,60,56,0.05)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1, fontFamily: fonts.headingSemi, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.ink },
  stake: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  outcome: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  outcomeLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: space.sm },
  outcomeLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  pill: { minWidth: 64, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 14, fontVariant: ['tabular-nums'] },
  vote: { flex: 1, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  voteText: { fontFamily: fonts.bodyBold, fontSize: 15 },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginRight: -space.sm },
  share: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.96 }] },
  foot: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  dotOn: { width: 18, backgroundColor: colors.ink },
});
