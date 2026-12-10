import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from './Brand';
import { colors, space, type } from '@/lib/theme';

const NATIVE = Platform.OS !== 'web';
/** iOS sheet curve in; a quick ease-in out. */
const IN = Easing.bezier(0.32, 0.72, 0, 1);
const OUT = Easing.bezier(0.4, 0, 1, 1);

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((r) => (reduceMotion = r)).catch(() => {});

/**
 * The moving parts of every sheet: the scrim fades, the sheet slides up from below its own
 * height (no fade on the sheet itself), and closing plays it backwards before the Modal goes.
 */
export function SheetFrame({ visible, onClose, children, style, label }: { visible: boolean; onClose: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  const { height: winH } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [h, setH] = useState(0);
  const y = useRef(new Animated.Value(1)).current; // 0 = up, 1 = fully below
  const scrim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setMounted(true);
    else if (mounted) {
      Animated.parallel([
        Animated.timing(y, { toValue: 1, duration: reduceMotion ? 0 : 220, easing: OUT, useNativeDriver: NATIVE }),
        Animated.timing(scrim, { toValue: 0, duration: reduceMotion ? 120 : 180, easing: Easing.linear, useNativeDriver: NATIVE }),
      ]).start(() => {
        setMounted(false);
        setH(0);
      });
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slide in once the sheet has measured itself.
  useEffect(() => {
    if (!visible || !mounted || !h) return;
    y.setValue(1);
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: reduceMotion ? 0 : 300, easing: IN, useNativeDriver: NATIVE }),
      Animated.timing(scrim, { toValue: 1, duration: reduceMotion ? 120 : 220, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
    ]).start();
  }, [visible, mounted, h > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const dist = (h || winH) + 24;
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        onLayout={(e) => setH(e.nativeEvent.layout.height)}
        style={[style, { transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, dist] }) }] }]}
        accessibilityViewIsModal
        aria-modal
        accessibilityLabel={label}
      >
        {children}
      </Animated.View>
    </Modal>
  );
}

/**
 * The one bottom sheet: a scrim that closes it, a grab bar, an optional title, and the
 * content padded clear of the home indicator. Used for the ⋯ menu, sell, double down,
 * backers, event details and featured stories.
 */
export function Sheet({ visible, onClose, title, children, label }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; label?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <SheetFrame visible={visible} onClose={onClose} label={label ?? title} style={[s.sheet, { paddingBottom: insets.bottom + space.xl }]}>
      <View style={s.grab} />
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: space.md }} style={{ flexGrow: 0 }}>
        {title ? <Text style={type.h2} accessibilityRole="header">{title}</Text> : null}
        {children}
      </ScrollView>
    </SheetFrame>
  );
}

/** One row of a sheet's menu, inside a `Group`. `tone="loss"` for Sell; `muted` for something you can't do, with the reason as its hint. */
export function SheetItem({ label, hint, onPress, tone, first }: { label: string; hint?: string; onPress: () => void; tone?: 'loss' | 'muted'; first?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint={hint} style={({ pressed }) => [s.item, !first && s.line, pressed && { backgroundColor: colors.fill }]}>
      <Text style={[type.h3, { color: tone === 'loss' ? colors.loss : tone === 'muted' ? colors.muted : colors.ink }]}>{label}</Text>
      {hint ? <Text style={[type.meta, { marginTop: 2 }]}>{hint}</Text> : null}
    </Pressable>
  );
}

/** Kept for the sign-in sheet's header: the mark, small, above the title. */
export function SheetMark() {
  return <View style={{ marginBottom: space.md }}><BrandMark size={20} color={colors.brand} /></View>;
}

const s = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 480, maxHeight: '88%', alignSelf: 'center', width: '100%', backgroundColor: colors.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.md, boxShadow: colors.shadowSheet },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: 'center', marginBottom: space.xs },
  item: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.md },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
});
