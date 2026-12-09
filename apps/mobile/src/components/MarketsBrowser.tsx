import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ASSETS, type Asset } from '@called-it/shared';
import { Group, SearchField, TextTabs } from './ui';
import { Icon } from './Icon';
import { AssetLogo } from './AssetLogo';
import { useStore } from '@/state/store';
import { fetchMarkets, useMarkets, usePredictions } from '@/lib/markets';
import { DEMO_CONTENT } from '@/lib/demo';
import { colors, fonts, space, type, oneLine, row as rowH } from '@/lib/theme';

type Filter = 'all' | 'stocks' | 'etfs' | 'crypto' | 'predictions';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'stocks', label: 'Stocks' },
  { key: 'etfs', label: 'ETFs' },
  { key: 'crypto', label: 'Crypto & gold' },
  { key: 'predictions', label: 'Predictions' },
];

const isEtf = (a: Asset) => a.tags.includes('etf') || /\b(etf|trust|fund|index)\b/i.test(a.name) || a.id === 'spy';

function matches(a: Asset, f: Filter): boolean {
  if (f === 'all') return true;
  if (f === 'crypto') return a.class !== 'Stock';
  if (f === 'etfs') return a.class === 'Stock' && isEtf(a);
  return a.class === 'Stock' && !isEtf(a);
}

const price = (p: number) =>
  p >= 1000 ? `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toPrecision(3)}`;

// When live markets can't load, the built-in list still shows what a call can hold.
const OFFLINE = ASSETS.filter((a) => a.class !== 'Prediction');

type Sort = 'moving' | 'az';

/**
 * Search, filter and browse every market, biggest move first. Star one to put it on your watchlist; tap to open it.
 * Pass `query` when the page already has a search field (Explore); otherwise it shows its own.
 */
