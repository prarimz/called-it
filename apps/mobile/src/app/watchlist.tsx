import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { EmptyState, Screen, TextTabs, TopBar } from '@/components/ui';
import { OtherCalls, WatchedMarkets } from '@/components/CallList';
import { useStore } from '@/state/store';
import { useMarkets } from '@/lib/markets';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { space } from '@/lib/theme';

type Tab = 'calls' | 'markets';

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
          calls.length ? <OtherCalls takes={calls} /> : <EmptyState icon="star" title="No calls on your watchlist" body="Tap Watch on any call to follow how it plays out without putting money in." action={{ label: 'Browse calls', onPress: () => router.push('/discover') }} />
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
