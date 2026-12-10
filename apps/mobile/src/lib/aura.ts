/**
 * Profile "auras": a soft, two-light gradient made from a person's handle, so the
 * same person always gets the same one. Replaces the letter-in-a-circle placeholder.
 * Shared by the in-app Avatar (SVG) and the share image (canvas).
 */

// Hand-picked trios (base, light 1, light 2): soft and brand-adjacent, no neon. Every base
// is at least 40 % lightness (HSL), so no orb reads as a dark blot in either theme.
const PALETTES: [string, string, string][] = [
  ['#3FA796', '#7FD0C3', '#F2C14E'],
  ['#4F7F96', '#4DBCAB', '#F28C6B'],
  ['#CFE8DF', '#6AD4B6', '#F2C14E'],
  ['#E3E1F2', '#9AA7E0', '#F2A48C'],
  ['#5A8A9A', '#E76F51', '#E9C46A'],
  ['#D8E2DC', '#F79D84', '#6D6875'],
  ['#7478A0', '#81B29A', '#F2CC8F'],
  ['#3A9C8C', '#1AAA96', '#F4D58D'],
];

/** How many auras there are to pick from (Edit profile → Change photo). */
export const AURA_COUNT = PALETTES.length;

function hash(s: string): number {
  // FNV-1a: tiny, stable across platforms.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface Aura {
  base: string;
  /** Two soft lights: centre (0–1 of the circle) and radius (0–1). */
  lights: { color: string; x: number; y: number; r: number }[];
}

/** Which of the auras a handle gets when they haven't picked one. */
export const auraIndex = (seed: string) => hash(seed.toLowerCase()) % PALETTES.length;

/** A handle's aura; `pick` (0–7) is the one they chose, else it comes from the handle. */
export function auraFor(seed: string, pick?: number): Aura {
  const h = hash(seed.toLowerCase());
  const [base, c1, c2] = PALETTES[(pick ?? h) % PALETTES.length];
  const f = (shift: number, lo: number, hi: number) => lo + (((h >>> shift) & 0xff) / 255) * (hi - lo);
  return {
    base,
    lights: [
      { color: c1, x: f(3, 0.05, 0.55), y: f(11, 0.05, 0.6), r: f(19, 0.6, 0.95) },
      { color: c2, x: f(7, 0.5, 0.95), y: f(15, 0.45, 0.95), r: f(23, 0.45, 0.8) },
    ],
  };
}
