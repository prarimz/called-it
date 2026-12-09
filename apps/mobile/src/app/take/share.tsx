import type { Take } from '@called-it/shared';
import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Button, Group, ModalHeader, Screen } from '@/components/ui';
import { Toast, type ToastTone } from '@/components/Toast';
import { CARD_STYLES, ShareCard, type CardStyle } from '@/components/ShareCard';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { makerOf, verdictOf } from '@/lib/perf';
import { allTakes } from '@/lib/newsReads';
import { gainPct, shortDate, usd } from '@/lib/format';
import { holdingName } from '@/lib/assetInfo';
import { isSignedInSync, saveTake, uploadCardImage } from '@/lib/sync';
import { renderCardPng, saveCardImage } from '@/lib/cardImage';
import { colors, fonts, radius, space, type } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

const SITE = 'https://called-it.starboydotsolutions.workers.dev';
const pressedScale = { transform: [{ scale: 0.96 }] };

/** Share a call: a designed card, a link, and one tap to post it. */
function ShareTakeScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const store = useStore();
  // A doubt's slip says who doubts whom.
  const againstOf = (t: Take) => (t.side === 'short' && store.user ? { by: store.user.handle, maker: makerOf(t, allTakes(store)) } : undefined);
  const { takes, trending, resolved } = useStore();
  const take = useMemo(() => [...takes, ...trending, ...resolved].find((t) => t.id === id), [takes, trending, resolved, id]);
  const [style, setStyle] = useState<CardStyle>('paper');
  const [toast, setToast] = useState<string | null>(null);
  const [tone, setTone] = useState<ToastTone>('ok');
  const say = (text: string, t: ToastTone = 'ok') => {
    setTone(t);
    setToast(text);
  };

  // Save the call to your account and upload the card image (debounced while shuffling styles).
  const publishMine = Boolean(take && takes.some((t) => t.id === take.id) && isSignedInSync());
  useEffect(() => {
    if (!take || !publishMine) return;
    const timer = setTimeout(async () => {
      if (!(await saveTake(take))) return;
      const png = await renderCardPng(take, style, againstOf(take));
      if (png) await uploadCardImage(take.id, png);
    }, 600);
    return () => clearTimeout(timer);
  }, [take, style, publishMine]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  if (!take) {
    return (
      <Screen>
        <Text style={type.h2}>This call isn’t here anymore</Text>
        <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SITE;
  const mine = takes.some((t) => t.id === take.id);
  // Your own call, signed in: a /t/ link with a preview image. Samples open in the app directly.
  const canPublish = mine && isSignedInSync();
  const link = canPublish ? `${origin}/t/${take.id}` : `${origin}/take/${take.id}`;
  const settled = take.status !== 'live';
  const called = verdictOf(take);
  const fg = gainPct(take.investedUsd, take.valueUsd);
  const doubt = take.side === 'short';
  const maker = makerOf(take, allTakes(store));
  const final = `${fg >= 0 ? '+' : '−'}${Math.abs(fg).toFixed(1)}%`;
  const text = settled
    ? mine
      ? `${called ? 'Called it' : 'Missed this one'}: ${takeTitle(take)}, ${final}${take.marketPct !== undefined ? ` (S&P ${take.marketPct >= 0 ? '+' : '−'}${Math.abs(take.marketPct).toFixed(1)}%)` : ''}.`
      : `@${take.authorHandle} ${called ? 'called it' : 'missed'}: ${takeTitle(take)}, ${final}.`
    : doubt && mine
      ? `I'm doubting @${maker}'s call: ${takeTitle(take)}.`
      : mine
        ? `I'm calling it: ${takeTitle(take)}. ${take.text}`
        : `${takeTitle(take)} by @${take.authorHandle} on Foresia`;
  const title = settled ? (mine ? 'Share your result' : 'Share this result') : 'Share';

  const copyLink = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      if (!nav?.clipboard) throw new Error('no clipboard');
      await nav.clipboard.writeText(link);
      say('Link copied');
    } catch {
      say('Couldn’t copy. Long-press the link instead.', 'error');
    }
  };
  const shareMore = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      if (Platform.OS === 'web') {
        if (!nav?.share) return copyLink();
        await nav.share({ text, url: link });
      } else {
        await Share.share({ message: `${text} ${link}` });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') say('Couldn’t open sharing', 'error');
    }
  };
  const saveImage = async () => {
    if (!(await saveCardImage(take, style, againstOf(take)))) say('Saving images works on the web for now.', 'info');
  };
  const shuffle = () => setStyle((s) => CARD_STYLES[(CARD_STYLES.indexOf(s) + 1) % CARD_STYLES.length]);
  // Opened from a link there may be nothing to go back to: fall back to the call.
  const done = () => (router.canGoBack() ? router.back() : router.replace(`/take/${take.id}`));

  if (fresh) return <Confirmation take={take} maker={maker} />;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <ModalHeader title={title} onClose={done} closeSide="right" />

        <ShareCard take={take} style={style} against={againstOf(take)} />


        <View style={{ gap: space.sm }}>
          {/* One primary: the phone's own share sheet (copies the link where there isn't one). */}
          <Pressable onPress={shareMore} accessibilityRole="button" style={({ pressed }) => [s.x, pressed && pressedScale]}>
            <Text style={s.xText}>{settled ? (mine ? 'Share your result' : 'Share this result') : doubt && mine ? 'Share your doubt' : mine ? 'Share your call' : 'Share this call'}</Text>
          </Pressable>
        </View>

        {/* Everything else, quietly. */}
        <View style={s.tertiary}>
          <Pressable onPress={copyLink} accessibilityRole="button" style={({ pressed }) => [s.tertiaryBtn, pressed && { opacity: 0.6 }]}>
            <Text style={s.tertiaryText}>Copy link</Text>
          </Pressable>
          <Text style={s.dotSep} importantForAccessibility="no" accessibilityElementsHidden>·</Text>
          <Pressable onPress={shuffle} accessibilityRole="button" accessibilityLabel="Change card style" style={({ pressed }) => [s.tertiaryBtn, pressed && { opacity: 0.6 }]}>
            <Text style={s.tertiaryText}>Change style</Text>
          </Pressable>
          {Platform.OS === 'web' && (
            <>
              <Text style={s.dotSep} importantForAccessibility="no" accessibilityElementsHidden>·</Text>
              <Pressable onPress={saveImage} accessibilityRole="button" style={({ pressed }) => [s.tertiaryBtn, pressed && { opacity: 0.6 }]}>
                <Text style={s.tertiaryText}>Save image</Text>
              </Pressable>
            </>
          )}
        </View>
      </Screen>

      <Toast message={toast} tone={tone} />
    </View>
  );
}

