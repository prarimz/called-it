import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Chip, Screen } from '@/components/ui';
import { MarketCard, ResolvedList, SectionHead } from '@/components/Markets';
import { useStore } from '@/state/store';
import { colors, space, type } from '@/lib/theme';

const SORTS = ['Most backed', 'Best returns', 'Newest'] as const;
type Sort = (typeof SORTS)[number];

export default function Discover() {
  const { trending, resolved, copyTake, resetDraft, updateDraft } = useStore();
  const [sort, setSort] = useState<Sort>('Most backed');

  const list = [...trending].sort((a, b) => {
    if (sort === 'Most backed') return b.copies - a.copies;
    if (sort === 'Best returns') return b.valueUsd / b.investedUsd - a.valueUsd / a.investedUsd;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = (t: Take) => {
    copyTake(t);
    router.push('/take/portfolio');
  };
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `${t.text}? I don't buy it` });
    router.push('/take/new');
  };

  return (
    <Screen tabBar>
      <Text style={type.h1}>Discover</Text>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {SORTS.map((x) => <Chip key={x} label={x} selected={x === sort} onPress={() => setSort(x)} />)}
      </View>

      <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
        {list.map((t, i) => <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />)}
      </View>

      {resolved.length > 0 && (
        <View style={{ gap: space.md }}>
          <SectionHead title="Recently resolved" />
          <ResolvedList takes={resolved} onOpen={open} />
        </View>
      )}
    </Screen>
  );
}
