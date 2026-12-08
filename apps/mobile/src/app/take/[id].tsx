import { useEffect, useMemo, useState } from 'react';
import { glassStyle } from '@/components/Glass';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { assetById, checkStops, RULES, type Holding, type Take } from '@called-it/shared';
import { Avatar, AvatarStack, Badge, Button, ChunkyButton, Gain, Screen, TopBar, Verdict } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { AssetLogo, CallLogo } from '@/components/AssetLogo';
import { ThemeBar, ThemeList } from '@/components/Themes';
import { WhatIf } from '@/components/WhatIf';
import { CallChart } from '@/components/CallChart';
import { guardrailSummary } from '@/components/Guardrails';
import { TakeUpdates } from '@/components/TakeUpdates';
import { Comments } from '@/components/Comments';
import { AskAgent } from '@/components/AskAgent';
import { groupThemes, takeTitle } from '@/lib/themes';
import { Icon } from '@/components/Icon';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { believePct, callProgress, daysLeft, timeLeft, topicOf } from '@/lib/topics';
import { makerEarnings, makerRecord, recordLabel, takeEarnings } from '@/lib/rewards';
import { gainPct, horizonLabel, shortDate, usd } from '@/lib/format';
import { fetchTake } from '@/lib/sync';
import { useDesktop } from '@/lib/layout';
import { TwoColumn } from '@/components/SidePanel';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

