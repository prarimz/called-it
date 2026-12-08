import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CONTENT_MAX, WIDE_MAX, useDesktop } from '@/lib/layout';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { auraFor } from '@/lib/aura';
import { Backdrop, Sheen, glassStyle, useReduceTransparency } from './Glass';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { AssetClass } from '@called-it/shared';
import { colors, fonts, isDark, radius, space, type, oneLine } from '@/lib/theme';
import { Icon, type IconName } from './Icon';

/** Room to leave under scrolling content so the floating tab bar never hides it. */
export const TAB_BAR_SPACE = 96;

const NATIVE_DRIVER = Platform.OS !== 'web';
/** Strong ease-out for UI motion: fast start, soft landing. */
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** Extends a 34-36pt control to a 44pt touch target without changing its look. */
const SLOP_V = { top: 5, bottom: 5, left: 0, right: 0 };

/** Fades its children in once on mount (200ms). Give it a `key` to replay on new content. */
export function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: 200, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start();
  }, [o]);
  return <Animated.View style={[style, { opacity: o }]}>{children}</Animated.View>;
}

function Knob({ on }: { on: boolean }) {
  const x = useRef(new Animated.Value(on ? 20 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: on ? 20 : 0, duration: 180, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER }).start();
  }, [on, x]);
  return <Animated.View style={[s.knob, { transform: [{ translateX: x }] }]} />;
}

export function Screen({ children, footer, scroll = true, padTop = true, tabBar = false, wide = false }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; padTop?: boolean; tabBar?: boolean; /** Wider content column on desktop (Explore's grid). */ wide?: boolean }) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  // On big screens the content sits in a centered column; the tab bar is a sidebar there.
  const column = { width: '100%', maxWidth: wide ? WIDE_MAX : CONTENT_MAX, alignSelf: 'center' } as const;
  if (desktop) tabBar = false;
  // The footer floats over the content (so it scrolls behind the glass); pad by its height.
  const [footerH, setFooterH] = useState(0);
  const body = (
    <View style={[column, { paddingTop: padTop ? insets.top + (desktop ? space.xxl : space.md) : 0, paddingHorizontal: space.xl, paddingBottom: space.xl + (tabBar ? TAB_BAR_SPACE + insets.bottom : 0) + (footer ? footerH : 0), gap: space.xl }]}>
      {children}
    </View>
  );
  const solid = useReduceTransparency();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      {scroll ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {footer && !desktop && (
        <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={[glassStyle('bar', solid), { position: 'absolute', left: 0, right: 0, bottom: 0, borderBottomWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.lg, gap: space.sm }]}>
          {!solid && <Sheen />}
          <View style={[column, { gap: space.sm }]}>{footer}</View>
        </View>
      )}
      {/* Desktop: a floating glass panel as wide as the content column, not a full-width slab. */}
      {footer && desktop && (
        <View pointerEvents="box-none" onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space.xl, paddingBottom: space.lg }}>
          {/* A compact bar, not a full-width slab: centered under the column, or over the right rail on wide pages. */}
          <View pointerEvents="box-none" style={{ width: '100%', maxWidth: (wide ? WIDE_MAX : CONTENT_MAX) - space.xl * 2, alignItems: wide ? 'flex-end' : 'center' }}>
            <View style={[glassStyle('bar', solid), { width: '100%', maxWidth: 420, borderRadius: 24, overflow: 'hidden', padding: space.sm, gap: space.sm }]}>
              {!solid && <Sheen />}
              {footer}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

// With no history (opened from a link, or after a refresh) back() does nothing; go Home instead.
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

export function TopBar({ title, step, onBack = goBack, right }: { title?: string; step?: string; onBack?: (() => void) | null; right?: ReactNode }) {
  return (
    <View style={[s.topBar, { gap: space.sm }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}>
          <Icon name="arrow-left" size={20} />
        </Pressable>
      ) : <View style={{ width: 44 }} />}
      <View style={{ flex: 1, alignItems: 'center' }}>
        {title ? <Text style={[type.h3, oneLine]} numberOfLines={1} accessibilityRole="header">{title}</Text> : null}
        {step ? <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{step}</Text> : null}
      </View>
      {right ?? <View style={{ width: 44 }} />}
    </View>
  );
}

