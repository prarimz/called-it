import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Asset } from '@called-it/shared';
import { Screen, TextTabs, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { seedText, useMarkets, usePredictions } from '@/lib/markets';
import { colors, fonts, space, type } from '@/lib/theme';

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

/** Every stock, ETF and coin a call can hold, with live prices. Tap one to make a call. */
export default function Markets() {
  const markets = useMarkets();
  const { resetDraft, updateDraft } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [focused, setFocused] = useState(false);
  const predictions = usePredictions(filter === 'predictions');
  const source = filter === 'predictions' ? predictions : markets;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (source ?? [])
      .filter((a) => filter === 'predictions' || matches(a, filter))
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q) || a.tags.some((t) => t.includes(q)))
      .sort((a, b) => (filter === 'predictions' ? 0 : a.name.localeCompare(b.name)));
  }, [source, filter, query]);

  const start = (a: Asset) => {
    resetDraft();
    updateDraft({ text: seedText(a) });
    router.push('/take/new');
  };

  return (
    <Screen>
      <TopBar title="Markets" step={markets ? `${markets.length} you can hold` : undefined} />

      <View style={[s.search, focused && { boxShadow: `0 0 0 2px ${colors.ink}` }]}>
        <Icon name="search" size={17} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name or ticker"
          placeholderTextColor={colors.muted}
          style={s.input}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel="Search markets"
        />
      </View>

      <TextTabs options={FILTERS} value={filter} onChange={setFilter} />

      {source === null ? (
        <View style={{ gap: space.md }} accessible accessibilityRole="progressbar" accessibilityLabel="Loading markets">
          {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={s.bone} />)}
        </View>
      ) : source.length === 0 ? (
        <Text style={type.small}>{filter === 'predictions' ? 'Prediction markets aren’t available right now. Check back in a minute.' : 'Markets aren’t available right now. Check back in a minute.'}</Text>
      ) : list.length === 0 ? (
        <Text style={type.small}>Nothing matches “{query}”. Try a ticker like NVDA or a company name.</Text>
      ) : (
        <View>
          {list.map((a, i) => {
            if (a.class === 'Prediction') {
              const odds = Math.round(a.price * 100);
              const closes = a.source?.jupPrediction?.closeTime;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => start(a)}
                  accessibilityRole="button"
                  accessibilityLabel={`${a.name}, ${odds}% chance. Make a call`}
                  style={({ pressed }) => [s.row, i > 0 && s.line, pressed && { opacity: 0.7 }]}
                >
                  <AssetLogo id={a.id} size={36} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.name} numberOfLines={2}>{a.name}</Text>
                    {closes ? <Text style={s.meta}>Closes {new Date(closes).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={s.price}>{odds}%</Text>
                    <Text style={s.meta}>chance</Text>
                  </View>
                </Pressable>
              );
            }
            const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
            const up = known && a.change24h >= 0;
            return (
              <Pressable
                key={a.id}
                onPress={() => start(a)}
                accessibilityRole="button"
                accessibilityLabel={`${a.name}, ${price(a.price)}${known ? `, ${up ? 'up' : 'down'} ${Math.abs(a.change24h).toFixed(1)}% today` : ''}. Make a call`}
                style={({ pressed }) => [s.row, i > 0 && s.line, pressed && { opacity: 0.7 }]}
              >
                <AssetLogo id={a.id} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.name} numberOfLines={1}>{a.name}</Text>
                  <Text style={s.meta}>{a.symbol}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={s.price}>{price(a.price)}</Text>
                  <Text style={[s.change, { color: !known ? colors.muted : up ? colors.gain : colors.loss }]}>{known ? `${up ? '+' : '−'}${Math.abs(a.change24h).toFixed(1)}%` : '—'}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text style={[type.small, { fontSize: 12 }]}>{filter === 'predictions' ? 'Yes/No markets from Polymarket, tradeable on Solana through Jupiter. A Yes pays $1 if it happens, $0 if not. A call can put up to 25% in them.' : 'Stocks and ETFs are tokenized versions that trade on Solana. Leveraged and inverse funds are left out.'}</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: colors.fill },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  price: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  change: { fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  bone: { height: 44, borderRadius: 10, backgroundColor: colors.line, opacity: 0.6 },
});
