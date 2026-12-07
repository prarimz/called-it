import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Button, Screen } from '@/components/ui';
import { Toast, type ToastTone } from '@/components/Toast';
import { Icon } from '@/components/Icon';
import { CARD_STYLES, ShareCard, type CardStyle } from '@/components/ShareCard';
import { useStore } from '@/state/store';
import { takeTitle } from '@/lib/themes';
import { isSignedInSync, saveTake, uploadCardImage } from '@/lib/sync';
import { renderCardPng, saveCardImage } from '@/lib/cardImage';
import { colors, fonts, space, type } from '@/lib/theme';

const SITE = 'https://called-it.starboydotsolutions.workers.dev';

/** Share a call: a designed card, a link, and one tap to post it. */
export default function ShareTake() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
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
  const text = mine ? `I'm calling it: ${takeTitle(take)}. ${take.text}` : `${takeTitle(take)} by @${take.authorHandle} on Called It`;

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
        <View style={s.top}>
          <View style={{ width: 22 }} />
          <Text style={s.topTitle}>{fresh ? 'Congrats on your new call' : 'Share this call'}</Text>
          <Pressable onPress={done} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="x" size={22} color={colors.ink} />
          </Pressable>
        </View>

        <ShareCard take={take} style={style} />

        <View style={{ gap: space.sm }}>
          <Pressable onPress={postOnX} accessibilityRole="button" style={({ pressed }) => [s.x, pressed && { transform: [{ scale: 0.98 }] }]}>
            <Text style={s.xText}>Post on X</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Pressable onPress={copyLink} accessibilityRole="button" style={({ pressed }) => [s.more, { flex: 1 }, pressed && { transform: [{ scale: 0.98 }] }]}>
              <Icon name="copy" size={17} color={colors.ink} />
              <Text style={s.moreText}>Copy link</Text>
            </Pressable>
            <Pressable onPress={shareMore} accessibilityRole="button" accessibilityLabel="More ways to share" style={({ pressed }) => [s.more, { flex: 1 }, pressed && { transform: [{ scale: 0.98 }] }]}>
              <Icon name="share" size={17} color={colors.ink} />
              <Text style={s.moreText}>More</Text>
            </Pressable>
          </View>
          <Text style={s.link} numberOfLines={1} selectable>{link.replace(/^https?:\/\//, '')}</Text>
        </View>

        <View style={s.tertiary}>
          <Pressable onPress={shuffle} accessibilityRole="button" hitSlop={10}>
            <Text style={s.tertiaryText}>Change style</Text>
          </Pressable>
          {Platform.OS === 'web' && (
            <>
              <Text style={s.dotSep}>·</Text>
              <Pressable onPress={saveImage} accessibilityRole="button" hitSlop={10}>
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
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  topTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.ink },
  shuffle: { alignSelf: 'center', height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, justifyContent: 'center', marginTop: -space.sm },
  shuffleText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  copy: { height: 50, borderRadius: 12, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  copyText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.white },
  tertiary: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.md },
  tertiaryText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.muted },
  dotSep: { color: colors.faint, fontSize: 14 },
  link: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, textAlign: 'center' },
  x: { height: 50, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  xText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
  more: { height: 46, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 },
  saveImage: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.ink, borderRadius: 10, padding: space.md + 2 },
});
