import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';
import { Button } from './ui';
import { track } from '@/lib/telemetry';
import { colors, space, type } from '@/lib/theme';

/** Three short cards the first time a new account lands on an empty Home. Shown once per browser. */
const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'plus', title: 'Make a call', text: 'Say what you think happens next. Foresia turns it into a basket of real assets.' },
  { icon: 'users', title: 'Back other callers', text: 'Put money behind someone else’s call, or follow the people who are often right.' },
  { icon: 'bolt', title: 'Your agent watches', text: 'It checks your calls every 30 minutes and asks before big changes.' },
];
const KEY = 'foresia.tourDone';

/** Whether the tour has been seen (it opens on an empty Home until then). */
export function seen(): boolean {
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
    <Sheet visible onClose={() => close('skipped')} label="Getting started">
      <View style={s.icon}><Icon name={step.icon} size={18} color={colors.accent} /></View>
      <Text style={type.h2} accessibilityRole="header">{step.title}</Text>
      <Text style={type.small}>{step.text}</Text>
      <View style={s.dots}>
        {STEPS.map((_, n) => <View key={n} style={[s.dot, n === i && s.dotOn]} />)}
      </View>
      <View style={s.row}>
        <Button label="Skip" variant="ghost" onPress={() => close('skipped')} style={{ flex: 1 }} />
        <Button label={last ? 'Get started' : 'Next'} onPress={() => (last ? close('done') : setI(i + 1))} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lineStrong },
  dotOn: { width: 18, backgroundColor: colors.accent },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
});
