import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NeedsAccount } from '@/components/NeedsAccount';
import { useConnection } from '@/lib/connection';
import { Button, EmptyState, Group, pressedRow, Row, Screen, TextTabs, TopBar, OfflineBanner } from '@/components/ui';
import { ChartLegend, LineChart } from '@/components/LineChart';
import { RecordMarks } from '@/components/RecordMarks';
import { CallLogo } from '@/components/AssetLogo';
import { Icon } from '@/components/Icon';
import { shade } from '@/components/Themes';
import { signed } from '@/components/CallList';
import { useStore } from '@/state/store';
import { usePortfolio } from '@/lib/usePortfolio';
import { useBenchmark } from '@/lib/benchmark';
import { useLivePrices } from '@/lib/markets';
import { useThemeMode } from '@/lib/themeMode';
import { allocation, type AllocationView } from '@/lib/allocation';
import { backerEarnings, RANGES, rangeOf, rangeReturn, type BalancePoint, type RangeKey } from '@/lib/ledger';
import { myRecord } from '@/lib/perf';
import { allTakes } from '@/lib/newsReads';
import { takeTitle } from '@/lib/themes';
import { gainPct, signedUsd, usd } from '@/lib/format';
import { colors, fonts, gainTone, oneLine, space, type } from '@/lib/theme';

const VIEWS: { key: AllocationView; label: string }[] = [
  { key: 'call', label: 'By call' },
  { key: 'asset', label: 'By asset' },
  { key: 'class', label: 'By class' },
];

const day = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });

/** "+$12.40 (+1.2%)". */
const both = (u: number, p: number) => `${signedUsd(u)} (${signed(p)})`;

