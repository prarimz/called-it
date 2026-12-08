import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { ASSETS, type Take } from '@called-it/shared';
import { EmptyState, Screen, SearchField, TabHeader, TextTabs } from '@/components/ui';
import { CallPosts, OtherCalls, SectionHead as ListHead, WatchedMarkets } from '@/components/CallList';
import { PeopleList } from '@/components/People';
import { Leaderboard } from '@/components/Leaderboard';
import { MarketsBrowser } from '@/components/MarketsBrowser';
import { followingFeed, suggestedPeople } from '@/lib/social';
import { makerRecord, SAMPLE_PEOPLE } from '@/lib/rewards';
import { seasonBoard } from '@/lib/seasons';
import { Toast } from '@/components/Toast';
import { SectionHead } from '@/components/Markets';
import { StoryRows } from '@/components/NewsList';
import { featuredNews, useAllReads } from '@/lib/newsReads';
import { settlesIn } from '@/lib/perf';
import { Group, Row } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { HotNow, MoverStrip, SettledList, hotCalls } from '@/components/ExploreFeed';
import { CallMarketCard, FeaturedCarousel, TopicChips } from '@/components/ExploreMarket';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { useDoubt } from '@/lib/useDoubt';
import { useMarkets } from '@/lib/markets';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { colors, fonts, space, type } from '@/lib/theme';
import { MoverList } from '@/components/SidePanel';

type Tab = 'foryou' | 'following' | 'callers' | 'markets';
const TABS: { key: Tab; label: string }[] = [
  { key: 'foryou', label: 'For you' },
  { key: 'following', label: 'Following' },
  { key: 'callers', label: 'Top callers' },
  { key: 'markets', label: 'Markets' },
];

