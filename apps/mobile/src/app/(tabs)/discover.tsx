import { useEffect, useMemo, useState } from 'react';
import { glassStyle } from '@/components/Glass';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Asset, Take } from '@called-it/shared';
import { Screen, TabHeader } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { Icon } from '@/components/Icon';
import { PositionsList, SectionHead, marketColors as mk } from '@/components/Markets';
import { HotNow, MoverStrip, SettledList } from '@/components/ExploreFeed';
import { CallMarketCard, FeaturedCarousel, TopicChips } from '@/components/ExploreMarket';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { seedText, useMarkets } from '@/lib/markets';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

/** Explore: the full feed of calls to browse, search and back. */
export default function Explore() {
  const { takes, trending, resolved, totalValue, copyTake, resetDraft, updateDraft, notice, clearNotice } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const [topic, setTopic] = useState(FOR_YOU);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    if (!notice) return;
    setToast(notice);
    clearNotice();
  }, [notice, clearNotice]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const takesValue = takes.reduce((s, t) => s + t.valueUsd, 0);
  const g = gainPct(invested, takesValue);

  const feed = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trending
      .filter((t) => takeMatches(t, topic))
      .filter((t) => !q || t.text.toLowerCase().includes(q) || t.authorHandle.toLowerCase().includes(q))
      .sort((a, b) => b.copies - a.copies);
  }, [trending, topic, query]);
  const topicInfo = TOPICS.find((t) => t.key === topic);

  const startTake = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const copy = useBelieve();
  const markets = useMarkets();
  const doubt = (t: Take) => startTake(`I doubt it: ${t.text}`);
  const open = (t: Take) => router.push(`/take/${t.id}`);

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar>
        <TabHeader title="Explore" />

        <View style={{ gap: space.lg }}>
          <View style={s.header}>
            <View style={[s.search, searchFocused && { boxShadow: `0 0 0 2px ${colors.accent}` }]}>
              <Icon name="search" size={17} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search calls"
                placeholderTextColor={colors.muted}
                style={s.searchInput}
                returnKeyType="search"
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                accessibilityLabel="Search calls"
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
                  <Icon name="x" size={15} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          </View>

        </View>

        {/* Hot now: what's moving or just got an update, across every call. */}
        {!query && topic === FOR_YOU && (
          <View style={{ gap: space.xs }}>
            <SectionHead title="Hot now" />
            <HotNow takes={[...trending, ...takes.filter((t) => !trending.some((x) => x.id === t.id))]} onOpen={open} />
          </View>
        )}

        {/* Featured: the three most-backed calls, swipeable, when you're not searching. */}
        {!query && topic === FOR_YOU && feed.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Featured" />
            <FeaturedCarousel takes={feed.slice(0, 3)} onOpen={open} />
          </View>
        )}

        <View style={{ gap: space.md }}>
          <SectionHead title={query ? `Results for “${query}”` : 'All calls'} />
          <TopicChips value={topic} onChange={setTopic} />
          {feed.length > 0 ? (
            <View style={{ gap: space.md }}>
              {feed.map((t) => (
                <CallMarketCard
                  key={t.id}
                  take={t}
                  onOpen={() => open(t)}
                  onBelieve={() => copy(t)}
                  onDoubt={() => doubt(t)}
                  onShare={() => router.push(`/take/share?id=${t.id}`)}
                />
              ))}
            </View>
          ) : (
            <View style={s.empty}>
              <Text style={s.emptyTitle}>{query ? `No calls match “${query}”` : `No live calls on ${topicInfo?.label} yet`}</Text>
              <Text style={s.emptySub}>Be the first. If you’re right, everyone sees you called it.</Text>
              <Pressable onPress={() => startTake(topicInfo?.starter)} accessibilityRole="button" style={({ pressed }) => [s.deposit, { alignSelf: 'center', marginTop: space.sm }, pressed && { opacity: 0.85 }]}>
                <Text style={s.depositText}>Make a {topicInfo?.label ?? 'new'} call</Text>
              </Pressable>
            </View>
          )}
        </View>

        {takes.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Your calls" />
            <PositionsList takes={takes} onOpen={open} />
          </View>
        )}

        <View style={{ gap: space.md }}>
          <SectionHead title="Moving today" action="All markets" onAction={() => router.push('/markets')} />
          <MoverStrip assets={markets} onPick={(a) => startTake(seedText(a))} />
        </View>

        {resolved.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Just settled" />
            <SettledList takes={resolved} onOpen={open} />
          </View>
        )}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

/** A starter sentence for a take, from tapping a mover. The user edits it. */

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 42, paddingHorizontal: 14, borderRadius: 21, ...glassStyle('thin') },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  me: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  deposit: { height: 36, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  depositText: { color: colors.white, fontFamily: fonts.bodySemi, fontSize: 14 },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  callBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 42, paddingHorizontal: space.md, borderRadius: 10, backgroundColor: mk.card, borderWidth: 1, borderColor: mk.line },
  callBarText: { fontSize: 15, color: mk.sub, fontWeight: '500' },
  empty: { backgroundColor: mk.card, borderRadius: 12, borderWidth: 1, borderColor: mk.line, padding: space.xl, gap: space.xs },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: mk.text, textAlign: 'center' },
  emptySub: { fontSize: 13, color: mk.sub, textAlign: 'center' },
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: mk.text, borderRadius: 10, padding: space.md + 2 },
});
