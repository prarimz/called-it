import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Group, MiniButton, Row, Screen, TextTabs } from '@/components/ui';
import { CallPosts, MyCalls, OtherCalls, SectionHead, WatchedMarkets } from '@/components/CallList';
import { PeopleList } from '@/components/People';
import { followingFeed, suggestedPeople } from '@/lib/social';
import { Toast } from '@/components/Toast';
import { BrandMark } from '@/components/Brand';
import { LineChart } from '@/components/LineChart';
import { MoverList } from '@/components/SidePanel';
import { Icon } from '@/components/Icon';
import { useReferrals } from '@/lib/referrals';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { useAlerts } from '@/lib/alerts';
import { DEMO_CONTENT } from '@/lib/demo';
import { timeAgo } from '@/lib/mockActivity';
import { mockActivity } from '@/lib/mockActivity';
import { useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { IDEAS } from '@/lib/ideas';
import { gainPct, usd } from '@/lib/format';
import { settlesIn, todayChange, verdictOf, vsMarket } from '@/lib/perf';
import { featuredNews, STATUS_LABEL, useAllReads } from '@/lib/newsReads';
import { useChange24h } from '@/lib/markets';
import { Ring } from '@/components/ui';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

const RANGES = [
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 90 },
  { key: 'All', days: Infinity },
] as const;
type Range = (typeof RANGES)[number]['key'];

/** Balance over time: cash plus each call's value history, lined up by its last day. */
function balanceHistory(takes: Take[], cash: number): number[] {
  if (takes.length === 0) return [cash, cash];
  const n = Math.max(...takes.map((t) => t.history.length));
  return Array.from({ length: n }, (_, i) => cash + takes.reduce((s, t) => s + t.history[Math.max(0, t.history.length - (n - i))], 0));
}

const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');

/** "$4,812" and ".66", so the cents can sit smaller and quieter. */
function Money({ value }: { value: number }) {
  const [whole, cents] = usd(value, { cents: true }).split('.');
  return (
    <Text style={type.money} accessibilityLabel={usd(value, { cents: true })}>
      {whole}
      <Text style={s.cents}>.{cents ?? '00'}</Text>
    </Text>
  );
}

