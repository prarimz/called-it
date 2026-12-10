// Web-only polish that React Native styles can't express: crisp text on macOS
// and nicer line breaks (no lonely last words in paragraphs).
if (typeof document !== 'undefined' && !document.getElementById('called-it-polish')) {
  const style = document.createElement('style');
  style.id = 'called-it-polish';
  style.textContent = `
    html, body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
    [dir="auto"] { text-wrap: pretty; }
    [tabindex="0"]:focus { outline: none; }
    [tabindex="0"]:focus-visible { outline: 2px solid #0E0E10; outline-offset: 2px; }
    @media (forced-colors: active) { [tabindex="0"]:focus-visible { outline-color: Highlight; } }
    input:focus, textarea:focus { outline: none; }
    input, textarea { caret-color: #0B7366; }
    [role="button"], [role="tab"], [role="switch"] { transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms cubic-bezier(0.23, 1, 0.32, 1); }
    @media (prefers-reduced-motion: reduce) { [role="button"], [role="tab"], [role="switch"] { transition: none; } }

    /* Liquid glass. The fill, blur and shadow come from glassStyle(); this adds the
       light: a specular rim (bright on top, fading down the sides, a faint return at
       the bottom), a soft sheen across the upper half, and the lens for the active tab. */
    [data-glass] { position: relative; }
    [data-glass]::before, [data-glass]::after { content: ''; position: absolute; pointer-events: none; border-radius: inherit; }
    [data-glass="bar"]::before, [data-glass="button"]::before {
      inset: 0;
      background: linear-gradient(180deg, var(--c-glassSheen) 0%, transparent 52%);
    }
    [data-glass="bar"]::after, [data-glass="button"]::after, [data-glass="lens"]::after {
      inset: 0; padding: 1px;
      background: linear-gradient(180deg, var(--c-glassRimTop) 0%, var(--c-glassRimBottom) 42%, var(--c-glassRimBottom) 72%, color-mix(in srgb, var(--c-glassRimTop) 55%, transparent) 100%);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    }
    [data-glass="edge"]::after { left: 0; right: 0; top: 0; height: 1px; border-radius: 0; background: linear-gradient(90deg, transparent, var(--c-glassRimTop) 18%, var(--c-glassRimTop) 82%, transparent); }
    :root[data-theme="light"] [data-glass="edge"]::after { background: var(--c-lineStrong); }
    [data-glass="lens"] {
      background: radial-gradient(120% 100% at 50% 0%, var(--c-glassLens) 0%, color-mix(in srgb, var(--c-glassLens) 55%, transparent) 100%);
      box-shadow: inset 0 1px 1px color-mix(in srgb, var(--c-glassLensRim) 60%, transparent), inset 0 -2px 6px rgba(0,0,0,0.06), 0 2px 8px -2px rgba(0,0,0,0.22);
      -webkit-backdrop-filter: saturate(160%) brightness(1.06);
      backdrop-filter: saturate(160%) brightness(1.06);
    }
    [data-glass="lens"]::after { background: linear-gradient(180deg, var(--c-glassLensRim) 0%, transparent 55%, color-mix(in srgb, var(--c-glassLensRim) 35%, transparent) 100%); }
    [data-glass="button"]::before { background: linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 50%); }
    [data-glass="button"]::after { background: linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.06) 45%, rgba(255,255,255,0.16) 100%); }
  `;
  document.head.appendChild(style);
}

export {};
