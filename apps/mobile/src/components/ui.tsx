import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { available, wholeDollars } from '@/lib/format';
import { CONTENT_MAX, WIDE_MAX, useDesktop } from '@/lib/layout';
import { useConnection } from '@/lib/connection';
import { Backdrop, Sheen, glassData, glassStyle, useReduceTransparency } from './Glass';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import { onTabReselect } from '@/lib/tabReselect';
import type { AssetClass } from '@called-it/shared';
import { colors, fonts, radius, space, type, oneLine, gainTone } from '@/lib/theme';
import { Icon, type IconName } from './Icon';
import { BrandMark } from './Brand';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AURA_COUNT, auraFor } from '@/lib/aura';

/** Room to leave under scrolling content so the floating tab bar never hides it. */
export const TAB_BAR_SPACE = 92;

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

export function Screen({ children, footer, scroll = true, padTop = true, tabBar = false, wide = false, gap = space.xl }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; padTop?: boolean; tabBar?: boolean; /** Wider content column on desktop (Explore's grid). */ wide?: boolean; /** Space between sections. */ gap?: number }) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  // On big screens the content sits in a centered column; the tab bar is a sidebar there.
  const column = { width: '100%', maxWidth: wide ? WIDE_MAX : CONTENT_MAX, alignSelf: 'center' } as const;
  if (desktop) tabBar = false;
  // The footer floats over the content (so it scrolls behind the glass); pad by its height.
  const [footerH, setFooterH] = useState(0);
  // Tab screens: tapping the current tab again scrolls back to the top.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focused = useIsFocused();
  useEffect(() => (tabBar && focused ? onTabReselect(() => scrollRef.current?.scrollTo({ y: 0, animated: true })) : undefined), [tabBar, focused]);
  const body = (
    <View style={[column, { paddingTop: padTop ? insets.top + (desktop ? space.xxl : space.md) : 0, paddingHorizontal: space.xl, paddingBottom: space.xxl + (tabBar ? TAB_BAR_SPACE + insets.bottom : 0) + (footer ? footerH : 0), gap }]}>
      {children}
    </View>
  );
  const solid = useReduceTransparency();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      {scroll ? <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {/* Content dissolves into the footer instead of being cut by it. */}
      {footer && !desktop && Platform.OS === 'web' && footerH > 0 && !solid && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: footerH, height: 32, backgroundImage: `linear-gradient(180deg, transparent, color-mix(in srgb, ${colors.bg} 80%, transparent))` } as object} />
      )}
      {footer && !desktop && (
        <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={[glassStyle('edge', solid), { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden', paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.lg, gap: space.sm }]}>
          {!solid && <Sheen />}
          <View style={[column, { gap: space.sm }]}>{footer}</View>
        </View>
      )}
      {/* Desktop: a floating glass panel as wide as the content column, not a full-width slab. */}
      {footer && desktop && (
        <View pointerEvents="box-none" onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space.xl, paddingBottom: space.lg }}>
          {/* A compact bar, not a full-width slab: centered under the column, or over the right rail on wide pages. */}
          <View pointerEvents="box-none" style={{ width: '100%', maxWidth: (wide ? WIDE_MAX : CONTENT_MAX) - space.xl * 2, alignItems: wide ? 'flex-end' : 'center' }}>
            <View {...glassData('bar', solid)} style={[glassStyle('bar', solid), { width: '100%', maxWidth: 420, borderRadius: 24, overflow: 'hidden', padding: space.sm, gap: space.sm }]}>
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
    <View style={[s.search, focused && { backgroundColor: colors.card, boxShadow: `0 0 0 1.5px ${colors.accentEdge}` }]}>
      <Icon name="search" size={18} color={colors.muted} />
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

/** A finished call's outcome: colored "Called it" / "Missed", or a plain "Sold" when you sold it before the end. No pill. */
export function Verdict({ called, sold, style }: { called: boolean; sold?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.label, oneLine, { color: sold ? colors.ink : called ? colors.gain : colors.loss, flexShrink: 0 }, style]} numberOfLines={1}>{sold ? 'Sold' : called ? 'Called it' : 'Missed'}</Text>;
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

/** One cell of a record strip inside a Group row (label over value); `line` draws the divider on its left. */
export function StatCell({ label, value, line, tone, small, children }: { label: string; value: string; line?: boolean; tone?: string; small?: boolean; /** Under the value, e.g. the record squares. */ children?: ReactNode }) {
  return (
    <View style={[s.statCell, line && { borderLeftWidth: 1, borderLeftColor: colors.line }]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[type.meta, oneLine]} numberOfLines={1}>{label}</Text>
      <Text style={[s.statCellValue, small && { fontSize: 15 }, tone ? { color: tone } : null]} numberOfLines={1}>{value}</Text>
      {children}
    </View>
  );
}

/**
 * A slim line under the header when the numbers may be old: offline, or online but prices
 * couldn't update. Home, Portfolio, call and asset pages show it.
 */
export function OfflineBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useConnection();
  if (c.online && !c.stale) return null;
  const at = new Date(c.asOf).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (
    <View style={[s.offline, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="offline" size={14} color={colors.muted} />
      <Text style={[type.meta, oneLine, { flex: 1 }]} numberOfLines={1}>{c.online ? 'Prices couldn’t update' : 'Offline'} · prices as of {at}</Text>
    </View>
  );
}

/**
 * When an amount is more than your cash: say the shortfall on the button ("Add $4,043 to
 * continue"). It opens Add money with that amount picked, which returns here after.
 */
export function AddToContinue({ amount, cash, label, onPress }: { amount: number; cash: number; /** Default "Add $X to continue". */ label?: string; /** Inside a sheet: close it first, then go. Gets the amount to add. */ onPress?: (need: number) => void }) {
  const need = Math.max(1, Math.ceil(amount - wholeDollars(cash)));
  const go = onPress ?? ((n: number) => router.push(`/add-money?amount=${n}`));
  return <Button label={label ?? `Add $${need.toLocaleString()} to continue`} icon="plus" onPress={() => go(need)} />;
}

/** A button that moves money: off while offline, saying so under it. */
export function MoneyButton(props: Parameters<typeof Button>[0]) {
  const { online } = useConnection();
  if (online) return <Button {...props} />;
  return (
    <View style={[{ gap: space.xs }, props.style]}>
      <Button {...props} style={undefined} disabled />
      <Text style={[type.meta, { textAlign: 'center' }]}>You’re offline</Text>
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
type ButtonVariant = 'primary' | 'ink' | 'secondary' | 'soft' | 'danger' | 'ghost' | 'light' | 'glass' | 'apple';
export function Button({ label, onPress, variant = 'primary', icon, disabled, style, hitSlop, accessibilityLabel, accessibilityHint }: { label: string; onPress?: () => void; variant?: ButtonVariant; icon?: IconName | ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle>; hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number }; accessibilityLabel?: string; accessibilityHint?: string }) {
  const bg = { primary: colors.primary, ink: colors.ink, secondary: colors.fill, soft: colors.accentSoft, danger: colors.lossSoft, ghost: 'transparent', light: colors.white, glass: 'rgba(255,255,255,0.10)', apple: colors.apple }[variant];
  // Pressed: the fill deepens (no fade on the label).
  const down = { primary: colors.primaryPressed, secondary: colors.fillPressed, ghost: colors.fill }[variant as string];
  const fg = variant === 'primary' || variant === 'ink' ? colors.onPrimary : variant === 'apple' ? colors.onApple : variant === 'soft' ? colors.accent : variant === 'danger' ? colors.loss : colors.ink;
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
        { backgroundColor: bg },
        pressed && !disabled && s.pressed,
        pressed && !disabled && down ? { backgroundColor: down } : null,
        variant === 'glass' && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
        // Off: the same button, faded, so a disabled primary still reads as the primary.
        disabled && { opacity: 0.38 },
        style,
      ]}
    >
      {typeof icon === 'string' ? <Icon name={icon as IconName} size={20} color={fg} /> : icon}
      <Text style={[s.buttonText, oneLine, { color: fg }]} numberOfLines={1}>{label}</Text>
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

/** What someone makes calls about, as a plain line ("AI · Gold · EVs"). */
export function TopicTags({ topics }: { topics: string[] }) {
  if (!topics.length) return null;
  return (
    <View style={s.topicTags} accessible accessibilityLabel={`Calls on ${topics.join(', ')}`}>
      <Text style={s.topicTag}>{topics.join(' · ')}</Text>
    </View>
  );
}

/**
 * The one way to pick an amount (Add money, Review, Back, Doubt, Double down): preset chips,
 * "All" when there's a limit, and "Other", which opens a whole-dollar field under them.
 * `max` is the cash you have: an amount over it shows how much you have and a link to add
 * more (Add money returns here). Typed amounts are whole dollars; "All" rounds cash down.
 * Selling passes `label` (chips read "25%") and `limit` (what an amount over `max` is measured against).
 */
export function AmountPicker({ options, value, onChange, max, center, onAddMoney, label, limit }: { options: number[]; value: number; onChange: (n: number) => void; max?: number; center?: boolean; /** Inside a sheet: close it first, then go add `need` (default: Add money with the shortfall picked; null: no link, as on Withdraw). */ onAddMoney?: ((need: number) => void) | null; /** A chip's words for an amount (default "$100"; "All · $1,576" for all). */ label?: (amount: number, all: boolean) => string; /** The line when an amount is over `max` (default: the cash you have). */ limit?: string }) {
  const all = max !== undefined ? wholeDollars(max) : 0;
  // With no cash at all, the usual amounts still show (you'll add money for them); otherwise only what fits.
  // At most three, so presets, All and Other fit one row in a card.
  const presets = options.filter((a) => max === undefined || all === 0 || a < all).slice(0, all >= 10000 ? 2 : 3);
  const [other, setOther] = useState(value > 0 && !presets.includes(value) && value !== all);
  const [text, setText] = useState(other ? String(value) : '');
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  // The field opens at the bottom of the page: bring it up above any sticky footer.
  useEffect(() => {
    if (!other) return;
    const t = setTimeout(() => (field.current as unknown as { scrollIntoView?: (o: object) => void } | null)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 60);
    return () => clearTimeout(t);
  }, [other]);
  const type_ = (t: string) => {
    const clean = t.replace(/[^0-9]/g, '').replace(/^0+/, '').slice(0, 7);
    setText(clean);
    onChange(Number(clean) || 0);
  };
  // Over what you have is only worth flagging once you have something; at $0 the button says what to do.
  const over = max !== undefined && all > 0 && value > all;
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: center ? 'center' : 'flex-start' }}>
        {presets.map((a) => <Chip tight key={a} label={label ? label(a, false) : `$${a.toLocaleString()}`} selected={!other && a === value} onPress={() => { setOther(false); onChange(a); }} />)}
        {all > 0 && <Chip tight label={label ? label(all, true) : `All · $${all.toLocaleString()}`} selected={!other && value === all} onPress={() => { setOther(false); onChange(all); }} />}
        {/* Until something is typed, Other means no amount yet (0), so the action can say so. */}
        <Chip tight label="Other" selected={other} onPress={() => { setOther(true); if (text) type_(text); else onChange(0); }} />
      </View>
      {other && (
        <View style={[s.amountField, over && { borderColor: colors.loss }]}>
          <Text style={s.amountSign}>$</Text>
          <TextInput
            ref={field}
            value={text}
            onChangeText={type_}
            keyboardType="number-pad"
            inputMode="numeric"
            autoFocus
            placeholder="Amount"
            placeholderTextColor={colors.faint}
            accessibilityLabel="Other amount in whole dollars"
            style={s.amountInput}
          />
          {max !== undefined ? <Text style={type.meta}>up to {available(max)}</Text> : null}
        </View>
      )}
      {over && (
        <View style={s.short} accessibilityLiveRegion="polite">
          <Text style={[type.small, { flex: 1, color: over ? colors.loss : colors.muted }]}>{limit ?? `You have ${available(max!)} in cash.`}</Text>
          {onAddMoney !== null && (
            <Pressable onPress={() => (onAddMoney ?? ((n: number) => router.push(`/add-money?amount=${n}`)))(Math.max(1, Math.ceil(value - all)))} accessibilityRole="link" hitSlop={10}>
              <Text style={s.shortLink}>Add money</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon, tight }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; /** 10 px sides, for a row that must fit (amounts). */ tight?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={SLOP_V}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      aria-pressed={!!selected}
      style={({ pressed }) => [s.chip, tight && { paddingHorizontal: 10 }, selected && s.chipOn, pressed && s.chipPressed, pressed && !selected && { backgroundColor: colors.fillPressed }]}
    >
      {icon && <Icon name={icon} size={14} color={selected ? colors.accent : colors.ink} />}
      <Text style={[s.chipText, oneLine, selected && { color: colors.accent, fontFamily: fonts.bodySemi }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/**
 * The one inline picker for a setting (Theme, Back puts in, Ends, Risk): text options, the
 * picked one in ink with a short accent bar under it.
 */
export function Choices<T extends string | number>({ options, value, onChange, label }: { options: readonly { key: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View style={s.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={String(o.key)} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} hitSlop={{ left: 6, right: 6 }} style={({ pressed }) => [s.choice, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[s.choiceText, on && s.choiceOn, oneLine]} numberOfLines={1}>{o.label}</Text>
            <View style={[s.choiceBar, on && { backgroundColor: colors.accent }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.card, style, pressed && { backgroundColor: colors.fill }]}>{children}</Pressable>;
  }
  return <View style={[s.card, style]}>{children}</View>;
}

/**
 * One empty section: the Foresia mark (whole and still: partly lit rays mean loading), what's missing,
 * one sentence, and the next step. Used wherever a list can be empty. `icon` is kept so call
 * sites don't change; the mark stands in for it.
 */
export function EmptyState({ title, body, action, style }: { icon?: IconName; title: string; body?: string; action?: { label: string; onPress: () => void }; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.card, s.empty, style]}>
      <View style={{ marginBottom: space.sm, opacity: 0.9 }}><BrandMark size={22} color={colors.accent} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {action && <MiniButton tone="soft" label={action.label} onPress={action.onPress} style={{ alignSelf: 'center', marginTop: space.sm }} />}
    </View>
  );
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
  Crypto: { bg: '#F1E6FA', fg: '#7A2FB8' },
  Commodity: { bg: colors.warnSoft, fg: colors.warn },
  Currency: { bg: colors.gainSoft, fg: colors.gain },
  Prediction: { bg: '#FBE3DE', fg: '#B3401E' },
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
    ink: { bg: colors.ink, fg: colors.onPrimary },
  }[tone];
  return (
    <View style={[s.tag, { backgroundColor: map.bg, flexDirection: 'row', gap: 4, alignItems: 'center' }]}>
      {icon && <Icon name={icon} size={11} color={map.fg} strokeWidth={2.4} />}
      <Text style={[s.tagText, oneLine, { color: map.fg, fontVariant: ['tabular-nums'] }]}>{label}</Text>
    </View>
  );
}

export function Gain({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const color = gainTone(value);
  const s2 = Math.abs(value) < 0.05 ? '0.0%' : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;
  return <Text numberOfLines={1} style={[type.h3, oneLine, { fontFamily: fonts.bodySemi, color, fontVariant: ['tabular-nums'], flexShrink: 0 }, style]}>{s2}</Text>;
}

/**
 * A person's aura: a soft orb from lib/aura.ts, the same one every time for a handle,
 * with a light from the top left and a hairline edge. People who picked one in Edit
 * profile keep it. Decorative; the name is shown beside it.
 */
/** Kept for older call sites: the number of auras you can pick from. */
export const PHOTO_TONES = Array.from({ length: AURA_COUNT }, (_, i) => i);
/** Auras people picked, by handle: every Avatar of theirs uses it. */
const picked = new Map<string, number>();
export function setAvatarAura(handle: string, aura: number | undefined) {
  if (aura === undefined) picked.delete(handle.toLowerCase());
  else picked.set(handle.toLowerCase(), aura);
}
export const setAvatarTone = setAvatarAura;
export function Avatar({ name, size = 32, tone: chosen }: { name: string; size?: number; /** The aura they picked (0–7). */ tone?: number }) {
  const key = name.replace(/^@/, '').trim().toLowerCase();
  const au = auraFor(key, chosen ?? picked.get(key));
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: au.base }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          {au.lights.map((l, i) => (
            <RadialGradient key={i} id={`a${id}${i}`} cx={`${l.x * 100}%`} cy={`${l.y * 100}%`} rx={`${l.r * 100}%`} ry={`${l.r * 100}%`} fx={`${l.x * 100}%`} fy={`${l.y * 100}%`}>
              <Stop offset="0" stopColor={l.color} stopOpacity="1" />
              <Stop offset="1" stopColor={l.color} stopOpacity="0" />
            </RadialGradient>
          ))}
          <RadialGradient id={`s${id}`} cx="30%" cy="22%" rx="55%" ry="55%" fx="30%" fy="22%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {au.lights.map((_, i) => <Rect key={i} x="0" y="0" width="100" height="100" fill={`url(#a${id}${i})`} />)}
        <Rect x="0" y="0" width="100" height="100" fill={`url(#s${id})`} />
      </Svg>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, boxShadow: colors.avatarEdge }]} />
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
  topicTags: { marginTop: 6 },
  topicTag: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.muted },
  amountField: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 48, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  short: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  shortLink: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  amountSign: { fontFamily: fonts.bodySemi, fontSize: 17, color: colors.muted },
  amountInput: { flex: 1, marginRight: space.sm, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'], padding: 0, outlineStyle: 'none' } as object,
  tab: { fontFamily: fonts.bodySemi, color: colors.muted, paddingBottom: 3, borderBottomWidth: 2, borderBottomColor: 'transparent', fontVariant: ['tabular-nums'] },
  tabOn: { color: colors.ink, borderBottomColor: 'transparent' },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  pressed: { transform: [{ scale: 0.97 }] },
  chipPressed: { transform: [{ scale: 0.95 }] },
  /** Small inline actions: 36 high, 13 semibold, r12. */
  mini: { height: 36, paddingHorizontal: 14, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingLeft: 16, paddingRight: 4, borderRadius: 22, backgroundColor: colors.fill, transitionProperty: 'background-color, box-shadow', transitionDuration: '160ms' } as object,
  searchInput: { flex: 1, alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 16, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  searchClear: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 25, letterSpacing: -0.25, color: colors.ink, fontVariant: ['tabular-nums'] },
  offline: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: colors.fill },
  statCell: { flex: 1, minWidth: 0, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  statCellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  statLabel: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  modalTop: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginHorizontal: -space.md + 2 },
  modalSide: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1 },
  button: { height: 52, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: radius.sm, backgroundColor: colors.fill },
  chipOn: { backgroundColor: colors.accentSoft, boxShadow: `inset 0 0 0 1px ${colors.accentEdge}` },
  chipText: { ...type.body, fontFamily: fonts.bodySemi, fontSize: 13, fontWeight: '600' },
  choices: { flexDirection: 'row', gap: space.lg },
  choice: { minHeight: 44, minWidth: 24, alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 6 },
  choiceText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  choiceOn: { fontFamily: fonts.bodySemi, color: colors.ink },
  choiceBar: { height: 2, width: 14, borderRadius: 1, backgroundColor: 'transparent' },
  empty: { alignItems: 'center', gap: space.xs, padding: space.xxl - 4 },
  emptyTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center', maxWidth: 260 },
  // Content is solid (only controls are glass): no see-through, no backdrop blur.
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.edge, gap: space.md, boxShadow: colors.shadowCard },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 52 },
  toggleIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.lineStrong, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, boxShadow: '0 1px 3px rgba(14,14,16,0.18), 0 0 0 0.5px rgba(14,14,16,0.04)' },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.tag },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, fontWeight: '600' },
});

