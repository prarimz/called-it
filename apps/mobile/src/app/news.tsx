import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { EmptyState, Screen, TextTabs, TopBar } from '@/components/ui';
import { SectionHead } from '@/components/CallList';
import { ReadRows, StoryRows } from '@/components/NewsList';
import { featuredNews, useAllReads } from '@/lib/newsReads';
import { useStore } from '@/state/store';
import { type } from '@/lib/theme';

type Tab = 'all' | 'mine' | 'watching';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'Your calls' },
  { key: 'watching', label: 'Watching' },
];

/**
 * The agent reads the news on every live call once a day. Reads are public: this is
 * all of them, with the biggest stories on top and a filter for your own calls.
 */
export default function News() {
  const { takes, watching } = useStore();
  const reads = useAllReads();
  const [tab, setTab] = useState<Tab>('all');
  const mine = useMemo(() => {
    // Backing or doubting a call means its read is the source call's: count both ids as yours.
    const ids = new Set<string>();
    for (const t of takes) {
      ids.add(t.id);
      if (t.copiedFromId) ids.add(t.copiedFromId);
    }
    return ids;
  }, [takes]);
  // One row per call: your backed copy and its source share a read, keep the source's.
  const unique = useMemo(() => reads.filter((r) => !(r.take.copiedFromId && reads.some((x) => x.take.id === r.take.copiedFromId))), [reads]);
  const shown = tab === 'mine' ? reads.filter((r) => takes.some((t) => t.id === r.take.id)) : tab === 'watching' ? unique.filter((r) => watching[r.take.id]) : unique;
  // The tab filters everything on the page, stories included.
  const stories = useMemo(() => featuredNews(shown), [shown]);
  const sample = reads.some((r) => r.sample);

  return (
    <Screen>
      <TopBar title="News" />
      {reads.length === 0 ? (
        <EmptyState icon="bell" title="No reads yet" body="Once a day the agent reads the news on every live call and says whether it backs the call. Reads show up here." />
      ) : (
        <>
          <TextTabs size={15} options={TABS} value={tab} onChange={setTab} />
          {stories.length > 0 && (
            <View>
              <SectionHead title="Biggest stories" />
              <StoryRows stories={stories} mine={mine} />
            </View>
          )}
          <View>
            <SectionHead title={tab === 'mine' ? 'Your calls' : tab === 'watching' ? 'Calls you watch' : 'Every call'} />
            <ReadRows reads={shown} empty={tab === 'mine' ? 'Your calls get their first read a day after you make them.' : 'Watch a call to see its reads here.'} />
          </View>
          {sample && <Text style={type.meta}>Sample reads and news in this preview.</Text>}
        </>
      )}
    </Screen>
  );
}
