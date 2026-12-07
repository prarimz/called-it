import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { EmptyState, Screen, SearchField, TabHeader } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { PositionsList, SectionHead } from '@/components/Markets';
import { HotNow, MoverStrip, SettledList, hotCalls } from '@/components/ExploreFeed';
import { CallMarketCard, FeaturedCarousel, TopicChips } from '@/components/ExploreMarket';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { seedText, useMarkets } from '@/lib/markets';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { space } from '@/lib/theme';

/** Explore: the full feed of calls to browse, search and back. */
export default function Explore() {
  const desktop = useDesktop();
  const { takes, trending, resolved, resetDraft, updateDraft, notice, clearNotice } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const [topic, setTopic] = useState(FOR_YOU);
  const [query, setQuery] = useState('');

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

  const feed = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trending
      .filter((t) => takeMatches(t, topic))
      .filter((t) => !q || t.text.toLowerCase().includes(q) || t.authorHandle.toLowerCase().includes(q))
      .sort((a, b) => b.copies - a.copies);
  }, [trending, topic, query]);
  // Hot now across sample and your own calls; the header only shows when something's hot.
  const hotTakes = useMemo(() => {
    const all = [...trending, ...takes.filter((t) => !trending.some((x) => x.id === t.id))];
    return hotCalls(all).length > 0 ? all : [];
  }, [trending, takes]);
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
      <Screen tabBar wide>
        <TabHeader title="Explore" />

        <SearchField value={query} onChangeText={setQuery} placeholder="Search calls" />

        {/* Hot now: what's moving or just got an update, across every call. */}
        {!query && topic === FOR_YOU && hotTakes.length > 0 && (
          <View style={{ gap: space.xs }}>
            <SectionHead title="Hot now" />
            <HotNow takes={hotTakes} onOpen={open} />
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
          <SectionHead title={query ? `${feed.length} ${feed.length === 1 ? 'result' : 'results'}` : 'All calls'} />
          <TopicChips value={topic} onChange={setTopic} />
          {feed.length > 0 ? (
            <View style={desktop ? s.grid : { gap: space.md }}>
              {feed.map((t) => (
                <View key={t.id} style={desktop ? s.cell : undefined}>
                <CallMarketCard
                  key={t.id}
                  take={t}
                  onOpen={() => open(t)}
                  onBelieve={() => copy(t)}
                  onDoubt={() => doubt(t)}
                  onShare={() => router.push(`/take/share?id=${t.id}`)}
                />
                </View>
              ))}
            </View>
          ) : (
            <EmptyState
              title={query ? `No calls match “${query.trim()}”` : topicInfo ? `No ${topicInfo.label} calls yet` : 'No calls yet'}
              body={!query && !topicInfo ? 'Be the first.' : undefined}
              action={{ label: topicInfo ? `Make a ${topicInfo.label} call` : query ? 'Make a call' : 'New call', onPress: () => startTake(topicInfo?.starter) }}
            />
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

const s = StyleSheet.create({
  // Desktop: two cards a row.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { width: 'calc(50% - 6px)' } as object,
});
