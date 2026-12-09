import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { NeedsAccount } from '@/components/NeedsAccount';
import { Avatar, Button, EmptyState, Group, Row, Screen, TabHeader, TextTabs, TopicTags } from '@/components/ui';
import { RecordMarks } from '@/components/RecordMarks';
import { MyCalls } from '@/components/CallList';
import { Icon } from '@/components/Icon';
import { Toast } from '@/components/Toast';
import { gainPct, usd } from '@/lib/format';
import { openedAt } from '@/lib/ledger';
import { myRecord } from '@/lib/perf';
import { profileLink } from '@/lib/referrals';
import { followersOf } from '@/lib/social';
import { topicOf } from '@/lib/topics';
import { usePortfolio } from '@/lib/usePortfolio';
import { useStore } from '@/state/store';
import { colors, fonts, gainTone, oneLine, space, type } from '@/lib/theme';

type Tab = 'live' | 'settled' | 'backed' | 'doubted';

const pts = (n: number | null) => (n === null ? '—' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)} pts`);
const pctOf = (n: number | null) => (n === null ? '—' : `${n >= 0.05 ? '+' : n <= -0.05 ? '−' : ''}${Math.abs(n).toFixed(1)}%`);

/**
 * Your public page, as others see it: who you are, your record and your calls (returns in %,
 * never dollars). Your money is one private row away (Portfolio), and Settings sits behind the gear.
 */
function Profile() {
  const { user, takes, ledger, following } = useStore();
  const money = usePortfolio();
  const [tab, setTab] = useState<Tab>('live');
  const [toast, setToast] = useState<string | null>(null);
  if (!user) return null;

  const own = takes.filter((t) => !t.copiedFromId);
  const lists: Record<Tab, typeof takes> = {
    live: own.filter((t) => t.status === 'live'),
    settled: own.filter((t) => t.status !== 'live').sort((a, b) => b.resolvesAt.localeCompare(a.resolvesAt)),
    backed: takes.filter((t) => t.copiedFromId && t.side !== 'short'),
    doubted: takes.filter((t) => t.side === 'short'),
  };
  const record = myRecord(takes);
  const total = record.called + record.missed;
  const avgReturn = lists.settled.length ? lists.settled.reduce((s, t) => s + gainPct(t.investedUsd, t.valueUsd), 0) / lists.settled.length : null;
  const topics = [...new Set(own.map((t) => topicOf(t)?.label).filter((x): x is string => Boolean(x)))].slice(0, 4);
  const followers = followersOf(user.handle, takes).length;
  const follows = Object.keys(following).length;
  const joined = new Date(openedAt(ledger, takes)).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const list = lists[tab];

  const share = async () => {
    const line = total ? `Called it ${record.called} of ${total}${record.avgVs !== null ? ` · ${pts(record.avgVs)} vs the S&P` : ''}` : 'Making calls on Foresia';
    const url = profileLink(user.handle);
    try {
      await Share.share({ message: `${user.name} (@${user.handle}) on Foresia. ${line}. ${url}`, url });
    } catch {
      // No share sheet (desktop browsers): copy the link instead.
      try {
        await (globalThis as { navigator?: Navigator }).navigator?.clipboard?.writeText(url);
        setToast('Profile link copied');
      } catch {
        setToast('Couldn’t share. Try again from your phone.');
      }
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar>
        <TabHeader
          title="Profile"
          right={
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={10} style={({ pressed }) => [s.gear, pressed && { opacity: 0.6 }]}>
              <Icon name="gear" size={22} color={colors.ink} />
            </Pressable>
          }
        />

        {/* Who you are. */}
        <View style={{ gap: space.md }}>
          <View style={s.who}>
            <Avatar name={user.handle} size={64} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[type.h2, oneLine]} numberOfLines={1}>{user.name}</Text>
              <Text style={[type.small, oneLine]} numberOfLines={1}>@{user.handle}</Text>
            </View>
          </View>
          {user.bio ? <Text style={type.body}>{user.bio}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, rowGap: 4 }}>
            <Pressable onPress={() => router.push('/people?tab=followers')} accessibilityRole="link" hitSlop={8}>
              <Text style={s.count}>{followers.toLocaleString()} <Text style={s.countLabel}>{followers === 1 ? 'follower' : 'followers'}</Text></Text>
            </Pressable>
            <Pressable onPress={() => router.push('/people?tab=following')} accessibilityRole="link" hitSlop={8}>
              <Text style={s.count}>{follows.toLocaleString()} <Text style={s.countLabel}>following</Text></Text>
            </Pressable>
            <Text style={s.countLabel}>Joined {joined}</Text>
          </View>
          <TopicTags topics={topics} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label="Edit profile" variant="secondary" onPress={() => router.push('/edit-profile')} style={s.action} />
            <Button label="Share profile" variant="secondary" icon="share" onPress={share} style={s.action} />
          </View>
        </View>

        {/* The record: own settled calls, by the Called it rule. */}
        <View style={{ gap: space.sm }}>
          <Group style={{ flexDirection: 'row' }}>
            <Cell label="Called it" value={total ? `${record.called} of ${total}` : '—'} />
            <Cell label="Avg return" value={pctOf(avgReturn)} tone={avgReturn === null ? undefined : gainTone(avgReturn)} line />
            <Cell label="Avg vs S&P" value={pts(record.avgVs)} tone={record.avgVs === null ? undefined : gainTone(record.avgVs)} line />
          </Group>
          {total > 0 ? <RecordMarks called={record.called} missed={record.missed} results={record.results} /> : <Text style={type.meta}>Your record starts when your first call settles.</Text>}
        </View>

        {/* Only you see this: your money. */}
        <Group>
          <Row first onPress={() => router.push('/portfolio')} accessibilityLabel={`Portfolio, ${usd(money.balance, { cents: true })}. Only you see this`}>
            <View style={s.lock}><Icon name="lock" size={16} color={colors.muted} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.rowText}>Portfolio</Text>
              <Text style={[type.meta, oneLine]} numberOfLines={1}>Only you see this</Text>
            </View>
            <Text style={s.rowValue}>{usd(money.balance, { cents: true })}</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Row>
        </Group>

        {/* Your calls, as others see them. */}
        <View style={{ gap: space.md }}>
          <TextTabs
            size={15}
            options={[
              { key: 'live' as Tab, label: 'Live' },
              { key: 'settled' as Tab, label: 'Settled' },
              { key: 'backed' as Tab, label: 'Backed' },
              { key: 'doubted' as Tab, label: 'Doubted' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {list.length > 0 ? (
            <MyCalls takes={list} publicView />
          ) : tab === 'live' ? (
            <EmptyState icon="flag" title="No live calls" body="Your calls show here, with how they’re doing." action={{ label: 'Make a call', onPress: () => router.push('/take/new') }} />
          ) : tab === 'settled' ? (
            <EmptyState title="Nothing settled yet" body="When a call ends, it shows here with its result." />
          ) : tab === 'doubted' ? (
            <EmptyState title="You haven’t doubted anything" body="Think a call is wrong? Doubt it, and you gain if it falls." action={{ label: 'Explore calls', onPress: () => router.push('/discover') }} />
          ) : (
            <EmptyState title="You haven’t backed anyone yet" body="Back a call you believe in and it shows here." action={{ label: 'Explore calls', onPress: () => router.push('/discover') }} />
          )}
        </View>
      </Screen>
      <Toast message={toast} />
    </View>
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
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  action: { flex: 1, height: 40 },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  lock: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  rowText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
});

export default function ProfileScreen() {
  return (
    <NeedsAccount>
      <Profile />
    </NeedsAccount>
  );
}
