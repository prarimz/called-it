import { MarkLoader } from '@/components/Brand';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { capsuleStyle } from '@/components/Glass';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import type { Take } from '@called-it/shared';
import { checkStops } from '@called-it/shared';
import { AmountPicker, Avatar, AvatarStack, Button, ChunkyButton, Gain, Group, Row, Screen, TopBar, Verdict, MoneyButton, OfflineBanner } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { CallLogo } from '@/components/AssetLogo';
import { WhatIf } from '@/components/WhatIf';
import { CallChart } from '@/components/CallChart';
import { guardrailSummary } from '@/components/Guardrails';
import { TakeUpdates } from '@/components/TakeUpdates';
import { Comments } from '@/components/Comments';
import { AskAgent } from '@/components/AskAgent';
import { Stake } from '@/components/Markets';
import { Sheet, SheetItem } from '@/components/Sheet';
import { Backers, DoubleDownSheet, FromMaker, History, Holdings, MoreCalls, PlayingOut, Recap, Split, Thinking, VsMarketLine } from '@/components/CallSections';
import { usePendingAsks } from '@/components/Approval';
import { takeTitle } from '@/lib/themes';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { useConnection } from '@/lib/connection';
import { DOUBLE_DOWN_TAG } from '@/lib/ledger';
import { useDoubt } from '@/lib/useDoubt';
import { useBelieve } from '@/lib/useBelieve';
import { DEMO_CONTENT } from '@/lib/demo';
import { believePct, callProgress, timeLeft, topicOf } from '@/lib/topics';
import { makerEarnings, makerRecord, recordLabel } from '@/lib/rewards';
import { gainPct, shortDate, usd, wholeDollars } from '@/lib/format';
import { fetchTake } from '@/lib/sync';
import { useDesktop } from '@/lib/layout';
import { TwoColumn } from '@/components/SidePanel';
import { holdingPerf, pricesFor, SAMPLE_ENTRIES, settlesIn, sourceOf, verdictOf, vsMarket } from '@/lib/perf';
import { allTakes, readView, useNewsRead } from '@/lib/newsReads';
import { ReadDot } from '@/components/NewsRead';
import { useCallEvents } from '@/lib/events';
import { useLivePrices } from '@/lib/markets';
import { colors, fonts, radius, space, type, oneLine, gainTone } from '@/lib/theme';
import { signed } from '@/components/CallList';

