import { useCallback, useEffect, useMemo, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take, TakeEvent } from '@called-it/shared';
import { takeTitle } from '@/lib/themes';
import { Avatar, Button, EmptyState, SectionLabel, Screen, TabHeader, TextTabs, TopBar, Verdict } from '@/components/ui';
import { socialEvents, type SocialEvent } from '@/lib/social';
import { Icon } from '@/components/Icon';
import { DayGroups } from '@/components/DayGroups';
import { EventIcon, EventRow, EventSheet, hasDetail } from '@/components/EventRow';
import { useCallEvents } from '@/lib/events';
import { useStore } from '@/state/store';
import { timeAgo } from '@/lib/mockActivity';
import { askForNotifications, markAlertsSeen, notificationPermission, refreshAlerts, useAlerts } from '@/lib/alerts';
import { ApprovalCard, useApprovals, usePendingAsks } from '@/components/Approval';
import { gainPct, signedUsd, usd } from '@/lib/format';
import { DEPOSIT_LABEL, earningsMonth, type CashEntry } from '@/lib/ledger';
import { verdictOf, vsShort } from '@/lib/perf';
import { WeeklyRecap } from '@/components/WeeklyRecap';
import { colors, fonts, radius, space, type, oneLine, row as rowH } from '@/lib/theme';

type Filter = 'all' | 'money' | 'agent' | 'people' | 'inout' | 'trades';
const TAB_FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'money', label: 'Money' },
  { key: 'agent', label: 'Agent' },
  { key: 'people', label: 'People' },
];
/** Portfolio → History: just your money, split into what came in or went out and what was bought or sold. */
const HISTORY_FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'inout', label: 'Money in/out' },
  { key: 'trades', label: 'Trades' },
];
/** Rows shown at first, and added by each "Show earlier". */
const PAGE = 40;

type Item = { kind: 'agent'; e: TakeEvent; at: string } | { kind: 'people'; e: SocialEvent; at: string } | { kind: 'settled'; take: Take; at: string } | { kind: 'cash'; e: CashEntry; at: string };

/** The agent's own doings, for the Agent filter: moves, requests, guardrails and news reads, not your own deposits. */
const isAgent = (e: TakeEvent) => /^(rebalance|guard|autopilot)\./.test(e.type) || e.type === 'take.challenged';