/**
 * Right after putting money in: says the order went through and what you now hold. Your own
 * call offers to share it; a back never does (the call is someone else's).
 */
function Confirmation({ take, maker }: { take: Take; maker: string }) {
  const doubt = take.side === 'short';
  const backing = Boolean(take.copiedFromId) && !doubt;
  const title = doubt ? `You’re doubting @${maker}` : backing ? `You’re backing @${maker}` : 'You’re invested';
  const held = take.portfolio.holdings.filter((h) => h.assetId !== 'usd').sort((a, b) => b.weight - a.weight).map((h) => holdingName(h.assetId));
  const cash = take.portfolio.holdings.find((h) => h.assetId === 'usd')?.weight ?? 0;
  const agent = doubt
    ? 'Follows the call’s mix, the other way'
    : backing
      ? `Keeps your copy in line with @${maker}’s`
      : take.autopilot.enabled
        ? `On${take.autopilot.askBeforeBigMoves ? ', asks before moves over 10%' : ''}`
        : 'Off';
  const rows: [string, string][] = [
    [takeTitle(take), usd(take.investedUsd, { cents: true })],
    ...(backing || doubt ? [] : [['Holdings', `${held.join(', ')}${cash > 0 ? ` + ${cash}% cash` : ''}`] as [string, string]]),
    ['Ends', shortDate(take.resolvesAt)],
    ['Agent', agent],
  ];
  const open = () => router.replace(`/take/${take.id}`);
  return (
    <Screen
      footer={
        <View style={{ gap: space.sm }}>
          {!backing && <Button label={doubt ? 'Share your doubt' : 'Share your call'} variant="secondary" onPress={() => router.replace(`/take/share?id=${take.id}`)} />}
          <Button label="Done" onPress={open} />
        </View>
      }
    >
      <ModalHeader title="" onClose={open} closeSide="right" />
      <View style={{ gap: space.xs }}>
        <Text style={type.h2} accessibilityRole="header">{title}</Text>
        <Text style={type.small}>{doubt ? `It gains if @${maker}’s call falls, and can’t lose more than you put in.` : 'Your money is in. The agent checks the call every 30 minutes.'}</Text>
      </View>
      <Group>
        {rows.map(([label, value], i) => (
          <View key={label} style={[s.row, i > 0 && s.divider]}>
            <Text style={[s.rowLabel, i === 0 && { color: colors.ink }]} numberOfLines={i === 0 ? 2 : 1}>{label}</Text>
            <Text style={s.rowValue} numberOfLines={3}>{value}</Text>
          </View>
        ))}
      </Group>
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, paddingHorizontal: space.lg, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.muted, flexShrink: 1 },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, textAlign: 'right', flexShrink: 1, maxWidth: '62%', fontVariant: ['tabular-nums'] },
  x: { height: 50, borderRadius: radius.lg, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  xText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.onPrimary },
  tertiary: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs, marginTop: -space.xs },
  tertiaryBtn: { minHeight: 44, paddingHorizontal: space.sm, justifyContent: 'center' },
  tertiaryText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
  dotSep: { color: colors.faint, fontSize: 14 },
});

// Shares your own calls: sign in first.
export default function ShareTake() {
  const gate = useRequireSignIn();
  return gate ?? <ShareTakeScreen />;
}