const isLiveCall = (t: Take) => t.status === 'live';
const BACKERS = ['mayar_', 'devonk', '0xpriya', 'samo', 'leo.m', 'anapark', 'kai.t', 'noor'];
const balance: TextStyle = Platform.OS === 'web' ? ({ textWrap: 'balance' } as TextStyle) : {};
const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export default function TakeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const { takes, trending, resolved, remote, cacheTake, resetDraft, updateDraft, sellTake, refreshValues, addTakeUpdate, setTakeHoldings, watching, toggleWatch, following, cash, doubleDown, localEvents } = store;
  const desktop = useDesktop();
  const take = useMemo(() => [...takes, ...trending, ...resolved].find((t) => t.id === id) ?? remote[id], [takes, trending, resolved, remote, id]);
  const all = useMemo(() => allTakes(store), [takes, trending, resolved, remote]); // eslint-disable-line react-hooks/exhaustive-deps
  const [looking, setLooking] = useState(!take);
  const believeTake = useBelieve();
  const doubtIt = useDoubt();
  const live = useLivePrices();
  const read = useNewsRead(take);
  const events = useCallEvents();
  const pending = usePendingAsks();
  useEffect(() => {
    void refreshValues();
    const timer = setInterval(() => void refreshValues(), 60_000);
    return () => clearInterval(timer);
  }, [refreshValues]);
  // Not one of ours or a sample: it's a shared link, so fetch it from the server.
  useEffect(() => {
    if (take) return setLooking(false);
    let on = true;
    fetchTake(id).then((t) => {
      if (!on) return;
      if (t) cacheTake(t);
      setLooking(false);
    });
    return () => {
      on = false;
    };
  }, [id, take, cacheTake]);
  const mine = takes.some((t) => t.id === id);
  const [sheet, setSheet] = useState<null | 'menu' | 'confirm' | 'double'>(null);
  // Left Double down for Add money: open it again on the way back.
  const resumeDouble = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!resumeDouble.current) return;
    resumeDouble.current = false;
    setSheet('double');
  }, []));
  const [toast, setToast] = useState<string | null>(null);
  const connection = useConnection();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  if (!take && looking) {
    return (
      <Screen>
        <TopBar />
        <View style={{ alignItems: 'center', gap: space.md, paddingTop: space.xxl }}>
          <MarkLoader label="Loading this call" />
          <Text style={type.small}>Loading this call…</Text>
        </View>
      </Screen>
    );
  }

  if (!take) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>This call isn’t here anymore</Text>
        <Text style={type.small}>It may have been sold or removed.</Text>
        <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  const g = gainPct(take.investedUsd, take.valueUsd);
  const up = g >= 0;
  const isLive = take.status === 'live';
  const doubt = mine && take.side === 'short';
  const backed = mine && Boolean(take.copiedFromId) && !doubt;
  const own = mine && !take.copiedFromId;
  const source = sourceOf(take, all);
  const maker = source?.authorHandle ?? take.authorHandle;
  const topic = topicOf(take);
  const yes = believePct(take);
  const rec = makerRecord(take.authorHandle);
  const watched = Boolean(watching[take.id]);
  const rows = holdingPerf(take, pricesFor(take, live));
  const myEvents = events.filter((e) => e.takeId === take.id);
  // The agent's request on this call that still needs an answer, shown in the Agent section.
  const ask = pending.find((e) => e.takeId === take.id);
  // Double down closes a week before the end: too late for new money to mean anything.
  const canDouble = isLiveCall(take) && settlesIn(take) > 7;
  const ddMarks = localEvents.filter((e) => e.takeId === take.id && e.id.includes(DOUBLE_DOWN_TAG) && e.type === 'take.invested').map((e) => ({ at: e.at, label: e.type === 'take.invested' ? `You doubled down ${usd(e.amountUsd, { cents: false })}` : '' }));
  const fresh = Date.now() - Date.parse(take.createdAt) < 86_400_000;
  // Faces are samples (demo only); "people you follow" among them makes the count personal.
  const faces = DEMO_CONTENT && take.copies > 0 ? BACKERS.filter((h) => h !== take.authorHandle && hash(h + take.id) % 3 !== 0) : [];
  const followed = mine ? [] : faces.filter((h) => following[h]).slice(0, 2);
  const settledCalled = verdictOf(take);
  // Money doesn't move offline: the bar says so.
  const { online } = connection;
  // Other people's calls only, for More from / Similar.
  const others = all.filter((t) => !takes.some((m) => m.id === t.id));

  const believe = () => believeTake(take);
  const doubtThis = () => doubtIt(take);
  const share = () => router.push(`/take/share?id=${take.id}`);
  const nextCall = () => { resetDraft(); router.push('/take/new'); };
  // Selling all of it ends the call here (it stays as Sold); selling part leaves the rest live.
  const sell = (amount: number) => {
    setSheet(null);
    sellTake(take.id, amount);
  };
  const confirmDouble = (amount: number) => {
    if (doubleDown(take.id, amount, pricesFor(take, live))) setSheet(null);
  };

  const footer = !isLive ? (
    mine ? (
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="New call" variant="secondary" onPress={nextCall} style={{ flex: 0.8 }} />
        <Button label="Share result" icon="share" onPress={share} style={{ flex: 1 }} />
      </View>
    ) : (
      <Button label="Make a call like this" onPress={() => { resetDraft(); updateDraft({ text: take.text }); router.push('/take/new'); }} />
    )
  ) : mine ? (
    doubt ? (
      <View style={{ gap: space.sm }}>
        <Button label="Sell" variant="secondary" disabled={!online} onPress={() => setSheet('confirm')} />
        {!online && <Text style={[type.meta, { textAlign: 'center' }]}>You’re offline</Text>}
      </View>
    ) : (
      // How to get money out, and how to put more in. Double down closes in the last week, and says so.
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Sell" variant="secondary" disabled={!online} onPress={() => setSheet('confirm')} style={{ flex: 1 }} />
          <Button label="Double down" disabled={!canDouble || !online} onPress={() => setSheet('double')} style={{ flex: 1 }} accessibilityHint={canDouble ? undefined : 'Double down closes 7 days before the end'} />
        </View>
        {!online ? <Text style={[type.meta, { textAlign: 'center' }]}>You’re offline</Text> : !canDouble ? <Text style={[type.meta, { textAlign: 'center' }]}>Double down closes 7 days before the end</Text> : null}
      </View>
    )
  ) : (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.sm, opacity: online ? 1 : 0.45 }} pointerEvents={online ? 'auto' : 'none'} accessibilityState={{ disabled: !online }}>
        <ChunkyButton tone="believe" label="Back" onPress={believe} style={s.action} />
        <ChunkyButton tone="doubt" label="Doubt" onPress={doubtThis} style={s.action} />
      </View>
      {!online && <Text style={[type.meta, { textAlign: 'center' }]}>You’re offline</Text>}
    </View>
  );

  const holdsSection = <Holdings take={take} rows={isLive || SAMPLE_ENTRIES.has(take.id) ? rows : []} doubt={doubt} />;
  const askSection = mine && isLive && !doubt && (
    <AskAgent take={take} ask={ask} onApply={(h, done) => setTakeHoldings(take.id, h, pricesFor({ ...take, portfolio: { ...take.portfolio, holdings: h } }, live), done)} />
  );
  const left = settlesIn(take);
  const young = isLive && take.history.length < 3 && Date.now() - Date.parse(take.createdAt) < 2 * 86_400_000;
  const vs = vsMarket(take);
  const p = callProgress(take);
  const wrongIf = doubt ? `@${maker} is wrong if` : `@${take.authorHandle} is wrong if`;
  const whoLine = doubt ? `Doubting @${maker}` : backed ? `Backing @${maker}` : own ? 'Your call' : `@${take.authorHandle}`;

  const content = (
    <>
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <CallLogo take={take} size={30} />
          <Text style={[type.small, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{topic?.label ?? 'Idea'} · {whoLine}</Text>
        </View>
        <Text style={[s.title, balance]} accessibilityRole="header">{takeTitle(take)}</Text>
        {take.text.trim().toLowerCase() !== takeTitle(take).toLowerCase() && <Text style={s.quote}>“{take.text.trim()}”</Text>}
        {isLive ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {/* The call's status colour (green on track, amber behind, red off track), as on Home and Profile. */}
            {read?.read ? <ReadDot status={readView(read.read.status, doubt).dot} /> : <View style={s.liveDot} />}
            {/* Amber only when time is nearly up and the call is behind; otherwise just the facts. */}
            <Text style={[s.meta, { color: left <= 3 && vs && !vs.ahead ? colors.warn : colors.ink }]}>{left <= 14 ? timeLeft(take.resolvesAt) : `Ends ${shortDate(take.resolvesAt)} · Day ${p.day} of ${p.total}`}</Text>
            {mine && !doubt && <Text style={s.metaQuiet}>· Agent {take.autopilot.enabled ? 'on' : 'off'}</Text>}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Verdict called={Boolean(settledCalled)} sold={take.sold} />
            <Text style={type.small}>{take.sold ? shortDate(take.resolvesAt) : `Settled ${shortDate(take.resolvesAt)}`}</Text>
          </View>
        )}
      </View>

      {(backed || doubt) && <FromMaker source={source} maker={maker} doubt={doubt} />}

      {/* The money, then the chart. */}
      <View style={{ gap: space.md }}>
        {mine ? (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.small}>Put in</Text>
                <Text style={s.big}>{usd(take.investedUsd, { cents: false })}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.small}>{isLive ? 'Worth now' : take.sold ? 'Sold for' : 'Ended at'}</Text>
                <Text style={s.big}>{usd(take.valueUsd, { cents: false })}</Text>
                <Text style={[type.small, tabular, { color: gainTone(g), fontFamily: fonts.bodySemi }]}>{Math.abs(g) < 0.05 ? '' : up ? '+' : '−'}{usd(Math.abs(take.valueUsd - take.investedUsd), { cents: false })} ({signed(g)})</Text>
              </View>
            </View>
            {isLive && <VsMarketLine take={take} />}
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
              <Gain value={g} style={s.bigGain} />
              <Text style={type.small}>{isLive ? 'Total return' : 'Final return'}</Text>
            </View>
            {isLive && <VsMarketLine take={take} />}
            {isLive && <Stake take={take} />}
          </View>
        )}

        {/* A day-old call has nothing to draw yet: a flat line would only look broken. */}
        {young ? (
          <Text style={type.meta}>The chart starts tomorrow.</Text>
        ) : (
          <CallChart take={take} marks={ddMarks} updates={backed || doubt ? source?.updates : undefined} maker={maker} />
        )}
      </View>

      {isLive ? (
        <>
          {mine && !doubt && (() => {
            const stop = checkStops({
              investedUsd: take.investedUsd,
              valueUsd: take.valueUsd,
              peakValueUsd: Math.max(take.valueUsd, ...take.history),
              protectGains: Boolean(take.autopilot.protectGains),
              takeProfitPct: take.autopilot.takeProfitPct,
              stopLossPct: take.autopilot.stopLossPct,
            });
            if (!stop) return null;
            const good = stop.kind === 'take_profit';
            return (
              <View style={[s.exit, { backgroundColor: good ? colors.gainSoft : colors.lossSoft }]} accessibilityRole="alert">
                <Text style={[type.h3, { color: good ? colors.gain : colors.loss }]}>{good ? 'Your target is hit' : 'Your exit is hit'}</Text>
                <Text style={type.small}>{stop.message}. The agent won’t sell without you.</Text>
                <Button label={`Sell for ${usd(take.valueUsd)}`} onPress={() => setSheet('confirm')} style={{ height: 44, marginTop: space.sm }} />
              </View>
            );
          })()}

          {/* The agent's daily read: the first thing a person with money in it wants. */}
          <PlayingOut take={take} read={read} theirs={doubt} falsifierLabel={doubt || !mine ? wrongIf : 'You’re wrong if'} fresh={own ? fresh : undefined} />
          {!desktop && holdsSection}
          {/* Yours to manage: the agent sits right under what it manages. */}
          {!desktop && askSection}
          <Thinking take={take} title={doubt ? 'Their thinking' : 'The thinking'} wrongLabel={mine && !doubt ? 'You’re wrong if' : wrongIf} />

          {mine ? (
            <Backers take={(backed || doubt) && source ? source : take} mine={own} yes={yes} faces={faces} followed={followed} />
          ) : (
            // Who's behind it, in one group: the maker, how people lean, who's backing.
            <Group>
              <Row first onPress={() => router.push(`/maker/${take.authorHandle}`)} accessibilityLabel={`@${take.authorHandle}, ${recordLabel(rec)}`}>
                <Avatar name={take.authorHandle} size={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.rowTitle, oneLine]} numberOfLines={1}>@{take.authorHandle}</Text>
                  <Text style={[type.meta, oneLine, tabular]} numberOfLines={1}>{recordLabel(rec)} · {usd(makerEarnings(take.authorHandle, [take]), { cents: false })} earned</Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.faint} />
              </Row>
              {yes !== null && <View style={s.splitRow}><Split yes={yes} /></View>}
              <Row accessibilityLabel={`${take.copies.toLocaleString()} backing`}>
                <View style={{ flex: 1 }}><AvatarStack names={followed.length ? followed : faces} label={followed.length ? `Backing this: ${followed.map((h) => `@${h}`).join(', ')}${take.copies > followed.length ? ` and ${(take.copies - followed.length).toLocaleString()} others` : ''}` : take.copies === 0 ? 'No one backing it yet' : `${take.copies.toLocaleString()} backing`} /></View>
              </Row>
            </Group>
          )}

          {/* The maker posts updates on their own live call; backers and doubters read theirs. */}
          {backed || doubt ? (
            source ? <TakeUpdates take={source} canPost={false} onPost={() => {}} /> : null
          ) : (
            <TakeUpdates take={take} canPost={own} onPost={(text) => addTakeUpdate(take.id, text)} />
          )}

          {/* Comments sit on the maker's call, so backers and doubters share one thread. On your own call you post Updates instead; others' comments still show. */}
          {(backed || doubt) && !source ? null : <Comments take={(backed || doubt) && source ? source : take} compose={!own} />}

          {mine && <History take={take} events={myEvents} />}
          {mine && <WhatIf holdings={take.portfolio.holdings} />}
          {!mine && <MoreCalls take={take} pool={others} />}
        </>
      ) : (
        <>
          <Recap take={take} rows={SAMPLE_ENTRIES.has(take.id) ? rows : undefined} read={read} mine={own} />
          <Thinking take={take} title={own ? 'What you said' : 'What they said'} wrongLabel={own ? 'You said you’re wrong if' : 'They said they’re wrong if'} />
          {!desktop && holdsSection}
          {mine && <History take={take} events={myEvents} />}
          {!own && <MoreCalls take={take} pool={others} />}
        </>
      )}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      {/* Desktop: the actions sit at the top of the right column instead of floating over the page. */}
      <Screen footer={desktop ? undefined : footer} wide={desktop}>
        <TopBar
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              {!mine && isLive && (
                <Pressable
                  onPress={() => toggleWatch(take.id)}
                  hitSlop={6}
                  style={({ pressed }) => [s.watch, pressed && s.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={watched ? 'Stop watching' : 'Watch this call'}
                  accessibilityState={{ selected: watched }}
                >
                  <Icon name="star" size={14} color={watched ? colors.accent : colors.ink} weight={watched ? 'fill' : 'regular'} />
                  <Text style={[s.watchText, watched && { color: colors.accent }]}>{watched ? 'Watching' : 'Watch'}</Text>
                </Pressable>
              )}
              <Pressable onPress={share} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="Share">
                <Icon name="share" size={18} />
              </Pressable>
              {mine && isLive && (
                <Pressable onPress={() => setSheet('menu')} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="More options">
                  <Icon name="more" size={20} />
                </Pressable>
              )}
            </View>
          }
        />
        <OfflineBanner style={{ marginTop: -space.md }} />

        {desktop ? (
          <TwoColumn
            main={content}
            rail={
              <>
                {footer}
                {holdsSection}
                {askSection}
              </>
            }
          />
        ) : content}
      </Screen>

      <Toast message={toast} />
      {mine && isLive && (
        <>
          <Sheet visible={sheet === 'menu'} onClose={() => setSheet(null)} label="Call options">
            <Group>
              {doubt ? (
                <SheetItem first label="Double down" hint="A doubt can’t be doubled. Doubt the call again from its page to add more." tone="muted" onPress={() => { setSheet(null); if (source) router.push(`/take/${source.id}`); }} />
              ) : canDouble ? (
                <SheetItem first label="Double down" hint="Put more into the same holdings" onPress={() => setSheet('double')} />
              ) : (
                <SheetItem first label="Double down" hint="Closes 7 days before the end" tone="muted" onPress={() => {}} />
              )}
              {!doubt && <SheetItem label="Edit guardrails" hint={guardrailSummary(take.autopilot)} onPress={() => { setSheet(null); router.push(`/take/autopilot?id=${encodeURIComponent(take.id)}`); }} />}
              <SheetItem label="Sell" hint="All of it, or part" tone="loss" onPress={() => setSheet('confirm')} />
            </Group>
            <Button label="Cancel" variant="secondary" onPress={() => setSheet(null)} />
          </Sheet>
          <SellSheet visible={sheet === 'confirm'} take={take} onClose={() => setSheet(null)} onSell={sell} />
          {!doubt && canDouble && <DoubleDownSheet take={take} cash={cash} visible={sheet === 'double'} onClose={() => setSheet(null)} onConfirm={confirmDouble} onAddMoney={(need) => { resumeDouble.current = true; setSheet(null); router.push(`/add-money?amount=${need}`); }} />}
        </>
      )}
    </View>
  );
}

