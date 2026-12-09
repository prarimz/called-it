import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Group, MiniButton, Row, Screen, TextTabs } from '@/components/ui';
import { MyCalls, OtherCalls, SectionHead, signed, WatchedMarkets } from '@/components/CallList';
import { followingFeed } from '@/lib/social';
import { Toast } from '@/components/Toast';
import { BrandMark } from '@/components/Brand';
import { LineChart } from '@/components/LineChart';
import { Icon } from '@/components/Icon';
import { useReferrals } from '@/lib/referrals';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { useAlerts } from '@/lib/alerts';
import { DEMO_CONTENT } from '@/lib/demo';
import { mockActivity, timeAgo } from '@/lib/mockActivity';
import { useChange24h, useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { IDEAS } from '@/lib/ideas';
import { gainPct, usd } from '@/lib/format';
import { todayChange, verdictOf } from '@/lib/perf';
import { featuredNews, STATUS_LABEL, useAllReads } from '@/lib/newsReads';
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

/** The agent's reason, cut to its first sentence so a card never ends mid-thought. */
const firstSentence = (why = '') => { const m = why.match(/^.*?[.!?](?=\s|$)/); return m ? m[0] : why; };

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
  // What a settled call ended at is yours to use again, so it counts as cash; the two cells add up to the balance.
  const free = cash + settled.reduce((s, t) => s + t.valueUsd, 0);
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
  const watchedCalls = useMemo(() => [...trending, ...resolved].filter((t) => watching[t.id]), [trending, resolved, watching]);
  const watchedAssets = Object.keys(watchingAssets);

  const startCall = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const first = user?.name?.split(' ')[0] ?? '';

  // One thing at a time in the slot under your money: a request, then a story, then the agent's status.
  const slot = ask && askTake ? 'ask' : story ? 'story' : agentCalls.length > 0 ? 'agent' : null;
  // Live calls ending soonest first, then settled ones.
  const mineSorted = [...[...live].sort((a, b) => a.resolvesAt.localeCompare(b.resolvesAt)), ...settled];
  const discover = feed.length > 0 ? feed : others;

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar gap={space.xxl}>
        {/* The payoff: a call of yours just settled. Dismissible; seen ones stay seen. */}
        {payoff && (() => {
          const called = Boolean(verdictOf(payoff));
          const pg = gainPct(payoff.investedUsd, payoff.valueUsd);
          const v = payoff.marketPct !== undefined ? pg - payoff.marketPct : null;
          return (
            <Nudge
              title={called ? 'You called it' : 'This one missed'}
              onDismiss={() => markSettledSeen(payoff.id)}
              body={
                <>
                  {takeTitle(payoff)} ended <Text style={{ color: pg >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{`${pg >= 0 ? '+' : '−'}${Math.abs(pg).toFixed(1)}%`}</Text>
                  {v !== null ? `, ${Math.abs(v).toFixed(1)} pts ${v >= 0 ? 'ahead of' : 'behind'} the S&P.` : '.'}
                </>
              }
              actions={[
                { label: 'Share result', primary: true, onPress: () => { markSettledSeen(payoff.id); router.push(`/take/share?id=${payoff.id}`); } },
                { label: 'See recap', onPress: () => { markSettledSeen(payoff.id); router.push(`/take/${payoff.id}`); } },
              ]}
            />
          );
        })()}

        {/* Who. */}
        <View style={{ marginBottom: -space.md }}>
          <Text style={[type.h1, oneLine]} numberOfLines={1} accessibilityRole="header">{takes.length ? `${greeting()}${first ? `, ${first}` : ''}` : `Hi${first ? ` ${first}` : ''}`}</Text>
        </View>

        {/* Your money. */}
        <View style={{ gap: space.md }}>
          <View>
            <Text style={type.small}>{invested > 0 ? 'Balance' : 'Ready to invest'}</Text>
            <Money value={scrub !== null ? chart[scrub] : counted} />
            {invested > 0 && scrub !== null ? (
              <Text style={[s.change, { color: colors.muted, fontFamily: fonts.bodyMedium }]} accessibilityLiveRegion="polite">
                {new Date(Date.now() - (chart.length - 1 - scrub) * 86_400_000).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              </Text>
            ) : invested > 0 ? (
              <Text style={s.change}>
                <Text style={{ color: change >= 0 ? colors.gain : colors.loss }}>{`${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${signed(g)})`}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> since you started</Text>
                {Math.abs(todayUsd) >= 0.005 && (
                  <>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> · </Text>
                    <Text style={{ color: todayUsd >= 0 ? colors.gain : colors.loss }}>{`${todayUsd >= 0 ? '+' : '−'}${usd(Math.abs(todayUsd), { cents: true })}`}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> today</Text>
                  </>
                )}
              </Text>
            ) : null}
            {usdc ? <Text style={[type.meta, { marginTop: 6 }]}>{usd(usdc, { cents: true })} USDC in your account</Text> : null}
          </View>

          {moved && (
            <View style={{ gap: space.sm }}>
              <View style={{ marginLeft: -space.xl, marginRight: -space.xs }}>
                <LineChart data={chart} height={72} fill color={colors.accent} onScrub={setScrub} />
              </View>
              <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
            </View>
          )}

          {invested > 0 && (
            <Group style={{ flexDirection: 'row' }}>
              <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel={`Cash, ${usd(free, { cents: true })}. Add money`} style={({ pressed }) => [s.cell, pressed && { backgroundColor: colors.fill }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={type.meta}>Cash</Text>
                  <Text style={s.add}>Add</Text>
                </View>
                <Text style={s.cellValue}>{usd(free, { cents: true })}</Text>
              </Pressable>
              <View style={[s.cell, { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
                <Text style={type.meta}>{live.length === 1 ? 'In 1 call' : `In ${live.length} calls`}</Text>
                <Text style={s.cellValue}>{usd(worth, { cents: true })}</Text>
              </View>
            </Group>
          )}
        </View>

        {/* What needs you. */}
        {slot === 'ask' && ask && askTake && (
          <Nudge
            title={`The agent wants to move ${ask.movePct.toFixed(0)}%`}
            body={`In ${takeTitle(askTake)}: ${firstSentence(ask.why)}`}
            lines={3}
            actions={[
              { label: 'Review', primary: true, onPress: () => router.push('/activity?filter=agent') },
              { label: 'Later', onPress: () => setLater(ask.proposalId) },
            ]}
          />
        )}

        {/* A major story touching your calls: one quiet row. */}
        {slot === 'story' && story && (
          <Group>
            <Row first onPress={() => router.push('/news')} accessibilityLabel={`${story.headline}. Affects ${storyMine} of your calls. Open news`} style={{ minHeight: 56 }}>
              <View style={[s.storyDot, { backgroundColor: story.good ? colors.gain : colors.loss }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.rowText, oneLine]} numberOfLines={1}>{story.headline}</Text>
                <Text style={[type.meta, oneLine]} numberOfLines={1}>Affects {storyMine} of your calls{story.sample ? ' · sample news' : ''}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </Row>
          </Group>
        )}

        {/* The agent at a glance. */}
        {slot === 'agent' && (
          <Group>
            <Row first onPress={() => router.push('/activity?filter=agent')} accessibilityLabel={`${lastRun ? `Agent checked your ${agentCalls.length === 1 ? 'call' : `${agentCalls.length} calls`} ${timeAgo(lastRun)} ago` : 'Agent is on'}${counts.length ? `. ${counts.map((c) => `${c.n} ${STATUS_LABEL[c.k].toLowerCase()}`).join(', ')}` : ''}`} style={{ minHeight: 56 }}>
              <View style={s.badge}><BrandMark size={14} color={colors.accent} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.rowText, oneLine]} numberOfLines={1}>
                  {lastRun ? `Agent checked your ${agentCalls.length === 1 ? 'call' : `${agentCalls.length} calls`} ${timeAgo(lastRun) === 'now' ? 'just now' : `${timeAgo(lastRun)} ago`}` : `Agent is on for ${agentCalls.length === 1 ? 'your call' : `your ${agentCalls.length} calls`}`}
                </Text>
                <Text style={[type.meta, oneLine]} numberOfLines={1}>{counts.length ? counts.map((c) => `${c.n} ${STATUS_LABEL[c.k].toLowerCase()}`).join(' · ') : lastRun ? 'Nothing needs you' : 'First check within 30 min'}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </Row>
          </Group>
        )}

        {/* What you believe, and how it's going. */}
        {takes.length > 0 ? (
          <View>
            <SectionHead title="Your calls" link={takes.length > 4 ? 'See all' : undefined} onLink={() => router.push('/profile')} />
            <MyCalls takes={mineSorted.slice(0, 4)} />
          </View>
        ) : (
          <Group style={{ padding: space.lg }}>
            <Text style={type.h2}>What do you think will happen this year?</Text>
            <Pressable onPress={() => startCall()} accessibilityRole="button" accessibilityLabel="Write your first call" style={({ pressed }) => [s.field, pressed && { borderColor: colors.accent }]}>
              <Text style={[s.fieldText, oneLine]} numberOfLines={1}>Gold beats the S&P this year…</Text>
              <View style={s.go}><Icon name="arrow-right" size={16} color={colors.onPrimary} /></View>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
              {IDEAS.filter((i) => i.text.length <= 20).slice(0, 2).map((idea) => (
                <Pressable key={idea.text} onPress={() => startCall(idea.text)} accessibilityRole="button" accessibilityLabel={`Start a call: ${idea.text}`} style={({ pressed }) => [s.idea, pressed && { opacity: 0.7 }]}>
                  <Text style={s.ideaText}>{idea.text}</Text>
                </Pressable>
              ))}
            </View>
          </Group>
        )}

        {/* What you keep an eye on. */}
        {(watchedCalls.length > 0 || watchedAssets.length > 0) && (
          <View>
            <SectionHead title="Watchlist" link="See all" onLink={() => router.push('/watchlist')} />
            {watchedCalls.length > 0 ? <OtherCalls takes={watchedCalls.slice(0, 3)} /> : <WatchedMarkets ids={watchedAssets.slice(0, 3)} live={markets} />}
          </View>
        )}

        {/* One way out into other people's calls: who you follow, or the most backed. */}
        {discover.length > 0 && (
          <View>
            <SectionHead
              title={feed.length > 0 ? 'From people you follow' : takes.length ? 'Calls worth a look' : 'Or back someone'}
              link="Explore"
              onLink={() => router.push(feed.length > 0 ? '/discover?tab=following' : '/discover')}
            />
            <OtherCalls takes={discover.slice(0, 2)} />
          </View>
        )}

        {takes.length === 0 && (
          <Pressable onPress={() => router.push('/how')} accessibilityRole="link" hitSlop={8} style={({ pressed }) => [s.how, pressed && { opacity: 0.6 }]}>
            <Icon name="info" size={14} color={colors.muted} />
            <Text style={s.howText}>How Foresia works</Text>
          </Pressable>
        )}
      </Screen>
      <Toast message={toast} />
    </View>
  );
}

/** The one card on Home that asks for you: a result or a request, with up to two actions. */
function Nudge({ title, body, actions, onDismiss, lines = 3 }: { title: string; body: React.ReactNode; lines?: number; actions: { label: string; primary?: boolean; onPress: () => void }[]; onDismiss?: () => void }) {
  return (
    <Group style={{ padding: space.lg, borderColor: colors.accentEdge }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.accentSoft }]} />
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
        <View style={[s.badge, { backgroundColor: colors.card }]}><BrandMark size={16} color={colors.accent} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Text style={[type.h3, { flex: 1 }]} accessibilityRole="header">{title}</Text>
            {onDismiss && (
              <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" style={({ pressed }) => [s.close, pressed && { opacity: 0.5 }]}>
                <Icon name="x" size={16} color={colors.muted} />
              </Pressable>
            )}
          </View>
          <Text style={[type.small, { marginTop: 2, fontVariant: ['tabular-nums'] }]} numberOfLines={lines}>{body}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            {actions.map((a) => <MiniButton key={a.label} tone={a.primary ? 'primary' : 'quiet'} label={a.label} onPress={a.onPress} />)}
          </View>
        </View>
      </View>
    </Group>
  );
}

const s = StyleSheet.create({
  cents: { fontSize: 22, color: colors.faint, letterSpacing: -0.3 },
  change: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, marginTop: 2, fontVariant: ['tabular-nums'] },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  add: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.accent },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -12, marginRight: -12, marginBottom: -12 },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  field: { marginTop: space.md, height: 48, borderRadius: 12, backgroundColor: colors.fill, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 7 },
  fieldText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.faint },
  go: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  idea: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.fill, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  rowText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.ink },
  storyDot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 9 },
  how: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6 },
  howText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
});