/** Your money in detail: performance over time against the S&P, what it's made of, and how your calls did. */
function Portfolio() {
  const store = useStore();
  const { online } = useConnection();
  const { takes } = store;
  const money = usePortfolio();
  const live = useLivePrices();
  const [, scheme] = useThemeMode();
  const [range, setRange] = useState<RangeKey>('3M');
  const [view, setView] = useState<AllocationView>('call');
  const [scrub, setScrub] = useState<number | null>(null);

  const ret = rangeReturn(money.series, rangeOf(range).days);
  // What the money had made by each day of the range, leaving out money added (so a deposit
  // is never a jump), as $ and as % of what was there plus what was added.
  const whole = ret.points.length === money.series.length;
  const first = ret.points[0];
  const made = (p: BalancePoint) => {
    const usdMade = p.balance - (whole ? 0 : first.balance) - (p.deposits - (whole ? 0 : first.deposits));
    const base = (whole ? 0 : first.balance) + p.deposits - (whole ? 0 : first.deposits);
    return { usd: usdMade, pct: base > 0 ? (usdMade / base) * 100 : 0 };
  };
  // Your return and the S&P's over the same days, on one % scale.
  const chart = ret.points.map((p) => made(p).pct);
  const spy = useBenchmark(ret.points.length - 1);
  const spyLine = spy && spy.length > 1 ? spy.map((v) => (v / spy[0] - 1) * 100) : null;
  const spyPct = spyLine ? spyLine[spyLine.length - 1] : null;
  const slices = useMemo(() => allocation(takes, money.cash, live, view, allTakes(store)), [takes, money.cash, live, view, store]);
  const record = myRecord(takes);

  // Best and worst of everything you've held, live or settled.
  const ranked = [...takes].sort((a, b) => gainPct(b.investedUsd, b.valueUsd) - gainPct(a.investedUsd, a.valueUsd));
  const best = ranked[0];
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;

  // While scrubbing: that day's balance, and what it had made since the start of the range.
  const at = scrub !== null ? ret.points[scrub] : null;
  const atMade = at ? made(at) : null;

  if (takes.length === 0) {
    return (
      <Screen>
        <TopBar title="Portfolio" />
        <View>
          <Text style={type.small}>Balance</Text>
          <Text style={type.money}>{usd(money.balance, { cents: true })}</Text>
        </View>
        <EmptyState icon="chart-up" title="Your performance shows here" body="Once you put money into a call, you’ll see your return, how it compares with the S&P 500, and where your money is." action={{ label: 'Make your first call', onPress: () => { store.resetDraft(); router.push('/take/new'); } }} />
        <MoneyRows money={money} />
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title="Portfolio" />
      <OfflineBanner style={{ marginTop: -space.md }} />

      {/* Value, and what it made over the range. Drag the chart to read any day. */}
      <View style={{ gap: space.md }}>
        <View>
          <Text style={type.small}>Balance</Text>
          <Text style={type.money} accessibilityLabel={usd(at ? at.balance : money.balance, { cents: true })}>{usd(at ? at.balance : money.balance, { cents: true })}</Text>
        </View>
        <Text style={[s.change, { marginTop: -space.md }]} accessibilityLiveRegion="polite">
          {at ? (
            <>
              <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}>{day(at.t)} · </Text>
              <Text style={{ color: gainTone(atMade!.usd) }}>{both(atMade!.usd, atMade!.pct)}</Text>
            </>
          ) : (
            <>
              <Text style={{ color: gainTone(ret.usd) }}>{both(ret.usd, ret.pct)}</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bodyMedium }}> {rangeOf(range).label}</Text>
            </>
          )}
        </Text>
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label="Add money" icon="plus" disabled={!online} onPress={() => router.push('/add-money')} style={s.half} />
            <Button label="Withdraw" variant="secondary" disabled={!online} onPress={() => router.push('/withdraw')} style={s.half} />
          </View>
          {/* One line for the pair: money doesn't move offline. */}
          {!online && <Text style={[type.meta, { textAlign: 'center' }]}>You’re offline</Text>}
        </View>
        <View style={{ marginLeft: -space.xl, marginRight: -space.xs }}>
          <LineChart data={chart} height={150} fill color={colors.accent} onScrub={setScrub} compare={spyLine} />
        </View>
        <TextTabs options={RANGES.map((r) => ({ key: r.key, label: r.key }))} value={range} onChange={setRange} />
        {spyPct !== null && <ChartLegend items={[{ label: 'You', value: signed(ret.pct), tone: colors.accent }, { label: 'S&P 500', value: signed(spyPct), tone: colors.faint, dashed: true }]} />}
      </View>

      {/* Return, today, and the S&P over the same range. */}
      <Section title="Performance">
        <Group style={{ paddingHorizontal: space.lg }}>
          <Line label="Total return" hint="All time" value={both(money.totalReturn, money.totalReturnPct)} tone={gainTone(money.totalReturn)} first />
          <Line label="Today" value={`${signedUsd(money.today)} (${signed(money.balance - money.today > 0 ? (money.today / (money.balance - money.today)) * 100 : 0)})`} tone={gainTone(money.today)} />
          <Line label={`Your return · ${range === 'All' ? 'all time' : rangeOf(range).label.toLowerCase()}`} value={signed(ret.pct)} tone={gainTone(ret.pct)} />
          {spyPct !== null && (
            <>
              <Line label="S&P 500 · same period" value={signed(spyPct)} tone={gainTone(spyPct)} />
              <Line label={ret.pct - spyPct >= 0 ? 'Ahead of the S&P' : 'Behind the S&P'} value={`${Math.abs(ret.pct - spyPct).toFixed(1)} pts`} tone={gainTone(ret.pct - spyPct)} />
            </>
          )}
        </Group>
      </Section>

      <MoneyRows money={money} />

      {/* Where the money is. */}
      <Section title="Allocation">
        <TextTabs size={15} options={VIEWS} value={view} onChange={setView} />
        <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {slices.map((sl, i) => <View key={sl.key} style={{ flex: Math.max(sl.pct, 0.6), borderRadius: 3, ...swatch(sl.quiet, i, scheme === 'dark') }} />)}
        </View>
        <Group>
          {slices.map((sl, i) => (
            <Row key={sl.key} first={i === 0} onPress={sl.href ? () => router.push(sl.href!) : undefined} accessibilityLabel={`${sl.label}, ${sl.pct.toFixed(0)}%, ${usd(sl.usd, { cents: false })}`} style={{ minHeight: 48 }}>
              <View style={[s.swatch, swatch(sl.quiet, i, scheme === 'dark')]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.rowText, oneLine, { color: sl.quiet ? colors.muted : colors.ink }]} numberOfLines={1}>{sl.label}</Text>
                {sl.meta ? <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{sl.meta}</Text> : null}
              </View>
              <Text style={[type.small, s.num]}>{usd(sl.usd, { cents: false })}</Text>
              <Text style={[s.value, { minWidth: 44, textAlign: 'right' }]}>{sl.pct < 0.5 ? '<1%' : `${sl.pct.toFixed(0)}%`}</Text>
            </Row>
          ))}
        </Group>
      </Section>

      {/* Your best and worst calls, live or settled. */}
      {best && (
        <Section title="Best and worst">
          <Group>
            {[best, worst].filter((t): t is NonNullable<typeof t> => Boolean(t)).map((t, i) => {
              const g = gainPct(t.investedUsd, t.valueUsd);
              return (
                <Row key={t.id} first={i === 0} onPress={() => router.push(`/take/${t.id}`)} accessibilityLabel={`${i === 0 ? 'Best' : 'Worst'}: ${takeTitle(t)}, ${signed(g)}`}>
                  <CallLogo take={t} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.rowText, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
                    <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{i === 0 ? 'Best' : 'Worst'} · {t.status === 'live' ? 'live' : 'settled'} · {signedUsd(t.valueUsd - t.investedUsd, false)}</Text>
                  </View>
                  <Text style={[s.value, { color: gainTone(g) }]}>{signed(g)}</Text>
                </Row>
              );
            })}
          </Group>
        </Section>
      )}

      {/* The record: your own settled calls by the Called it rule. */}
      <Section title="Your record" link={{ label: 'Profile', onPress: () => router.push('/profile') }}>
        <Group style={{ padding: space.lg, gap: space.md }}>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="Called it" value={record.called + record.missed ? `${record.called} of ${record.called + record.missed}` : '—'} />
            <Stat label="Avg vs S&P" value={record.avgVs === null ? '—' : `${record.avgVs >= 0 ? '+' : '−'}${Math.abs(record.avgVs).toFixed(1)} pts`} tone={record.avgVs === null ? undefined : gainTone(record.avgVs)} />
            <Stat label="Live calls" value={String(money.live.length)} />
          </View>
          {record.results.length > 0 ? <RecordMarks called={record.called} missed={record.missed} results={record.results} /> : <Text style={type.meta}>Your record starts when your first call settles.</Text>}
        </Group>
      </Section>

      <Group>
        <Row first onPress={() => router.push('/portfolio/history')} accessibilityLabel="Full history: deposits, what you put in and what came back" style={{ minHeight: 52 }}>
          <Icon name="clock" size={18} color={colors.muted} />
          <Text style={[s.rowText, { flex: 1 }]}>Full history</Text>
          <Icon name="chevron-right" size={16} color={colors.faint} />
        </Row>
      </Group>
    </Screen>
  );
}

