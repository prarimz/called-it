import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, TopBar } from '@/components/ui';
import { useStore } from '@/state/store';
import { rankMakers, type MakerSort } from '@/lib/rewards';
import { usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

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
  const best = useMemo(() => rankMakers('hitRate', trending)[0], [trending]);
  const [top, ...rest] = makers;
  const second = best && best.handle !== top?.handle ? best : rest[0];
  const list = rest.filter((m) => m.handle !== second?.handle).slice(0, 5);


  const openMaker = (handle: string) => router.push(`/maker/${handle}`);
  return (
    <Screen>
      <TopBar />
      {(
        <View style={{ gap: space.md }}>
          <Text style={s.title}>Top callers</Text>
          <View style={s.tabs} accessibilityRole="tablist">
            {SORTS.map((x) => {
              const on = x.key === sort;
              return (
                <Pressable key={x.key} onPress={() => setSort(x.key)} accessibilityRole="tab" aria-selected={on} hitSlop={6}>
                  <Text style={[s.tab, on && s.tabOn]}>{x.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {top && (
            <View style={{ flexDirection: 'row', gap: space.sm + 2 }}>
              <Pressable onPress={() => openMaker(top.handle)} accessibilityRole="button" style={({ pressed }) => [s.hero, { backgroundColor: colors.ink }, pressed && { opacity: 0.85 }]}>
                <Text style={[s.heroLabel, { color: 'rgba(255,255,255,0.65)' }]}>#1 · {SORTS.find((x) => x.key === sort)!.label.toLowerCase()}</Text>
                <Text style={[s.heroHandle, { color: colors.white }]}>@{top.handle}</Text>
                <Text style={[s.heroNum, { color: colors.white }]}>{top.called}/{top.called + top.missed}</Text>
                <Text style={[s.heroSub, { color: 'rgba(255,255,255,0.65)' }]}>called · {usd(top.earnedUsd, { cents: false })} earned</Text>
              </Pressable>
              {second && (
                <Pressable onPress={() => openMaker(second.handle)} accessibilityRole="button" style={({ pressed }) => [s.hero, s.heroLight, pressed && { opacity: 0.85 }]}>
                  <Text style={s.heroLabel}>{second === best && sort !== 'hitRate' ? 'Best hit rate' : 'Runner-up'}</Text>
                  <Text style={s.heroHandle}>@{second.handle}</Text>
                  <Text style={s.heroNum}>{Math.round(second.hitRate * 100)}%</Text>
                  <Text style={s.heroSub}>{second.called} of {second.called + second.missed} called</Text>
                </Pressable>
              )}
            </View>
          )}

          <View>
            {list.map((m, i) => {
              const on = Boolean(following[m.handle]);
              return (
                <View key={m.handle} style={[s.row, i > 0 && s.divider]}>
                  <Pressable onPress={() => openMaker(m.handle)} accessibilityRole="button" accessibilityLabel={`@${m.handle}'s page`} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}>
                  <Text style={s.rank}>{i + 3}</Text>
                  <Avatar name={m.name} size={38} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.handle}>@{m.handle}</Text>
                    <Text style={s.meta} numberOfLines={1}>
                      {m.called} of {m.called + m.missed} called · <Text style={{ color: colors.gain }}>{usd(m.earnedUsd, { cents: false })}</Text>
                    </Text>
                  </View>
                  </Pressable>
                  <Pressable onPress={() => toggleFollow(m.handle)} accessibilityRole="button" accessibilityLabel={on ? `Unfollow @${m.handle}` : `Follow @${m.handle}`} hitSlop={6} style={({ pressed }) => [s.follow, on && s.following, pressed && { opacity: 0.8 }]}>
                    <Text style={[s.followText, on && { color: colors.ink }]}>{on ? 'Following' : 'Follow'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      )}

    </Screen>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 32, letterSpacing: -0.6, color: colors.ink },
  tabs: { flexDirection: 'row', gap: space.lg },
  tab: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted, paddingBottom: 6 },
  tabOn: { fontFamily: fonts.bodySemi, color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.ink },
  hero: { flex: 1, borderRadius: 16, padding: 14, gap: 2 },
  heroLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  heroLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  heroHandle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, marginTop: 6 },
  heroNum: { fontFamily: fonts.bodyBold, fontSize: 26, lineHeight: 32, color: colors.ink, fontVariant: ['tabular-nums'] },
  heroSub: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rank: { width: 14, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  handle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  follow: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  following: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  followText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
});
