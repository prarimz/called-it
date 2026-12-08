import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { track } from '@/lib/telemetry';
import { colors, fonts, space } from '@/lib/theme';

/** Three short cards the first time someone lands on Home. Shown once per browser. */
const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'plus', title: 'Make a call', text: 'Say what you think happens next. Foresia turns it into a basket of real assets.' },
  { icon: 'users', title: 'Back other callers', text: 'Believe a call to put money behind it. Callers earn when you back them.' },
  { icon: 'bolt', title: 'Your agent watches', text: 'It checks your calls every 30 minutes and asks before big changes.' },
];
const KEY = 'foresia.tourDone';

function seen(): boolean {
  try {
    return Platform.OS !== 'web' || globalThis.localStorage?.getItem(KEY) === '1';
  } catch {
    return true;
  }
}
function markSeen() {
  try {
    globalThis.localStorage?.setItem(KEY, '1');
  } catch {
    // ignore
  }
}

export function FirstRunTour() {
  const [open, setOpen] = useState(() => !seen());
  const [i, setI] = useState(0);
  if (!open) return null;
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const close = (how: 'done' | 'skipped') => {
    markSeen();
    track(how === 'done' ? 'tour_done' : 'tour_skipped');
    setOpen(false);
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => close('skipped')}>
      <View style={s.scrim}>
        <View style={s.sheet} accessibilityViewIsModal>
          <View style={s.icon}><Icon name={step.icon} size={22} color={colors.white} /></View>
          <Text style={s.title} accessibilityRole="header">{step.title}</Text>
          <Text style={s.text}>{step.text}</Text>
          <View style={s.dots}>
            {STEPS.map((_, n) => <View key={n} style={[s.dot, n === i && s.dotOn]} />)}
          </View>
          <View style={s.row}>
            <Pressable onPress={() => close('skipped')} hitSlop={10} accessibilityRole="button" style={({ pressed }) => [s.skip, pressed && { opacity: 0.6 }]}>
              <Text style={s.skipText}>Skip</Text>
            </Pressable>
            <Pressable onPress={() => (last ? close('done') : setI(i + 1))} accessibilityRole="button" style={({ pressed }) => [s.next, pressed && { transform: [{ scale: 0.97 }] }]}>
              <Text style={s.nextText}>{last ? 'Get started' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'flex-end', padding: space.lg },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.card, borderRadius: 28, padding: space.xl, gap: space.md, marginBottom: space.lg },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  title: { fontFamily: fonts.bodyBold, fontSize: 22, letterSpacing: -0.4, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.muted },
  dots: { flexDirection: 'row', gap: 6, marginTop: space.xs },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  dotOn: { width: 18, backgroundColor: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  skip: { height: 44, justifyContent: 'center' },
  skipText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted },
  next: { height: 48, paddingHorizontal: 24, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  nextText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
});
