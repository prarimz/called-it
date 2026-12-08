import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RULES, assetById, type Take, type TakeEvent } from '@called-it/shared';
import { Avatar, AvatarStack, Button, Chip, Gain, Group, Row } from './ui';
import { AssetLogo } from './AssetLogo';
import { ThemeBar, ThemeList } from './Themes';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { NewsReadCard, NoReadYet, ReadDot } from './NewsRead';
import { EventRow, EventSheet, hasDetail } from './EventRow';
import { OtherCalls, SectionHead } from './CallList';
import { byContribution, drivers, hasPerf, settledRecap, vsMarket, type HoldingPerf } from '@/lib/perf';
import { STATUS_LABEL, type ReadResult } from '@/lib/newsReads';
import { groupThemes, takeTitle } from '@/lib/themes';
import { makerRecord, MAKER_SHARE_PCT, recordLabel, takeEarnings } from '@/lib/rewards';
import { gainPct, horizonLabel, shortDate, usd } from '@/lib/format';
import { topicOf } from '@/lib/topics';
import { DEMO_CONTENT } from '@/lib/demo';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

const tabular = { fontVariant: ['tabular-nums'] } as const;
const nameOf = (id: string) => assetById(id)?.name ?? id;
const signed = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}%`;
const money = (n: number) => `${n >= 0 ? '+' : '−'}${usd(Math.abs(n), { cents: Math.abs(n) < 10 })}`;
const go = (path: string) => () => router.push(path as never);

function Section({ title, children, right }: { title: string; children: ReactNode; right?: { label: string; onPress: () => void } }) {
  return (
    <View>
      <SectionHead title={title} link={right?.label} onLink={right?.onPress} />
      {children}
    </View>
  );
}

/** "Ahead of the S&P by 3.2 pts since you called it", the number softly tinted. */
export function VsMarketLine({ take, mine }: { take: Take; mine: boolean }) {
  const v = vsMarket(take);
  if (!v) return null;
  const [lead] = v.label.split(' by ');
  return (
    <Text style={[type.small, tabular]}>
      {lead} by <Text style={{ color: v.ahead ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{Math.abs(v.pts).toFixed(1)} pts</Text> since {mine ? 'you called it' : 'it was called'}
    </Text>
  );
}

/** The agent's daily read, with "wrong if" folded in when it's at risk. */
export function PlayingOut({ take, read, falsifierLabel, theirs, fresh }: { take: Take; read: ReadResult | null; falsifierLabel: string; theirs?: boolean; fresh?: boolean }) {
  if (!read) return fresh !== undefined ? <Section title="How it’s playing out"><NoReadYet fresh={fresh} /></Section> : null;
  return (
    <Section title="How it’s playing out">
      <NewsReadCard read={read.read} sample={read.sample} prefix={theirs ? 'Their call: ' : undefined}>
        {read.read.status === 'at_risk' ? (
          <View style={callStyles.falsifier}>
            <Text style={[type.label, { color: colors.loss, fontFamily: fonts.bodySemi }]}>{falsifierLabel}</Text>
            <Text style={type.body}>{take.portfolio.falsifier}</Text>
          </View>
        ) : null}
      </NewsReadCard>
    </Section>
  );
}

/** Each holding's move since called and what it added, biggest first. Doubts read it the other way. */
export function Driving({ rows, doubt }: { rows: HoldingPerf[]; doubt?: boolean }) {
  if (!hasPerf(rows)) return null;
  const sorted = byContribution(rows);
  const d = drivers(rows);
  const list = doubt ? [...sorted].reverse() : sorted;
  const line = doubt
    ? d.bottom
      ? `${nameOf(d.bottom.holding.assetId)} ${signed(d.bottom.movePct!, 0)} is helping your doubt most.`
      : d.top
        ? `${nameOf(d.top.holding.assetId)} ${signed(d.top.movePct!, 0)} is working against your doubt.`
        : null
    : d.line;
  return (
    <Section title={doubt ? 'What’s moving your doubt' : 'What’s driving it'}>
      {line ? <Text style={[type.small, { marginTop: -space.sm, marginBottom: space.md }]}>{line}</Text> : null}
      <Group>
        {list.map((r, i) => {
          const a = assetById(r.holding.assetId);
          const name = a?.name ?? r.holding.assetId;
          const usdNow = r.usd === null ? null : doubt ? -r.usd : r.usd;
          return (
            <Row key={r.holding.assetId} first={i === 0} onPress={go(`/asset/${encodeURIComponent(r.holding.assetId)}`)} accessibilityLabel={`${name}, ${r.holding.weight}%, ${r.movePct === null ? 'no price since called' : `${signed(r.movePct)} since called, ${money(usdNow!)}${doubt ? ' for your doubt' : ''}`}`} style={{ minHeight: 56 }}>
              <AssetLogo id={r.holding.assetId} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{name}</Text>
                <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{r.holding.weight}% · {r.movePct === null ? 'no price yet' : `${signed(r.movePct)}${i === 0 ? ' since called' : ''}`}</Text>
              </View>
              {usdNow !== null ? <Text style={[s.value, { color: usdNow >= 0 ? colors.gain : colors.loss }]}>{money(usdNow)}</Text> : <Text style={[type.meta]}>—</Text>}
            </Row>
          );
        })}
      </Group>
    </Section>
  );
}

/** What it holds, with the AI's one-line reason for each. Tap a holding for its page. */
export function Holdings({ take }: { take: Take }) {
  const themes = groupThemes(take.portfolio.holdings);
  return (
    <View style={{ gap: space.md }}>
      <Text style={type.section}>What it holds</Text>
      {themes.length > 1 && (
        <>
          <ThemeBar groups={themes} />
          <ThemeList groups={themes} />
        </>
      )}
      <Group>
        {take.portfolio.holdings.map((h, i) => {
          const a = assetById(h.assetId);
          const name = a?.name ?? h.assetId;
          return (
            <Row key={h.assetId} first={i === 0} onPress={go(`/asset/${encodeURIComponent(h.assetId)}`)} accessibilityLabel={`${name}, ${h.weight}%. ${h.reason}`} style={{ alignItems: 'flex-start' }}>
              <AssetLogo id={h.assetId} size={32} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                  <Text style={[s.rowTitle, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
                  {a && <Text style={[type.meta, oneLine, tabular, { flexShrink: 0 }]} numberOfLines={1}>{a.class === 'Prediction' ? `${Math.round(a.price * 100)}% chance` : a.class}</Text>}
                </View>
                {h.reason ? <Text style={[type.small]} numberOfLines={2}>{h.reason}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 48 }}>
                <Text style={[type.h3, tabular]}>{h.weight}%</Text>
                {a && h.assetId !== 'usd' && <Gain value={a.change24h} style={{ fontSize: 12, lineHeight: 16 }} />}
              </View>
            </Row>
          );
        })}
      </Group>
      <Text style={type.meta}>Change is today’s · max {RULES.maxHoldingWeight}% each</Text>
    </View>
  );
}

/** The last few things that happened on this call, the same rows as Activity. */
export function History({ take, events }: { take: Take; events: TakeEvent[] }) {
  const [open, setOpen] = useState<TakeEvent | null>(null);
  if (!events.length) return null;
  return (
    <Section title="History" right={events.length > 4 ? { label: 'See all', onPress: go(`/activity?call=${encodeURIComponent(take.id)}`) } : undefined}>
      <Group>
        {events.slice(0, 4).map((e, i) => (
          <EventRow key={e.id} e={e} take={take} first={i === 0} showCall={false} onPress={hasDetail(e) ? () => setOpen(e) : undefined} />
        ))}
      </Group>
      <EventSheet e={open} take={take} onClose={() => setOpen(null)} onCall={false} />
    </Section>
  );
}

/** A settled call in one block: verdict, final, vs S&P, how long, best and worst, last read. */
export function Recap({ take, rows, read, mine }: { take: Take; rows?: HoldingPerf[]; read: ReadResult | null; mine: boolean }) {
  const r = settledRecap(take, rows);
  const tone = r.called ? colors.gain : colors.loss;
  const head = r.called ? (mine ? 'You called it' : 'Called it') : mine ? 'This one missed' : 'Missed';
  return (
    <Group style={{ padding: space.lg }}>
      <Text style={[type.h2, { color: tone, fontSize: 17, lineHeight: 23 }]} accessibilityRole="header">{head}</Text>
      <Text style={[type.small, { marginTop: 2 }]}>{r.reason.replace(/\.$/, '')} over {r.days} days.</Text>
      <View style={[s.cells, s.topLine]}>
        <Cell label="Final" value={signed(r.finalPct)} tone={r.finalPct >= 0 ? colors.gain : colors.loss} />
        <Cell label="S&P 500" value={r.marketPct === null ? '—' : signed(r.marketPct)} />
        <Cell label="Ran" value={`${r.days} days`} />
      </View>
      {(r.best || r.worst || read) && (
        <View style={[s.topLine, { marginTop: space.md }]}>
          {r.best && <Line label="Best" name={nameOf(r.best.holding.assetId)} value={signed(r.best.movePct!, 0)} tone={r.best.movePct! >= 0 ? colors.gain : colors.loss} />}
          {r.worst && <Line label="Worst" name={nameOf(r.worst.holding.assetId)} value={signed(r.worst.movePct!, 0)} tone={r.worst.movePct! >= 0 ? colors.gain : colors.loss} />}
          {read && (
            <View style={s.recapLine}>
              <Text style={[type.small, { flex: 1 }]}>Last read</Text>
              <ReadDot status={read.read.status} />
              <Text style={[type.h3, { fontSize: 14 }]}>{STATUS_LABEL[read.read.status]}</Text>
            </View>
          )}
        </View>
      )}
    </Group>
  );
}

function Cell({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={type.meta}>{label}</Text>
      <Text style={[s.value, { color: tone ?? colors.ink }]}>{value}</Text>
    </View>
  );
}
function Line({ label, name, value, tone }: { label: string; name: string; value: string; tone: string }) {
  return (
    <View style={s.recapLine}>
      <Text style={[type.small, { flex: 1 }]}>{label}</Text>
      <Text style={[type.h3, oneLine, { fontSize: 14, flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
      <Text style={[s.value, { color: tone, minWidth: 52, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

/** The original thinking and its "wrong if", for judging a call (yours or theirs). */
export function Thinking({ take, title = 'The thinking', wrongLabel = 'You’re wrong if' }: { take: Take; title?: string; wrongLabel?: string }) {
  return (
    <View style={{ gap: space.md }}>
      <Text style={type.section}>{title}</Text>
      <Group style={{ padding: space.lg, gap: space.md }}>
        <Text style={[type.body, { color: colors.ink }]}>{take.portfolio.idea ?? take.portfolio.thesis}</Text>
        {take.portfolio.chat ? <Text style={type.small}>Built after asking: {take.portfolio.chat.question} · {take.portfolio.chat.answer}</Text> : null}
        <View style={s.falsifier}>
          <Text style={[type.label, { color: colors.loss, fontFamily: fonts.bodySemi }]}>{wrongLabel}</Text>
          <Text style={type.body}>{take.portfolio.falsifier}</Text>
        </View>
        <Text style={type.meta}>{horizonLabel(take.portfolio.horizon)} · {take.portfolio.risk} · called {shortDate(take.createdAt)}</Text>
      </Group>
    </View>
  );
}

/** For a call you back or doubt: the call it came from, its maker and how it's done for them. */
export function FromMaker({ source, maker, doubt }: { source?: Take; maker: string; doubt?: boolean }) {
  const rec = makerRecord(maker);
  const g = source ? gainPct(source.investedUsd, source.valueUsd) : null;
  const open = source ? go(`/take/${source.id}`) : go(`/maker/${maker}`);
  return (
    <Group>
      <Row first onPress={open} accessibilityLabel={`${doubt ? 'Doubting' : 'From'} @${maker}'s call. ${recordLabel(rec)}${g !== null ? `. ${signed(g)} since they called it` : ''}`}>
        <Avatar name={maker} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{doubt ? 'Against' : 'From'} @{maker}’s call</Text>
          <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{recordLabel(rec)}{g !== null ? ` · ${signed(g)} since they called it` : ''}</Text>
        </View>
        <Icon name="chevron-right" size={16} color={colors.faint} />
      </Row>
    </Group>
  );
}

