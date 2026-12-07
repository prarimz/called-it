import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, TopBar } from '@/components/ui';
import { useStore } from '@/state/store';
import { rankMakers, type MakerSort } from '@/lib/rewards';
import { usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine, row as rowH } from '@/lib/theme';

const SORTS: { key: MakerSort; label: string }[] = [
  { key: 'earned', label: 'Top earners' },
  { key: 'hitRate', label: 'Best record' },
  { key: 'rising', label: 'Rising' },
];

/** Top callers: ranked makers you can follow and auto-copy. */
export default function TopCallers() {
  const { trending, following, toggleFollow } = useStore();
  const [sort, setSort] = useState<MakerSort>('earned');

  const makers = useMemo(() => rankMakers(sort, trending), [sort, trending]);
  // #1 and #2 of the chosen ranking, then the rest numbered from 3: one ranking, no gaps.
  const [top, second, ...rest] = makers;
  const list = rest.slice(0, 5);
  const sortLabel = SORTS.find((x) => x.key === sort)!.label.toLowerCase();
  // The big number is whatever this tab ranks by.
  const headline = (m: (typeof makers)[number]) =>
    sort === 'hitRate'
      ? { num: `${Math.round(m.hitRate * 100)}%`, sub: `${m.called} of ${m.called + m.missed} called` }
      : { num: usd(m.earnedUsd, { cents: false }), sub: `earned · ${m.called} of ${m.called + m.missed} called` };
  const heroLabel = (rank: number, m: (typeof makers)[number]) => `#${rank} ${sortLabel}: @${m.handle}, ${headline(m).num} ${headline(m).sub}`;

  const openMaker = (handle: string) => router.push(`/maker/${handle}`);
  return (
    <Screen>
      <TopBar />
      <View style={{ gap: space.md }}>
          <Text style={type.h1} accessibilityRole="header">Top callers</Text>
          <View style={s.tabs} accessibilityRole="tablist">
            {SORTS.map((x) => {
              const on = x.key === sort;
              return (
                <Pressable key={x.key} onPress={() => setSort(x.key)} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }} hitSlop={{ top: 12, bottom: 6, left: 8, right: 8 }}>
                  <Text style={[s.tab, on && s.tabOn]}>{x.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {top && (
            <View style={{ flexDirection: 'row', gap: space.sm + 2 }}>
              <Pressable onPress={() => openMaker(top.handle)} accessibilityRole="button" accessibilityLabel={heroLabel(1, top)} style={({ pressed }) => [s.hero, { backgroundColor: colors.ink }, pressed && s.heroPressed]}>
                <Text style={[s.heroLabel, { color: 'rgba(255,255,255,0.65)' }]}>#1 · {sortLabel}</Text>
                <Text style={[s.heroHandle, oneLine, { color: colors.white }]} numberOfLines={1}>@{top.handle}</Text>
                <Text style={[s.heroNum, { color: colors.white }]}>{headline(top).num}</Text>
                <Text style={[s.heroSub, { color: 'rgba(255,255,255,0.65)' }]}>{headline(top).sub}</Text>
              </Pressable>
              {second && (
                <Pressable onPress={() => openMaker(second.handle)} accessibilityRole="button" accessibilityLabel={heroLabel(2, second)} style={({ pressed }) => [s.hero, s.heroLight, pressed && s.heroPressed]}>
                  <Text style={s.heroLabel}>#2 · {sortLabel}</Text>
                  <Text style={[s.heroHandle, oneLine]} numberOfLines={1}>@{second.handle}</Text>
                  <Text style={s.heroNum}>{headline(second).num}</Text>
                  <Text style={s.heroSub}>{headline(second).sub}</Text>
                </Pressable>
              )}
            </View>
          )}

          <View>
            {list.map((m, i) => {
              const on = Boolean(following[m.handle]);
              return (
                <View key={m.handle} style={[s.row, i > 0 && s.divider]}>
                  <Pressable onPress={() => openMaker(m.handle)} accessibilityRole="button" accessibilityLabel={`#${i + 3} @${m.handle}, ${m.called} of ${m.called + m.missed} called, ${usd(m.earnedUsd, { cents: false })} earned`} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}>
                  <Text style={s.rank}>{i + 3}</Text>
                  <Avatar name={m.handle} size={38} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[s.handle, oneLine]} numberOfLines={1}>@{m.handle}</Text>
                    <Text style={[s.meta, oneLine]} numberOfLines={1}>
                      {m.called} of {m.called + m.missed} called · <Text style={{ color: colors.gain }}>{usd(m.earnedUsd, { cents: false })}</Text>
                    </Text>
                  </View>
                  </Pressable>
                  <Pressable onPress={() => toggleFollow(m.handle)} accessibilityRole="button" accessibilityLabel={on ? `Unfollow @${m.handle}` : `Follow @${m.handle}`} accessibilityState={{ selected: on }} hitSlop={6} style={({ pressed }) => [s.follow, on && s.following, pressed && { opacity: 0.8 }]}>
                    <Text style={[s.followText, on && { color: colors.accent }]}>{on ? 'Following' : 'Follow'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: space.lg },
  tab: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted, paddingBottom: 6 },
  tabOn: { fontFamily: fonts.bodySemi, color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.ink },
  hero: { flex: 1, minWidth: 0, borderRadius: 16, padding: 14, gap: 2 },
  heroPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  heroLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  heroLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  heroHandle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, marginTop: 6 },
  heroNum: { fontFamily: fonts.bodyBold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: colors.ink, fontVariant: ['tabular-nums'] },
  heroSub: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...rowH.twoLine },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rank: { minWidth: 14, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  handle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  // Outline, not solid black: a list of Follow buttons shouldn't outweigh the people.
  follow: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  following: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  followText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
});
