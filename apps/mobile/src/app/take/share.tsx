import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Button, ModalHeader, Screen, goBack } from '@/components/ui';
import { Toast, type ToastTone } from '@/components/Toast';
import { Icon } from '@/components/Icon';
import { CARD_STYLES, ShareCard, type CardStyle } from '@/components/ShareCard';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { makerOf, verdictOf } from '@/lib/perf';
import { allTakes } from '@/lib/newsReads';
import { gainPct, shortDate } from '@/lib/format';
import { isSignedInSync, saveTake, uploadCardImage } from '@/lib/sync';
import { renderCardPng, saveCardImage } from '@/lib/cardImage';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

const SITE = 'https://called-it.starboydotsolutions.workers.dev';
const pressedScale = { transform: [{ scale: 0.96 }] };

/** Share a call: a designed card, a link, and one tap to post it. */
function ShareTakeScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const store = useStore();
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
      const png = await renderCardPng(take, style);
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
  const title = fresh ? (doubt ? `You’re doubting @${maker}` : 'Your call is live') : settled ? (mine ? 'Share your result' : 'Share this result') : 'Share';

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
  const postOnX = () => {
    const url = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`;
    Linking.openURL(url).catch(() => say('Couldn’t open X', 'error'));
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
    if (!(await saveCardImage(take, style))) say('Saving images works on the web for now.', 'info');
  };
  const shuffle = () => setStyle((s) => CARD_STYLES[(CARD_STYLES.indexOf(s) + 1) % CARD_STYLES.length]);
  const done = () => (fresh ? router.replace('/home') : router.back());

  return (
    <View style={{ flex: 1 }}>
      <Screen footer={fresh ? <Button label="Done" variant="secondary" onPress={done} /> : undefined}>
        <ModalHeader title={title} onClose={done} closeSide="right" />

        <ShareCard take={take} style={style} />

        {fresh ? (
          <Text style={[type.small, { textAlign: 'center' }]}>
            {doubt
              ? `It gains if @${maker}’s call falls, and can’t lose more than you put in. It settles ${shortDate(take.resolvesAt)}.`
              : `The agent checks it every 30 minutes. You’ll see its first news read tomorrow.`}
          </Text>
        ) : null}

        <View style={{ gap: space.sm }}>
          {/* One primary: the phone's own share sheet (copies the link where there isn't one). */}
          <Pressable onPress={shareMore} accessibilityRole="button" style={({ pressed }) => [s.x, pressed && pressedScale]}>
            <Text style={s.xText}>{settled ? (mine ? 'Share your result' : 'Share this result') : doubt && mine ? 'Share your doubt' : mine ? 'Share your call' : 'Share this call'}</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Pressable onPress={postOnX} accessibilityRole="button" accessibilityLabel="Post on X" style={({ pressed }) => [s.more, pressed && pressedScale]}>
              <Text style={s.moreText}>Post on X</Text>
            </Pressable>
            <Pressable onPress={copyLink} accessibilityRole="button" accessibilityLabel="Copy link" style={({ pressed }) => [s.more, pressed && pressedScale]}>
              <Icon name="copy" size={17} color={colors.ink} />
              <Text style={s.moreText}>Copy link</Text>
            </Pressable>
          </View>
          <Text style={[s.link, oneLine]} numberOfLines={1} ellipsizeMode="middle" selectable>{link.replace(/^https?:\/\//, '')}</Text>
        </View>

        <View style={s.tertiary}>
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

const s = StyleSheet.create({
  x: { height: 50, borderRadius: radius.lg, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  xText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.onPrimary },
  more: { flex: 1, height: 48, paddingHorizontal: 18, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  link: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted, textAlign: 'center', marginTop: space.xs },
  tertiary: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs, marginTop: -space.sm },
  tertiaryBtn: { minHeight: 44, paddingHorizontal: space.sm, justifyContent: 'center' },
  tertiaryText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.muted },
  dotSep: { color: colors.faint, fontSize: 14 },
});

// Shares your own calls: sign in first.
export default function ShareTake() {
  const gate = useRequireSignIn();
  return gate ?? <ShareTakeScreen />;
}