export default function Home() {
  const { user, cash, takes, trending, notice, clearNotice, refreshValues, totalValue, resetDraft, updateDraft } = useStore();
  const markets = useMarkets();
  const alerts = useAlerts();
  useReferrals();
  const [toast, setToast] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('1M');
  const [later, setLater] = useState<string | null>(null);
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });

  useEffect(() => {
    void refreshValues();
    const t = setInterval(() => void refreshValues(), 60_000);
    return () => clearInterval(t);
  }, [refreshValues]);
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

  const live = takes.filter((t) => t.status === 'live');
  const settled = takes.filter((t) => t.status !== 'live');
  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = live.reduce((s, t) => s + t.valueUsd, 0);
  const change = takes.reduce((s, t) => s + t.valueUsd, 0) - invested;
  const g = gainPct(invested, invested + change);

  const history = useMemo(() => balanceHistory(takes, cash), [takes, cash]);
  const days = RANGES.find((r) => r.key === range)!.days;
  const chart = days === Infinity ? history : history.slice(-Math.max(2, days));
  const moved = invested > 0 && Math.max(...history) - Math.min(...history) > 0.005;
  const counted = useCountUp(totalValue);
  const [scrub, setScrub] = useState<number | null>(null);
  const change24 = useChange24h();
  const todayUsd = live.reduce((sum, t) => sum + todayChange(t, change24), 0);
  const reads = useAllReads();
  const myReads = reads.filter((r) => takes.some((t) => t.id === r.take.id));

  // The payoff: one of your calls settled since you last looked.
  const { seenSettled, markSettledSeen } = useStore();
  const payoff = settled.find((t) => !seenSettled[t.id]);
  // A major story that touches your calls (only when there's no payoff to show).
  const story = useMemo(() => {
    if (payoff) return null;
    const ids = new Set(takes.map((t) => t.id));
    return featuredNews(reads).find((st) => st.takeIds.some((id) => ids.has(id))) ?? null;
  }, [reads, takes, payoff]);
  const storyMine = story ? story.takeIds.filter((id) => takes.some((t) => t.id === id)).length : 0;
  // The live call that settles soonest, if it's within two weeks.
  const soon = live.filter((t) => settlesIn(t) <= 14).sort((a, b) => a.resolvesAt.localeCompare(b.resolvesAt))[0];
  // The agent at a glance: calls it watches, when it last checked, how the reads look.
  const agentCalls = live.filter((t) => t.autopilot.enabled && t.side !== 'short');
  const lastRun = useMemo(() => {
    if (alerts.real) {
      const times = agentCalls.map((t) => alerts.status[t.id]?.lastRunAt).filter((x): x is string => Boolean(x)).sort();
      return times[times.length - 1] ?? null;
    }
    // Demo: it runs every half hour on the clock, like the real one.
    return DEMO_CONTENT ? new Date(Math.floor(Date.now() / 1_800_000) * 1_800_000).toISOString() : null;
  }, [alerts.real, alerts.status, agentCalls]);
  const counts = (['on_track', 'watching', 'at_risk'] as const)
    .map((k) => ({ k, n: myReads.filter((r) => agentCalls.some((t) => t.id === r.take.id) && r.read.status === k).length }))
    .filter((c) => c.n > 0);

  // The agent's newest request that's still waiting for you.
  const ask = useMemo(() => {
    const events = alerts.real ? alerts.events : mockActivity(takes);
    const e = events.find((x) => x.type === 'rebalance.approval_requested' && (!alerts.real || alerts.pending.has(x.proposalId)));
    return e && e.type === 'rebalance.approval_requested' && e.proposalId !== later ? e : null;
  }, [alerts, takes, later]);
  const askTake = ask ? takes.find((t) => t.id === ask.takeId) : undefined;

  // Other people's calls, most backed first.
  const others = useMemo(() => {
    const mine = new Set(takes.map((t) => t.id));
    return trending.filter((t) => !mine.has(t.id) && t.authorHandle !== user?.handle).sort((a, b) => b.copies - a.copies).slice(0, 2);
  }, [trending, takes, user?.handle]);

  const { following, watching, watchingAssets, resolved } = useStore();
  const feed = useMemo(() => followingFeed(trending, following), [trending, following]);
  const suggested = useMemo(() => suggestedPeople(following, user?.handle), [following, user?.handle]);
  const watchedCalls = useMemo(() => [...trending, ...resolved].filter((t) => watching[t.id]), [trending, resolved, watching]);
  const watchedAssets = Object.keys(watchingAssets);

  const startCall = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const first = user?.name?.split(' ')[0] ?? '';
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar gap={space.xxl}>
        {/* The payoff: a call of yours just settled. Dismissible; seen ones stay seen. */}
        {payoff && (() => {
          const called = Boolean(verdictOf(payoff));
          const pg = gainPct(payoff.investedUsd, payoff.valueUsd);
          const v = payoff.marketPct !== undefined ? pg - payoff.marketPct : null;
          return (
            <Group style={{ padding: space.lg, borderColor: colors.accentEdge }}>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: called ? colors.accentSoft : colors.fill }]} />
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.h2, { color: called ? colors.gain : colors.ink }]} accessibilityRole="header">{called ? 'You called it' : 'This one missed'}</Text>
                  <Text style={[type.small, { color: colors.ink }]} numberOfLines={1}>{takeTitle(payoff)}</Text>
                  <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>
                    Ended <Text style={{ color: pg >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{`${pg >= 0 ? '+' : '−'}${Math.abs(pg).toFixed(1)}%`}</Text>
                    {v !== null ? `, ${Math.abs(v).toFixed(1)} pts ${v >= 0 ? 'ahead of' : 'behind'} the S&P` : ''}
                  </Text>
                </View>
                <Pressable onPress={() => markSettledSeen(payoff.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss" style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <Icon name="x" size={18} color={colors.muted} />
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
                <MiniButton tone="primary" label="Share result" onPress={() => { markSettledSeen(payoff.id); router.push(`/take/share?id=${payoff.id}`); }} />
                <MiniButton label="See recap" onPress={() => { markSettledSeen(payoff.id); router.push(`/take/${payoff.id}`); }} />
              </View>
            </Group>
          );
        })()}

        {/* Who and when. */}
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={type.small}>{today}</Text>
            <Text style={[type.h1, oneLine]} numberOfLines={1} accessibilityRole="header">{takes.length ? `${greeting()}${first ? `, ${first}` : ''}` : `Hi${first ? ` ${first}` : ''}`}</Text>
          </View>
        </View>

        {/* Your money. */}
        <View>
          <Text style={type.small}>{invested > 0 ? 'Balance' : 'Ready to invest'}</Text>
          <Money value={scrub !== null ? chart[scrub] : counted} />
          {invested > 0 && scrub !== null ? (
            <Text style={[s.change, { color: colors.muted, fontFamily: fonts.bodyMedium }]} accessibilityLiveRegion="polite">
              {new Date(Date.now() - (chart.length - 1 - scrub) * 86_400_000).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </Text>
          ) : invested > 0 ? (
            <Text style={s.change}>
              <Text style={{ color: change >= 0 ? colors.gain : colors.loss }}>{`${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%)`}</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> since you started</Text>
              {Math.abs(todayUsd) >= 0.005 && (
                <>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> · </Text>
                  <Text style={{ color: todayUsd >= 0 ? colors.gain : colors.loss }}>{`${todayUsd >= 0 ? '+' : '−'}${usd(Math.abs(todayUsd), { cents: true })}`}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> today</Text>
                </>
              )}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', marginTop: space.md }}>
              <MiniButton label="Add money" onPress={() => router.push('/add-money')} />
            </View>
          )}
          {usdc ? <Text style={[type.meta, { marginTop: 6 }]}>{usd(usdc, { cents: true })} USDC in your account</Text> : null}
        </View>

        {moved && (
          <View style={{ gap: space.sm, marginTop: -space.sm }}>
            <View style={{ marginHorizontal: -space.xl }}>
              <LineChart data={chart} height={84} fill color={colors.accent} onScrub={setScrub} />
            </View>
            <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
          </View>
        )}

        {invested > 0 && (
          <Group style={{ flexDirection: 'row', marginTop: -space.sm }}>
            <View style={s.cell}>
              <Text style={type.meta}>Cash</Text>
              <Text style={s.cellValue}>{usd(cash, { cents: true })}</Text>
            </View>
            <View style={[s.cell, { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
              <Text style={type.meta}>{live.length === 1 ? 'In 1 call' : `In ${live.length} calls`}</Text>
              <Text style={s.cellValue}>{usd(worth, { cents: true })}</Text>
            </View>
            <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel="Add money" style={({ pressed }) => [s.addCell, pressed && { opacity: 0.6 }]}>
              <Icon name="plus" size={18} color={colors.accent} />
            </Pressable>
          </Group>
        )}

        {/* The agent at a glance; the ask card below replaces it when it needs you. */}
        {!ask && agentCalls.length > 0 && (
          <Group style={{ marginTop: -space.sm }}>
            <Row first onPress={() => router.push('/activity?filter=agent')} accessibilityLabel={`${lastRun ? `Agent checked your ${agentCalls.length === 1 ? 'call' : `${agentCalls.length} calls`} ${timeAgo(lastRun)} ago` : 'Agent is on'}${counts.length ? `. ${counts.map((c) => `${c.n} ${STATUS_LABEL[c.k].toLowerCase()}`).join(', ')}` : ''}`} style={{ minHeight: 56 }}>
              <View style={s.badge}><BrandMark size={14} color={colors.accent} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.agentText, oneLine]} numberOfLines={1}>
                  {lastRun ? `Agent checked your ${agentCalls.length === 1 ? 'call' : `${agentCalls.length} calls`} ${timeAgo(lastRun) === 'now' ? 'just now' : `${timeAgo(lastRun)} ago`}` : `Agent is on for ${agentCalls.length === 1 ? 'your call' : `your ${agentCalls.length} calls`}`}
                </Text>
                <Text style={[type.meta, oneLine]} numberOfLines={1}>{counts.length ? counts.map((c) => `${c.n} ${STATUS_LABEL[c.k].toLowerCase()}`).join(' · ') : lastRun ? 'Nothing needs you' : 'First check within 30 min'}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </Row>
          </Group>
        )}

        {/* What needs you. */}
        {ask && askTake && (
          <Group style={{ padding: space.lg, flexDirection: 'row', gap: space.md, alignItems: 'flex-start', borderColor: colors.accentEdge }}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.accentSoft }]} />
            <View style={s.badge}><BrandMark size={16} color={colors.accent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={type.h3}>The agent wants to move {ask.movePct.toFixed(0)}%</Text>
              <Text style={[type.small, { marginTop: 2 }]} numberOfLines={3}>In {takeTitle(askTake)}: {ask.why}</Text>
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
                <MiniButton tone="primary" label="Review" onPress={() => router.push('/activity')} />
                <MiniButton label="Later" onPress={() => setLater(ask.proposalId)} />
              </View>
            </View>
          </Group>
        )}

        {/* A major story touching your calls: one quiet row. */}
        {story && (
          <Group>
            <Row first onPress={() => router.push('/news')} accessibilityLabel={`${story.headline}. Affects ${storyMine} of your calls. Open news`} style={{ minHeight: 56 }}>
              <View style={[s.storyDot, { backgroundColor: story.good ? colors.gain : colors.loss }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.agentText, oneLine]} numberOfLines={1}>{story.headline}</Text>
                <Text style={[type.meta, oneLine]} numberOfLines={1}>Affects {storyMine} of your calls{story.sample ? ' · sample news' : ''}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </Row>
          </Group>
        )}

        {/* Suspense: the call that settles next, when it's close. */}
        {soon && (() => {
          const sg = gainPct(soon.investedUsd, soon.valueUsd);
          const v = vsMarket(soon);
          const d = settlesIn(soon);
          return (
            <View>
              <SectionHead title="Settles soon" />
              <Group>
                <Row first onPress={() => router.push(`/take/${soon.id}`)} accessibilityLabel={`${takeTitle(soon)} settles ${d === 0 ? 'today' : `in ${d} days`}, ${sg >= 0 ? 'up' : 'down'} ${Math.abs(sg).toFixed(1)}%${v ? `, ${v.ahead ? 'ahead of' : 'behind'} the S&P` : ''}`}>
                  <Ring p={1 - d / 14} color={colors.accent} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.agentText, oneLine, { fontFamily: fonts.bodyMedium }]} numberOfLines={1}>{takeTitle(soon)}</Text>
                    <Text style={[type.meta, oneLine]} numberOfLines={1}>{d === 0 ? 'Settles today' : d === 1 ? 'Settles tomorrow' : `Settles in ${d} days`}{v ? ` · ${v.ahead ? 'ahead of' : 'behind'} the S&P` : ''}</Text>
                  </View>
                  <Text style={[s.cellValue, { color: sg >= 0 ? colors.gain : colors.loss }]}>{`${sg >= 0 ? '+' : '−'}${Math.abs(sg).toFixed(1)}%`}</Text>
                </Row>
              </Group>
            </View>
          );
        })()}

        {/* What you believe, and how it's going. */}
        {takes.length > 0 ? (
          <View>
            <SectionHead title="Your calls" link={takes.length > 4 ? 'See all' : undefined} onLink={() => router.push('/profile')} />
            <MyCalls takes={[...live, ...settled].slice(0, 4)} />
          </View>
        ) : (
          <Group style={{ padding: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <BrandMark size={15} color={colors.accent} />
              <Text style={[type.label, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Your first call</Text>
            </View>
            <Text style={[type.h2, { marginTop: space.sm }]}>What do you think will happen this year?</Text>
            <Pressable onPress={() => startCall()} accessibilityRole="button" accessibilityLabel="Write your first call" style={({ pressed }) => [s.field, pressed && { borderColor: colors.accent }]}>
              <Text style={[s.fieldText, oneLine]} numberOfLines={1}>Gold beats the S&P this year…</Text>
              <View style={s.go}><Icon name="arrow-right" size={16} color={colors.onPrimary} /></View>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
              {IDEAS.slice(0, 3).map((idea) => (
                <Pressable key={idea.text} onPress={() => startCall(idea.text)} accessibilityRole="button" accessibilityLabel={`Start a call: ${idea.text}`} style={({ pressed }) => [s.idea, pressed && { opacity: 0.7 }]}>
                  <Text style={s.ideaText}>{idea.text}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => router.push('/how')} accessibilityRole="link" hitSlop={8} style={({ pressed }) => [{ alignSelf: 'flex-start', marginTop: space.md }, pressed && { opacity: 0.6 }]}>
              <Text style={s.link}>How Foresia works</Text>
            </Pressable>
          </Group>
        )}

        {/* What you keep an eye on. */}
        {(watchedCalls.length > 0 || watchedAssets.length > 0) && (
          <View>
            <SectionHead title="Watchlist" link="See all" onLink={() => router.push('/watchlist')} />
            <View style={{ gap: space.md }}>
              {watchedCalls.length > 0 && <OtherCalls takes={watchedCalls.slice(0, 3)} />}
              {watchedAssets.length > 0 && <WatchedMarkets ids={watchedAssets.slice(0, 3)} live={markets} />}
            </View>
          </View>
        )}

        {/* What the people you follow are calling; or who to follow, until you follow someone. */}
        {feed.length > 0 ? (
          <View>
            <SectionHead title="From people you follow" link="See all" onLink={() => router.push('/discover?tab=following')} />
            <CallPosts takes={feed.slice(0, 2)} />
          </View>
        ) : (
          <>
            {others.length > 0 && (
              <View>
                <SectionHead title={takes.length ? 'Calls worth a look' : 'Or back someone'} link="Explore" onLink={() => router.push('/discover')} />
                <CallPosts takes={others} />
              </View>
            )}
            {suggested.length > 0 && (
              <View>
                <SectionHead title="People to follow" link="Top callers" onLink={() => router.push('/discover?tab=callers')} />
                <PeopleList handles={suggested} />
              </View>
            )}
          </>
        )}

        {/* What's moving: each one a possible call. */}
        <View>
          <SectionHead title="Moving today" link="All markets" onLink={() => router.push('/markets')} />
          <Group style={{ paddingHorizontal: space.lg }}>
            <MoverList assets={markets} onPick={(a) => router.push(`/asset/${encodeURIComponent(a.id)}`)} max={takes.length ? 3 : 4} />
          </Group>
        </View>
      </Screen>
      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: -space.md },
  cents: { fontSize: 30, color: colors.faint, letterSpacing: -0.4 },
  change: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, marginTop: 2, fontVariant: ['tabular-nums'] },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  addCell: { width: 52, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.line },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  field: { marginTop: space.md, height: 48, borderRadius: 12, backgroundColor: colors.fill, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 7 },
  fieldText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.faint },
  go: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  idea: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.fill, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  agentText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.ink },
  storyDot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 9 },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
});
