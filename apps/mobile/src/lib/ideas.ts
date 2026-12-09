/** Starter ideas: tap one to start a call from it (Home and New call). Prompts, not counts; short enough (32 or less) to never truncate. The first four lead on Home. */
export type IdeaTopic = 'AI' | 'Energy' | 'Health' | 'Crypto' | 'Macro';
export const IDEAS: { text: string; ids: string[]; topic: IdeaTopic }[] = [
  { text: 'Nuclear is back', ids: ['ccj', 'vst', 'gold'], topic: 'Energy' },
  { text: 'Rate cuts are coming', ids: ['pm-fed-cut', 'spy', 'gold'], topic: 'Macro' },
  { text: 'Weight-loss drugs go mainstream', ids: ['nvo', 'lly'], topic: 'Health' },
  { text: 'Bitcoin hits new highs', ids: ['btc', 'coin', 'pm-btc-150k'], topic: 'Crypto' },
  { text: 'AI keeps eating the world', ids: ['nvda', 'msft', 'tsm'], topic: 'AI' },
  { text: 'Copper runs short', ids: ['copper', 'vst'], topic: 'Energy' },
  { text: 'Gold beats the dollar', ids: ['gold', 'silver'], topic: 'Macro' },
  { text: 'Stablecoins replace cards', ids: ['eth', 'sol', 'coin'], topic: 'Crypto' },
];

export const IDEA_TOPICS: IdeaTopic[] = ['AI', 'Energy', 'Health', 'Crypto', 'Macro'];