/** Glass search pill with a clear button. 16px input so iOS Safari doesn't zoom on focus. */
export function SearchField({ value, onChangeText, placeholder, accessibilityLabel }: { value: string; onChangeText: (v: string) => void; placeholder: string; accessibilityLabel?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.search, focused && { boxShadow: `0 0 0 2px ${colors.accent}` }]}>
      <Icon name="search" size={17} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={s.searchInput}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="never"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={accessibilityLabel ?? placeholder}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={4} accessibilityRole="button" accessibilityLabel="Clear search" style={({ pressed }) => [s.searchClear, pressed && { opacity: 0.6 }]}>
          <Icon name="x" size={15} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A settled call's outcome: colored "Called it" / "Missed" text, no pill. */
export function Verdict({ called, style }: { called: boolean; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.label, oneLine, { color: called ? colors.gain : colors.loss, flexShrink: 0 }, style]} numberOfLines={1}>{called ? 'Called it' : 'Missed'}</Text>;
}

/** One figure in a stat strip (hit rate, earned...): value over a small label. Profile and caller pages share it. */
export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[s.statValue, oneLine]} numberOfLines={1}>{value}</Text>
      <Text style={[s.statLabel, oneLine]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Top bar for modal screens: centered title and a bare X in a 44pt box on the chosen side. */
export function ModalHeader({ title, onClose, closeSide = 'left' }: { title: string; onClose?: (() => void) | null; closeSide?: 'left' | 'right' }) {
  const close = onClose ? (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [s.modalSide, pressed && { opacity: 0.5 }]}>
      <Icon name="x" size={22} color={colors.ink} />
    </Pressable>
  ) : <View style={s.modalSide} />;
  return (
    <View style={s.modalTop}>
      {closeSide === 'left' ? close : <View style={s.modalSide} />}
      <Text style={[type.h3, oneLine, { flex: 1, textAlign: 'center' }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {closeSide === 'right' ? close : <View style={s.modalSide} />}
    </View>
  );
}

/** `light` and `glass` are for dark screens (welcome): solid white, and see-through white. */
type ButtonVariant = 'primary' | 'ink' | 'secondary' | 'ghost' | 'light' | 'glass';
export function Button({ label, onPress, variant = 'primary', icon, disabled, style, hitSlop, accessibilityLabel, accessibilityHint }: { label: string; onPress?: () => void; variant?: ButtonVariant; icon?: IconName | ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle>; hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number }; accessibilityLabel?: string; accessibilityHint?: string }) {
  const bg = { primary: colors.ink, ink: colors.ink, secondary: undefined, ghost: 'transparent', light: '#FFFFFF', glass: 'rgba(255,255,255,0.10)' }[variant];
  // light/glass live on the always-dark welcome screens, so they use fixed colours.
  const fg = disabled ? colors.muted : variant === 'light' ? '#0E0E10' : variant === 'glass' ? '#FFFFFF' : variant === 'primary' || variant === 'ink' ? colors.white : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        s.button,
        variant === 'secondary' ? glassStyle('thin') : null,
        pressed && !disabled && s.pressed,
        variant === 'ghost' && pressed && !disabled && { backgroundColor: colors.fill },
        bg !== undefined || disabled ? { backgroundColor: disabled ? colors.line : bg } : null,
        variant === 'glass' && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
        style,
      ]}
    >
      {typeof icon === 'string' ? <Icon name={icon as IconName} size={20} color={fg} /> : icon}
      <Text style={[type.h3, s.buttonText, oneLine, { color: fg }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/**
 * Quiet text options with an underline on the chosen one (chart ranges,
 * small settings). One style everywhere, instead of boxed pills.
 */
export function TextTabs<T extends string | number>({ options, value, onChange, size = 13 }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 22 }} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={String(o.key)} onPress={() => onChange(o.key)} hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }} accessibilityRole="tab" accessibilityLabel={o.label} accessibilityState={{ selected: on }} aria-selected={on} style={({ pressed }) => pressed && !on && { opacity: 0.6 }}>
            <Text style={[s.tab, oneLine, { fontSize: size }, on && s.tabOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={SLOP_V}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      aria-pressed={!!selected}
      style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && s.pressed]}
    >
      {icon && <Icon name={icon} size={14} color={selected ? colors.white : colors.ink} />}
      <Text style={[s.chipText, oneLine, selected && { color: colors.white }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Equal-width segmented choice, e.g. By when / How bold. */
export function Segmented<T extends string>({ options, value, onChange, hints }: { options: readonly T[]; value: T; onChange: (v: T) => void; hints?: Partial<Record<T, string>> }) {
  return (
    <View style={s.segment}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} style={({ pressed }) => [s.segmentItem, on && s.segmentOn, pressed && !on && { backgroundColor: colors.fill }]}>
            <Text style={[type.h3, oneLine, { fontSize: 15, color: on ? colors.white : colors.ink }]} numberOfLines={1}>{o}</Text>
            {hints?.[o] ? <Text style={[type.small, { fontSize: 12, lineHeight: 16, color: on ? 'rgba(255,255,255,0.75)' : colors.muted, fontVariant: ['tabular-nums'] }]}>{hints[o]}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Toggle({ value, onChange, label, hint, icon, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; hint?: string; icon?: IconName; disabled?: boolean }) {
  return (
    <Pressable onPress={() => onChange(!value)} disabled={disabled} accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked: value, disabled: !!disabled }} aria-checked={value} aria-disabled={!!disabled} style={[s.toggleRow, disabled && { opacity: 0.4 }]}>
      {icon && <View style={s.toggleIcon}><Icon name={icon} size={18} /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.h3}>{label}</Text>
        {hint ? <Text style={type.small}>{hint}</Text> : null}
      </View>
      <View style={[s.track, value && { backgroundColor: colors.accent }]}>
        <Knob on={value} />
      </View>
    </Pressable>
  );
}

const CLASS_COLORS: Record<AssetClass, { bg: string; fg: string }> = {
  Stock: { bg: colors.accentSoft, fg: colors.accent },
  Crypto: isDark ? { bg: '#2A1E36', fg: '#C79BEE' } : { bg: '#F1E6FA', fg: '#7A2FB8' },
  Commodity: { bg: colors.warnSoft, fg: colors.warn },
  Currency: { bg: colors.gainSoft, fg: colors.gain },
  Prediction: isDark ? { bg: '#3A1F18', fg: '#F29A7E' } : { bg: '#FBE3DE', fg: '#B3401E' },
};

export function ClassTag({ cls }: { cls: AssetClass }) {
  const c = CLASS_COLORS[cls];
  return (
    <View style={[s.tag, { backgroundColor: c.bg }]}>
      <Text style={[s.tagText, oneLine, { color: c.fg }]}>{cls}</Text>
    </View>
  );
}

export const classColor = (cls: AssetClass) => CLASS_COLORS[cls].fg;

export function Badge({ label, tone = 'accent', icon }: { label: string; tone?: 'accent' | 'gain' | 'loss' | 'ink'; icon?: IconName }) {
  const map = {
    accent: { bg: colors.accentSoft, fg: colors.accent },
    gain: { bg: colors.gainSoft, fg: colors.gain },
    loss: { bg: colors.lossSoft, fg: colors.loss },
    ink: { bg: colors.ink, fg: colors.white },
  }[tone];
  return (
    <View style={[s.tag, { backgroundColor: map.bg, flexDirection: 'row', gap: 4, alignItems: 'center' }]}>
      {icon && <Icon name={icon} size={11} color={map.fg} strokeWidth={2.4} />}
      <Text style={[s.tagText, oneLine, { color: map.fg, fontVariant: ['tabular-nums'] }]}>{label}</Text>
    </View>
  );
}

export function Gain({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const color = value >= 0 ? colors.gain : colors.loss;
  const s2 = `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;
  return <Text numberOfLines={1} style={[type.h3, oneLine, { fontFamily: fonts.bodySemi, color, fontVariant: ['tabular-nums'], flexShrink: 0 }, style]}>{s2}</Text>;
}

/** A person's aura: soft gradient lights from their name. Decorative; the name is shown beside it. */
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const a = auraFor(name);
  const id = `au${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: a.base }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          {a.lights.map((l, i) => (
            <RadialGradient key={i} id={`${id}${i}`} cx={l.x} cy={l.y} r={l.r}>
              <Stop offset="0" stopColor={l.color} stopOpacity="1" />
              <Stop offset="1" stopColor={l.color} stopOpacity="0" />
            </RadialGradient>
          ))}
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={a.base} />
        {a.lights.map((_, i) => <Rect key={i} x="0" y="0" width="100" height="100" fill={`url(#${id}${i})`} />)}
      </Svg>
    </View>
  );
}

export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={type.section}>{children}</Text>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  tab: { fontFamily: fonts.bodySemi, color: colors.muted, paddingBottom: 3, borderBottomWidth: 2, borderBottomColor: 'transparent', fontVariant: ['tabular-nums'] },
  tabOn: { color: colors.ink, borderBottomColor: colors.ink },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  pressed: { transform: [{ scale: 0.96 }] },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingLeft: 14, paddingRight: space.xs, borderRadius: 22, ...glassStyle('thin') },
  searchInput: { flex: 1, alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 16, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  searchClear: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 24, letterSpacing: -0.3, color: colors.ink, fontVariant: ['tabular-nums'] },
  statLabel: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  modalTop: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginHorizontal: -space.md + 2 },
  modalSide: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...glassStyle('thin') },
  buttonText: { fontVariant: ['tabular-nums'], flexShrink: 1 },
  button: { height: 50, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17, ...glassStyle('thin') },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { ...type.body, fontFamily: fonts.bodySemi, fontSize: 14, fontWeight: '600' },
  segment: { flexDirection: 'row', gap: space.sm },
  segmentItem: { flex: 1, minHeight: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, paddingVertical: 8 },
  segmentOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.line, gap: space.md, boxShadow: '0 1px 2px rgba(16,24,40,0.04)' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 52 },
  toggleIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, boxShadow: '0 1px 3px rgba(14,14,16,0.18), 0 0 0 0.5px rgba(14,14,16,0.04)' },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.3 },
});

