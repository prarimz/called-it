import { useEffect, useMemo, useState } from 'react';
import { glassStyle } from '@/components/Glass';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import type { Take } from '@called-it/shared';
import { checkStops } from '@called-it/shared';
import { Avatar, Button, ChunkyButton, Gain, Group, Row, Screen, TopBar, Verdict } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { CallLogo } from '@/components/AssetLogo';
import { WhatIf } from '@/components/WhatIf';
import { CallChart } from '@/components/CallChart';
import { guardrailSummary } from '@/components/Guardrails';
import { TakeUpdates } from '@/components/TakeUpdates';
import { AskAgent } from '@/components/AskAgent';
import { Stake } from '@/components/Markets';
import { Sheet, SheetItem } from '@/components/Sheet';
import { Backers, DoubleDownSheet, DoubtTop, Driving, FromMaker, History, Holdings, MoreCalls, PlayingOut, Recap, Thinking, VsMarketLine } from '@/components/CallSections';
import { takeTitle } from '@/lib/themes';
import { Icon } from '@/components/Icon';
import { useStore, DOUBLE_DOWN_TAG } from '@/state/store';
import { useDoubt } from '@/lib/useDoubt';
import { useBelieve } from '@/lib/useBelieve';
import { DEMO_CONTENT } from '@/lib/demo';
import { believePct, callProgress, daysLeft, timeLeft, topicOf } from '@/lib/topics';
import { makerEarnings, makerRecord, recordLabel } from '@/lib/rewards';
import { gainPct, shortDate, usd } from '@/lib/format';
import { fetchTake } from '@/lib/sync';
import { useDesktop } from '@/lib/layout';
import { TwoColumn } from '@/components/SidePanel';
import { holdingPerf, pricesFor, SAMPLE_ENTRIES, sourceOf, verdictOf } from '@/lib/perf';
import { allTakes, useNewsRead } from '@/lib/newsReads';
import { useCallEvents } from '@/lib/events';
import { useLivePrices } from '@/lib/markets';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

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
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  if (!take && looking) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.small}>Loading this call…</Text>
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
  const ddMarks = localEvents.filter((e) => e.takeId === take.id && e.id.includes(DOUBLE_DOWN_TAG) && e.type === 'take.invested').map((e) => ({ at: e.at, label: e.type === 'take.invested' ? `You doubled down ${usd(e.amountUsd, { cents: false })}` : '' }));
  const fresh = Date.now() - Date.parse(take.createdAt) < 86_400_000;
  // Faces are samples (demo only); "people you follow" among them makes the count personal.
  const faces = DEMO_CONTENT && take.copies > 0 ? BACKERS.filter((h) => h !== take.authorHandle && hash(h + take.id) % 3 !== 0) : [];
  const followed = mine ? [] : faces.filter((h) => following[h]).slice(0, 2);
  const settledCalled = verdictOf(take);
  // Other people's calls only, for More from / Similar.
  const others = all.filter((t) => !takes.some((m) => m.id === t.id));

  const believe = () => believeTake(take);
  const doubtThis = () => doubtIt(take);
  const share = () => router.push(`/take/share?id=${take.id}`);
  const nextCall = () => { resetDraft(); router.push('/take/new'); };
  const sell = () => {
    setSheet(null);
    sellTake(take.id);
    router.dismissAll();
    router.replace('/home');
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
      <Button label="Share" icon="share" onPress={share} />
    ) : (
      // Share leads; Double down sits beside it, quieter.
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Double down" variant="secondary" onPress={() => setSheet('double')} style={{ flex: 0.8 }} />
        <Button label="Share" icon="share" onPress={share} style={{ flex: 1 }} />
      </View>
    )
  ) : (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <ChunkyButton tone="believe" label="Believe" onPress={believe} style={s.action} />
      <ChunkyButton tone="doubt" label="Doubt" onPress={doubtThis} style={s.action} />
    </View>
  );

  const holdsSection = <Holdings take={take} />;
  const askSection = mine && isLive && !doubt && (
    <View style={{ gap: space.md }}>
      <AskAgent take={take} onApply={(h) => setTakeHoldings(take.id, h)} />
      <Group>
        <Row first onPress={() => router.push(`/take/autopilot?id=${encodeURIComponent(take.id)}`)} accessibilityLabel={`Guardrails: ${guardrailSummary(take.autopilot)}. Edit`} style={{ minHeight: 52 }}>
          <Icon name="shield" size={18} color={colors.accent} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.rowTitle]}>Guardrails</Text>
            <Text style={[type.meta, oneLine]} numberOfLines={1}>{guardrailSummary(take.autopilot)}</Text>
          </View>
          <Text style={s.edit}>Edit</Text>
        </Row>
      </Group>
    </View>
  );
  const whoLine = doubt ? `Doubting @${maker}` : backed ? `Backing @${maker}` : own ? 'Your call' : `@${take.authorHandle}`;

  const content = (
    <>
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <CallLogo take={take} size={30} />
          <Text style={[type.small, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{topic?.label ?? 'Idea'} · {whoLine}</Text>
        </View>
        <Text style={[s.title, balance]} accessibilityRole="header">{takeTitle(take)}</Text>
        {take.text.trim().toLowerCase() !== takeTitle(take).toLowerCase() && <Text style={type.quote}>“{take.text.trim()}”</Text>}
        {isLive ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={s.liveDot} />
            <Text style={[type.small, tabular, { color: daysLeft(take.resolvesAt) <= 14 ? colors.loss : colors.ink, fontFamily: fonts.bodySemi }]}>{daysLeft(take.resolvesAt) <= 60 ? timeLeft(take.resolvesAt) : `Ends ${shortDate(take.resolvesAt)}`}</Text>
            {mine && !doubt && <Text style={type.small}>· Agent {take.autopilot.enabled ? 'on' : 'off'}</Text>}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Verdict called={Boolean(settledCalled)} />
            <Text style={type.small}>Settled {shortDate(take.resolvesAt)}</Text>
          </View>
        )}
      </View>

      {doubt && <DoubtTop take={take} maker={maker} />}
      {(backed || doubt) && <FromMaker source={source} maker={maker} doubt={doubt} />}

      {/* The money, then the chart. */}
      <View style={{ gap: space.md }}>
        {mine ? (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.small}>Put in</Text>
                <Text style={s.big}>{usd(take.investedUsd)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.small, tabular, { color: up ? colors.gain : colors.loss }]}>{isLive ? 'Worth now' : 'Ended at'} {up ? '+' : '−'}{usd(Math.abs(take.valueUsd - take.investedUsd))}</Text>
                <Text style={[s.big, { color: up ? colors.gain : colors.loss }]}>{usd(take.valueUsd)}</Text>
              </View>
            </View>
            {isLive && <VsMarketLine take={take} mine />}
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
              <Gain value={g} style={{ fontSize: type.display.fontSize, lineHeight: type.display.lineHeight, letterSpacing: type.display.letterSpacing }} />
              <Text style={type.small}>{isLive ? 'since called' : 'final result'}</Text>
            </View>
            {isLive && <VsMarketLine take={take} mine={false} />}
            {isLive && <Stake take={take} />}
          </View>
        )}

        <CallChart take={take} marks={ddMarks} updates={backed || doubt ? source?.updates : undefined} maker={maker} />
      </View>

      {isLive ? (
        <>
          {mine && (() => {
            const p = callProgress(take);
            return (
              <View style={{ gap: 6 }} accessible accessibilityRole="progressbar" accessibilityLabel={`Day ${p.day} of ${p.total}`} accessibilityValue={{ min: 0, max: p.total, now: p.day }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[type.label, tabular, { color: colors.ink }]}>Day {p.day}</Text>
                  <Text style={[type.small, tabular]}>of {p.total}</Text>
                </View>
                <View style={s.progress}><View style={[s.progressFill, { width: `${(p.day / p.total) * 100}%` }]} /></View>
              </View>
            );
          })()}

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
          <PlayingOut take={take} read={read} theirs={doubt} falsifierLabel={doubt ? 'They’re wrong if' : 'You’re wrong if'} fresh={own ? fresh : undefined} />
          <Driving rows={rows} doubt={doubt} />
          <Thinking take={take} title={doubt ? 'Their thinking' : 'The thinking'} wrongLabel={doubt ? 'They’re wrong if' : 'You’re wrong if'} />
          <Backers take={(backed || doubt) && source ? source : take} mine={own} yes={yes} faces={faces} followed={followed} />

          {!mine && (
            <Pressable onPress={() => router.push(`/maker/${take.authorHandle}`)} accessibilityRole="button" accessibilityLabel={`@${take.authorHandle}, ${recordLabel(rec)}`} style={({ pressed }) => [s.maker, pressed && { opacity: 0.7 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Avatar name={take.authorHandle} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.h3, oneLine]} numberOfLines={1}>@{take.authorHandle}</Text>
                  <Text style={[type.small, oneLine, tabular]} numberOfLines={1}>{recordLabel(rec)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={s.makerEarned}>{usd(makerEarnings(take.authorHandle, [take]), { cents: false })}</Text>
                  <Text style={[type.small, { fontSize: 12, lineHeight: 16 }]}>est. earned</Text>
                </View>
              </View>
            </Pressable>
          )}

          {/* The maker posts updates on their own live call; backers and doubters read theirs. */}
          {backed || doubt ? (
            source ? <TakeUpdates take={source} canPost={false} onPost={() => {}} /> : null
          ) : (
            <TakeUpdates take={take} canPost={own} onPost={(text) => addTakeUpdate(take.id, text)} />
          )}

          {!desktop && holdsSection}
          {!desktop && askSection}
          {mine && <History take={take} events={myEvents} />}
          <WhatIf holdings={take.portfolio.holdings} />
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
              {!mine && (
                <Pressable
                  onPress={() => toggleWatch(take.id)}
                  hitSlop={6}
                  style={({ pressed }) => [s.watch, watched && s.watching, pressed && s.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={watched ? 'Stop watching' : 'Watch this call'}
                  accessibilityState={{ selected: watched }}
                >
                  <Icon name={watched ? 'check' : 'plus'} size={14} color={watched ? colors.accent : colors.ink} />
                  <Text style={[s.watchText, watched && { color: colors.accent }]}>{watched ? 'Watching' : 'Watch'}</Text>
                </Pressable>
              )}
              {mine && isLive ? (
                <Pressable onPress={() => setSheet('menu')} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="More options">
                  <Icon name="more" size={20} />
                </Pressable>
              ) : (
                <Pressable onPress={share} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="Share">
                  <Icon name="share" size={18} />
                </Pressable>
              )}
            </View>
          }
        />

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
            <SheetItem label="Share" onPress={() => { setSheet(null); share(); }} />
            {doubt ? (
              <SheetItem label="Double down" hint="A doubt can’t be doubled. Doubt the call again from its page to add more." tone="muted" onPress={() => { setSheet(null); if (source) router.push(`/take/${source.id}`); }} />
            ) : (
              <SheetItem label="Double down" hint="Put more into the same holdings" onPress={() => setSheet('double')} />
            )}
            {!doubt && <SheetItem label="Edit guardrails" hint={guardrailSummary(take.autopilot)} onPress={() => { setSheet(null); router.push(`/take/autopilot?id=${encodeURIComponent(take.id)}`); }} />}
            <SheetItem label="Sell this call" tone="loss" onPress={() => setSheet('confirm')} />
            <Button label="Cancel" variant="secondary" onPress={() => setSheet(null)} />
          </Sheet>
          <SellSheet visible={sheet === 'confirm'} take={take} onClose={() => setSheet(null)} onSell={sell} />
          {!doubt && <DoubleDownSheet take={take} cash={cash} visible={sheet === 'double'} onClose={() => setSheet(null)} onConfirm={confirmDouble} />}
        </>
      )}
    </View>
  );
}

/** Sell confirm: says what you'll get back. */
function SellSheet({ visible, take, onClose, onSell }: { visible: boolean; take: Take; onClose: () => void; onSell: () => void }) {
  const change = take.valueUsd - take.investedUsd;
  return (
    <Sheet visible={visible} onClose={onClose} title={`Sell ${takeTitle(take)}?`}>
      <Text style={[type.body, tabular]}>
        You get {usd(take.valueUsd, { cents: true })} back in your balance. You put in {usd(take.investedUsd, { cents: true })}
        {Math.abs(change) >= 0.005 ? `, so that's ${change > 0 ? 'a gain' : 'a loss'} of ${usd(Math.abs(change), { cents: true })}.` : '.'} The call ends.
      </Text>
      <ChunkyButton tone="loss" label={`Sell for ${usd(take.valueUsd, { cents: true })}`} onPress={onSell} style={[s.action, { flex: 0 }]} />
      <Button label="Cancel" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  progress: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
  maker: { gap: space.sm, padding: space.lg, borderRadius: 18, borderWidth: 1, borderColor: colors.edge, backgroundColor: colors.card },
  makerEarned: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gain },
  big: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  exit: { gap: space.xs, borderRadius: radius.lg, padding: space.lg },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  edit: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  action: { height: 50, borderRadius: radius.md },
  pressed: { transform: [{ scale: 0.96 }] },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 8, ...glassStyle('thin') },
  watching: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  watchText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
});