const BACKERS = ['Maya', 'Devon', 'Priya', 'Sam', 'Leo', 'Ana', 'Kai', 'Noor'];
const balance: TextStyle = Platform.OS === 'web' ? ({ textWrap: 'balance' } as TextStyle) : {};
const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export default function TakeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { takes, trending, resolved, remote, cacheTake, copyTake, resetDraft, updateDraft, sellTake, refreshValues, addTakeUpdate, setTakeHoldings, watching, toggleWatch } = useStore();
  const desktop = useDesktop();
  const take = useMemo(() => [...takes, ...trending, ...resolved].find((t) => t.id === id) ?? remote[id], [takes, trending, resolved, remote, id]);
  // For a backed call: the caller's original, if we have it loaded.
  const source = useMemo(() => {
    const from = take?.copiedFromId;
    return from ? ([...trending, ...resolved].find((t) => t.id === from) ?? remote[from]) : undefined;
  }, [take?.copiedFromId, trending, resolved, remote]);
  const [looking, setLooking] = useState(!take);
  const believeTake = useBelieve();
  useEffect(() => {
    void refreshValues();
    const timer = setInterval(() => void refreshValues(), 60_000);
    return () => clearInterval(timer);
  }, [refreshValues]);
  // Not one of ours or a sample: it's a shared link, so fetch it from the server.
  useEffect(() => {
    if (take) return setLooking(false);
    let live = true;
    fetchTake(id).then((t) => {
      if (!live) return;
      if (t) cacheTake(t);
      setLooking(false);
    });
    return () => {
      live = false;
    };
  }, [id, take, cacheTake]);
  const mine = takes.some((t) => t.id === id);
  const [confirmSell, setConfirmSell] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // "Why this?": which holding's reason is open.
  const [openLeg, setOpenLeg] = useState<string | null>(null);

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
  const live = take.status === 'live';
  const topic = topicOf(take);
  const yes = believePct(take);
  const maker = makerRecord(take.authorHandle);
  const themes = groupThemes(take.portfolio.holdings);
  const watched = Boolean(watching[take.id]);

  const believe = () => believeTake(take);
  const doubt = () => {
    resetDraft();
    updateDraft({ text: `I doubt it: ${take.text}` });
    router.push('/take/new');
  };
  const sell = () => {
    if (!confirmSell) return setConfirmSell(true);
    sellTake(take.id);
    router.dismissAll();
    router.replace('/home');
  };

  const footer = !live ? (
    <Button label="Make a call like this" onPress={() => { resetDraft(); updateDraft({ text: take.text }); router.push('/take/new'); }} />
  ) : mine ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Pressable onPress={() => router.push(`/take/share?id=${take.id}`)} style={({ pressed }) => [s.sell, s.share, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="Share">
        <Icon name="share" size={18} color={colors.ink} />
        <Text style={[type.h3, oneLine]} numberOfLines={1}>Share</Text>
      </Pressable>
      <Pressable
        onPress={sell}
        style={({ pressed }) => [s.sell, confirmSell && s.sellConfirm, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityLabel={confirmSell ? `Confirm: sell for ${usd(take.valueUsd)}` : 'Sell'}
        accessibilityHint={confirmSell ? undefined : 'Asks you to confirm'}
      >
        <Text style={[type.h3, oneLine, tabular, { color: confirmSell ? colors.white : colors.loss }]} numberOfLines={1}>{confirmSell ? `Sell for ${usd(take.valueUsd)}` : 'Sell'}</Text>
      </Pressable>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <ChunkyButton tone="believe" label="Believe" onPress={believe} style={s.action} />
      <ChunkyButton tone="doubt" label="Doubt" onPress={doubt} style={s.action} />
    </View>
  );

  const holdsSection = (
        <View style={{ gap: space.md }}>
          <Text style={type.section}>What it holds</Text>
          {themes.length > 1 && (
            <>
              <ThemeBar groups={themes} />
              <ThemeList groups={themes} />
            </>
          )}
          <View style={s.legs}>
            {take.portfolio.holdings.map((h, i) => {
              const a = assetById(h.assetId);
              const name = a?.name ?? h.assetId;
              const open = openLeg === h.assetId;
              return (
                <Pressable
                  key={h.assetId}
                  onPress={() => setOpenLeg(open ? null : h.assetId)}
                  disabled={!h.reason}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${name}, ${h.weight}%. ${open ? h.reason : 'Why this?'}`}
                  style={({ pressed }) => [s.legWrap, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { opacity: 0.75 }]}
                >
                <View style={s.leg}>
                  <AssetLogo id={h.assetId} size={36} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <Text style={[type.h3, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
                      {a && <Text style={[type.small, oneLine, tabular, { fontSize: 12, lineHeight: 16, flexShrink: 0 }]} numberOfLines={1}>{a.class === 'Prediction' ? `${Math.round(a.price * 100)}% chance` : a.class}</Text>}
                    </View>
                    <View style={s.track}>
                      <View style={[s.fill, { width: `${(h.weight / RULES.maxHoldingWeight) * 100}%` }]} />
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 54 }}>
                    <Text style={[type.h3, tabular, { fontFamily: fonts.bodyBold }]}>{h.weight}%</Text>
                    {a && <Gain value={a.change24h} style={{ fontSize: 12 }} />}
                  </View>
                  {h.reason ? <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><Icon name="chevron-right" size={14} color={colors.faint} /></View> : null}
                </View>
                {/* "Why this?": the reason it's in the basket, written when the call was built. */}
                {open && h.reason ? <Text style={s.why}>{h.reason}</Text> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={type.small}>Select a holding to see why it’s in · change is today’s · max {RULES.maxHoldingWeight}% each</Text>
        </View>
  );
  const apply = (h: Holding[]) => setTakeHoldings(take.id, h);
  // Desktop: the chat sits beside the timeline inside the Agent card. Phone: under it.
  const askSection = mine && live && <AskAgent take={take} onApply={apply} split={desktop} />;
  const content = (
    <>
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <CallLogo take={take} size={30} />
            <Text style={[type.small, oneLine, { flexShrink: 1 }]} numberOfLines={1}>{topic?.label ?? 'Idea'} · {mine ? 'Your call' : `@${take.authorHandle}`}</Text>
          </View>
          <Text style={[s.title, balance]} accessibilityRole="header">{takeTitle(take)}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{take.text}</Text>
          {mine && source && differs(take, source) && (
            <Text style={type.small}>Your mix differs from @{source.authorHandle}’s call. Changes to your copy don’t touch theirs.</Text>
          )}
          {live ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={s.liveDot} />
              <Text style={[type.small, tabular, { color: daysLeft(take.resolvesAt) <= 14 ? colors.loss : colors.ink, fontFamily: fonts.bodySemi }]}>{daysLeft(take.resolvesAt) <= 60 ? timeLeft(take.resolvesAt) : `Ends ${shortDate(take.resolvesAt)}`}</Text>
              {take.autopilot.enabled && <Text style={type.small}>· Agent on</Text>}
              {take.practice && <Badge label="Practice" tone="ink" />}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Verdict called={take.status === 'called'} />
              <Text style={type.small}>Settled {shortDate(take.resolvesAt)}</Text>
            </View>
          )}
        </View>

        {/* The money, then the chart. No box: the chart runs edge to edge. */}
        <View style={{ gap: space.md }}>
          {mine ? (
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.small}>Put in</Text>
                <Text style={s.big}>{usd(take.investedUsd)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.small, tabular, { color: up ? colors.gain : colors.loss }]}>Worth now {up ? '+' : '−'}{usd(Math.abs(take.valueUsd - take.investedUsd))}</Text>
                <Text style={[s.big, { color: up ? colors.gain : colors.loss }]}>{usd(take.valueUsd)}</Text>
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
              <Gain value={g} style={{ fontSize: type.display.fontSize, lineHeight: type.display.lineHeight, letterSpacing: type.display.letterSpacing }} />
              <Text style={type.small}>{live ? 'since called' : 'final result'}</Text>
            </View>
          )}

          <CallChart take={take} />
        </View>

        {mine && live && (() => {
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

        {mine && live && (() => {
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
              <Button label={`Sell for ${usd(take.valueUsd)}`} onPress={sell} style={{ height: 44, marginTop: space.sm }} />
            </View>
          );
        })()}

        {desktop && askSection}

        {/* The reasoning comes first: it's what makes a call more than a bet. */}
        <View style={{ gap: space.md }}>
          <Text style={type.section}>The thinking</Text>
          <Text style={[type.body, { color: colors.ink }]}>{take.portfolio.idea ?? take.portfolio.thesis}</Text>
          {take.portfolio.chat ? <Text style={type.small}>Built after asking: {take.portfolio.chat.question} · {take.portfolio.chat.answer}</Text> : null}
          <View style={s.falsifier}>
            <Text style={[type.label, { color: colors.loss }]}>Wrong if</Text>
            <Text style={type.body}>{take.portfolio.falsifier}</Text>
          </View>
          <Text style={type.small}>{horizonLabel(take.portfolio.horizon)} · {take.portfolio.risk} · called {shortDate(take.createdAt)}</Text>
        </View>

        <View style={{ gap: space.sm }}>
          <View style={s.split} accessible accessibilityLabel={`${yes}% believe, ${100 - yes}% doubt`}>
            <View style={{ flex: yes, backgroundColor: colors.accent }} />
            <View style={{ flex: 100 - yes, backgroundColor: colors.line }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.small, tabular, { color: colors.accent, fontFamily: fonts.bodySemi }]} importantForAccessibility="no-hide-descendants" aria-hidden>{yes}% believe</Text>
            <Text style={[type.small, tabular, { color: colors.muted, fontFamily: fonts.bodySemi }]} importantForAccessibility="no-hide-descendants" aria-hidden>{100 - yes}% doubt</Text>
          </View>
          <AvatarStack names={take.copies > 0 ? BACKERS.slice(take.copies % 4) : []} label={take.copies > 0 ? `${take.copies.toLocaleString()} backing this call` : 'No one backing it yet'} />
        </View>

        {mine && !take.copiedFromId ? (
          <View style={[s.maker, { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }]}>
            <Text style={type.h3}>Your earnings</Text>
            <Text style={s.makerEarned}>{usd(takeEarnings(take), { cents: true })}</Text>
          </View>
        ) : !mine ? (
          <Pressable onPress={() => router.push(`/maker/${take.authorHandle}`)} accessibilityRole="button" accessibilityLabel={`@${take.authorHandle}, ${recordLabel(maker)}`} style={({ pressed }) => [s.maker, pressed && { opacity: 0.7 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={take.authorHandle} size={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.h3, oneLine]} numberOfLines={1}>@{take.authorHandle}</Text>
                <Text style={[type.small, oneLine, tabular]} numberOfLines={1}>{recordLabel(maker)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={s.makerEarned}>{usd(makerEarnings(take.authorHandle, [take]), { cents: false })}</Text>
                <Text style={[type.small, { fontSize: 12, lineHeight: 16 }]}>earned</Text>
              </View>
            </View>
          </Pressable>
        ) : null}

        {/* Only the maker posts updates, and only on their own live call (not a copy). */}
        <TakeUpdates take={take} canPost={Boolean(mine && live && !take.copiedFromId)} onPost={(text) => addTakeUpdate(take.id, text)} />

        {/* On your own call you post Updates; one box, not two. Others' comments still show. */}
        <Comments take={take} compose={!(mine && live && !take.copiedFromId)} />

        {!desktop && holdsSection}

        <WhatIf holdings={take.portfolio.holdings} />

        {!desktop && askSection}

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
              <Pressable onPress={() => router.push(`/take/share?id=${take.id}`)} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="Share">
                <Icon name="share" size={18} />
              </Pressable>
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
              </>
            }
          />
        ) : content}
      </Screen>

      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  progress: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
  maker: { gap: space.sm, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  makerEarned: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...glassStyle('thin') },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gain },
  big: { fontFamily: fonts.bodyBold, fontSize: 24, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  split: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  legs: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  legWrap: { paddingVertical: 0 },
  why: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted, paddingLeft: 36 + space.md, paddingBottom: space.md, marginTop: -4 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: colors.accent },
  exit: { gap: space.xs, borderRadius: radius.lg, padding: space.lg },
  falsifier: { gap: 4, borderLeftWidth: 2, borderLeftColor: colors.loss, paddingLeft: space.md },
  // Selling is the one destructive action here: red, soft until you tap, solid when it asks you to confirm.
  sell: { flex: 1, height: 50, borderRadius: radius.md, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lossSoft },
  // Believe/Doubt use the same size and corners as Share/Sell.
  action: { height: 50, borderRadius: radius.md },
  // Same flat shape as Sell, neutral fill, so the pair matches.
  share: { backgroundColor: colors.fill },
  sellConfirm: { backgroundColor: colors.loss, borderColor: colors.loss },
  pressed: { transform: [{ scale: 0.96 }] },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 18, ...glassStyle('thin') },
  watching: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  watchText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
});

/** Does a backed copy hold a different mix from the call it copied? */
function differs(copy: Take, source: Take): boolean {
  const a = copy.portfolio.holdings.filter((h) => h.weight > 0);
  const b = source.portfolio.holdings.filter((h) => h.weight > 0);
  if (a.length !== b.length) return true;
  return a.some((h) => b.find((x) => x.assetId === h.assetId)?.weight !== h.weight);
}