/** The top row of a tab screen: same height and place as Home's logo row, so tabs line up. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 32, marginBottom: -space.sm }}>
      <Text style={[{ fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }, oneLine]} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

/** Soft tinted button for quick yes/no actions (Believe / Doubt). */
// believe/doubt are opinions, not gains/losses, so they never use green/red.
export function ChunkyButton({ label, value, tone, onPress, style }: { label: string; value?: string; tone: 'gain' | 'loss' | 'accent' | 'believe' | 'doubt'; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const [bg, fg] = { gain: [colors.gainSoft, colors.gain], loss: [colors.lossSoft, colors.loss], accent: [colors.accentSoft, colors.accent], believe: [colors.accentSoft, colors.accent], doubt: [colors.fill, colors.ink] }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      style={({ pressed }) => [
        { flex: 1, height: 44, borderRadius: radius.sm, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: space.md },
        pressed && s.pressed,
        style,
      ]}
    >
      <Text style={[{ color: fg, fontFamily: fonts.bodyBold, fontSize: 15, fontWeight: '700' }, oneLine]} numberOfLines={1}>{label}</Text>
      {value ? <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: 15, fontWeight: '700', opacity: 0.8, fontVariant: ['tabular-nums'] }}>{value}</Text> : null}
    </Pressable>
  );
}

