# Foresia icons

Foresia draws its own UI icons. The navigation bar uses words (Home · Explore · Activity · You), not
icons, so the icons stay quiet helpers: clean, minimal outlines that sit next to Figtree text.

## Style

- **Canvas:** 22 × 22, one unit = one px at the tab-bar size. Keep about 2 units of padding.
- **Line:** one even stroke, 1.5, round caps and round joins. At small sizes the renderer thickens it so it never draws under 1.2 px.
- **Shapes:** the fewest parts that name the object. No decoration, no inner detail that doesn't help recognition.
- **Shared parts:** the ring is a circle r8 at the centre; boxes use radius 2.2 (1.8 for small ones); deposit and withdraw share one tray. Reuse them.
- **Dots:** solid circles (r1–1.2) where a point is the object (more, info).
- **Filled twin (`on`):** for current and starred states, the same silhouette filled, grown by half a stroke so the edge matches. Inner cuts stay open (evenodd).
- **Colour:** always the passed colour (currentColor in SVG). No second tone.

## Pipeline

1. Draw or change an icon in `tools/icons/draw.mjs` (geometry is code, not copied from a library).
2. Run `node tools/icons/draw.mjs`. It writes `apps/mobile/src/components/iconPaths.ts` and SVGs in `tools/icons/out/`.
3. Look at it at real size, light and dark, in the app before committing.

`components/icons.tsx` renders the paths; `components/Icon.tsx` maps the app's icon names onto them.
Content glyphs inside asset logos (car, pill, chip, coins, currencies) stay Phosphor duotone: they're content, not chrome.

## Set

home, explore, activity, offline, profile, plus, back, forward, chevron-right, chevrons-right,
chevrons-left, close, share, deposit, withdraw, more, search, settings, watch (star), check,
check-circle, x-circle, plus-circle, lock, info, clock, calendar, bank, coin, move, pause, hand,
scale, users, trend-up, trend-down, flag, mail, card, copy, shield, sparkle.
Filled twins: home, explore, activity, profile, settings, watch, sparkle.
