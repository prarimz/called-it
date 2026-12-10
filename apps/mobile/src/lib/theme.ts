import { Platform, type TextStyle } from 'react-native';

// Soft and crafted (Arc / Things). Two palettes from the logo's teal-green.
// On web every colour is a CSS variable, so switching theme recolours the whole
// app at once (see lib/themeMode.ts). Native uses the dark palette for now.
const DARK = {
  bg: '#0A100E',
  ink: '#E6EEEA',
  /** Links, selection, toggles: the one accent colour. */
  accent: '#6AD4B6',
  accentSoft: 'rgba(106,212,182,0.12)',
  accentSoftPressed: 'rgba(106,212,182,0.20)',
  /** The Foresia mark. */
  brand: '#1AAA96',
  brandBright: '#6AD4B6',
  /** Main buttons, and the text on them. */
  primary: '#D3EEE4',
  onPrimary: '#08130F',
  /** Pressed fills: the primary deepens, quiet fills step up. */
  primaryPressed: '#E4F6EF',
  fillPressed: '#222E29',
  gain: '#6AD4B6',
  gainSoft: 'rgba(106,212,182,0.12)',
  loss: '#F2907F',
  lossSoft: 'rgba(242,144,127,0.12)',
  warn: '#E8B55A',
  warnSoft: 'rgba(232,181,90,0.12)',
  /** Raised surface: grouped lists, cards, sheets. */
  card: '#111916',
  /** Faint edge on raised surfaces. */
  edge: 'rgba(255,255,255,0.06)',
  line: 'rgba(255,255,255,0.07)',
  lineStrong: 'rgba(255,255,255,0.14)',
  /** Quiet fill: inputs, secondary buttons, chips. */
  fill: '#18221E',
  muted: '#8F9D97',
  /** Non-text only (icons, strokes, dots) or text >= 24px. Small text uses muted. */
  faint: '#5F6C66',
  white: '#FFFFFF',
  /** Frosted floating bars and sheets. */
  glass: 'rgba(20,30,26,0.94)',
  /** Liquid glass (web): fill, blur, the rim lights and layered shadow, and the light from above. */
  glassFill: 'linear-gradient(180deg, rgba(40,56,50,0.55) 0%, rgba(18,27,24,0.62) 100%)',
  glassFilter: 'blur(24px) saturate(160%)',
  glassShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -1px 0 rgba(255,255,255,0.04), inset 0 0 0 0.5px rgba(255,255,255,0.10), 0 2px 6px rgba(0,0,0,0.35), 0 14px 34px -8px rgba(0,0,0,0.65)',
  glassSheen: 'radial-gradient(120% 80% at 30% 0%, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 60%)',
  /** The glass lens under the current tab, and the ring a badge wears on the bar. */
  glassLens: 'rgba(255,255,255,0.10)',
  glassLensShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 3px rgba(0,0,0,0.4)',
  glassRing: '#1E2925',
  /** Docked bottom bars (footers): the same material, full-bleed, lit along the top. */
  glassEdgeFill: 'rgba(10,16,14,0.72)',
  glassEdgeShadow: 'inset 0 0.5px 0 rgba(255,255,255,0.08)',
  /** Thin glass capsules in top bars (Watch). */
  glassThinFill: 'rgba(255,255,255,0.07)',
  glassThinShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), inset 0 0 0 0.5px rgba(255,255,255,0.10), 0 4px 12px -4px rgba(0,0,0,0.5)',
  /** The round + button: solid, lit like the glass. */
  shadowAction: 'inset 0 1px 0 rgba(255,255,255,0.8), inset 0 -1px 0 rgba(8,19,15,0.12), 0 8px 24px -6px rgba(0,0,0,0.6)',
  toast: '#1D2924',
  /** Behind a sheet, and the sheet's own light: a lit top edge and a shadow cast upward. */
  scrim: 'rgba(0,0,0,0.55)',
  /** The hairline around an avatar orb. */
  avatarEdge: 'inset 0 0 0 0.5px rgba(255,255,255,0.12)',
  /** Sign in with Apple: white on dark, black on light, as Apple asks. */
  apple: '#FFFFFF',
  onApple: '#000000',
  sheet: '#0F1613',
  shadowSheet: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 -8px 30px rgba(0,0,0,0.5)',
  /** Frosted raised surface: the card colour, see-through, blurred on web. */
  cardGlass: 'rgba(19,28,25,0.62)',
  /** Tint and edge for the one thing that needs you. */
  accentEdge: 'rgba(106,212,182,0.28)',
  /** Onboarding art panels: base and the glow in one corner. */
  art: '#0C1714',
  artGlow: '#14423A',
  /** The light across the top of each screen. */
  aurora1: '#206E5C',
  aurora2: '#466E3C',
  /** The same light as CSS gradients (web). */
  auroraWeb: 'radial-gradient(120% 55% at 8% -8%, rgba(38,128,106,0.55) 0%, rgba(38,128,106,0) 70%), radial-gradient(80% 40% at 100% 0%, rgba(80,120,66,0.32) 0%, rgba(80,120,66,0) 70%), radial-gradient(70% 30% at 100% 62%, rgba(38,128,106,0.16) 0%, rgba(38,128,106,0) 70%)',
  shadowCard: 'inset 0 1px 0 rgba(255,255,255,0.03), 0 14px 30px -18px rgba(0,0,0,0.7)',
  shadowFloat: '0 14px 34px rgba(0,0,0,0.45)',
} as const;

export type Palette = Record<keyof typeof DARK, string>;

