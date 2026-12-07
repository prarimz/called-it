import { useEffect, useMemo, useState } from 'react';
import { useDesktop } from '@/lib/layout';
import { glassStyle } from '@/components/Glass';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { EmptyState, Screen, TextTabs } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { useReferrals } from '@/lib/referrals';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { Icon } from '@/components/Icon';
import { Wordmark } from '@/components/Brand';
import { LineChart } from '@/components/LineChart';
import { MarketCard } from '@/components/Markets';
import { CallTicker, HotNow, MoverStrip, todayMove } from '@/components/ExploreFeed';
import { MoverList, TwoColumn } from '@/components/SidePanel';
import { LogoStack } from '@/components/AssetLogo';
import { Avatar } from '@/components/ui';
import { IDEAS } from '@/lib/ideas';
import { rankMakers } from '@/lib/rewards';
import { seedText, useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { callProgress } from '@/lib/topics';
import { takeTitle } from '@/lib/themes';
import { gainPct, usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine, row } from '@/lib/theme';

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
  return Array.from({ length: n }, (_, i) =>
    cash + takes.reduce((s, t) => s + t.history[Math.max(0, t.history.length - (n - i))], 0),
  );
}

export default function Home() {
  const desktop = useDesktop();
  const { user, cash, takes, trending, resolved, remote, watching, totalValue, following, toggleFollow, copyTake, resetDraft, updateDraft, notice, clearNotice, refreshValues } = useStore();
  const markets = useMarkets();
  // Credits practice money when friends join through your link (toast via notice).
  useReferrals();
  const [toast, setToast] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('All');
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });

  // Value your calls on live prices now and every minute while Home is open.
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

  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = takes.reduce((s, t) => s + t.valueUsd, 0);
  const change = worth - invested;
  const g = gainPct(invested, worth);

  const history = useMemo(() => balanceHistory(takes, cash), [takes, cash]);
  const days = RANGES.find((r) => r.key === range)!.days;
  const chart = days === Infinity ? history : history.slice(-Math.max(2, days));
  const up = chart[chart.length - 1] >= chart[0];
  const [scrub, setScrub] = useState<number | null>(null);
  const counted = useCountUp(totalValue);
  const headline = scrub !== null ? chart[scrub] : counted;

  const fromFollowing = trending.filter((t) => following[t.authorHandle]);
  // Until you follow anyone: the top three callers, so the section has something to do.
  const suggested = useMemo(() => rankMakers('earned', trending).slice(0, 3), [trending]);
  const hot = useMemo(() => [...trending].sort((a, b) => b.copies - a.copies).slice(0, 3), [trending]);
  const watched = useMemo(() => {
    const mine = new Set(takes.map((t) => t.id));
    const all = new Map([...Object.values(remote), ...resolved, ...trending].map((t) => [t.id, t]));
    return Object.keys(watching).filter((id) => !mine.has(id)).map((id) => all.get(id)).filter((t): t is Take => !!t);
  }, [watching, takes, trending, resolved, remote]);
  // HotNow renders nothing when the day is quiet; skip its header too.
  const anyHot = useMemo(() => trending.some((t) => Math.abs(todayMove(t)) >= 0.5 || (t.updates?.length ?? 0) > 0), [trending]);

  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = useBelieve();
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `I doubt it: ${t.text}` });
    router.push('/take/new');
  };

  const pickMover = (a: Parameters<typeof seedText>[0]) => { resetDraft(); updateDraft({ text: seedText(a) }); router.push('/take/new'); };
  const startCall = (text?: string) => { resetDraft(); if (text) updateDraft({ text }); router.push('/take/new'); };
  // Only draw the line once there's movement to show; a flat line says nothing.
  const moved = invested > 0 && Math.max(...history) - Math.min(...history) > 0.005;
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  // 1. What you have.
  const statement = (
    <View style={{ gap: space.md }}>
      <View>
        <Text style={s.kicker}>Your money</Text>
        <Text style={s.balance} accessibilityRole="header">{usd(headline, { cents: true })}</Text>
        <Text style={[s.change, { color: invested === 0 ? colors.muted : change >= 0 ? colors.gain : colors.loss }]}>
          {invested === 0 ? 'Nothing invested yet' : `${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%) since you started`}
        </Text>
      </View>
      {moved && (
        <View style={{ gap: space.sm }}>
          <LineChart data={chart} height={96} fill={false} color={up ? colors.gain : colors.loss} onScrub={setScrub} />
          <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
        </View>
      )}
      <View style={s.ledger}>
        <View style={s.ledgerCell}>
          <Text style={s.ledgerLabel}>Ready to invest</Text>
          <Text style={s.ledgerValue}>{usd(cash, { cents: true })}</Text>
        </View>
        {takes.length > 0 && (
          <View style={[s.ledgerCell, s.ledgerSplit]}>
            <Text style={s.ledgerLabel}>{takes.length === 1 ? 'In 1 call' : `In ${takes.length} calls`}</Text>
            <Text style={s.ledgerValue}>{usd(worth, { cents: true })}</Text>
          </View>
        )}
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" accessibilityLabel="Add money" hitSlop={10} style={({ pressed }) => [s.addMoney, pressed && { opacity: 0.6 }]}>
          <Text style={s.link}>Add money</Text>
        </Pressable>
      </View>
      {usdc ? (
        <Pressable onPress={() => router.push('/add-money?method=usdc')} accessibilityRole="button" accessibilityLabel={`${usd(usdc, { cents: true })} USDC in your account. Add more`} hitSlop={12} style={({ pressed }) => [s.real, pressed && { opacity: 0.7 }]}>
          <View style={s.realDot} />
          <Text style={[s.realText, oneLine]} numberOfLines={1}>{usd(usdc, { cents: true })} USDC in your account</Text>
        </Pressable>
      ) : null}
    </View>
  );

  // 2. What you believe, and how it's going.
  const yourCalls = takes.length === 0 ? null : (
    <View>
      <View style={s.headRow}>
        <Text style={type.section} accessibilityRole="header">Your calls</Text>
        <Text style={s.count}>{takes.length}</Text>
      </View>
      <View style={s.flat}>
        {takes.map((t, i) => {
          const tg = gainPct(t.investedUsd, t.valueUsd);
          const tUp = tg >= 0;
          const pct = `${tUp ? '+' : '−'}${Math.abs(tg).toFixed(1)}%`;
          const p = callProgress(t);
          return (
            <Pressable key={t.id} onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={`${takeTitle(t)}: ${t.text}. ${usd(t.valueUsd, { cents: true })}, ${pct}. ${p.label}`} style={({ pressed }) => [s.call, i > 0 && s.divider, pressed && { opacity: 0.7 }]}>
              <View style={s.callTop}>
                <Text style={[s.callTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
                <Text style={s.callValue}>{usd(t.valueUsd, { cents: true })}</Text>
              </View>
              {t.text.trim().toLowerCase() !== takeTitle(t).toLowerCase() && <Text style={s.callQuote} numberOfLines={2}>“{t.text.trim()}”</Text>}
              <View style={s.callFoot}>
                <View style={s.track}><View style={[s.trackFill, { width: `${Math.max(2, Math.round((p.day / p.total) * 100))}%` }]} /></View>
                <Text style={[s.callDay, oneLine]} numberOfLines={1}>{p.label}</Text>
                <Text style={[s.callPct, { color: tUp ? colors.gain : colors.loss }]}>{pct}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // 3. What you could call next.
  const nextCall = (
    <View style={{ gap: space.md }}>
      <Text style={s.prompt} accessibilityRole="header">{takes.length ? 'What do you think happens next?' : 'What do you think will happen?'}</Text>
      <Text style={[type.body, { color: colors.muted, marginTop: -space.xs }]}>
        {takes.length ? 'Write it down. Foresia builds a portfolio that wins if you’re right.' : 'Say it in a sentence. Foresia builds a portfolio of real assets that wins if you’re right.'}
      </Text>
      <Pressable onPress={() => startCall()} accessibilityRole="button" accessibilityLabel="Write a call" style={({ pressed }) => [s.field, pressed && { borderColor: colors.accent }]}>
        <Text style={[s.fieldText, oneLine]} numberOfLines={1}>Gold beats the S&P this year…</Text>
        <Icon name="arrow-right" size={18} color={colors.accent} />
      </Pressable>
      {takes.length === 0 && (
        <View>
          <Text style={[s.kicker, { marginBottom: space.xs }]}>Or start from one of these</Text>
          <View style={s.flat}>
            {IDEAS.map((idea, i) => (
              <Pressable key={idea.text} onPress={() => startCall(idea.text)} accessibilityRole="button" accessibilityLabel={`Start a call: ${idea.text}`} style={({ pressed }) => [s.idea, i > 0 && s.divider, pressed && { opacity: 0.6 }]}>
                <Text style={[s.ideaText, oneLine]} numberOfLines={1}>{idea.text}</Text>
                <Icon name="arrow-right" size={16} color={colors.faint} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  // 4. The world your calls live in: what's moving, each one a possible call.
  const moving = (
    <View>
      <View style={s.headRow}>
        <Text style={type.section} accessibilityRole="header">Moving today</Text>
        <Pressable onPress={() => router.push('/markets')} hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }} accessibilityRole="link" accessibilityLabel="All markets">
          <Text style={s.link}>All markets</Text>
        </Pressable>
      </View>
      <View style={s.flat}><MoverList assets={markets} onPick={pickMover} max={4} /></View>
    </View>
  );

  const watchingSection = watched.length > 0 ? (
    <View>
      <View style={s.headRow}><Text style={type.section} accessibilityRole="header">Watching</Text></View>
      <CallTicker takes={watched} onOpen={open} showRank={false} />
    </View>
  ) : null;

  // Only once you follow someone; finding people is Explore's job.
  const fromPeople = fromFollowing.length === 0 ? null : (
    <View>
      <View style={s.headRow}>
        <Text style={type.section} accessibilityRole="header">From people you follow</Text>
      </View>
      <View style={s.flat}>
        {fromFollowing.map((t, i) => <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />)}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar wide={desktop}>
        {!desktop && (
          <View style={s.nav}>
            <Wordmark size={18} />
            <Text style={[s.date, oneLine]} numberOfLines={1}>{today}</Text>
          </View>
        )}

        {desktop ? (
          <TwoColumn
            main={<>{statement}{yourCalls}{nextCall}{watchingSection}{fromPeople}</>}
            rail={
              <>
                {anyHot && (
                  <View>
                    <Text style={[type.section, s.railHead]} accessibilityRole="header">Hot now</Text>
                    <HotNow takes={trending} onOpen={open} />
                  </View>
                )}
                <View>
                  <Text style={[type.section, s.railHead]} accessibilityRole="header">Moving today</Text>
                  <MoverList assets={markets} onPick={pickMover} />
                </View>
              </>
            }
          />
        ) : (
          <>
            {statement}
            {yourCalls}
            {nextCall}
            {fromPeople}
            {watchingSection}
            {moving}
          </>
        )}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 32, marginBottom: -space.xs },
  date: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, flexShrink: 1, marginLeft: space.md },
  kicker: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.muted },
  real: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  realDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gain },
  realText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink, fontVariant: ['tabular-nums'] },
  balance: { ...type.money, marginTop: 2 },
  change: { fontFamily: fonts.bodyMedium, fontSize: 14, marginTop: 4, fontVariant: ['tabular-nums'] },
  ledger: { flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: space.md },
  ledgerCell: { gap: 2, paddingRight: space.lg },
  ledgerSplit: { paddingLeft: space.lg, borderLeftWidth: 1, borderLeftColor: colors.line },
  ledgerLabel: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  ledgerValue: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  addMoney: { marginLeft: 'auto', paddingBottom: 1 },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm },
  count: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  call: { paddingVertical: space.lg, gap: 6 },
  callTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  callTitle: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  callValue: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  callQuote: { ...type.quote, fontSize: 17, lineHeight: 24, color: colors.ink },
  callFoot: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 4 },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden' },
  trackFill: { height: 3, backgroundColor: colors.accent },
  callDay: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  callPct: { fontFamily: fonts.bodySemi, fontSize: 13, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
  prompt: { ...type.h1, fontSize: 26, lineHeight: 31 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 54, paddingHorizontal: space.lg, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.lineStrong },
  fieldText: { flex: 1, fontFamily: fonts.serif, fontSize: 17, color: colors.faint },
  idea: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.compact },
  ideaText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  railHead: { marginBottom: space.xs },
});
