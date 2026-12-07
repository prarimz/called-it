import { colors, isDark } from './theme';

// Web-only polish that React Native styles can't express: crisp text on macOS
// and nicer line breaks (no lonely last words in paragraphs).
if (typeof document !== 'undefined' && !document.getElementById('called-it-polish')) {
  const style = document.createElement('style');
  style.id = 'called-it-polish';
  style.textContent = `
    html, body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; background: ${colors.bg}; color-scheme: ${isDark ? 'dark' : 'light'}; }
    [dir="auto"] { text-wrap: pretty; }
    [tabindex="0"]:focus { outline: none; }
    [tabindex="0"]:focus-visible { outline: 2px solid ${colors.ink}; outline-offset: 2px; }
    @media (forced-colors: active) { [tabindex="0"]:focus-visible { outline-color: Highlight; } }
    input:focus, textarea:focus { outline: none; }
    input, textarea { caret-color: ${colors.accent}; }
    [role="button"], [role="tab"], [role="switch"] { transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms cubic-bezier(0.23, 1, 0.32, 1); }
    @media (prefers-reduced-motion: reduce) { [role="button"], [role="tab"], [role="switch"] { transition: none; } }
  `;
  document.head.appendChild(style);
}

export {};