/** The top row of a tab screen: same height and place as Home's logo row, so tabs line up. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 36, marginBottom: -space.xs }}>
      <Text style={[type.h1, oneLine]} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

/** Soft tinted button for quick yes/no actions (Back / Doubt). */
// believe/doubt are opinions, not gains/losses, so they never use green/red.
export function ChunkyButton({ label, value, tone, onPress, style }: { label: string; value?: string; tone: 'gain' | 'loss' | 'accent' | 'believe' | 'doubt'; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const [bg, fg] = { gain: [colors.gainSoft, colors.gain], loss: [colors.lossSoft, colors.loss], accent: [colors.accentSoft, colors.accent], believe: [colors.accentSoft, colors.accent], doubt: [colors.fill, colors.ink] }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      style={({ pressed }) => [
        { flex: 1, height: 44, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: space.md },
        pressed && s.pressed,
        style,
      ]}
    >
      <Text style={[{ color: fg, fontFamily: fonts.bodySemi, fontSize: 15, fontWeight: '600' }, oneLine]} numberOfLines={1}>{label}</Text>
      {value ? <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: 15, fontWeight: '700', opacity: 0.8, fontVariant: ['tabular-nums'] }}>{value}</Text> : null}
    </Pressable>
  );
}

/** Overlapping avatar circles + a count, e.g. "1.3k backing". */
export function AvatarStack({ names, label }: { names: string[]; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      {names.length > 0 && <View style={{ flexDirection: 'row' }}>
        {names.slice(0, 4).map((n, i) => (
          <View key={n + i} style={{ marginLeft: i ? -8 : 0, borderRadius: 12, borderWidth: 2, borderColor: colors.card }}>
            <Avatar name={n} size={20} />
          </View>
        ))}
      </View>}
      <Text style={[type.small, oneLine, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** A rounded raised panel that holds rows, Things-style. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, { padding: 0, gap: 0, overflow: 'hidden' }, style]}>{children}</View>;
}

/** One row in a Group. Rows after the first get a hairline on top. */
export function Row({ children, first, onPress, accessibilityLabel, style }: { children: ReactNode; first?: boolean; onPress?: () => void; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const base = [{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 } as ViewStyle, !first && { borderTopWidth: 1, borderTopColor: colors.line }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [...base, pressed && { backgroundColor: colors.fill }]}>{children}</Pressable>;
}

/** Progress ring, like a Things project: fills as `p` (0 to 1) goes up. */
export function Ring({ p, color = colors.accent, size = 24 }: { p: number; color?: string; size?: number }) {
  const c = size / 2, r = c - 2, ri = r - 2.6;
  const q = Math.max(0, Math.min(1, p));
  const a = q * 2 * Math.PI, x = c + ri * Math.sin(a), y = c - ri * Math.cos(a);
  return (
    <Svg width={size} height={size} aria-hidden>
      <Circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={1.6} />
      {q >= 1 ? <Circle cx={c} cy={c} r={ri} fill={color} /> : q > 0 ? <Path d={`M${c},${c} L${c},${c - ri} A${ri},${ri} 0 ${q > 0.5 ? 1 : 0} 1 ${x.toFixed(2)},${y.toFixed(2)} Z`} fill={color} /> : null}
    </Svg>
  );
}

/** Small button for actions inside a card: Review, Back, Doubt. */
export function MiniButton({ label, onPress, tone = 'quiet', accessibilityLabel, selected, icon, style }: { label: string; onPress?: () => void; tone?: 'primary' | 'soft' | 'quiet'; accessibilityLabel?: string; selected?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const [bg, fg, down] = { primary: [colors.primary, colors.onPrimary, colors.primaryPressed], soft: [colors.accentSoft, colors.accent, colors.accentSoft], quiet: [colors.fill, colors.ink, colors.fillPressed] }[tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={selected === undefined ? undefined : { selected }} hitSlop={4} style={({ pressed }) => [s.mini, { backgroundColor: pressed ? down : bg }, icon && { paddingLeft: 11 }, pressed && s.pressed, style]}>
      {icon && <Icon name={icon} size={14} color={fg} strokeWidth={2.2} />}
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: fg }}>{label}</Text>
    </Pressable>
  );
}
