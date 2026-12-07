import { Platform, type TextStyle } from 'react-native';

// Soft and crafted (Arc / Things), dark first: deep green-black, softly lit
// surfaces with a faint edge, the logo's teal as a soft mint accent. Light
// tokens live in `lightColors` for when a light theme ships.
export const colors = {
  bg: '#0A100E',
  ink: '#E6EEEA',
  /** Links, selection, toggles: the one accent colour. */
  accent: '#6AD4B6',
  accentSoft: 'rgba(106,212,182,0.12)',
  /** The Foresia mark. */
  brand: '#1AAA96',
  brandBright: '#6AD4B6',
  /** Main buttons: pale mint with dark text (onPrimary). */
  primary: '#D3EEE4',
  onPrimary: '#08130F',
  gain: '#6AD4B6',
  gainSoft: 'rgba(106,212,182,0.12)',
  loss: '#F2907F',
  lossSoft: 'rgba(242,144,127,0.12)',
  warn: '#E8B55A',
  warnSoft: 'rgba(232,181,90,0.12)',
  /** Raised surface: grouped lists, cards, sheets. */
  card: '#111916',
  /** Faint light edge on raised surfaces. */
  edge: 'rgba(255,255,255,0.06)',
  line: 'rgba(255,255,255,0.07)',
  lineStrong: 'rgba(255,255,255,0.14)',
  /** Quiet fill: inputs, secondary buttons, chips. */
  fill: '#18221E',
  muted: '#8F9D97',
  /** Non-text only (icons, strokes, dots) or text >= 24px. Small text uses muted. */
  faint: '#5F6C66',
  white: '#FFFFFF',
} as const;

/** Light theme, not wired yet. Higher-contrast text than the mockup's first pass. */
export const lightColors = {
  bg: '#F7F8F6', ink: '#121B18', accent: '#0F7564', accentSoft: '#E2F2ED', primary: '#121B18', onPrimary: '#FFFFFF',
  card: '#FFFFFF', fill: '#F0F2EF', muted: '#55625D', faint: '#8A948F', line: 'rgba(18,27,24,0.08)', gain: '#16794F', loss: '#B23A2C',
} as const;

// Plus Jakarta Sans everywhere; Space Grotesk only for the Foresia wordmark
// (matches the logo files). Loaded in app/_layout.tsx. Custom fonts don't change
// weight via fontWeight on native, so each weight is its own family.
export const fonts = {
  heading: 'PlusJakartaSans_600SemiBold',
  headingSemi: 'PlusJakartaSans_600SemiBold',
  headingMedium: 'PlusJakartaSans_500Medium',
  serif: 'PlusJakartaSans_500Medium',
  serifMedium: 'PlusJakartaSans_500Medium',
  brand: 'SpaceGrotesk_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemi: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
} as const;

export const radius = { sm: 10, md: 14, lg: 18, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

// One scale, about x1.15 a step: 12 · 13 · 15 · 17 · 19 · 22 · 26 · 40 (balance).
export const type = {
  display: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.6, color: colors.ink },
  h1: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.4, color: colors.ink },
  h2: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 25, fontWeight: '600', letterSpacing: -0.25, color: colors.ink },
  h3: { fontFamily: fonts.headingSemi, fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.muted },
  meta: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  /** Section title, e.g. "Your calls". */
  section: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 23, fontWeight: '600', letterSpacing: -0.15, color: colors.ink },
  money: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, fontWeight: '600', letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  /** The words of a call. */
  quote: { fontFamily: fonts.bodyMedium, fontSize: 17, lineHeight: 24, color: colors.ink },
} as const;

/** RN Web ignores numberOfLines for wrapping; this keeps one-line text on one line and ellipsizes it like native. */
export const oneLine: TextStyle =
  Platform.OS === 'web' ? ({ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as TextStyle) : {};

/** List row heights: `compact` for single-line rows, `twoLine` for title-plus-meta rows. */
export const row = {
  compact: { minHeight: 48, paddingVertical: space.md },
  twoLine: { minHeight: 56, paddingVertical: space.md },
} as const;
