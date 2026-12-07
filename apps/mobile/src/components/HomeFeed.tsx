import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { AvatarStack, ChunkyButton, Gain } from './ui';
import { LineChart } from './LineChart';
import { Icon } from './Icon';
import { AssetLogo, LogoStack } from './AssetLogo';
import { FOR_YOU, TOPICS, believePct, daysLeft, topicOf } from '@/lib/topics';
import { compact, gainPct } from '@/lib/format';
import { colors, radius, space, type } from '@/lib/theme';

const BACKERS = ['Maya', 'Devon', 'Priya', 'Sam', 'Leo', 'Ana', 'Kai', 'Noor'];

/** Underlined text tabs that filter the feed, like a newspaper section bar. */
export function TopicTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'For You' }, ...TOPICS];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.lg + 2 }}>
      {items.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" aria-selected={on} style={s.tab} hitSlop={6}>
            <Text style={[s.tabText, on && { color: colors.ink, fontWeight: '700' }]}>{t.label}</Text>
            <View style={[s.tabLine, on && { backgroundColor: colors.ink }]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The big live card: one take, its chart against where it started, and Believe / Doubt. */
export function FeaturedTake({ take, onOpen, onBelieve, onDoubt }: { take: Take; onOpen: () => void; onBelieve: () => void; onDoubt: () => void }) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const yes = believePct(take);
  const topic = topicOf(take);
  const left = daysLeft(take.resolvesAt);
  const up = g >= 0;
  return (
    <View style={[s.featured, { backgroundColor: topic?.tint ?? colors.accentSoft }]}>
      <Pressable onPress={onOpen} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityRole="button" accessibilityLabel={`Open call: ${take.text}`}>
        <AssetLogo id={take.portfolio.holdings[0].assetId} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.featuredTitle} numberOfLines={3}>{take.text}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={s.liveDot} />
            <Text style={[type.small, { color: colors.loss, fontWeight: '700' }]}>{left}d left</Text>
            <Text style={type.small}>· @{take.authorHandle} · {take.portfolio.risk}</Text>
          </View>
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <LineChart data={take.history} height={86} fill={false} baseline color={up ? colors.gain : colors.loss} />
        </View>
        <View style={{ alignItems: 'flex-end', paddingBottom: 6 }}>
          <Text style={[type.small, { fontSize: 11 }]}>Since called</Text>
          <Gain value={g} style={{ fontSize: 20 }} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <ChunkyButton tone="gain" label="Believe" value={`${yes}%`} onPress={onBelieve} />
        <ChunkyButton tone="loss" label="Doubt" value={`${100 - yes}%`} onPress={onDoubt} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AvatarStack names={BACKERS.slice(take.copies % 4)} label={`${compact(take.copies)} backing`} />
        <LogoStack ids={take.portfolio.holdings.map((h) => h.assetId)} size={26} ring={topic?.tint ?? colors.accentSoft} />
      </View>
    </View>
  );
}

/** Round topic shortcuts. Tapping one starts your own take on it. */
export function TopicRow({ onPick }: { onPick: (starter: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.md }}>
      {TOPICS.map((t) => (
        <Pressable key={t.key} onPress={() => onPick(t.starter)} style={({ pressed }) => [s.topic, pressed && { transform: [{ scale: 0.94 }] }]} accessibilityRole="button" accessibilityLabel={`Make a call about ${t.label}`}>
          <View style={[s.topicCircle, { backgroundColor: t.tint }]}><Icon name={t.icon} size={26} color={colors.ink} weight="duotone" /></View>
          <Text style={s.topicLabel}>{t.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Compact scoreboard-style cards for the trending strip. */
export function TrendingCards({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.sm + 2 }}>
      {takes.map((t) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        const topic = topicOf(t);
        return (
          <Pressable key={t.id} onPress={() => onOpen(t)} style={({ pressed }) => [s.trend, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Open @${t.authorHandle}'s call`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[s.trendMeta, { color: colors.loss }]}>● {daysLeft(t.resolvesAt)}d</Text>
              <Text style={s.trendMeta}>{topic?.label ?? 'Idea'}</Text>
            </View>
            <Text style={s.trendTitle} numberOfLines={2}>{t.text}</Text>
            <LogoStack ids={t.portfolio.holdings.map((h) => h.assetId)} size={22} max={4} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[type.small, { fontSize: 12 }]}>@{t.authorHandle}</Text>
              <Gain value={g} style={{ fontSize: 13 }} />
            </View>
            <View style={s.trendFoot}>
              <Icon name="users" size={13} color={colors.muted} />
              <Text style={[type.small, { fontSize: 12, flex: 1 }]}>{compact(t.copies)}</Text>
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Copy</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Slim prompt for making your own call, sits under the feed's top. */
export function MakeYourOwn({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.own, pressed && { opacity: 0.9 }]} accessibilityRole="button">
      <View style={s.ownIcon}><Icon name="sparkle" size={18} color={colors.white} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[type.h3, { color: colors.white }]}>Got a call of your own?</Text>
        <Text style={[type.small, { color: 'rgba(255,255,255,0.65)' }]}>Say it in a sentence. We build the portfolio.</Text>
      </View>
      <Icon name="arrow-right" size={20} color={colors.white} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  tab: { alignItems: 'center', gap: 6, paddingTop: 2 },
  tabText: { fontSize: 15, fontWeight: '500', color: colors.muted },
  tabLine: { height: 2.5, alignSelf: 'stretch', borderRadius: 2, backgroundColor: 'transparent' },
  featured: { borderRadius: radius.lg + 2, padding: space.lg, gap: space.md, borderWidth: 1, borderColor: 'rgba(14,14,16,0.06)' },
  featuredTitle: { fontSize: 18, lineHeight: 21, fontWeight: '800', letterSpacing: -0.4, textTransform: 'uppercase', color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.loss },
  topic: { alignItems: 'center', gap: 6, width: 60 },
  topicCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  topicLabel: { fontSize: 12, fontWeight: '600', color: colors.ink },
  trend: { width: 176, backgroundColor: colors.card, borderRadius: radius.md + 2, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: 8 },
  trendMeta: { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.3 },
  trendTitle: { fontSize: 14, lineHeight: 17, fontWeight: '800', textTransform: 'uppercase', letterSpacing: -0.2, color: colors.ink, minHeight: 34 },
  trendFoot: { flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 },
  own: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.ink, borderRadius: radius.lg, padding: space.lg },
  ownIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
