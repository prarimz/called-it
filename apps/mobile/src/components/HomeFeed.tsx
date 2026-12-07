import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { AvatarStack, ChunkyButton, Gain } from './ui';
import { LineChart } from './LineChart';
import { Icon } from './Icon';
import { AssetLogo, CallLogo, LogoStack } from './AssetLogo';
import { FOR_YOU, TOPICS, believePct, daysLeft, topicOf } from '@/lib/topics';
import { compact, gainPct } from '@/lib/format';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

const BACKERS = ['Maya', 'Devon', 'Priya', 'Sam', 'Leo', 'Ana', 'Kai', 'Noor'];

/** Underlined text tabs that filter the feed, like a newspaper section bar. */
export function TopicTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'For You' }, ...TOPICS];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.lg }}>
      {items.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} style={s.tab}>
            <Text style={[s.tabText, oneLine, on && s.tabTextOn]}>{t.label}</Text>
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
        <CallLogo take={take} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.featuredTitle} numberOfLines={3}>{take.text}</Text>
          <Text style={[type.small, s.num, oneLine]} numberOfLines={1}>{left}d left · @{take.authorHandle} · {take.portfolio.risk}</Text>
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <LineChart data={take.history} height={86} fill={false} baseline color={up ? colors.gain : colors.loss} />
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2, paddingBottom: space.xs }}>
          <Text style={[type.small, { fontSize: 12, lineHeight: 16 }]}>Since called</Text>
          <Gain value={g} style={{ fontSize: 20, lineHeight: 24 }} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <ChunkyButton tone="believe" label="Believe" onPress={onBelieve} />
        <ChunkyButton tone="doubt" label="Doubt" onPress={onDoubt} />
      </View>

      <View style={s.between}>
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
        <Pressable key={t.key} onPress={() => onPick(t.starter)} style={({ pressed }) => [s.topic, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={`Make a call about ${t.label}`}>
          <View style={[s.topicCircle, { backgroundColor: t.tint }]}><Icon name={t.icon} size={26} color={colors.ink} weight="duotone" /></View>
          <Text style={[s.topicLabel, oneLine]} numberOfLines={1}>{t.label}</Text>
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
          <Pressable key={t.id} onPress={() => onOpen(t)} style={({ pressed }) => [s.trend, pressed && { backgroundColor: colors.bg }]} accessibilityRole="button" accessibilityLabel={`@${t.authorHandle}: ${t.text}. ${g >= 0 ? 'Up' : 'Down'} ${Math.abs(g).toFixed(1)}%, ${daysLeft(t.resolvesAt)} days left`}>
            <View style={s.between}>
              <Text style={[s.trendMeta, oneLine]} numberOfLines={1}>{topic?.label ?? 'Idea'}</Text>
              <Text style={[s.trendMeta, s.num]}>{daysLeft(t.resolvesAt)}d left</Text>
            </View>
            <Text style={s.trendTitle} numberOfLines={2}>{t.text}</Text>
            <LogoStack ids={t.portfolio.holdings.map((h) => h.assetId)} size={22} max={4} />
            <View style={[s.between, { gap: space.sm }]}>
              <Text style={[type.small, oneLine, { fontSize: 12, flexShrink: 1 }]} numberOfLines={1}>@{t.authorHandle}</Text>
              <Gain value={g} style={{ fontSize: 13, lineHeight: 18 }} />
            </View>
            <View style={s.trendFoot}>
              <Icon name="users" size={13} color={colors.faint} />
              <Text style={[type.small, s.num, { fontSize: 12, flex: 1 }]}>{compact(t.copies)}</Text>
              <Text style={s.trendCta}>Copy</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  num: { fontVariant: ['tabular-nums'] },
  tab: { alignItems: 'center', justifyContent: 'flex-end', gap: 6, minHeight: 44, paddingTop: space.sm },
  tabText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, fontWeight: '500', color: colors.muted },
  tabTextOn: { fontFamily: fonts.bodySemi, fontWeight: '600', color: colors.ink },
  tabLine: { height: 2.5, alignSelf: 'stretch', borderRadius: 2, backgroundColor: 'transparent' },
  featured: { borderRadius: radius.lg + space.xs, padding: space.lg, gap: space.md, borderWidth: 1, borderColor: colors.line },
  featuredTitle: { ...type.h3, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  topic: { alignItems: 'center', gap: 6, width: 64 },
  topicCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  topicLabel: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.ink },
  trend: { width: 176, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: space.sm },
  trendMeta: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.muted, flexShrink: 1 },
  trendTitle: { ...type.h3, fontSize: 14, lineHeight: 18, minHeight: 36 },
  trendFoot: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  trendCta: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.accent },
});
