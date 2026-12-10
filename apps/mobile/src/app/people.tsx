import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { EmptyState, Screen, TextTabs, TopBar } from '@/components/ui';
import { PeopleList } from '@/components/People';
import { useStore } from '@/state/store';
import { followersOf } from '@/lib/social';
import { useRequireSignIn } from '@/lib/requireSignIn';

type Tab = 'followers' | 'following';

/** Your followers and the people you follow. */
function PeopleScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { user, following, takes } = useStore();
  const [tab, setTab] = useState<Tab>(params.tab === 'following' ? 'following' : 'followers');
  const followers = followersOf(user?.handle, takes);
  const follows = Object.keys(following);
  const list = tab === 'followers' ? followers : follows;

  return (
    <Screen>
      <TopBar title={user ? `@${user.handle}` : 'People'} />
      <TextTabs
        size={15}
        options={[{ key: 'followers' as Tab, label: `${followers.length} followers` }, { key: 'following' as Tab, label: `${follows.length} following` }]}
        value={tab}
        onChange={setTab}
      />
      {list.length ? (
        <PeopleList handles={list} />
      ) : tab === 'followers' ? (
        <EmptyState icon="users" title="No followers yet" body="Make a call and share it. People who like your thinking will follow you." />
      ) : (
        <EmptyState icon="users" title="You don’t follow anyone yet" body="Follow people with a good record to see their new calls on Home." action={{ label: 'Find people', onPress: () => router.push('/discover?tab=callers') }} />
      )}
    </Screen>
  );
}

export default function People() {
  const gate = useRequireSignIn();
  return gate ?? <PeopleScreen />;
}
