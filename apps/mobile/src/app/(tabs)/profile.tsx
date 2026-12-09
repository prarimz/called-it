import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Avatar, EmptyState, Group, Screen, TabHeader, TextTabs } from '@/components/ui';
import { RecordMarks } from '@/components/RecordMarks';
import { verdictOf, vsMarket } from '@/lib/perf';
import { topicOf } from '@/lib/topics';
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
  const settledOwn = own.filter((t) => t.status !== 'live');
  const called = settledOwn.filter((t) => verdictOf(t)).length;
  const missed = settledOwn.length - called;
  // Average lead over the S&P on your settled calls: the same base as "Called it".
  const leads = settledOwn.map((t) => vsMarket(t)?.pts).filter((x): x is number => typeof x === 'number');
  const lead = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null;
  const topics = [...new Set(own.map((t) => topicOf(t)?.label).filter((x): x is string => Boolean(x)))].slice(0, 4);
  const earned = own.reduce((s, t) => s + takeEarnings(t), 0);
  const followers = followersOf(user.handle, takes).length;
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
            {topics.length > 0 && (
              <View style={s.topics} accessible accessibilityLabel={`Calls on ${topics.join(', ')}`}>
                {topics.map((t) => <Text key={t} style={s.topic}>{t}</Text>)}
              </View>
            )}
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

      <View style={{ gap: space.sm }}>
        <Group style={{ flexDirection: 'row' }}>
          <Cell label="Called it" value={called + missed ? `${called} of ${called + missed}` : '—'} />
          <Cell label="Avg vs S&P" value={lead === null ? '—' : `${lead >= 0 ? '+' : '−'}${Math.abs(lead).toFixed(1)} pts`} tone={lead === null ? undefined : lead >= 0 ? colors.gain : colors.loss} line />
          <Cell label="From backers" value={earned >= 1 ? usd(earned, { cents: false }) : '—'} line />
        </Group>
        {called + missed > 0 ? <RecordMarks called={called} missed={missed} /> : <Text style={type.meta}>Your record starts when your first call settles.</Text>}
      </View>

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
          tab === 'watching' ? (
            <OtherCalls takes={list} />
          ) : (
            <MyCalls takes={[...list.filter((t) => t.status === 'live'), ...list.filter((t) => t.status !== 'live')]} />
          )
        ) : tab === 'calls' ? (
          <EmptyState icon="flag" title="No calls yet" body="Your calls and your record show here." action={{ label: 'Make your first call', onPress: () => { resetDraft(); router.push('/take/new'); } }} />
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

function Cell({ label, value, line, tone }: { label: string; value: string; line?: boolean; tone?: string }) {
  return (
    <View style={[s.cell, line && { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
      <Text style={type.meta}>{label}</Text>
      <Text style={[s.cellValue, tone ? { color: tone } : null]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  num: { fontVariant: ['tabular-nums'] },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  topic: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 24, height: 24, paddingHorizontal: 9, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.fill, color: colors.ink },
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
