// Web-only polish that React Native styles can't express: crisp text on macOS
// and nicer line breaks (no lonely last words in paragraphs).
if (typeof document !== 'undefined' && !document.getElementById('called-it-polish')) {
  const style = document.createElement('style');
  style.id = 'called-it-polish';
  style.textContent = `
    /* Stack motion (components/StackMotion.tsx). Tabs switch instantly; only stack screens move. */
    [data-stack-screen="push"] { animation: foresia-push 240ms cubic-bezier(0.23, 1, 0.32, 1) both; }
    [data-stack-screen="pop"] { animation: foresia-pop 200ms cubic-bezier(0.23, 1, 0.32, 1) both; }
    @keyframes foresia-push { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: none; } }
    @keyframes foresia-pop { from { opacity: 0.6; transform: translateX(-12px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) {
      [data-stack-screen] { animation: foresia-app-in 120ms linear both; }
    }
    [data-app-in] { animation: foresia-app-in 180ms cubic-bezier(0.23, 1, 0.32, 1) both; }
    @keyframes foresia-app-in { from { opacity: 0; } to { opacity: 1; } }
    /* Controls and the welcome slider aren't text to select: dragging across them never highlights. */
    [role="button"], [role="tab"], [role="tablist"], [role="switch"], [role="link"], [data-noselect] { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    html, body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
    [dir="auto"] { text-wrap: pretty; }
    [tabindex="0"]:focus { outline: none; }
    [tabindex="0"]:focus-visible { outline: 2px solid #0E0E10; outline-offset: 2px; }
    @media (forced-colors: active) { [tabindex="0"]:focus-visible { outline-color: Highlight; } }
    input:focus, textarea:focus { outline: none; }
    input, textarea { caret-color: #0B7366; }
    [role="button"], [role="tab"], [role="switch"] { transition: transform 180ms cubic-bezier(0.23, 1, 0.32, 1), opacity 180ms cubic-bezier(0.23, 1, 0.32, 1), background-color 180ms cubic-bezier(0.23, 1, 0.32, 1); }
    [role="button"]:active, [role="tab"]:active, [role="switch"]:active { transition-duration: 90ms; }
    [data-tab-icon] { transition: transform 100ms cubic-bezier(0.23, 1, 0.32, 1); }
    @media (prefers-reduced-motion: reduce) { [role="button"], [role="tab"], [role="switch"] { transition: none; } }

    /* Liquid glass: the fill, blur, rims and shadow come from glassStyle(); this adds the light from above. */
    [data-glass] { position: relative; }
    [data-glass]::before { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: var(--c-glassSheen); }
  `;
  document.head.appendChild(style);
}

export {};
