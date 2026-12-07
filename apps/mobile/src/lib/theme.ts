import { Platform, type TextStyle } from 'react-native';

// "Paper & ink": a clean, research-note look. Near-white paper, green-black ink,
// one teal (the logo's) for links and selection. Main buttons are deep ink-green.
// Hierarchy comes from type and thin rules, not from cards, shadows or tints.
export const colors = {
  bg: '#FAFAF7',
  ink: '#0F1F1C',
  /** Links, selection, toggles, the one accent colour. 5.6:1 on bg. */
  accent: '#0B6A5E',
  accentSoft: '#E8F1EE',
  /** Foresia teal, for the logo. Deep shade on light backgrounds; bright on dark. */
  brand: '#0C7A6C',
  brandBright: '#1AAA96',
  /** Primary buttons and the few solid surfaces: deep green-ink, not black. */
  primary: '#0D3B35',
  gain: '#0E7A52',
  gainSoft: '#E6F2EC',
  loss: '#B3352A',
  lossSoft: '#F7E6E3',
  warn: '#8A5A00',
  warnSoft: '#F6EEDD',
  card: '#FFFFFF',
  line: '#E5E7E1',
  lineStrong: '#C8CCC4',
  /** Recessed neutral fill: input fields, pressed rows. */
  fill: '#F1F2ED',
  muted: '#5B6662',
  /** Non-text only (icons, strokes, dots) or text >= 24px. Small text uses muted. */
  faint: '#8B9490',
  white: '#FFFFFF',
} as const;

// Newsreader (serif) for money, titles and the words of a call; Instrument Sans
// for everything else. Space Grotesk only for the Foresia wordmark (matches the
// logo files). Loaded in app/_layout.tsx. Custom fonts don't change weight via
// fontWeight on native, so each weight is its own family.
export const fonts = {
  /** Serif display: balances, screen titles, call titles. */
  heading: 'Newsreader_500Medium',
  headingSemi: 'InstrumentSans_600SemiBold',
  headingMedium: 'InstrumentSans_500Medium',
  serif: 'Newsreader_400Regular',
  serifMedium: 'Newsreader_500Medium',
  brand: 'SpaceGrotesk_700Bold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  bodyBold: 'InstrumentSans_700Bold',
} as const;

export const radius = { sm: 6, md: 8, lg: 10, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const type = {
  display: { fontFamily: fonts.heading, fontSize: 34, lineHeight: 39, fontWeight: '500', letterSpacing: -0.6, color: colors.ink },
  h1: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 33, fontWeight: '500', letterSpacing: -0.4, color: colors.ink },
  h2: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, fontWeight: '500', letterSpacing: -0.2, color: colors.ink },
  h3: { fontFamily: fonts.headingSemi, fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.muted },
  /** Section title, e.g. "Your calls": serif, like a heading in a report. */
  section: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, fontWeight: '500', letterSpacing: -0.2, color: colors.ink },
  money: { fontFamily: fonts.heading, fontSize: 46, lineHeight: 50, fontWeight: '500', letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums', 'lining-nums'] },
  /** The words of a call, set like a quotation. */
  quote: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 26, color: colors.ink },
} as const;

/** RN Web ignores numberOfLines for wrapping; this keeps one-line text on one line and ellipsizes it like native. */
export const oneLine: TextStyle =
  Platform.OS === 'web' ? ({ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as TextStyle) : {};

/** List row heights: `compact` for single-line rows, `twoLine` for title-plus-meta rows. */
export const row = {
  compact: { minHeight: 48, paddingVertical: space.md },
  twoLine: { minHeight: 56, paddingVertical: space.md },
} as const;
