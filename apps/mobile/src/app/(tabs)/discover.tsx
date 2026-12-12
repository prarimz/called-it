import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ASSETS, searchAssets, type Take } from '@called-it/shared';
import { Screen, SearchField, TabHeader, TextTabs } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { SectionHead } from '@/components/Markets';
import { HotNow, hotItems } from '@/components/ExploreFeed';
import { TopicChips } from '@/components/ExploreMarket';
import { AssetRows, CallRows, PeopleRows, SettledRows } from '@/components/ExploreLists';
import { Leaderboard } from '@/components/Leaderboard';
import { useStore } from '@/state/store';
import { seedText, useMarkets } from '@/lib/markets';
import { seasonBoard } from '@/lib/seasons';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { colors, fonts, radius, space, type } from '@/lib/theme';

type View_ = 'for-you' | 'following' | 'top' | 'markets';
const VIEWS: { key: View_; label: string }[] = [
  { key: 'for-you', label: 'For you' },
  { key: 'following', label: 'Following' },
  { key: 'top', label: 'Top callers' },
  { key: 'markets', label: 'Markets' },
];
const PAGE = 8;

/**
 * Explore: one search for calls, people and markets; four views; every section a quiet
 * bordered list of compact rows. Actions (Believe, Doubt) live on the call itself.
 */
export default function Explore() {
  const desktop = useDesktop();
  const { takes, trending, resolved, following, toggleFollow, resetDraft, updateDraft, notice, clearNotice } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<View_>('for-you');
  const [topic, setTopic] = useState(FOR_YOU);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const markets = useMarkets();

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

  const startTake = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const open = (t: Take) => router.push(`/take/${t.id}`);
  const openMaker = (handle: string) => router.push(`/maker/${handle}`);

  const byBackers = useMemo(() => [...trending].sort((a, b) => b.copies - a.copies), [trending]);
  const feed = useMemo(() => byBackers.filter((t) => takeMatches(t, topic)), [byBackers, topic]);
  const followed = useMemo(() => byBackers.filter((t) => following[t.authorHandle]), [byBackers, following]);
  const board = useMemo(() => seasonBoard('this', trending), [trending]);
  const pool = markets?.length ? markets : ASSETS;
  const movers = useMemo(() => [...pool].filter((a) => a.class !== 'Prediction' && Number.isFinite(a.change24h)).sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, 10), [pool]);

  // Search: calls, people and markets, each its own list.
  const q = query.trim().toLowerCase();
  const found = useMemo(() => {
    if (!q) return null;
    const calls = byBackers.filter((t) => t.text.toLowerCase().includes(q) || t.authorHandle.toLowerCase().includes(q));
    const people = [...new Set(trending.map((t) => t.authorHandle))].filter((h) => h.toLowerCase().includes(q.replace(/^@/, ''))).slice(0, 5);
    const assets = searchAssets(q, 5, pool);
    return { calls, people, assets };
  }, [q, byBackers, trending, pool]);
  const topicInfo = TOPICS.find((t) => t.key === topic);

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar>
        <TabHeader title="Explore" />
        <SearchField value={query} onChangeText={(v) => setQuery(v)} placeholder="Search calls, people and markets" />

        {found ? (
          <>
            {found.calls.length > 0 && (
              <Section title="Calls"><CallRows takes={found.calls.slice(0, 10)} onOpen={open} /></Section>
            )}
            {found.people.length > 0 && (
              <Section title="People"><PeopleRows handles={found.people} onOpen={openMaker} /></Section>
            )}
            {found.assets.length > 0 && (
              <Section title="Markets"><AssetRows assets={found.assets} onPick={(a) => startTake(seedText(a))} /></Section>
            )}
            {!found.calls.length && !found.people.length && !found.assets.length && (
              <Empty text={`Nothing matches “${query.trim()}”`} action="Make a call about it" onAction={() => startTake(query.trim())} />
            )}
          </>
        ) : (
          <>
            <TextTabs options={VIEWS} value={view} onChange={setView} size={15} />

            {view === 'for-you' && (
              <>
                <HotSection takes={[...trending, ...takes.filter((t) => !trending.some((x) => x.id === t.id))]} onOpen={open} />

                <Section title="All calls">
                  <TopicChips value={topic} onChange={(k) => { setTopic(k); setShown(PAGE); }} />
                  {feed.length > 0 ? (
                    <>
                      <CallRows takes={feed.slice(0, shown)} onOpen={open} />
                      {feed.length > shown && (
                        <Pressable onPress={() => setShown((n) => n + PAGE)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [{ alignSelf: 'center' }, pressed && { opacity: 0.6 }]}>
                          <Text style={s.more}>Show more</Text>
                        </Pressable>
                      )}
                    </>
                  ) : (
                    <Empty text={topicInfo ? `No ${topicInfo.label} calls yet` : 'No calls yet'} action={topicInfo ? `Make a ${topicInfo.label} call` : 'Make a call'} onAction={() => startTake(topicInfo?.starter)} />
                  )}
                </Section>

                {resolved.length > 0 && (
                  <Section title="Just settled"><SettledRows takes={resolved} onOpen={open} /></Section>
                )}
              </>
            )}

            {view === 'following' && (
              followed.length > 0 ? (
                <Section title="From people you follow"><CallRows takes={followed} onOpen={open} /></Section>
              ) : (
                <Empty text="Follow callers to see their calls here" action="See top callers" onAction={() => setView('top')} />
              )
            )}

            {view === 'top' && (
              <Section title="This season" action="All seasons" onAction={() => router.push('/makers')}>
                <Leaderboard rows={board} desktop={desktop} following={following} onFollow={toggleFollow} onOpen={openMaker} />
              </Section>
            )}

            {view === 'markets' && (
              <Section title="Moving today" action="All markets" onAction={() => router.push('/markets')}>
                <AssetRows assets={movers} onPick={(a) => startTake(seedText(a))} />
                <Text style={type.small}>Tap one to make a call about it.</Text>
              </Section>
            )}
          </>
        )}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <SectionHead title={title} action={action} onAction={onAction} />
      {children}
    </View>
  );
}

/** Hot now hides itself (header too) on a quiet day. */
function HotSection({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  if (!hotItems(takes).length) return null;
  return <Section title="Hot now"><HotNow takes={takes} onOpen={onOpen} boxed /></Section>;
}

function Empty({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>{text}</Text>
      <Pressable onPress={onAction} accessibilityRole="button" style={({ pressed }) => [s.make, pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] }]}>
        <Text style={s.makeText}>{action}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  more: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  empty: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, paddingVertical: space.xl, paddingHorizontal: space.lg, gap: space.md, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  make: { height: 44, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  makeText: { color: colors.white, fontFamily: fonts.bodySemi, fontSize: 15 },
});
