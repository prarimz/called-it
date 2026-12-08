import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Avatar, EmptyState, Group, Screen, TabHeader, TextTabs } from '@/components/ui';
import { MyCalls, OtherCalls } from '@/components/CallList';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { usd } from '@/lib/format';
import { takeEarnings } from '@/lib/rewards';
import { followersOf } from '@/lib/social';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

type Tab = 'calls' | 'backed' | 'doubted' | 'watching';

/** Your public page: who you are, your record, and your calls. Settings sit behind the gear. */
function Profile() {
  const { user, takes, trending, resolved, following, watching, resetDraft } = useStore();
  const [tab, setTab] = useState<Tab>('calls');
  const watched = useMemo(() => [...trending, ...resolved].filter((t) => watching[t.id]), [trending, resolved, watching]);
  if (!user) return null;

  const own = takes.filter((t) => !t.copiedFromId);
  const backed = takes.filter((t) => t.copiedFromId && t.side !== 'short');
  const doubted = takes.filter((t) => t.side === 'short');
  const called = own.filter((t) => t.status === 'called').length;
  const missed = own.filter((t) => t.status === 'missed').length;
  const earned = own.reduce((s, t) => s + takeEarnings(t), 0);
  const followers = followersOf(user.handle).length;
  const follows = Object.keys(following).length;
  const list = tab === 'calls' ? own : tab === 'backed' ? backed : tab === 'doubted' ? doubted : watched;

  return (
    <Screen tabBar>
      <TabHeader
        title="Profile"
        right={
          <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={10} style={({ pressed }) => [s.gear, pressed && { opacity: 0.6 }]}>
            <Icon name="gear" size={22} color={colors.ink} />
          </Pressable>
        }
      />

      <View style={{ gap: space.md }}>
        <View style={s.who}>
          <Avatar name={user.handle} size={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.h2, oneLine]} numberOfLines={1}>{user.name}</Text>
            <Text style={[type.small, oneLine]} numberOfLines={1}>@{user.handle}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <Pressable onPress={() => router.push('/people?tab=followers')} accessibilityRole="link" hitSlop={8}>
            <Text style={s.count}>{followers.toLocaleString()} <Text style={s.countLabel}>followers</Text></Text>
          </Pressable>
          <Pressable onPress={() => router.push('/people?tab=following')} accessibilityRole="link" hitSlop={8}>
            <Text style={s.count}>{follows.toLocaleString()} <Text style={s.countLabel}>following</Text></Text>
          </Pressable>
        </View>
      </View>

      <Group style={{ flexDirection: 'row' }}>
        <Cell label="Hit rate" value={called + missed ? `${Math.round((called / (called + missed)) * 100)}%` : '—'} />
        <Cell label="Live calls" value={String(takes.filter((t) => t.status === 'live').length)} line />
        <Cell label="Earned" value={usd(earned, { cents: false })} line />
      </Group>

      <View style={{ gap: space.md }}>
        <TextTabs
          size={15}
          options={[
            { key: 'calls' as Tab, label: 'Calls' },
            { key: 'backed' as Tab, label: 'Backed' },
            { key: 'doubted' as Tab, label: 'Doubted' },
            { key: 'watching' as Tab, label: 'Watching' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {list.length > 0 ? (
          tab === 'watching' ? <OtherCalls takes={list} /> : <MyCalls takes={list} />
        ) : tab === 'calls' ? (
          <EmptyState title="No calls yet" body="Your calls and your record show here." action={{ label: 'Make a call', onPress: () => { resetDraft(); router.push('/take/new'); } }} />
        ) : tab === 'doubted' ? (
          <EmptyState title="You haven’t doubted anything" body="Think a call is wrong? Doubt it, and you gain if it falls." action={{ label: 'Explore calls', onPress: () => router.push('/discover') }} />
        ) : tab === 'backed' ? (
          <EmptyState title="You haven’t backed anyone yet" body="Back a call you believe in and it shows here." action={{ label: 'Explore calls', onPress: () => router.push('/discover') }} />
        ) : (
          <EmptyState title="Nothing on your watchlist" body="Watch a call to follow it without putting money in." action={{ label: 'Explore calls', onPress: () => router.push('/discover') }} />
        )}
      </View>
    </Screen>
  );
}

function Cell({ label, value, line }: { label: string; value: string; line?: boolean }) {
  return (
    <View style={[s.cell, line && { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
      <Text style={type.meta}>{label}</Text>
      <Text style={s.cellValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.body, color: colors.muted },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
});

export default function ProfileScreen() {
  return (
    <NeedsAccount>
      <Profile />
    </NeedsAccount>
  );
}