/** Overlapping avatar circles + a count, e.g. "1.3k backing". */
export function AvatarStack({ names, label }: { names: string[]; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ flexDirection: 'row' }}>
        {names.slice(0, 4).map((n, i) => (
          <View key={n + i} style={{ marginLeft: i ? -8 : 0, borderRadius: 12, borderWidth: 2, borderColor: colors.card }}>
            <Avatar name={n} size={20} />
          </View>
        ))}
      </View>
      <Text style={[type.small, oneLine, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** A settings row: label (and an optional hint) on the left, the current value on the right. Tapping changes it. */
export function SettingRow({ label, hint, value, onPress, divider, valueColor }: { label: string; hint?: string; value: string; onPress: () => void; divider?: boolean; valueColor?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}${value ? `: ${value}` : ''}${hint ? `. ${hint}` : ''}`} style={({ pressed }) => [sr.row, divider && sr.divider, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[sr.label, oneLine]} numberOfLines={1}>{label}</Text>
        {hint ? <Text style={sr.hint} numberOfLines={2}>{hint}</Text> : null}
      </View>
      <View style={sr.value}>
        {value ? <Text style={[sr.valueText, valueColor ? { color: valueColor } : null]}>{value}</Text> : null}
        <Icon name="chevron-right" size={14} color={colors.faint} />
      </View>
    </Pressable>
  );
}

const sr = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  label: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  valueText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
});
