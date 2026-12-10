import { useState, type ReactNode } from 'react';
import { signed } from './CallList';
import { holdingName } from '@/lib/assetInfo';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { holdingCost, type Take, type TakeEvent } from '@called-it/shared';
import { AmountPicker, Avatar, AvatarStack, Button, Group, Row, MoneyButton, AddToContinue } from './ui';
import { AssetLogo } from './AssetLogo';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { NewsReadCard, NoReadYet, ReadDot } from './NewsRead';
import { useAlerts } from '@/lib/alerts';
import { EventRow, EventSheet, hasDetail } from './EventRow';
import { OtherCalls, SectionHead } from './CallList';
import { byContribution, drivers, hasPerf, settledRecap, vsMarket, type HoldingPerf } from '@/lib/perf';
import { STATUS_LABEL, type ReadResult } from '@/lib/newsReads';
import { makerRecord, MAKER_SHARE_PCT, recordLabel, takeEarnings } from '@/lib/rewards';
import { gainPct, horizonLabel, shortDate, signedUsd, usd } from '@/lib/format';
import { topicOf } from '@/lib/topics';
import { DEMO_CONTENT } from '@/lib/demo';
import { colors, fonts, oneLine, space, type, gainTone } from '@/lib/theme';

const tabular = { fontVariant: ['tabular-nums'] } as const;
const nameOf = holdingName;
/** Whole dollars with a sign; tiny non-zero moves read "<$1" rather than "$0". */
const money = (n: number) => signedUsd(n, Math.abs(n) < 1);
const go = (path: string) => () => router.push(path as never);

/** A holding's weight now (its value ÷ the call's), with its target when the two have drifted 2 pts or more ("26% · target 24%"). */
function weightLine(take: Take, r: HoldingPerf): string {
  const w = r.holding.weight;
  // A doubt holds the call short, so its mix is the call's own (shown as set).
  const now = r.movePct === null || take.valueUsd <= 0 || take.side === 'short' ? w : Math.round((holdingCost(r.holding, take.investedUsd) * (1 + r.movePct / 100) * 100) / take.valueUsd);
  return Math.abs(now - w) >= 2 ? `${now}% · target ${w}%` : `${now}%`;
}

function Section({ title, children, right }: { title: string; children: ReactNode; right?: { label: string; onPress: () => void } }) {
  return (
    <View>
      <SectionHead title={title} link={right?.label} onLink={right?.onPress} />
      {children}
    </View>
  );
}

/** "Ahead of the S&P 500 by 3.2 pts over the same period", the number softly tinted. */
export function VsMarketLine({ take }: { take: Take }) {
  const v = vsMarket(take);
  if (!v) return null;
  const [lead] = v.label.split(' by ');
  return (
    <Text style={[type.small, tabular]}>
      {lead.replace('S&P', 'S&P 500')} by <Text style={{ color: v.ahead ? colors.gain : colors.loss, fontFamily: fonts.bodySemi }}>{Math.abs(v.pts).toFixed(1)} pts</Text> over the same period
    </Text>
  );
}