/** Explore: calls for you, people you follow, top callers and every market. Search covers all of it. */
export default function Explore() {
  const desktop = useDesktop();
  const { takes, trending, resolved, resetDraft, updateDraft, notice, clearNotice, following, toggleFollow, user } = useStore();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'foryou');
  useEffect(() => {
    if (TABS.some((t) => t.key === params.tab)) setTab(params.tab as Tab);
  }, [params.tab]);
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

  const q = query.trim().toLowerCase();
  const followed = useMemo(() => followingFeed(trending, following), [trending, following]);
  const board = useMemo(() => seasonBoard('this', trending), [trending]);
  const people = useMemo(() => (q ? SAMPLE_PEOPLE.filter((h) => h.includes(q) || makerRecord(h).name.toLowerCase().includes(q)).slice(0, 4) : []), [q]);
  const feed = useMemo(() => {
    return trending
      .filter((t) => q || takeMatches(t, topic))
      .filter((t) => !q || t.text.toLowerCase().includes(q) || t.authorHandle.toLowerCase().includes(q))
      .sort((a, b) => b.copies - a.copies);
  }, [trending, topic, q]);
  // Hot now across sample and your own calls; the header only shows when something's hot.
  const hotTakes = useMemo(() => {
    const all = [...trending, ...takes.filter((t) => !trending.some((x) => x.id === t.id))];
    return hotCalls(all).length > 0 ? all : [];
  }, [trending, takes]);
  const topicInfo = TOPICS.find((t) => t.key === topic);
  const qTopic = q.length >= 2 ? TOPICS.find((t) => t.label.toLowerCase().startsWith(q) || t.key.toLowerCase() === q) : undefined;
  const reads = useAllReads();
  const stories = useMemo(() => featuredNews(reads.filter((r) => !r.take.copiedFromId)), [reads]);
  const mine = useMemo(() => new Set(takes.flatMap((t) => [t.id, ...(t.copiedFromId ? [t.copiedFromId] : [])])), [takes]);
  const endingSoon = useMemo(() => trending.filter((t) => t.status === 'live' && settlesIn(t) <= 30).sort((a, b) => a.resolvesAt.localeCompare(b.resolvesAt)).slice(0, 3), [trending]);

  const startTake = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const copy = useBelieve();
  const markets = useMarkets();
  const assets = useMemo(() => (q ? (markets?.length ? markets : ASSETS).filter((a) => a.class !== 'Prediction' && (a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q))).slice(0, 4).map((a) => a.id) : []), [markets, q]);
  const doubt = useDoubt();
  const open = (t: Take) => router.push(`/take/${t.id}`);

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar wide>
        <TabHeader title="Explore" />

        {tab !== 'markets' && <SearchField value={query} onChangeText={setQuery} placeholder="Search calls, people and markets" />}
        {!q && <TextTabs size={15} options={TABS} value={tab} onChange={setTab} />}

        {q ? (
          <>
            {qTopic && (
              <Group>
                <Row first onPress={() => { setQuery(''); setTab('foryou'); setTopic(qTopic.key); }} accessibilityLabel={`See all ${qTopic.label} calls`}>
                  <Text style={[type.body, { flex: 1, fontFamily: fonts.bodyMedium }]}>All {qTopic.label} calls</Text>
                  <Text style={type.meta}>{trending.filter((t) => takeMatches(t, qTopic.key)).length}</Text>
                  <Icon name="chevron-right" size={16} color={colors.faint} />
                </Row>
              </Group>
            )}
            {people.length > 0 && <View><ListHead title="People" /><PeopleList handles={people} /></View>}
            {feed.length > 0 && <View><ListHead title="Calls" /><OtherCalls takes={feed} /></View>}
            {assets.length > 0 && <View><ListHead title="Markets" /><WatchedMarkets ids={assets} live={markets} /></View>}
            {!people.length && !feed.length && !assets.length && (
              <EmptyState title={`Nothing matches “${query.trim()}”`} body="Try a ticker like NVDA, a topic like gold, or a name." action={{ label: 'Make a call about it', onPress: () => startTake(query.trim()) }} />
            )}
          </>
        ) : tab === 'following' ? (
          followed.length > 0 ? (
            <CallPosts takes={followed} />
          ) : (
            <View style={{ gap: space.lg }}>
              <EmptyState icon="users" title="Follow people to fill this feed" body="Their new calls and updates show up here and on Home." />
              <View><ListHead title="People to follow" /><PeopleList handles={suggestedPeople(following, user?.handle, 5)} /></View>
            </View>
          )
        ) : tab === 'callers' ? (
          <Leaderboard rows={board} desktop={desktop} following={following} onFollow={toggleFollow} onOpen={(h) => router.push(h === user?.handle ? '/profile' : `/maker/${h}`)} />
        ) : tab === 'markets' ? (
          <MarketsBrowser />
        ) : (
          <>

        {/* Hot now: what's moving or just got an update, across every call. */}
        {!query && topic === FOR_YOU && hotTakes.length > 0 && (
          <View style={{ gap: space.xs }}>
            <SectionHead title="Hot now" />
            <HotNow takes={hotTakes} onOpen={open} />
          </View>
        )}

        {/* News: the biggest stories across live calls. */}
        {!query && topic === FOR_YOU && stories.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="In the news" action="All news" onAction={() => router.push('/news')} />
            <StoryRows stories={stories.slice(0, 2)} mine={mine} />
            {stories.some((x) => x.sample) && <Text style={[type.meta, { marginTop: -space.xs }]}>Sample news in this preview.</Text>}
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
          <SectionHead title="All calls" />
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

        {/* Suspense: live calls that settle within a month. */}
        {endingSoon.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Ending soon" />
            <OtherCalls takes={endingSoon} meta={(t) => { const d = settlesIn(t); return `@${t.authorHandle} · ${d <= 1 ? (d === 0 ? 'ends today' : 'ends tomorrow') : `${d} days left`}`; }} />
          </View>
        )}

        <View style={{ gap: space.md }}>
          <SectionHead title="Moving today" action="All markets" onAction={() => router.push('/markets')} />
          <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}><MoverList assets={markets} onPick={(a) => router.push(`/asset/${encodeURIComponent(a.id)}`)} max={4} /></View>
        </View>

        {resolved.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Just settled" />
            <SettledList takes={resolved} onOpen={open} />
          </View>
        )}
          </>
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