/** The Activity tab, or (`history`) Portfolio's money history: its own screen, grouped by month. */
export function Activity({ history = false }: { history?: boolean }) {
  const FILTERS = history ? HISTORY_FILTERS : TAB_FILTERS;
  const { takes, ledger, resetDraft, user, trending, resolved, following, watching } = useStore();
  const [shown, setShown] = useState(PAGE);
  const params = useLocalSearchParams<{ filter?: string; call?: string }>();
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.key === params.filter) ? (params.filter as Filter) : 'all');
  // Opened again with a filter (e.g. Portfolio → Full history): follow it.
  useEffect(() => {
    if (FILTERS.some((f) => f.key === params.filter)) setFilter(params.filter as Filter);
  }, [params.filter]);
  const social = useMemo(() => socialEvents({ me: user?.handle, takes, trending, resolved, following, watching }), [user?.handle, takes, trending, resolved, following, watching]);
  const alerts = useAlerts();
  // Signed in: the real agent's events from the API, plus when each call was made and funded.
  // Demo/offline: a sample timeline built from your calls.
  const allEvents = useCallEvents();
  // Opened from a call's History: just that call, with a chip to clear it.
  const [callId, setCallId] = useState<string | undefined>(params.call);
  const callTake = callId ? takes.find((t) => t.id === callId) : undefined;
  const events = callTake ? allEvents.filter((e) => e.takeId === callTake.id) : allEvents;
  const [open, setOpen] = useState<TakeEvent | null>(null);
  const { answers, waiting } = useApprovals();
  const [perm, setPerm] = useState(notificationPermission);

  useFocusEffect(
    useCallback(() => {
      if (history) return;
      void refreshAlerts();
      markAlertsSeen();
    }, [history]),
  );

  const asks = usePendingAsks();
  const agentItems: Item[] = events.filter((e) => e.type !== 'rebalance.approval_requested' || !waiting(e.proposalId)).map((e) => ({ kind: 'agent', e, at: e.at }));
  const peopleItems: Item[] = callTake ? [] : social.map((e) => ({ kind: 'people', e, at: e.at }));
  // A call of yours settling is the biggest moment; it gets its own row on the day it settled.
  const settledItems: Item[] = takes.filter((t) => t.status !== 'live' && (!callTake || t.id === callTake.id)).map((t) => ({ kind: 'settled', take: t, at: t.resolvesAt }));
  // Money in and out: deposits, withdrawals and sales.
  // Balance corrections aren't money in or out, so they don't show (lib/ledger).
  const cashItems: Item[] = callTake ? [] : ledger.filter((e) => e.kind !== 'adjustment').map((e) => ({ kind: 'cash', e, at: e.at }));
  const isMoney = (i: Item) => i.kind === 'cash' || i.kind === 'settled' || (i.kind === 'agent' && i.e.type === 'take.invested');
  // Money in/out moves cash in or out of the account; trades buy, sell or rebalance inside it.
  const isInOut = (i: Item) => i.kind === 'cash' && i.e.kind !== 'sale';
  const isTrade = (i: Item) => (i.kind === 'cash' && i.e.kind === 'sale') || i.kind === 'settled' || (i.kind === 'agent' && (i.e.type === 'take.invested' || i.e.type === 'rebalance.executed'));
  const timeline = (history
    ? [...agentItems, ...settledItems, ...cashItems].filter((i) => (filter === 'inout' ? isInOut(i) : filter === 'trades' ? isTrade(i) : isInOut(i) || isTrade(i)))
    : filter === 'agent'
    ? agentItems.filter((i) => i.kind === 'agent' && isAgent(i.e))
    : filter === 'people'
      ? peopleItems
      : filter === 'money'
        ? [...agentItems, ...settledItems, ...cashItems].filter(isMoney)
        : [...agentItems, ...peopleItems, ...settledItems, ...cashItems]
  ).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Screen tabBar={!history}>
      {history ? <TopBar title="History" /> : <TabHeader title="Activity" />}

      {takes.length === 0 && social.length === 0 ? (
        <EmptyState icon="bell" title="Nothing yet" body="When the agent acts, people back your calls or news moves them, it shows up here." action={{ label: 'Make a call', onPress: () => { resetDraft(); router.push('/take/new'); } }} />
      ) : (
        <>
          {callTake ? (
            <Pressable onPress={() => { setCallId(undefined); router.setParams({ call: undefined }); }} accessibilityRole="button" accessibilityLabel={`Showing ${takeTitle(callTake)} only. Show everything`} style={({ pressed }) => [s.chip, pressed && { opacity: 0.6 }]}>
              <Text style={[s.chipText, oneLine]} numberOfLines={1}>{takeTitle(callTake)}</Text>
              <Icon name="x" size={14} color={colors.accent} />
            </Pressable>
          ) : (
            <TextTabs size={15} options={FILTERS} value={filter} onChange={(f) => { setFilter(f); setShown(PAGE); }} />
          )}

          {!history && (filter === 'all' || filter === 'agent') && asks.length > 0 && (
            <View style={{ gap: space.md }}>
              <SectionLabel>Needs you</SectionLabel>
              {asks.map((e) => {
                const take = takes.find((t) => t.id === e.takeId);
                return take ? <ApprovalCard key={e.id} e={e} take={take} /> : null;
              })}
            </View>
          )}

          {!history && alerts.real && perm === 'default' && (
            <Pressable
              onPress={async () => setPerm(await askForNotifications())}
              accessibilityRole="button"
              style={({ pressed }) => [s.alertsRow, pressed && { opacity: 0.7 }]}
            >
              <Icon name="bell" size={18} color={colors.accent} />
              <Text style={[type.body, { flex: 1, fontSize: 15 }]}>Get alerts in this browser</Text>
              <Text style={[type.small, { color: colors.accent }]}>Turn on</Text>
            </Pressable>
          )}

          <DayGroups
            byMonth={history}
            items={timeline.slice(0, shown)}
            at={(item) => item.at}
            empty={<Text style={[type.small, { padding: space.lg }]}>{filter === 'people' ? 'Follow people to see their new calls and updates here.' : filter === 'money' || history ? 'Deposits, what you put in and what comes back show here.' : 'Nothing from the agent yet.'}</Text>}
            render={(item, first) => {
              if (item.kind === 'cash') {
                const e = item.e;
                const amount = usd(e.amount, { cents: true });
                const [line, sub] =
                  e.kind === 'sale'
                    ? [`Sold ${amount} of ${takeTitle(e.take)}`, `Back to cash · ${signedUsd(e.amount - e.take.investedUsd)}`]
                    : e.kind === 'withdrawal'
                      ? ['Withdrew', `${amount} to ${e.to}`]
                      : e.kind === 'earnings'
                        ? ['Backer earnings', `${amount} for ${earningsMonth(e.at)} · to cash`]
                        : e.kind === 'adjustment'
                          ? ['Balance correction', `${amount} · to match your account`]
                          : e.method === 'account'
                          ? ['Account balance', `${amount} · as saved on your account`]
                          : [e.method === 'bonus' ? 'Invite bonus' : 'Added money', `${amount} · ${e.from ? `from ${e.from}` : DEPOSIT_LABEL[e.method]}`];
                return (
                  <Pressable key={e.id} onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel={`${line}, ${sub}, ${timeAgo(item.at)}`} style={({ pressed }) => [s.row, !first && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { backgroundColor: colors.fill }]}>
                    <EventIcon icon={e.kind === 'withdrawal' ? 'withdraw' : e.kind === 'earnings' ? 'users' : e.kind === 'sale' ? 'dollar' : 'deposit'} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={[type.body, oneLine, { fontSize: 14, lineHeight: 20 }]} numberOfLines={1}>{line}</Text>
                      <Text style={[type.small, oneLine, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{sub}</Text>
                    </View>
                    <Text style={[type.small, s.meta, oneLine]}>{timeAgo(item.at)}</Text>
                  </Pressable>
                );
              }
              if (item.kind === 'people') {
                const e = item.e;
                const take = e.takeId ? [...takes, ...trending, ...resolved].find((t) => t.id === e.takeId) : undefined;
                const go = () => (take ? router.push(`/take/${take.id}`) : router.push(`/maker/${e.who}`));
                return (
                  <Pressable key={e.id} onPress={go} accessibilityRole="button" accessibilityLabel={`@${e.who} ${e.text}${take ? `, ${takeTitle(take)}` : ''}, ${timeAgo(e.at)}`} style={({ pressed }) => [s.row, !first && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}>
                    <Avatar name={e.who} size={30} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]} numberOfLines={3}><Text style={{ fontFamily: fonts.bodySemi }}>@{e.who}</Text> {e.text}</Text>
                      {take && e.kind !== 'update' && <Text style={[type.small, oneLine]} numberOfLines={1}>{takeTitle(take)}</Text>}
                    </View>
                    <Text style={[type.small, s.meta, oneLine]}>{timeAgo(e.at)}</Text>
                  </Pressable>
                );
              }
              if (item.kind === 'settled') {
                const t = item.take;
                const called = Boolean(verdictOf(t));
                const g = gainPct(t.investedUsd, t.valueUsd);
                // Sold before the end: what it paid back, and the gain on it.
                const v = t.sold ? `${usd(t.valueUsd, { cents: true })} back to cash · ${signedUsd(t.valueUsd - t.investedUsd)} (${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%)` : vsShort(t);
                return (
                  <Pressable key={`settled-${t.id}`} onPress={() => router.push(`/take/${t.id}`)} accessibilityRole="button" accessibilityLabel={`${t.sold ? 'Sold' : called ? 'You called it' : 'Missed'}: ${takeTitle(t)}. ${g >= 0 ? 'Up' : 'Down'} ${Math.abs(g).toFixed(1)}%${v ? `, ${v}` : ''}`} style={({ pressed }) => [s.row, !first && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { backgroundColor: colors.fill }]}>
                    {t.sold ? <EventIcon icon="dollar" /> : <EventIcon icon={called ? 'check-circle' : 'x-circle'} tone={called ? 'gain' : 'loss'} />}
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={[type.body, oneLine, { fontSize: 14, lineHeight: 20 }]} numberOfLines={1}><Verdict called={called} sold={t.sold} style={{ fontSize: 14, lineHeight: 20 }} />{!callTake ? <Text>: {takeTitle(t)}</Text> : null}</Text>
                      <Text style={[type.small, oneLine, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{t.sold ? v : `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%${v ? ` · ${v}` : ''}`}</Text>
                    </View>
                    <Text style={[type.small, s.meta, oneLine]}>{timeAgo(t.resolvesAt)}</Text>
                  </Pressable>
                );
              }
              const e = item.e;
              const take = takes.find((t) => t.id === e.takeId);
              const answered = e.type === 'rebalance.approval_requested' ? answers[e.proposalId] : undefined;
              const text = answered === 'approved' ? 'You approved the change' : answered === 'declined' ? 'You declined the change' : undefined;
              return (
                <EventRow key={e.id} e={e} take={take} first={first} text={text} showCall={!callTake} onPress={() => (hasDetail(e) ? setOpen(e) : take && router.push(`/take/${take.id}`))} />
              );
            }}
          />
          {timeline.length > shown && <Button label="Show earlier" variant="secondary" onPress={() => setShown((n) => n + PAGE)} style={{ height: 44 }} />}
          {!history && filter === 'all' && !callTake && <WeeklyRecap takes={takes} />}
          <EventSheet e={open} take={open ? takes.find((t) => t.id === open.takeId) : undefined} onClose={() => setOpen(null)} />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  alertsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  settledDot: { width: 24, alignItems: 'center', paddingTop: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.lg, ...rowH.twoLine },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '100%', height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.accentSoft },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent, flexShrink: 1 },
  meta: { fontSize: 12, lineHeight: 20, fontVariant: ['tabular-nums'] },
});

export default function ActivityScreen() {
  return (
    <NeedsAccount>
      <Activity />
    </NeedsAccount>
  );
}