export function MarketsBrowser({ query: outer }: { query?: string } = {}) {
  const loaded = useMarkets();
  const [retried, setRetried] = useState<Asset[] | null>(null);
  const [retrying, setRetrying] = useState(false);
  const live = retried && retried.length ? retried : loaded;
  const offline = live !== null && live.length === 0;
  const markets = offline ? OFFLINE : live;
  const retry = async () => {
    setRetrying(true);
    const l = await fetchMarkets();
    setRetried(l ?? []);
    setRetrying(false);
  };
  const { watchingAssets, toggleWatchAsset } = useStore();
  const [own, setQuery] = useState('');
  const query = outer ?? own;
  const [sort, setSort] = useState<Sort>('moving');
  const [filter, setFilter] = useState<Filter>('all');
  const predictions = usePredictions(filter === 'predictions');
  const source = filter === 'predictions' ? predictions : markets;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (source ?? [])
      .filter((a) => a.id !== 'usd' && (filter === 'predictions' || matches(a, filter)))
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q) || a.tags.some((t) => t.includes(q)))
      .sort((a, b) => (filter === 'predictions' ? 0 : sort === 'az' ? a.name.localeCompare(b.name) : Math.abs(b.change24h || 0) - Math.abs(a.change24h || 0)));
  }, [source, filter, query, sort]);

  // Each market opens its own page: chart, news, and the calls that hold it.
  const start = (a: Asset) => router.push(`/asset/${encodeURIComponent(a.id)}`);

  return (
    <View style={{ gap: space.lg }}>
      {outer === undefined && <SearchField value={query} onChangeText={setQuery} placeholder="Search by name or ticker" accessibilityLabel="Search markets" />}

      <View style={{ gap: space.sm }}>
        <TextTabs options={FILTERS} value={filter} onChange={setFilter} />
        {filter !== 'predictions' && (
          <View style={s.sortRow}>
            {/* Sample prices stand in quietly in the demo; for real, say they're stale and offer a retry. */}
            {offline && !DEMO_CONTENT ? (
              <Text style={[s.meta, { flex: 1 }]}>
                Prices couldn’t refresh ·{' '}
                <Text onPress={retrying ? undefined : retry} accessibilityRole="button" style={s.inlineLink}>{retrying ? 'Trying…' : 'Retry'}</Text>
              </Text>
            ) : <View style={{ flex: 1 }} />}
            <Text style={s.meta}>Sort: </Text>
            {(['moving', 'az'] as const).map((k, i) => (
              <Text key={k} onPress={() => setSort(k)} accessibilityRole="button" accessibilityState={{ selected: sort === k }} style={[s.meta, sort === k && s.sortOn]}>
                {i > 0 ? ' · ' : ''}{k === 'moving' ? 'Moving' : 'A–Z'}
              </Text>
            ))}
          </View>
        )}
      </View>

      {source === null ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading markets">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View key={i} style={[s.row, i > 0 && s.line]}>
              <View style={s.boneLogo} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={[s.bone, { width: '55%' }]} />
                <View style={[s.bone, { width: '25%' }]} />
              </View>
              <View style={[s.bone, { width: 56 }]} />
            </View>
          ))}
        </View>
      ) : source.length === 0 ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Text style={type.small}>Prediction markets aren’t available right now.</Text>
          <Pressable onPress={() => setFilter('all')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Text style={s.retry}>Show stocks and crypto</Text>
          </Pressable>
        </View>
      ) : list.length === 0 ? (
        <Text style={type.small}>No matches for “{query.trim()}”. Try a ticker like NVDA.</Text>
      ) : (
        <Group>
          {list.map((a, i) => {
            if (a.class === 'Prediction') {
              const odds = Math.round(a.price * 100);
              const closes = a.source?.jupPrediction?.closeTime;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => start(a)}
                  accessibilityRole="button"
                  accessibilityLabel={`${a.name}, ${odds}% chance. Open`}
                  style={({ pressed }) => [s.row, s.inset, i > 0 && s.line, pressed && { opacity: 0.7 }]}
                >
                  <AssetLogo id={a.id} size={36} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.name} numberOfLines={2}>{a.name}</Text>
                    {closes ? <Text style={s.meta}>Closes {new Date(closes).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={[s.price, oneLine]}>{odds}%</Text>
                    <Text style={s.meta}>chance</Text>
                  </View>
                </Pressable>
              );
            }
            const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
            const up = known && a.change24h >= 0;
            const starred = Boolean(watchingAssets[a.id]);
            return (
              <View key={a.id} style={[s.starRow, s.inset, i > 0 && s.line]}>
              <Pressable
                onPress={() => start(a)}
                accessibilityRole="button"
                accessibilityLabel={`${a.name}, ${price(a.price)}${known ? `, ${up ? 'up' : 'down'} ${Math.abs(a.change24h).toFixed(1)}% today` : ''}. Open`}
                style={({ pressed }) => [s.row, { flex: 1 }, pressed && { opacity: 0.7 }]}
              >
                <AssetLogo id={a.id} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[s.name, oneLine]} numberOfLines={1}>{a.name}</Text>
                  <Text style={[s.meta, oneLine]} numberOfLines={1}>{a.symbol}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={[s.price, oneLine]}>{price(a.price)}</Text>
                  <Text style={[s.change, { color: !known ? colors.muted : up ? colors.gain : colors.loss }]}>{known ? `${up ? '+' : '−'}${Math.abs(a.change24h).toFixed(1)}%` : '—'}</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => toggleWatchAsset(a.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={starred ? `Remove ${a.name} from watchlist` : `Add ${a.name} to watchlist`} accessibilityState={{ selected: starred }} style={({ pressed }) => [s.star, pressed && { opacity: 0.6 }]}>
                <Icon name="star" size={18} color={starred ? colors.accent : colors.faint} weight={starred ? 'fill' : 'regular'} />
              </Pressable>
              </View>
            );
          })}
        </Group>
      )}
      <Text style={s.foot}>{filter === 'predictions' ? 'Polymarket markets on Solana via Jupiter. Yes pays $1 if it happens. Up to 25% of a call.' : 'Tokenized stocks and ETFs on Solana. No leveraged or inverse funds.'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  sortRow: { flexDirection: 'row', alignItems: 'center' },
  sortOn: { color: colors.accent, fontFamily: fonts.bodySemi },
  inlineLink: { color: colors.accent, fontFamily: fonts.bodySemi },
  inset: { paddingLeft: space.lg, paddingRight: space.md },
  retry: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  link: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...rowH.twoLine },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  price: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  change: { fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  bone: { height: 12, borderRadius: 6, backgroundColor: colors.line },
  boneLogo: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.line },
  starRow: { flexDirection: 'row', alignItems: 'center' },
  star: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  foot: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
});

