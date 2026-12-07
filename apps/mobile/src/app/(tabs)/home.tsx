import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Asset, Take } from '@called-it/shared';
import { Screen } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { shareTake } from '@/components/TakeCards';
import { HeroMarket, MarketCard, MarketTabs, MoversList, PositionsList, ResolvedList, SectionHead, marketColors as mk } from '@/components/Markets';
import { useStore } from '@/state/store';
import { FOR_YOU, TOPICS, takeMatches } from '@/lib/topics';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

export default function Home() {
  const { takes, trending, resolved, totalValue, copyTake, resetDraft, updateDraft, notice, clearNotice } = useStore();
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
  const [hero, ...rest] = feed;
  const topicInfo = TOPICS.find((t) => t.key === topic);

  const startTake = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const copy = (t: Take) => {
    copyTake(t);
    router.push('/take/portfolio');
  };
  const doubt = (t: Take) => startTake(`${t.text}? I don't buy it`);
  const open = (t: Take) => router.push(`/take/${t.id}`);
  const seeAll = () => router.navigate('/discover');

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar>
        <View style={{ gap: space.lg }}>
          <View style={s.header}>
            <View style={s.search}>
              <Icon name="search" size={17} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search takes"
                placeholderTextColor={colors.muted}
                style={s.searchInput}
                returnKeyType="search"
                accessibilityLabel="Search takes"
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
                  <Icon name="x" size={15} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
            <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={6} style={({ pressed }) => [s.me, pressed && { opacity: 0.7 }]}>
              <Icon name="user" size={18} color={colors.ink} />
            </Pressable>
          </View>

          <MarketTabs value={topic} onChange={setTopic} />
        </View>

        {hero ? (
          <HeroMarket take={hero} onOpen={() => open(hero)} onBelieve={() => copy(hero)} onDoubt={() => doubt(hero)} />
        ) : (
          <View style={s.empty}>
            <Text style={s.emptyTitle}>{query ? `No takes match “${query}”` : `No live takes on ${topicInfo?.label} yet`}</Text>
            <Text style={s.emptySub}>Be the first. If you’re right, everyone sees you called it.</Text>
            <Pressable onPress={() => startTake(topicInfo?.starter)} accessibilityRole="button" style={({ pressed }) => [s.deposit, { alignSelf: 'center', marginTop: space.sm }, pressed && { opacity: 0.85 }]}>
              <Text style={s.depositText}>Make a {topicInfo?.label} take</Text>
            </Pressable>
          </View>
        )}

        {takes.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Your positions" action="Share" onAction={() => shareTake(takes[0], setToast)} />
            <PositionsList takes={takes} onOpen={open} />
          </View>
        )}

        {rest.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title={topic === FOR_YOU ? 'Trending takes' : `${topicInfo?.label} takes`} action="See all" onAction={seeAll} />
            <View style={s.flat}>
              {rest.map((t, i) => (
                <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />
              ))}
            </View>
          </View>
        )}

        <View style={{ gap: space.md }}>
          <SectionHead title="Biggest movers today" />
          <MoversList onPick={(a) => startTake(seedText(a))} />
        </View>

        {resolved.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Just resolved" action="See all" onAction={seeAll} />
            <ResolvedList takes={resolved} onOpen={open} />
          </View>
        )}
      </Screen>

      {toast && (
        <View style={s.toast} pointerEvents="none">
          <Icon name="check" size={16} color={colors.white} strokeWidth={2.4} />
          <Text style={{ color: colors.white, fontWeight: '600', flex: 1 }}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

/** A starter sentence for a take, from tapping a mover. The user edits it. */
function seedText(a: Asset): string {
  switch (a.class) {
    case 'Prediction': return `${a.name} will happen`;
    case 'Currency': return `The ${a.name.replace(/ \(.*\)/, '')} gets stronger this year`;
    default: return a.change24h >= 0 ? `${a.name} keeps climbing from here` : `${a.name} bounces back`;
  }
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: '#EBEBE4' },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  me: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EBEBE4', alignItems: 'center', justifyContent: 'center' },
  deposit: { height: 36, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  depositText: { color: colors.white, fontFamily: fonts.bodySemi, fontSize: 14 },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  callBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 42, paddingHorizontal: space.md, borderRadius: 10, backgroundColor: mk.card, borderWidth: 1, borderColor: mk.line },
  callBarText: { fontSize: 14.5, color: mk.sub, fontWeight: '500' },
  empty: { backgroundColor: mk.card, borderRadius: 12, borderWidth: 1, borderColor: mk.line, padding: space.xl, gap: space.xs },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: mk.text, textAlign: 'center' },
  emptySub: { fontSize: 13.5, color: mk.sub, textAlign: 'center' },
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: mk.text, borderRadius: 10, padding: space.md + 2 },
});