/** Balance and where it came from: cash, invested, net deposits, realised and unrealised. They add up. */
function MoneyRows({ money }: { money: ReturnType<typeof usePortfolio> }) {
  const { ledger } = useStore();
  // Backer earnings are paid into cash monthly, so they're part of the realised return.
  const earned = backerEarnings(ledger);
  return (
    <Section title="Summary">
      <Group style={{ paddingHorizontal: space.lg }}>
        <Line label="Balance" value={usd(money.balance, { cents: true })} first strong />
        <Line label="Cash" value={usd(money.cash, { cents: true })} />
        <Line label="Invested" hint="In live calls, at cost" value={usd(money.invested, { cents: true })} />
        <Line label="Net deposits" hint={money.withdrawals > 0 ? `Added ${usd(money.added, { cents: false })} · Withdrew ${usd(money.withdrawals, { cents: false })}` : 'Everything you’ve added'} value={usd(money.deposits, { cents: true })} />
        <Line label="Realised return" hint={earned > 0 ? `Settled and sold calls · ${usd(earned, { cents: true })} from backers` : 'Settled and sold calls'} value={signedUsd(money.realised)} tone={gainTone(money.realised)} />
        <Line label="Unrealised return" hint="Live calls" value={signedUsd(money.unrealised)} tone={gainTone(money.unrealised)} />
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" style={({ pressed }) => [s.line, s.divider, pressed && pressedRow]}>
          <Text style={[s.rowText, { color: colors.accent, fontFamily: fonts.bodySemi, flex: 1 }]}>Add money</Text>
          <Icon name="plus" size={16} color={colors.accent} strokeWidth={2.4} />
        </Pressable>
        <Pressable onPress={() => router.push('/withdraw')} accessibilityRole="button" style={({ pressed }) => [s.line, s.divider, pressed && pressedRow]}>
          <Text style={[s.rowText, { flex: 1 }]}>Withdraw</Text>
          <Icon name="chevron-right" size={16} color={colors.faint} />
        </Pressable>
      </Group>
    </Section>
  );
}

/** Fill for an allocation swatch: the teal ramp, with cash and doubts as an outlined box. */
const swatch = (quiet: boolean | undefined, i: number, dark: boolean) =>
  quiet ? { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.lineStrong } : { backgroundColor: shade(i, dark) };

function Section({ title, link, children }: { title: string; link?: { label: string; onPress: () => void }; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={type.section} accessibilityRole="header">{title}</Text>
        {link && (
          <Pressable onPress={link.onPress} accessibilityRole="link" hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}>
            <Text style={s.link}>{link.label}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

function Line({ label, hint, value, tone, first, strong }: { label: string; hint?: string; value: string; tone?: string; first?: boolean; strong?: boolean }) {
  return (
    <View style={[s.line, !first && s.divider]} accessible accessibilityLabel={`${label}${hint ? `, ${hint}` : ''}: ${value}`}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.rowText, oneLine, strong && { fontFamily: fonts.bodySemi }]} numberOfLines={1}>{label}</Text>
        {hint ? <Text style={[type.meta, oneLine]} numberOfLines={1}>{hint}</Text> : null}
      </View>
      <Text style={[s.value, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text style={type.meta}>{label}</Text>
      <Text style={[s.stat, tone ? { color: tone } : null]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  change: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  half: { flex: 1, height: 44 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  value: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  stat: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  bar: { flexDirection: 'row', gap: 3, height: 10 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});

export default function PortfolioScreen() {
  return (
    <NeedsAccount>
      <Portfolio />
    </NeedsAccount>
  );
}
