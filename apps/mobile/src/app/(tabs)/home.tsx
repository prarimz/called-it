import { useEffect, useMemo, useState } from 'react';
import { FirstRunTour } from '@/components/FirstRunTour';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Group, MiniButton, Row, Screen, TextTabs, OfflineBanner } from '@/components/ui';
import { MyCalls, OtherCalls, SectionHead, signed, WatchedMarkets } from '@/components/CallList';
import { usePortfolio } from '@/lib/usePortfolio';
import { RANGES, rangeOf, rangeReturn, type RangeKey } from '@/lib/ledger';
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
import { timeAgo } from '@/lib/mockActivity';
import { usePendingAsks } from '@/components/Approval';
import { useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { IDEAS } from '@/lib/ideas';
import { gainPct, signedUsd, usd } from '@/lib/format';
import { verdictOf } from '@/lib/perf';
import { featuredNews, STATUS_LABEL, useAllReads } from '@/lib/newsReads';
import { colors, fonts, radius, oneLine, space, type, gainTone } from '@/lib/theme';

/** A settled call's result shows on Home for two weeks, until you've seen it. */
const PAYOFF_DAYS = 14;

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
  const { user, takes, takesLoaded, trending, notice, clearNotice, refreshValues, resetDraft, updateDraft } = useStore();
  const money = usePortfolio();
  const markets = useMarkets();
  const alerts = useAlerts();
  useReferrals();
  const [toast, setToast] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>('All');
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

  const { live } = money;
  const settled = takes.filter((t) => t.status !== 'live');
  const invested = takes.length > 0;

  // The balance over the chosen range, and what it made (money you added left out).
  const ret = rangeReturn(money.series, rangeOf(range).days);
  // The line is what the money made (balance less deposits), so a deposit is never a jump.
  const chart = ret.points.map((p) => p.balance - p.deposits);
  const moved = invested && money.series.length > 2 && Math.max(...chart) - Math.min(...chart) > 0.005;
  const counted = useCountUp(money.balance);
  const [scrub, setScrub] = useState<number | null>(null);
  const todayUsd = money.today;
  const reads = useAllReads();
  const myReads = reads.filter((r) => takes.some((t) => t.id === r.take.id));

  // The payoff: one of your calls settled since you last looked.
  const { seenSettled, markSettledSeen } = useStore();
  const payoff = settled.find((t) => !t.sold && !seenSettled[t.id] && Date.now() - Date.parse(t.resolvesAt) < PAYOFF_DAYS * 86_400_000);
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
    // Demo: it runs every half hour on the clock, like the real one, and never before your newest call existed.
    if (!DEMO_CONTENT || !agentCalls.length) return null;
    const run = Math.floor(Date.now() / 1_800_000) * 1_800_000;
    return agentCalls.every((t) => Date.parse(t.createdAt) <= run) ? new Date(run).toISOString() : null;
  }, [alerts.real, alerts.status, agentCalls]);
  const counts = (['on_track', 'watching', 'at_risk'] as const)
    .map((k) => ({ k, n: myReads.filter((r) => agentCalls.some((t) => t.id === r.take.id) && r.read.status === k).length }))
    .filter((c) => c.n > 0);

  // The agent's newest request that's still waiting for you.
  const ask = usePendingAsks().find((e) => e.proposalId !== later) ?? null;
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
                  {takeTitle(payoff)} ended <Text style={{ color: gainTone(pg), fontFamily: fonts.bodySemi }}>{`${pg >= 0 ? '+' : '−'}${Math.abs(pg).toFixed(1)}%`}</Text>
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

        {/* Who, beside the Foresia mark: a quiet brand touch, not a wordmark bar. */}
        <View style={{ marginBottom: -space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View accessible accessibilityLabel="Foresia" accessibilityRole="image"><BrandMark size={22} color={colors.brand} /></View>
          <Text style={[type.h1, oneLine, { flex: 1, minWidth: 0 }]} numberOfLines={1} accessibilityRole="header">{takes.length ? `${greeting()}${first ? `, ${first}` : ''}` : `Hi${first ? ` ${first}` : ''}`}</Text>
          </View>
          <OfflineBanner style={{ marginTop: space.md }} />
        </View>

        {/* Your money. Tap through to Portfolio; add money right here. */}
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
            <Pressable onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel={`Balance ${usd(money.balance, { cents: true })}. Open portfolio`} style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.7 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <Text style={type.small}>Balance</Text>
                <Icon name="chevron-right" size={13} color={colors.muted} />
              </View>
              <Money value={scrub !== null ? ret.points[scrub].balance : counted} />
            </Pressable>
            {/* A new, empty account has the bigger Add money card below instead. */}
            {(takes.length > 0 || money.cash >= 1) && (
              <View style={{ paddingTop: 18 }}>
                <MiniButton tone="soft" icon="plus" label="Add money" onPress={() => router.push('/add-money')} />
              </View>
            )}
          </View>
          <View style={{ marginTop: -space.md }}>
            {invested && scrub !== null ? (
              <Text style={[s.change, { color: colors.muted, fontFamily: fonts.bodyMedium }]} accessibilityLiveRegion="polite">
                {new Date(ret.points[scrub].t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              </Text>
            ) : invested ? (
              <Text style={s.change}>
                <Text style={{ color: gainTone(ret.usd) }}>{`${signedUsd(ret.usd)} (${signed(ret.pct)})`}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> {rangeOf(range).label}</Text>
                {Math.abs(todayUsd) >= 0.005 && (
                  <>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> · </Text>
                    <Text style={{ color: gainTone(todayUsd) }}>{signedUsd(todayUsd)}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> Today</Text>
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
              <TextTabs options={RANGES.filter((r) => r.key !== '1Y' && r.key !== 'YTD').map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
            </View>
          )}

          {invested && (
            <Group style={{ flexDirection: 'row' }}>
              <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel={`Cash, ${usd(money.cash, { cents: true })}. Add money`} style={({ pressed }) => [s.cell, pressed && { backgroundColor: colors.fill }]}>
                <Text style={type.meta}>Cash</Text>
                <Text style={s.cellValue}>{usd(money.cash, { cents: true })}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel={`In ${live.length} ${live.length === 1 ? 'call' : 'calls'}, ${usd(money.inCalls, { cents: true })}. Open portfolio`} style={({ pressed }) => [s.cell, { borderLeftWidth: 1, borderLeftColor: colors.line }, pressed && { backgroundColor: colors.fill }]}>
                <Text style={type.meta}>{live.length === 0 ? 'In calls' : live.length === 1 ? 'In 1 call' : `In ${live.length} calls`}</Text>
                <Text style={s.cellValue}>{usd(money.inCalls, { cents: true })}</Text>
              </Pressable>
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
                  {lastRun ? `Agent checked your ${agentCalls.length === 1 ? 'call' : `${agentCalls.length} calls`} ${timeAgo(lastRun) === 'now' ? 'just now' : `${timeAgo(lastRun)} ago`}` : agentCalls.length === 1 ? 'Agent starts on your call' : `Agent is on for your ${agentCalls.length} calls`}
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
          <>
          {/* A new account starts at $0: money first, then the first call. */}
          {money.cash < 1 && (
            <Group style={{ padding: space.lg, gap: space.md }}>
              <View style={{ gap: space.xs }}>
                <Text style={type.h2}>Add money to make your first call</Text>
                <Text style={type.small}>From your bank, a debit card, Apple Pay or a USDC wallet. It lands in your cash right away.</Text>
              </View>
              <Button label="Add money" icon="plus" onPress={() => router.push('/add-money')} />
            </Group>
          )}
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
          </>
        )}

        {/* What you keep an eye on. */}
        {(watchedCalls.length > 0 || watchedAssets.length > 0) && (
          <View>
            <SectionHead title="Watchlist" link="See all" onLink={() => router.push('/watchlist')} />
            {watchedCalls.length > 0 ? <OtherCalls takes={watchedCalls.slice(0, 2)} /> : <WatchedMarkets ids={watchedAssets.slice(0, 2)} live={markets} />}
          </View>
        )}

        {/* One way out into other people's calls: who you follow, or the most backed. Left out while the agent is asking, to keep Home calm. */}
        {discover.length > 0 && !(ask && askTake) && (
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
      {/* A light tour for a brand-new, empty account only; never over calls you already have. */}
      {takesLoaded && takes.length === 0 && <FirstRunTour />}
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
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -12, marginRight: -12, marginBottom: -12 },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  field: { marginTop: space.md, height: 48, borderRadius: 12, backgroundColor: colors.fill, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 7 },
  fieldText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.faint },
  go: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  idea: { height: 32, paddingHorizontal: 12, borderRadius: radius.sm, backgroundColor: colors.fill, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  rowText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.ink },
  storyDot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 9 },
  how: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6 },
  howText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
});
