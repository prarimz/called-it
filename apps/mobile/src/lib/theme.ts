export const colors = {
  bg: '#F5F5F0',
  ink: '#0E0E10',
  accent: '#2D4BE0',
  accentSoft: '#E4E8FB',
  /** Foresia teal, for the logo. Deep shade on light backgrounds (4.9:1 on bg); bright on dark. */
  brand: '#0C7A6C',
  brandBright: '#1AAA96',
  gain: '#0F7B3F',
  gainSoft: '#E4F2E9',
  loss: '#B3261E',
  lossSoft: '#F6E0DE',
  warn: '#8A5A00',
  warnSoft: '#F7EDD9',
  card: '#FFFFFF',
  line: '#E3E3DC',
  /** Recessed neutral fill: search field, round buttons, pressed rows. */
  fill: '#EBEBE4',
  muted: '#636368',
  /** Non-text only (icons, strokes, dots) or text >= 24px. Small text uses muted. */
  faint: '#8A8A8E',
  white: '#FFFFFF',
} as const;

// Space Grotesk for headings and numbers, Inter for body (loaded in
// app/_layout.tsx). Custom fonts don't change weight via fontWeight on
// native, so each weight is its own family: pick the family, not fontWeight.
export const fonts = {
  heading: 'SpaceGrotesk_700Bold',
  headingSemi: 'SpaceGrotesk_600SemiBold',
  headingMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const radius = { sm: 8, md: 10, lg: 12, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const type = {
  display: { fontFamily: fonts.heading, fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -1, color: colors.ink },
  h1: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 32, fontWeight: '700', letterSpacing: -0.8, color: colors.ink },
  h2: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4, color: colors.ink },
  h3: { fontFamily: fonts.headingSemi, fontSize: 16, lineHeight: 20, fontWeight: '600', letterSpacing: -0.2, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.muted },
  /** Bold section title, e.g. "Trending takes". */
  section: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 23, fontWeight: '700', letterSpacing: -0.3, color: colors.ink },
  money: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 44, fontWeight: '700', letterSpacing: -1.5, color: colors.ink, fontVariant: ['tabular-nums'] },
} as const;
