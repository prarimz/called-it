// Foresia icons, final "minimal" set. 22 × 22 canvas (one unit = one px at 22), stroke 1.5,
// round caps and joins, the fewest parts that name the object. Shared parts reuse the same
// coordinates (circle r8 at the centre, tray, rounded rect radius 2.2).
// Writes cand/F/*.svg for the check sheet and the app's generated iconPaths.ts.
import fs from 'node:fs';
const OUT = new URL('./out/', import.meta.url).pathname;
const TS = new URL('../../apps/mobile/src/components/iconPaths.ts', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const SW = 1.5;
const f = (n) => Math.round(n * 100) / 100;
const circ = (cx, cy, r) => `M${f(cx)} ${f(cy - r)}a${f(r)} ${f(r)} 0 1 1 0 ${f(2 * r)}a${f(r)} ${f(r)} 0 1 1 0 ${f(-2 * r)}Z`;
const rr = (x, y, w, h, r) => `M${f(x + r)} ${y}H${f(x + w - r)}Q${f(x + w)} ${y} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${x} ${f(y + h)} ${x} ${f(y + h - r)}V${f(y + r)}Q${x} ${y} ${f(x + r)} ${y}Z`;
const at = (cx, cy, r, deg) => [f(cx + r * Math.cos((deg * Math.PI) / 180)), f(cy - r * Math.sin((deg * Math.PI) / 180))];
const RING = circ(11, 11, 8);
const DISC = circ(11, 11, 8.75);
const TRAY = 'M4.5 12.5V16Q4.5 18 6.5 18H15.5Q17.5 18 17.5 16V12.5';
const k = Math.SQRT1_2;
const needle = (L, W) => `M${f(11 + L * k)} ${f(11 - L * k)}L${f(11 + W * k)} ${f(11 + W * k)}L${f(11 - L * k)} ${f(11 + L * k)}L${f(11 - W * k)} ${f(11 - W * k)}Z`;
const star = (() => { const p = []; for (let i = 0; i < 10; i++) { const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 3.7 : 7.4; p.push(`${f(11 + r * Math.cos(a))} ${f(11.6 + r * Math.sin(a))}`); } return `M${p.join('L')}Z`; })();
const SPARK = 'M11 3.5C11.5 8 13 9.5 18.5 11C13 12.5 11.5 14 11 18.5C10.5 14 9 12.5 3.5 11C9 9.5 10.5 8 11 3.5Z';
const wifi = (() => { const c = [11, 16.2]; const arc = (r) => { const [a, b] = at(c[0], c[1], r, 135), [x, y] = at(c[0], c[1], r, 45); return `M${a} ${b}A${r} ${r} 0 0 1 ${x} ${y}`; }; return [arc(4), arc(8)]; })();
const HAND = 'M7 11.6V6.6a1.25 1.25 0 0 1 2.5 0V10M9.5 10V5.2a1.25 1.25 0 0 1 2.5 0V10M12 10V6a1.25 1.25 0 0 1 2.5 0V10.4M14.5 10.4V8.2a1.25 1.25 0 0 1 2.5 0V12.6C17 16.2 14.8 18.5 11.6 18.5C9.5 18.5 8.2 17.6 7.1 16.1L5.1 13.4C4.6 12.7 4.8 11.8 5.5 11.4C6.1 11.1 6.7 11.3 7 11.8V12.2';

// l: outlines (stroke). s: solids (evenodd). on: the filled twin (current tab, starred).
const I = {
  home: { l: ['M4 9.4L9.85 4.4Q11 3.45 12.15 4.4L18 9.4V17Q18 19 16 19H6Q4 19 4 17Z'], on: { s: ['M3.25 9.05L9.35 3.82Q11 2.45 12.65 3.82L18.75 9.05V17Q18.75 19.75 16 19.75H6Q3.25 19.75 3.25 17Z'] } },
  explore: { l: [RING, needle(3.6, 1.5)], on: { s: [DISC + needle(3.9, 1.7)] } },
  activity: { l: ['M4.4 16Q5.6 14.9 5.6 13V9.8A5.4 5.4 0 0 1 16.4 9.8V13Q16.4 14.9 17.6 16Z', 'M9.4 19H12.6'], on: { s: ['M3.4 16.75Q4.85 15.5 4.85 13V9.8A6.15 6.15 0 0 1 17.15 9.8V13Q17.15 15.5 18.6 16.75Z'], l: ['M9.4 19H12.6'] } },
  offline: { l: [...wifi, 'M4 4L18 18'], s: [circ(11, 16.2, 1.1)] },
  profile: { l: [circ(11, 7.4, 3.3), 'M4.6 19C4.9 15.6 7.6 13.6 11 13.6C14.4 13.6 17.1 15.6 17.4 19'], on: { s: [circ(11, 7.4, 4.05), 'M3.85 19.75C3.85 15.2 7.1 12.85 11 12.85C14.9 12.85 18.15 15.2 18.15 19.75Z'] } },
  plus: { l: ['M11 4.5V17.5M4.5 11H17.5'] },
  back: { l: ['M13.5 5L7.5 11L13.5 17'] },
  forward: { l: ['M8.5 5L14.5 11L8.5 17'] },
  'chevron-right': { l: ['M9.2 7.4L12.8 11L9.2 14.6'] },
  'chevrons-right': { l: ['M6.5 7L10.5 11L6.5 15M11.5 7L15.5 11L11.5 15'] },
  'chevrons-left': { l: ['M15.5 7L11.5 11L15.5 15M10.5 7L6.5 11L10.5 15'] },
  close: { l: ['M6 6L16 16M16 6L6 16'] },
  share: { l: ['M11 3.8V13.4M7.6 7L11 3.6L14.4 7', 'M7.4 10H6.6Q5 10 5 11.6V16.4Q5 18 6.6 18H15.4Q17 18 17 16.4V11.6Q17 10 15.4 10H14.6'] },
  deposit: { l: [TRAY, 'M11 3.8V12.6M7.6 9.2L11 12.6L14.4 9.2'] },
  withdraw: { l: [TRAY, 'M11 13V4M7.6 7.4L11 4L14.4 7.4'] },
  more: { s: [circ(5.5, 11, 1.2) + circ(11, 11, 1.2) + circ(16.5, 11, 1.2)] },
  search: { l: [circ(10, 10, 5.8), 'M14.3 14.3L18 18'] },
  settings: { l: ['M4 7.5H8.2M12.6 7.5H18M4 14.5H9.4M13.8 14.5H18', circ(10.4, 7.5, 2.2), circ(11.6, 14.5, 2.2)], on: { l: ['M4 7.5H8.2M12.6 7.5H18M4 14.5H9.4M13.8 14.5H18'], s: [circ(10.4, 7.5, 2.95), circ(11.6, 14.5, 2.95)] } },
  watch: { l: [star], on: { s: [star], l: [star] } },
  check: { l: ['M5.5 11.4L9.3 15.2L16.5 7.2'] },
  'check-circle': { l: [RING, 'M7.6 11.3L10 13.7L14.5 8.8'] },
  'x-circle': { l: [RING, 'M8.4 8.4L13.6 13.6M13.6 8.4L8.4 13.6'] },
  'plus-circle': { l: [RING, 'M11 7.5V14.5M7.5 11H14.5'] },
  lock: { l: [rr(5, 9.6, 12, 8.4, 1.8), 'M7.8 9.6V7.4A3.2 3.2 0 0 1 14.2 7.4V9.6'] },
  info: { l: [RING, 'M11 10.4V15'], s: [circ(11, 7.4, 1)] },
  clock: { l: [RING, 'M11 6.8V11L13.8 12.8'] },
  calendar: { l: [rr(4, 5.5, 14, 13, 2.2), 'M4 9.5H18M8 3.5V6.5M14 3.5V6.5'] },
  bank: { l: ['M3.8 8.6L11 4L18.2 8.6Z', 'M6.5 11.2V15.5M11 11.2V15.5M15.5 11.2V15.5M4 18.5H18'] },
  coin: { l: [RING, 'M13.4 8.4C12.9 7.8 12.1 7.4 11 7.4C9.6 7.4 8.7 8.1 8.7 9.1C8.7 11.6 13.4 10.3 13.4 12.8C13.4 13.9 12.4 14.6 11 14.6C9.9 14.6 9 14.1 8.5 13.4M11 5.8V7.4M11 14.6V16.2'] },
  move: { l: ['M7.5 17.5V4.5M4.5 7.5L7.5 4.5L10.5 7.5', 'M14.5 4.5V17.5M11.5 14.5L14.5 17.5L17.5 14.5'] },
  pause: { l: ['M8.5 6V16M13.5 6V16'] },
  hand: { l: [HAND] },
  scale: { l: ['M11 4.5V18M7.5 18H14.5M4.5 7H17.5', 'M4.5 7L2.8 12M4.5 7L6.2 12M17.5 7L15.8 12M17.5 7L19.2 12', 'M2.8 12A1.7 1.7 0 0 0 6.2 12Z', 'M15.8 12A1.7 1.7 0 0 0 19.2 12Z'] },
  users: { l: [circ(8.5, 7.6, 3), 'M3 18.5C3.2 15.4 5.5 13.4 8.5 13.4C11.5 13.4 13.8 15.4 14 18.5', 'M14 4.8A3 3 0 0 1 14 10.4', 'M16.2 13.6C18 14.3 19 16 19.1 18.5'] },
  'trend-up': { l: ['M3.5 15.5L8.5 10.5L11.5 13.5L18 7', 'M13.8 7H18V11.2'] },
  'trend-down': { l: ['M3.5 6.5L8.5 11.5L11.5 8.5L18 15', 'M13.8 15H18V10.8'] },
  flag: { l: ['M5.5 3.8V18.5', 'M5.5 4.5H15.5L13 8.5L15.5 12.5H5.5'] },
  mail: { l: [rr(3.5, 5.5, 15, 11, 2.2), 'M4.3 7L11 11.6L17.7 7'] },
  card: { l: [rr(3.5, 5.5, 15, 11, 2.2), 'M3.5 9H18.5M6.5 13.2H9'] },
  copy: { l: [rr(7.5, 8, 10, 10, 1.6), 'M14.5 5.5V5.4Q14.5 4 13 4H6Q4.5 4 4.5 5.5V12.5Q4.5 14 6 14H6.1'] },
  shield: { l: ['M11 3.5L17.5 6V10.5C17.5 14.4 14.8 17.3 11 18.6C7.2 17.3 4.5 14.4 4.5 10.5V6Z', 'M8.4 11L10.3 12.9L13.8 9.2'] },
  sparkle: { l: [SPARK], on: { s: [SPARK], l: [SPARK] } },
};

const line = (d) => `<path d="${d}" stroke="currentColor" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`;
const svg = (v) => `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22" fill="none">${(v.s || []).map(solid).join('')}${(v.l || []).map(line).join('')}</svg>`;
for (const [n, ic] of Object.entries(I)) {
  fs.writeFileSync(`${OUT}${n}.svg`, svg(ic));
  if (ic.on) fs.writeFileSync(`${OUT}${n}-on.svg`, svg(ic.on));
}
let ts = `/**
 * Foresia's icon geometry. GENERATED by the ICONS.md pipeline: change the drawing there, not here.
 * 22 × 22 canvas, one unit = one px at 22. \`l\` are outlines (stroke 1.5, round caps and joins),
 * \`s\` are solids (evenodd), \`on\` is the filled twin for current and starred states.
 */
export type IconPaths = { l?: string[]; s?: string[]; on?: { l?: string[]; s?: string[] } };

export const ICON_STROKE = ${SW};

export const ICON_PATHS: Record<string, IconPaths> = {
`;
for (const [n, ic] of Object.entries(I)) ts += `  ${/^[a-z]+$/.test(n) ? n : `'${n}'`}: ${JSON.stringify(ic).replace(/"(l|s|on)":/g, '$1: ')},\n`;
ts += '};\n';
fs.writeFileSync(TS, ts);
console.log(Object.keys(I).length, 'icons');