/** Sell all or part: the amount, then what you get back, what of it you put in and what's left. */
function SellSheet({ visible, take, onClose, onSell }: { visible: boolean; take: Take; onClose: () => void; onSell: (amount: number) => void }) {
  const worth = take.valueUsd;
  const all = wholeDollars(worth);
  const [pick, setPick] = useState(all);
  // Opening again starts at All.
  useEffect(() => {
    if (visible) setPick(all);
  }, [visible, all]);
  // "All" is the whole value to the cent; a typed amount over it is too much.
  const whole = pick >= all;
  const amount = whole ? worth : pick;
  const over = pick > all;
  const cost = take.investedUsd * (amount / worth);
  const change = amount - cost;
  const ofIt = whole ? '' : ' of it';
  return (
    <Sheet visible={visible} onClose={onClose} title={`Sell ${takeTitle(take)}`}>
      <AmountPicker
        // Percent chips sell that share to the cent; Other takes whole dollars.
        options={[0.25, 0.5].map((f) => Math.round(worth * f * 100) / 100).filter((a) => a >= 1)}
        value={pick}
        onChange={setPick}
        max={worth}
        onAddMoney={null}
        label={(a, isAll) => (isAll ? `All · ${usd(worth, { cents: true })}` : `${Math.round((a / worth) * 100)}%`)}
        limit={`It’s worth ${usd(worth, { cents: true })}.`}
      />
      {amount > 0 && !over && (
        <Text style={[type.body, tabular]}>
          You get {usd(amount, { cents: true })} in cash. You put in {usd(cost, { cents: true })}{ofIt}
          {Math.abs(change) >= 0.005 ? `, so that’s ${change > 0 ? 'a gain' : 'a loss'} of ${usd(Math.abs(change), { cents: true })}.` : '.'} {whole ? 'The call ends and stays in your record as Sold.' : 'The rest stays invested.'}
        </Text>
      )}
      <MoneyButton variant="danger" label={amount > 0 && !over ? `Sell ${usd(amount, { cents: true })}` : 'Choose an amount'} disabled={!(amount > 0) || over} onPress={() => onSell(amount)} />
      <Button label="Cancel" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  splitRow: { paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  iconBtn: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, color: colors.ink },
  quote: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.muted },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  metaQuiet: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gain },
  big: { fontFamily: fonts.headingSemi, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: colors.ink, fontVariant: ['tabular-nums'] },
  bigGain: { fontFamily: fonts.headingSemi, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  exit: { gap: space.xs, borderRadius: radius.lg, padding: space.lg },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  action: { height: 50, borderRadius: radius.md },
  pressed: { transform: [{ scale: 0.96 }] },
  watch: capsuleStyle(),
  watchText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
});

