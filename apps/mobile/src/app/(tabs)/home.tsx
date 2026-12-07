import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Avatar, Group, MiniButton, Ring, Row, Screen, TextTabs } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { BrandMark } from '@/components/Brand';
import { LineChart } from '@/components/LineChart';
import { LogoStack } from '@/components/AssetLogo';
import { MoverList } from '@/components/SidePanel';
import { Icon } from '@/components/Icon';
import { useReferrals } from '@/lib/referrals';
import { useUsdcBalance } from '@/lib/useUsdcBalance';
import { useCountUp } from '@/lib/useCountUp';
import { useAlerts } from '@/lib/alerts';
import { mockActivity } from '@/lib/mockActivity';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { seedText, useMarkets } from '@/lib/markets';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { callProgress } from '@/lib/topics';
import { takeTitle } from '@/lib/themes';
import { IDEAS } from '@/lib/ideas';
import { gainPct, usd } from '@/lib/format';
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

const signed = (g: number) => `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`;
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

function SectionHead({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  return (
    <View style={s.head}>
      <Text style={type.section} accessibilityRole="header">{title}</Text>
      {link && onLink ? (
        <Pressable onPress={onLink} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} accessibilityRole="link">
          <Text style={s.link}>{link}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function Home() {
  const { user, cash, takes, trending, notice, clearNotice, refreshValues, totalValue, resetDraft, updateDraft } = useStore();
  const markets = useMarkets();
  const alerts = useAlerts();
  const believe = useBelieve();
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
    return trending.filter((t) => !mine.has(t.id) && t.authorHandle !== user?.handle).sort((a, b) => b.copies - a.copies).slice(0, takes.length ? 3 : 2);
  }, [trending, takes, user?.handle]);

  const open = (t: Take) => router.push(`/take/${t.id}`);
  const startCall = (text?: string) => {
    resetDraft();
    if (text) updateDraft({ text });
    router.push('/take/new');
  };
  const doubt = (t: Take) => startCall(`I doubt it: ${t.text}`);
  const first = user?.name?.split(' ')[0] ?? '';
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <View style={{ flex: 1 }}>
      <Screen tabBar gap={space.xxl + 4}>
        {/* Who and when. */}
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={type.small}>{today}</Text>
            <Text style={[type.h1, oneLine]} numberOfLines={1} accessibilityRole="header">{takes.length ? `${greeting()}${first ? `, ${first}` : ''}` : `Hi${first ? ` ${first}` : ''}`}</Text>
          </View>
          <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={8}>
            <Avatar name={user?.name ?? '?'} size={36} />
          </Pressable>
        </View>

        {/* Your money. */}
        <View>
          <Text style={type.small}>{invested > 0 ? 'Balance' : 'Ready to invest'}</Text>
          <Money value={counted} />
          {invested > 0 ? (
            <Text style={s.change}>
              <Text style={{ color: change >= 0 ? colors.gain : colors.loss }}>{`${change >= 0 ? '+' : '−'}${usd(Math.abs(change), { cents: true })} (${Math.abs(g).toFixed(1)}%)`}</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> since you started</Text>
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
              <LineChart data={chart} height={84} fill color={colors.accent} />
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

        {/* What you believe, and how it's going. */}
        {takes.length > 0 ? (
          <View>
            <SectionHead title="Your calls" />
            <Group>
              {[...live, ...settled].map((t, i) => {
                const tg = gainPct(t.investedUsd, t.valueUsd);
                const p = callProgress(t);
                const done = t.status !== 'live';
                const tone = done ? (t.status === 'called' ? colors.gain : colors.loss) : tg >= 0 ? colors.accent : colors.loss;
                return (
                  <Row key={t.id} first={i === 0} onPress={() => open(t)} accessibilityLabel={`${takeTitle(t)}, ${usd(t.valueUsd, { cents: true })}, ${signed(tg)}`}>
                    <Ring p={done ? 1 : p.day / p.total} color={tone} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
                      <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{done ? 'Settled' : p.label} · {usd(t.valueUsd, { cents: true })}</Text>
                    </View>
                    {done ? (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[s.rowValue, { color: tone }]}>{t.status === 'called' ? 'Called it' : 'Missed'}</Text>
                        <Text style={[type.meta, s.num]}>{signed(tg)}</Text>
                      </View>
                    ) : (
                      <Text style={[s.rowValue, { color: tg >= 0 ? colors.gain : colors.loss }]}>{signed(tg)}</Text>
                    )}
                  </Row>
                );
              })}
            </Group>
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
          </Group>
        )}

        {/* What others believe. */}
        {others.length > 0 && (
          <View>
            <SectionHead title="Calls worth a look" link="Explore" onLink={() => router.push('/discover')} />
            <Group>
              {others.map((t, i) => {
                const tg = gainPct(t.investedUsd, t.valueUsd);
                return (
                  <View key={t.id} style={[s.other, i > 0 && s.divider]}>
                    <Pressable onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={`@${t.authorHandle}: ${takeTitle(t)}, ${signed(tg)}`} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <Avatar name={t.authorHandle} size={34} />
                      <View style={{ flex: 1 }}>
                        <Text style={[type.label, { color: colors.ink, fontFamily: fonts.bodySemi }]}>@{t.authorHandle}</Text>
                        <Text style={type.meta}>{recordLabel(makerRecord(t.authorHandle))}</Text>
                      </View>
                      <Text style={[s.rowValue, { color: tg >= 0 ? colors.gain : colors.loss }]}>{signed(tg)}</Text>
                    </View>
                    <Text style={[type.section, { marginTop: space.md }]} numberOfLines={2}>{takeTitle(t)}</Text>
                    <Text style={[type.small, { marginTop: 4 }]} numberOfLines={2}>{t.portfolio.thesis}</Text>
                    </Pressable>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }}>
                      <LogoStack ids={t.portfolio.holdings.filter((h) => h.assetId !== 'usd').map((h) => h.assetId)} size={20} max={3} ring={colors.card} />
                      <Text style={[type.meta, { flex: 1, marginLeft: space.sm }]}>{t.copies.toLocaleString()} backing</Text>
                      <View style={{ flexDirection: 'row', gap: space.sm }}>
                        <MiniButton tone="soft" label="Back" onPress={() => believe(t)} />
                        <MiniButton label="Doubt" onPress={() => doubt(t)} />
                      </View>
                    </View>
                  </View>
                );
              })}
            </Group>
          </View>
        )}

        {/* What's moving: each one a possible call. */}
        <View>
          <SectionHead title="Moving today" link="All markets" onLink={() => router.push('/markets')} />
          <Group style={{ paddingHorizontal: space.lg }}>
            <MoverList assets={markets} onPick={(a) => startCall(seedText(a))} max={takes.length ? 3 : 4} />
          </Group>
        </View>
      </Screen>
      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: -space.md },
  cents: { fontSize: 28, color: colors.faint, letterSpacing: -0.4 },
  change: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, marginTop: 2, fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.md },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  addCell: { width: 52, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.line },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  field: { marginTop: space.md, height: 48, borderRadius: 12, backgroundColor: colors.fill, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 7 },
  fieldText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.faint },
  go: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  idea: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.fill, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  other: { padding: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
});
