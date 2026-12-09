import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { ASSETS, type Take } from '@called-it/shared';
import { EmptyState, Group, Row, Screen, SearchField, TabHeader, TextTabs } from '@/components/ui';
import { CallPosts, OtherCalls, SectionHead, WatchedMarkets } from '@/components/CallList';
import { PeopleList } from '@/components/People';
import { Leaderboard, MyRow } from '@/components/Leaderboard';
import { MarketsBrowser } from '@/components/MarketsBrowser';
import { followingFeed, suggestedPeople } from '@/lib/social';
import { makerRecord, SAMPLE_PEOPLE } from '@/lib/rewards';
import { myStanding, season, seasonBoard } from '@/lib/seasons';
import { Toast } from '@/components/Toast';
import { StoryRows } from '@/components/NewsList';
import { featuredNews, useAllReads } from '@/lib/newsReads';
import { Icon } from '@/components/Icon';
import { CallRows, HotNow, SettledList, TopicChips, hotCalls } from '@/components/ExploreFeed';
import { useStore } from '@/state/store';
import { useMarkets } from '@/lib/markets';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { colors, fonts, space, type } from '@/lib/theme';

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
  const standing = useMemo(() => (user ? myStanding('this', takes, board) : null), [user, takes, board]);
  const sz = season('this');

  const startTake = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const markets = useMarkets();
  const assets = useMemo(() => (q ? (markets?.length ? markets : ASSETS).filter((a) => a.class !== 'Prediction' && (a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q))).slice(0, 4).map((a) => a.id) : []), [markets, q]);
  const open = (t: Take) => router.push(`/take/${t.id}`);

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar wide>
        <TabHeader title="Explore" />

        {/* One search above the tabs on every tab, so the tabs never move. On Markets it filters the list. */}
        <SearchField value={query} onChangeText={setQuery} placeholder={tab === 'markets' ? 'Search by name or ticker' : 'Search calls, people and markets'} />
        {(!q || tab === 'markets') && <TextTabs size={15} options={TABS} value={tab} onChange={setTab} />}

        {q && tab !== 'markets' ? (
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
            {people.length > 0 && <View><SectionHead title="People" /><PeopleList handles={people} /></View>}
            {feed.length > 0 && <View><SectionHead title="Calls" /><OtherCalls takes={feed} /></View>}
            {assets.length > 0 && <View><SectionHead title="Markets" /><WatchedMarkets ids={assets} live={markets} /></View>}
            {!people.length && !feed.length && !assets.length && (
              <EmptyState title={`Nothing matches “${query.trim()}”`} body="Try a ticker like NVDA, a topic like gold, or a name." action={{ label: 'Make a call about it', onPress: () => startTake(query.trim()) }} />
            )}
          </>
        ) : tab === 'following' ? (
          followed.length > 0 ? (
            <CallPosts takes={followed} />
          ) : (
            <View style={{ gap: space.xxl }}>
              <EmptyState icon="users" title="Follow people to fill this feed" body="Their new calls and updates show up here and on Home." />
              <View><SectionHead title="People to follow" /><PeopleList handles={suggestedPeople(following, user?.handle, 5)} /></View>
            </View>
          )
        ) : tab === 'callers' ? (
          <View style={{ gap: space.md }}>
            <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{sz.month} season · {sz.daysLeft} {sz.daysLeft === 1 ? 'day' : 'days'} left · ranked by return</Text>
            <Leaderboard rows={board} desktop={desktop} following={following} onFollow={toggleFollow} onOpen={(h) => router.push(h === user?.handle ? '/profile' : `/maker/${h}`)} me={user && standing ? { handle: user.handle, standing, onOpen: () => router.push('/profile') } : undefined} />
            {user && !desktop && !standing && (
              <Group>
                <MyRow me={null} handle={user.handle} onOpen={() => startTake()} />
              </Group>
            )}
          </View>
        ) : tab === 'markets' ? (
          <MarketsBrowser query={query} />
        ) : (
          <>
            {/* Hot now: what's moving or just got an update, across every call. */}
            {topic === FOR_YOU && hotTakes.length > 0 && (
              <View>
                <SectionHead title="Hot now" />
                <HotNow takes={hotTakes} onOpen={open} />
              </View>
            )}

            {/* News: the biggest stories across live calls. */}
            {topic === FOR_YOU && stories.length > 0 && (
              <View>
                <SectionHead title="In the news" link="All news" onLink={() => router.push('/news')} />
                <StoryRows stories={stories.slice(0, 2)} mine={mine} />
                {stories.some((x) => x.sample) && <Text style={[type.meta, { marginTop: space.sm }]}>Sample news in this preview.</Text>}
              </View>
            )}

            <View style={{ gap: space.md }}>
              <SectionHead title="All calls" />
              <View style={{ marginTop: -space.md }}><TopicChips value={topic} onChange={setTopic} /></View>
              {feed.length > 0 ? (
                <CallRows key={topic} takes={feed} onOpen={open} />
              ) : (
                <EmptyState
                  title={topicInfo ? `No ${topicInfo.label} calls yet` : 'No calls yet'}
                  body={!topicInfo ? 'Be the first.' : undefined}
                  action={{ label: topicInfo ? `Make a ${topicInfo.label} call` : 'New call', onPress: () => startTake(topicInfo?.starter) }}
                />
              )}
            </View>

            {topic === FOR_YOU && resolved.length > 0 && (
              <View>
                <SectionHead title="Just settled" />
                <SettledList takes={resolved.slice(0, 3)} onOpen={open} />
              </View>
            )}
          </>
        )}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}
