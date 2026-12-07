// Web-only polish that React Native styles can't express: crisp text on macOS
// and nicer line breaks (no lonely last words in paragraphs).
if (typeof document !== 'undefined' && !document.getElementById('called-it-polish')) {
  const style = document.createElement('style');
  style.id = 'called-it-polish';
  style.textContent = `
    html, body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
    [dir="auto"] { text-wrap: pretty; }
  `;
  document.head.appendChild(style);
}

export {};