/** The agent's daily read, with "wrong if" folded in when it's at risk. */
export function PlayingOut({ take, read, falsifierLabel, theirs, fresh }: { take: Take; read: ReadResult | null; falsifierLabel: string; theirs?: boolean; fresh?: boolean }) {
  const alerts = useAlerts();
  const record = !read?.sample && alerts.real ? alerts.status[take.id]?.record : null;
  if (!read) return fresh !== undefined ? <Section title="How it’s playing out"><NoReadYet fresh={fresh} /></Section> : null;
  return (
    <Section title="How it’s playing out">
      <NewsReadCard read={read.read} sample={read.sample} against={theirs} record={record}>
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

/**
 * What it holds: each holding's weight, its move since called and what it added, biggest
 * first, under a one-line lead ("Nvidia did most of the work"). Doubts read it the other
 * way. Tap a holding for its page, which says why it's in this call ("Why this?"). Before
 * there are prices, the plain allocation.
 */
export function Holdings({ take, rows, doubt }: { take: Take; rows: HoldingPerf[]; doubt?: boolean }) {
  if (!hasPerf(rows)) {
    // No prices since it was called (day one): the same rows, with the weight and nothing to add up yet.
    const fresh = take.status === 'live';
    return (
      <Section title="What it holds">
        <Group>
          {[...take.portfolio.holdings].sort((a, b) => b.weight - a.weight).map((h, i) => {
            const name = holdingName(h.assetId);
            return (
              <Row key={h.assetId} first={i === 0} onPress={go(`/asset/${encodeURIComponent(h.assetId)}?call=${encodeURIComponent(take.id)}`)} accessibilityLabel={`${name}, ${h.weight}%`} style={{ minHeight: 56 }}>
                <AssetLogo id={h.assetId} size={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{name}</Text>
                  <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{h.weight}%{fresh ? ' · just added' : ''}</Text>
                </View>
              </Row>
            );
          })}
        </Group>
      </Section>
    );
  }
  const sorted = byContribution(rows);
  const cash = take.portfolio.holdings.find((h) => h.assetId === 'usd' && h.weight > 0);
  // The agent stops when a call ends, so the reserve only has a reason while it's live.
  const live = take.status === 'live';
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
    <Section title="What it holds">
      {line ? <Text style={[type.small, { marginTop: -space.sm, marginBottom: space.md }]}>{line}</Text> : null}
      <Group>
        {list.map((r, i) => {
          const name = holdingName(r.holding.assetId);
          // A move that rounds to 0.0% adds nothing, so its dollars read $0.00 too.
          const usdNow = r.usd === null ? null : Math.abs(r.movePct!) < 0.05 ? 0 : doubt ? -r.usd : r.usd;
          return (
            <Row key={r.holding.assetId} first={i === 0} onPress={go(`/asset/${encodeURIComponent(r.holding.assetId)}?call=${encodeURIComponent(take.id)}`)} accessibilityLabel={`${name}, ${r.holding.weight}%, ${r.movePct === null ? 'no price yet' : `${signed(r.movePct)} return, ${money(usdNow!)}${doubt ? ' for your doubt' : ''}`}`} style={{ minHeight: 56 }}>
              <AssetLogo id={r.holding.assetId} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{name}</Text>
                <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{weightLine(take, r)} · {r.movePct === null ? 'no price yet' : `${signed(r.movePct)} return`}</Text>
              </View>
              {usdNow !== null ? <Text style={[s.value, { color: gainTone(usdNow) }]}>{money(usdNow)}</Text> : <Text style={[type.meta]}>—</Text>}
            </Row>
          );
        })}
        {/* The cash reserve isn't priced, but it's part of the mix the agent moves. */}
        {cash && !list.some((r) => r.holding.assetId === 'usd') && (
          <Row accessibilityLabel={`Cash, ${cash.weight}%${live ? ', kept for the agent' : ''}`} style={{ minHeight: 56 }}>
            <AssetLogo id="usd" size={32} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>Cash</Text>
              <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{cash.weight}%{live ? ' · kept for the agent' : ''}</Text>
            </View>
          </Row>
        )}
      </Group>
    </Section>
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
  // Sold before the end: not a verdict, so it reads plainly and leaves the record alone.
  const tone = take.sold ? colors.ink : r.called ? colors.gain : colors.loss;
  const head = take.sold ? (mine ? 'You sold it' : 'Sold') : r.called ? (mine ? 'You called it' : 'Called it') : mine ? 'This one missed' : 'Missed';
  return (
    <Group style={{ padding: space.lg }}>
      <Text style={[type.h2, { color: tone, fontSize: 17, lineHeight: 23 }]} accessibilityRole="header">{head}</Text>
      <Text style={[type.small, { marginTop: 2 }]}>{take.sold ? `${r.reason.replace(/\.$/, '')} when sold, after ${r.days} days. Sold calls don’t count in your record.` : `${r.reason.replace(/\.$/, '')} over ${r.days} days.`}</Text>
      <View style={[s.cells, s.topLine]}>
        <Cell label="Final" value={signed(r.finalPct)} tone={gainTone(r.finalPct)} />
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
/**
 * The thinking in words worth reading. The offline builder's fallback sentence only wraps
 * the call's own words, so show those words, in curly quotes, instead.
 */
function thesisText(take: Take): string {
  const t = take.portfolio.idea ?? take.portfolio.thesis ?? '';
  return /^(You believe|This mix owns the companies and markets)/.test(t) ? `“${take.text.trim().replace(/\.$/, '')}”` : t;
}

export function Thinking({ take, title = 'The thinking', wrongLabel = 'You’re wrong if' }: { take: Take; title?: string; wrongLabel?: string }) {
  return (
    <View style={{ gap: space.md }}>
      <Text style={type.section}>{title}</Text>
      <Group style={{ padding: space.lg, gap: space.md }}>
        <Text style={[type.body, { color: colors.ink }]}>{thesisText(take)}</Text>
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
      <Row first onPress={open} accessibilityLabel={`${doubt ? 'Against' : 'From'} @${maker}'s call. ${doubt ? 'You gain when it falls' : recordLabel(rec)}${g !== null ? `. ${signed(g)} total return` : ''}`}>
        <Avatar name={maker} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>{doubt ? 'Against' : 'From'} @{maker}’s call</Text>
          {/* A doubt says how it works in one line; backing shows the maker's record. */}
          <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{doubt ? `You gain when it falls${g !== null ? ` · theirs ${signed(g)}` : ''}` : `${recordLabel(rec)}${g !== null ? ` · ${signed(g)} total return` : ''}`}</Text>
        </View>
        <Icon name="chevron-right" size={16} color={colors.faint} />
      </Row>
    </Group>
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
        {mine && take.copies > 0 && earned >= 1 && <Text style={[type.small, tabular]}>You’ve earned about <Text style={{ color: colors.ink, fontFamily: fonts.bodySemi }}>{usd(earned, { cents: false })}</Text> from backers</Text>}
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
        {earned >= 1 && <Text style={type.body}>You’ve earned about <Text style={{ fontFamily: fonts.bodySemi }}>{usd(earned, { cents: true })}</Text> from them so far.</Text>}
        <Text style={type.small}>Makers earn {MAKER_SHARE_PCT}% a year of what backers put in. It’s an estimate until payouts start.</Text>
        <Button label="Close" variant="secondary" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

/** How people lean on a call: a back / doubt bar with both numbers. */
export function Split({ yes }: { yes: number }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={s.split} accessible accessibilityLabel={`${yes}% back, ${100 - yes}% doubt`}>
        <View style={{ flex: yes, backgroundColor: colors.accent }} />
        <View style={{ flex: 100 - yes, backgroundColor: colors.line }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} aria-hidden importantForAccessibility="no-hide-descendants">
        <Text style={[type.small, tabular, { color: colors.accent, fontFamily: fonts.bodySemi }]}>{yes}% back</Text>
        <Text style={[type.small, tabular, { color: colors.muted, fontFamily: fonts.bodySemi }]}>{100 - yes}% doubt</Text>
      </View>
    </View>
  );
}

/** Double down: more money into the same holdings and weights. `onAddMoney` leaves for Add money and comes back to this sheet. */
export function DoubleDownSheet({ take, cash, visible, onClose, onConfirm, onAddMoney }: { take: Take; cash: number; visible: boolean; onClose: () => void; onConfirm: (amount: number) => void; /** Close the sheet, then go add `need` dollars. */ onAddMoney: (need: number) => void }) {
  const [pick, setPick] = useState(Math.min(100, Math.floor(Math.max(0, cash))) || 100);
  const after = take.investedUsd + pick;
  const g = gainPct(take.investedUsd, take.valueUsd);
  const moved = Math.abs(g) >= 0.05;
  const enough = pick > 0 && pick <= cash + 0.005;
  return (
    <Sheet visible={visible} onClose={onClose} title="Double down">
      <Text style={type.small}>Same holdings, same weights. The new money buys at today’s prices.</Text>
      <AmountPicker options={[50, 100, 250, 500]} value={pick} onChange={setPick} max={cash} onAddMoney={onAddMoney} />
      {pick > 0 && (
        <Group style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
          <View style={s.recapLine}>
            <Text style={[type.small, { flex: 1 }]}>Put in</Text>
            <Text style={[s.value]}>{usd(take.investedUsd, { cents: false })} → {usd(after, { cents: false })}</Text>
          </View>
          <View style={[s.recapLine, s.topLine]}>
            <Text style={[type.small, { flex: 1 }]}>Worth</Text>
            <Text style={[s.value]}>{usd(take.valueUsd, { cents: false })} → {usd(take.valueUsd + pick, { cents: false })}</Text>
          </View>
          {/* Only worth a row once the call has moved: then adding money pulls the % toward zero. */}
          {moved && (
            <View style={[s.recapLine, s.topLine]}>
              <Text style={[type.small, { flex: 1 }]}>Return</Text>
              <Text style={[s.value]}>{signed(g)} → {signed(gainPct(after, take.valueUsd + pick))}</Text>
            </View>
          )}
        </Group>
      )}
      {moved && <Text style={type.meta}>Your average entry moves toward today’s prices, so the call’s % return moves toward zero.</Text>}
      {pick > 0 && !enough ? (
        <AddToContinue amount={pick} cash={cash} onPress={onAddMoney} />
      ) : (
        <MoneyButton label={pick > 0 ? `Double down ${usd(pick, { cents: false })}` : 'Enter an amount'} disabled={pick <= 0} onPress={() => onConfirm(pick)} />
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