const LIGHT: Palette = {
  bg: '#F6F7F5',
  ink: '#121B18',
  accent: '#0F7564',
  accentSoft: '#E1F1EC',
  accentSoftPressed: '#D3EAE2',
  brand: '#0C7A6C',
  brandBright: '#0F7564',
  primary: '#121B18',
  onPrimary: '#FFFFFF',
  primaryPressed: '#000000',
  fillPressed: '#E2E7E3',
  gain: '#16794F',
  gainSoft: '#E3F2EA',
  loss: '#B23A2C',
  lossSoft: '#F8E5E2',
  warn: '#8A5A00',
  warnSoft: '#F6EEDD',
  card: '#FFFFFF',
  edge: 'rgba(18,27,24,0.06)',
  line: 'rgba(18,27,24,0.08)',
  lineStrong: 'rgba(18,27,24,0.16)',
  fill: '#EEF1EE',
  muted: '#55625D',
  faint: '#8A948F',
  white: '#FFFFFF',
  glass: 'rgba(255,255,255,0.94)',
  glassFill: 'linear-gradient(180deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.44) 100%)',
  glassFilter: 'blur(24px) saturate(180%) brightness(1.03)',
  glassShadow: 'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(255,255,255,0.4), inset 0 0 0 0.5px rgba(18,27,24,0.10), 0 1px 2px rgba(16,40,34,0.06), 0 12px 32px -8px rgba(16,40,34,0.22)',
  glassSheen: 'radial-gradient(120% 80% at 30% 0%, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0) 60%)',
  glassLens: 'rgba(255,255,255,0.75)',
  glassLensShadow: 'inset 0 1px 0 #FFFFFF, 0 1px 3px rgba(16,40,34,0.12)',
  glassRing: '#F3F5F3',
  glassEdgeFill: 'rgba(246,247,245,0.72)',
  glassEdgeShadow: 'inset 0 0.5px 0 rgba(255,255,255,0.9), inset 0 1px 0 rgba(18,27,24,0.06)',
  glassThinFill: 'rgba(255,255,255,0.55)',
  glassThinShadow: 'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 0 0 0.5px rgba(18,27,24,0.10), 0 4px 12px -4px rgba(16,40,34,0.18)',
  shadowAction: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 20px -6px rgba(16,40,34,0.45)',
  toast: '#FFFFFF',
  scrim: 'rgba(18,27,24,0.22)',
  avatarEdge: 'inset 0 0 0 0.5px rgba(18,27,24,0.10)',
  apple: '#000000',
  onApple: '#FFFFFF',
  sheet: '#F6F7F5',
  shadowSheet: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 -8px 30px rgba(16,40,34,0.10)',
  cardGlass: 'rgba(255,255,255,0.66)',
  accentEdge: 'rgba(15,117,100,0.22)',
  art: '#EAF4EF',
  artGlow: '#C9E9DC',
  aurora1: '#BFE6D8',
  aurora2: '#E2EDCF',
  auroraWeb: 'radial-gradient(120% 55% at 8% -8%, rgba(150,214,190,0.75) 0%, rgba(150,214,190,0) 70%), radial-gradient(80% 40% at 100% 0%, rgba(214,232,190,0.8) 0%, rgba(214,232,190,0) 70%), radial-gradient(70% 30% at 100% 62%, rgba(150,214,190,0.3) 0%, rgba(150,214,190,0) 70%)',
  shadowCard: '0 1px 2px rgba(16,40,34,0.04), 0 8px 24px -16px rgba(16,40,34,0.12)',
  shadowFloat: '0 14px 34px rgba(16,40,34,0.18)',
};

export const PALETTES: Record<'dark' | 'light', Palette> = { dark: DARK, light: LIGHT };

export const colors: Palette =
  Platform.OS === 'web' ? (Object.fromEntries(Object.keys(DARK).map((k) => [k, `var(--c-${k})`])) as Palette) : DARK;

// Plus Jakarta Sans everywhere; Space Grotesk only for the Foresia wordmark
// (matches the logo files). Loaded in app/_layout.tsx. Custom fonts don't change
// weight via fontWeight on native, so each weight is its own family.
export const fonts = {
  heading: 'Figtree_600SemiBold',
  headingSemi: 'Figtree_600SemiBold',
  headingMedium: 'Figtree_500Medium',
  serif: 'Figtree_500Medium',
  serifMedium: 'Figtree_500Medium',
  brand: 'SpaceGrotesk_700Bold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemi: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
} as const;

/**
 * Radius follows height: tags (h20) 6 · h24 8 · chips and small buttons (h32–36) 12 ·
 * paired card actions and fields (h44–48) 14 · page buttons (h52) 16 · cards 18 · sheets 28.
 */
export const radius = { tag: 6, xs: 8, sm: 12, md: 14, xl: 16, lg: 18, card: 18, sheet: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

// One scale, about x1.15 a step: Figtree. 12 · 13 · 15 · 16 · 19 · 21 · 26 · 34 (balance).
export const type = {
  display: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.5, color: colors.ink },
  h1: { fontFamily: fonts.heading, fontSize: 21, lineHeight: 27, fontWeight: '600', letterSpacing: -0.3, color: colors.ink },
  h2: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 25, fontWeight: '600', letterSpacing: -0.25, color: colors.ink },
  h3: { fontFamily: fonts.headingSemi, fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.muted },
  meta: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted },
  /** Section title, e.g. "Your calls". */
  section: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: -0.1, color: colors.ink },
  money: { fontFamily: fonts.heading, fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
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

/** Colour for a change: green up, red down, muted when it hasn't moved (rounds to 0.0). */
export const gainTone = (g: number) => (Math.abs(g) < 0.05 ? colors.muted : g > 0 ? colors.gain : colors.loss);