/** For a doubt: say plainly how it works, with both sides' numbers. */
export function DoubtTop({ take, maker }: { take: Take; maker: string }) {
  const yours = gainPct(take.investedUsd, take.valueUsd);
  return (
    <View style={[s.note, { backgroundColor: colors.fill }]}>
      <Text style={[type.body, { fontFamily: fonts.bodySemi }]}>You gain when @{maker}’s call falls.</Text>
      <Text style={[type.small, tabular]}>
        Yours <Text style={{ color: yours >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{signed(yours)}</Text> · their call <Text style={{ color: -yours >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{signed(-yours)}</Text> since you doubted it
      </Text>
    </View>
  );
}

/** Backers: faces in demo builds, the honest count always, and what you've earned from them. */
export function Backers({ take, mine, yes, faces, followed }: { take: Take; mine: boolean; yes: number | null; faces: string[]; followed: string[] }) {
  const [open, setOpen] = useState(false);
  const earned = takeEarnings(take);
  const others = Math.max(0, take.copies - followed.length);
  const label = take.copies === 0 ? 'No one backing it yet' : followed.length ? `Backing this: ${followed.map((h) => `@${h}`).join(', ')}${others ? ` and ${others.toLocaleString()} ${others === 1 ? 'other' : 'others'}` : ''}` : `${take.copies.toLocaleString()} backing this call`;
  const stack = <AvatarStack names={followed.length ? followed : faces} label={label} />;
  return (
    <>
      <Group style={{ padding: space.lg, gap: space.sm }}>
        {yes !== null && !mine && <Split yes={yes} />}
        {mine && take.copies > 0 ? (
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}. See backers and earnings`} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center' }, pressed && { opacity: 0.6 }]}>
            <View style={{ flex: 1 }}>{stack}</View>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Pressable>
        ) : stack}
        {mine && take.copies > 0 && <Text style={[type.small, tabular]}>You’ve earned about <Text style={{ color: colors.ink, fontFamily: fonts.bodySemi }}>{usd(earned, { cents: true })}</Text> from backers</Text>}
      </Group>
      <Sheet visible={open} onClose={() => setOpen(false)} title={`${take.copies.toLocaleString()} backing your call`}>
        {yes !== null && <Split yes={yes} />}
        {faces.length > 0 ? (
          <Group>
            {faces.slice(0, 6).map((h, i) => (
              <Row key={h} first={i === 0} onPress={() => { setOpen(false); router.push(`/maker/${h}`); }} accessibilityLabel={`@${h}`} style={{ minHeight: 52 }}>
                <Avatar name={h} size={28} />
                <Text style={[s.rowTitle, { flex: 1 }]}>@{h}</Text>
                <Icon name="chevron-right" size={16} color={colors.faint} />
              </Row>
            ))}
          </Group>
        ) : null}
        {faces.length > 0 && DEMO_CONTENT ? <Text style={type.meta}>Sample backers in this preview.</Text> : null}
        <Text style={type.body}>You’ve earned about <Text style={{ fontFamily: fonts.bodySemi }}>{usd(earned, { cents: true })}</Text> from them so far.</Text>
        <Text style={type.small}>Makers earn {MAKER_SHARE_PCT}% a year of what backers put in. It’s an estimate until payouts start.</Text>
        <Button label="Close" variant="secondary" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

function Split({ yes }: { yes: number }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={s.split} accessible accessibilityLabel={`${yes}% believe, ${100 - yes}% doubt`}>
        <View style={{ flex: yes, backgroundColor: colors.accent }} />
        <View style={{ flex: 100 - yes, backgroundColor: colors.line }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} aria-hidden importantForAccessibility="no-hide-descendants">
        <Text style={[type.small, tabular, { color: colors.accent, fontFamily: fonts.bodySemi }]}>{yes}% believe</Text>
        <Text style={[type.small, tabular, { color: colors.muted, fontFamily: fonts.bodySemi }]}>{100 - yes}% doubt</Text>
      </View>
    </View>
  );
}

/** Double down: more money into the same holdings and weights. */
export function DoubleDownSheet({ take, cash, visible, onClose, onConfirm }: { take: Take; cash: number; visible: boolean; onClose: () => void; onConfirm: (amount: number) => void }) {
  const options = [50, 100, 250, 500].filter((a) => a <= cash);
  const [amount, setAmount] = useState<number | null>(null);
  const pick = amount ?? options[Math.min(1, options.length - 1)] ?? 0;
  const after = take.investedUsd + pick;
  const g = gainPct(take.investedUsd, take.valueUsd);
  return (
    <Sheet visible={visible} onClose={onClose} title="Double down">
      {options.length === 0 ? (
        <>
          <Text style={type.body}>You have {usd(cash, { cents: true })} in cash. Add money to put more into this call.</Text>
          <Button label="Add money" onPress={() => { onClose(); router.push('/add-money'); }} />
        </>
      ) : (
        <>
          <Text style={type.small}>Same holdings, same weights. The new money buys at today’s prices.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {options.map((a) => <Chip key={a} label={usd(a, { cents: false })} selected={pick === a} onPress={() => setAmount(a)} />)}
          </View>
          <Group style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
            <View style={s.recapLine}>
              <Text style={[type.small, { flex: 1 }]}>Put in</Text>
              <Text style={[s.value]}>{usd(take.investedUsd, { cents: false })} → {usd(after, { cents: false })}</Text>
            </View>
            <View style={[s.recapLine, s.topLine]}>
              <Text style={[type.small, { flex: 1 }]}>Worth</Text>
              <Text style={[s.value]}>{usd(take.valueUsd, { cents: true })} → {usd(take.valueUsd + pick, { cents: true })}</Text>
            </View>
            <View style={[s.recapLine, s.topLine]}>
              <Text style={[type.small, { flex: 1 }]}>Since called</Text>
              <Text style={[s.value]}>{signed(g)} → {signed(gainPct(after, take.valueUsd + pick))}</Text>
            </View>
          </Group>
          <Text style={type.meta}>Your average entry moves toward today’s prices, so the % since called shrinks toward zero. {usd(cash, { cents: true })} cash available.</Text>
          <Button label={`Double down ${usd(pick, { cents: false })}`} onPress={() => onConfirm(pick)} />
          <Button label="Cancel" variant="secondary" onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}

/** More calls from the same maker, then calls on the same topic, so the page leads somewhere. */
export function MoreCalls({ take, pool }: { take: Take; pool: Take[] }) {
  const maker = pool.filter((t) => t.authorHandle === take.authorHandle && t.id !== take.id && t.id !== take.copiedFromId).slice(0, 2);
  const topic = topicOf(take);
  const similar = topic
    ? pool.filter((t) => t.status === 'live' && t.authorHandle !== take.authorHandle && t.id !== take.copiedFromId && topicOf(t)?.key === topic.key && !maker.includes(t)).slice(0, 3)
    : [];
  return (
    <>
      {maker.length > 0 && (
        <Section title={`More from @${take.authorHandle}`} right={{ label: 'Profile', onPress: go(`/maker/${take.authorHandle}`) }}>
          <OtherCalls takes={maker} />
        </Section>
      )}
      {similar.length > 0 && (
        <Section title={`Similar calls on ${topic!.label}`}>
          <OtherCalls takes={similar} />
        </Section>
      )}
    </>
  );
}

export const callStyles = StyleSheet.create({
  falsifier: { gap: 4, paddingTop: space.md, marginTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
});

const s = StyleSheet.create({
  falsifier: { gap: 4, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  value: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  cells: { flexDirection: 'row', marginTop: space.md, paddingTop: space.md },
  topLine: { borderTopWidth: 1, borderTopColor: colors.line },
  recapLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  split: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  note: { gap: 4, borderRadius: 14, padding: space.lg },
});
