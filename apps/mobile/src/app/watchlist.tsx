import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { settlesIn } from '@/lib/perf';
import { addedToday, shortDate } from '@/lib/format';
import { EmptyState, Screen, TextTabs, TopBar } from '@/components/ui';
import { OtherCalls, WatchedMarkets } from '@/components/CallList';
import { useStore } from '@/state/store';
import { useMarkets } from '@/lib/markets';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { colors, fonts, space, type } from '@/lib/theme';

type Tab = 'calls' | 'markets';
type Sort = 'added' | 'ending';
const SORT_LABEL: Record<Sort, string> = { added: 'Recently added', ending: 'Ending soonest' };

/** Everything you keep an eye on without money in it: calls and markets. */
function WatchlistScreen() {
  const { trending, resolved, remote, watching, watchingAssets } = useStore();
  const markets = useMarkets();
  const calls = useMemo(() => {
    const all = [...trending, ...resolved, ...Object.values(remote)];
    return all.filter((t, i) => watching[t.id] && all.findIndex((x) => x.id === t.id) === i);
  }, [trending, resolved, remote, watching]);
  const assets = Object.keys(watchingAssets);
  const [tab, setTab] = useState<Tab>(calls.length || !assets.length ? 'calls' : 'markets');
  const [sort, setSort] = useState<Sort>('added');
  const sorted = useMemo(() => {
    const live = calls.filter((t) => t.status === 'live');
    const done = calls.filter((t) => t.status !== 'live');
    const by = sort === 'ending' ? (a: Take, b: Take) => a.resolvesAt.localeCompare(b.resolvesAt) : (a: Take, b: Take) => (watching[b.id]?.at ?? '').localeCompare(watching[a.id]?.at ?? '');
    // Settled calls sink to the bottom either way.
    return [...live.sort(by), ...done.sort(by)];
  }, [calls, sort, watching]);
  const meta = (t: Take) => {
    const w = watching[t.id];
    const now = (t.valueUsd / t.investedUsd - 1) * 100;
    const moved = w?.mark !== undefined ? now - w.mark : null;
    const d = settlesIn(t);
    const when = t.status !== 'live' ? `Ended ${shortDate(t.resolvesAt)}` : d === 0 ? 'Ends today' : d === 1 ? 'Ends tomorrow' : `${d} days left`;
    const since = addedToday(w?.at) ? 'added today' : moved === null ? `@${t.authorHandle}` : Math.abs(moved) < 0.05 ? 'flat since added' : `${moved >= 0 ? '+' : '−'}${Math.abs(moved).toFixed(1)} pts since added`;
    return `${when} · ${since}`;
  };

  return (
    <Screen>
      <TopBar title="Watchlist" />
      <TextTabs
        size={15}
        options={[{ key: 'calls' as Tab, label: `Calls${calls.length ? ` · ${calls.length}` : ''}` }, { key: 'markets' as Tab, label: `Markets${assets.length ? ` · ${assets.length}` : ''}` }]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ gap: space.md }}>
        {tab === 'calls' ? (
          calls.length ? (
            <>
              {calls.length > 1 && (
                <Pressable onPress={() => setSort((x) => (x === 'added' ? 'ending' : 'added'))} accessibilityRole="button" accessibilityLabel={`Sorted by ${SORT_LABEL[sort]}. Change`} hitSlop={8} style={({ pressed }) => [{ alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
                  <Text style={[type.meta, { color: colors.muted }]}>Sort: <Text style={{ color: colors.accent, fontFamily: fonts.bodySemi }}>{SORT_LABEL[sort]}</Text></Text>
                </Pressable>
              )}
              <OtherCalls takes={sorted} meta={meta} />
            </>
          ) : <EmptyState icon="star" title="No calls on your watchlist" body="Tap Watch on any call to follow how it plays out without putting money in." action={{ label: 'Browse calls', onPress: () => router.push('/discover') }} />
        ) : assets.length ? (
          <WatchedMarkets ids={assets} live={markets} />
        ) : (
          <EmptyState icon="star" title="No markets on your watchlist" body="Star a stock, coin or metal in Markets to see its price here." action={{ label: 'Open Markets', onPress: () => router.push('/markets') }} />
        )}
      </View>
    </Screen>
  );
}

export default function Watchlist() {
  const gate = useRequireSignIn();
  return gate ?? <WatchlistScreen />;
}
