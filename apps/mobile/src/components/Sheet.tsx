import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space, type } from '@/lib/theme';

/**
 * The one bottom sheet: a scrim that closes it, a grab bar, an optional title, and the
 * content padded clear of the home indicator. Used for the ⋯ menu, sell, double down,
 * backers, event details and featured stories.
 */
export function Sheet({ visible, onClose, title, children, label }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; label?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + space.xl }]} accessibilityViewIsModal aria-modal accessibilityLabel={label ?? title}>
        <View style={s.grab} />
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: space.md }} style={{ flexGrow: 0 }}>
          {title ? <Text style={type.h2} accessibilityRole="header">{title}</Text> : null}
          {children}
        </ScrollView>
      </View>
    </Modal>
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

const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.32)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 480, maxHeight: '88%', alignSelf: 'center', width: '100%', backgroundColor: colors.bg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.md, boxShadow: colors.shadowFloat },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: 'center', marginBottom: space.xs },
  item: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.md },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
});
