import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { EmptyState, Screen, TextTabs, TopBar } from '@/components/ui';
import { Leaderboard, MyRow } from '@/components/Leaderboard';
import { useStore } from '@/state/store';
import { useDesktop } from '@/lib/layout';
import { myStanding, season, seasonBoard, type SeasonKey } from '@/lib/seasons';
import { space, type } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

const SEASONS: { key: SeasonKey; label: string }[] = [
  { key: 'this', label: 'This season' },
  { key: 'last', label: 'Last season' },
  { key: 'all', label: 'All time' },
];

/** Top callers: a monthly leaderboard of the people making calls. */
function TopCallersScreen() {
  const { trending, following, toggleFollow, user, takes, resetDraft } = useStore();
  const desktop = useDesktop();
  const [key, setKey] = useState<SeasonKey>('this');

  const now = useMemo(() => season('this'), []);
  const board = useMemo(() => seasonBoard(key, trending), [key, trending]);
  const me = useMemo(() => (user ? myStanding(key, takes, board) : null), [user, key, takes, board]);
  const sz = season(key);
  const caption = key === 'this'
    ? `${now.month} season · ${now.daysLeft} ${now.daysLeft === 1 ? 'day' : 'days'} left`
    : key === 'last' ? `${sz.month} season` : 'Since launch';

  const openMaker = (handle: string) => router.push(`/maker/${handle}`);
  return (
    <Screen wide={desktop} footer={desktop && me && user ? <MyRow me={me} handle={user.handle} onOpen={() => router.push('/profile')} /> : undefined}>
      <TopBar />
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Text style={type.h1} accessibilityRole="header">Top callers</Text>
          <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{caption}</Text>
        </View>
        <TextTabs options={SEASONS} value={key} onChange={setKey} size={14} />
        {board.length > 0 ? (
          <Leaderboard rows={board} desktop={desktop} following={following} onFollow={toggleFollow} onOpen={openMaker} me={me && user ? { handle: user.handle, standing: me, onOpen: () => router.push('/profile') } : undefined} />
        ) : (
          <EmptyState title="No callers to show yet." action={{ label: 'Make a call', onPress: () => { resetDraft(); router.push('/take/new'); } }} />
        )}
      </View>
    </Screen>
  );
}

// Phones sign in first; desktop guests can browse.
export default function TopCallers() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <TopCallersScreen />;
}
