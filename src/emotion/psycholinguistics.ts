import type { EmotionId, ExperientialState } from './types';
import type { EmotionWeights } from './lexicon';

/**
 * 3D Valence-Arousal-Dominance coordinates calibrated from Mehrabian & Russell (1974),
 * Russell's Circumplex (1980), Warriner-Kuperman-Brysbaert (2013), and NRC VAD (Mohammad 2018).
 * - valence:   -1 (unpleasant) .. +1 (pleasant)
 * - arousal:    0 (hushed/deactivated) .. 1 (kinetic/activated)
 * - dominance:  0 (vulnerable/overwhelmed/dwarfed) .. 1 (in-control/assertive/empowered)
 */
export interface VadVector {
  valence: number;
  arousal: number;
  dominance: number;
}

export const EMOTION_VAD: Record<EmotionId, VadVector> = {
  joy: { valence: 0.86, arousal: 0.62, dominance: 0.78 },
  excitement: { valence: 0.82, arousal: 0.91, dominance: 0.76 },
  calm: { valence: 0.52, arousal: 0.15, dominance: 0.66 },
  gratitude: { valence: 0.8, arousal: 0.36, dominance: 0.6 },
  hope: { valence: 0.68, arousal: 0.48, dominance: 0.68 },
  nostalgia: { valence: 0.08, arousal: 0.26, dominance: 0.44 },
  melancholy: { valence: -0.74, arousal: 0.2, dominance: 0.22 },
  anxiety: { valence: -0.68, arousal: 0.85, dominance: 0.24 },
  frustration: { valence: -0.72, arousal: 0.78, dominance: 0.68 },
  wonder: { valence: 0.74, arousal: 0.58, dominance: 0.34 },
};

/**
 * Cowen & Keltner (2019, PNAS) + NRC-VAD / Warriner et al. (2013) 3D VAD coordinates
 * for all 22 fine-grained experiential states (separating hot anger from dry exasperation,
 * flat boredom from serene stillness, inward shame/guilt from outward tension, etc.).
 */
export const STATE_VAD: Record<ExperientialState, VadVector> = {
  anger: { valence: -0.82, arousal: 0.88, dominance: 0.78 },
  exasperation: { valence: -0.66, arousal: 0.62, dominance: 0.58 },
  shame: { valence: -0.78, arousal: 0.42, dominance: 0.14 },
  guilt: { valence: -0.7, arousal: 0.48, dominance: 0.22 },
  disappointment: { valence: -0.64, arousal: 0.26, dominance: 0.28 },
  boredom: { valence: -0.22, arousal: 0.16, dominance: 0.42 },
  envy: { valence: -0.62, arousal: 0.64, dominance: 0.36 },
  grief: { valence: -0.84, arousal: 0.24, dominance: 0.16 },
  loneliness: { valence: -0.72, arousal: 0.22, dominance: 0.22 },
  fatigue: { valence: -0.34, arousal: 0.12, dominance: 0.32 },
  overwhelm: { valence: -0.72, arousal: 0.86, dominance: 0.18 },
  tension: { valence: -0.6, arousal: 0.78, dominance: 0.38 },
  ambivalence: { valence: 0.0, arousal: 0.42, dominance: 0.44 },
  focus: { valence: 0.28, arousal: 0.46, dominance: 0.72 },
  stillness: { valence: 0.5, arousal: 0.12, dominance: 0.68 },
  contentment: { valence: 0.7, arousal: 0.24, dominance: 0.72 },
  relief: { valence: 0.72, arousal: 0.28, dominance: 0.7 },
  tenderness: { valence: 0.82, arousal: 0.28, dominance: 0.58 },
  intimacy: { valence: 0.84, arousal: 0.36, dominance: 0.64 },
  pride: { valence: 0.84, arousal: 0.62, dominance: 0.86 },
  anticipation: { valence: 0.74, arousal: 0.78, dominance: 0.7 },
  awe: { valence: 0.78, arousal: 0.58, dominance: 0.32 },
};

/**
 * Irregular verb, participle, and derivational lemma lookup so inflected literary prose
 * ("unraveled", "lingered", "glistening", "sank", "stung", "unclenched") resolves cleanly.
 */
const IRREGULAR_LEMMAS: Record<string, string> = {
  sank: 'sink',
  sunk: 'sink',
  wept: 'weep',
  stung: 'sting',
  sung: 'sing',
  sang: 'sing',
  held: 'hold',
  fell: 'fall',
  fallen: 'fall',
  broke: 'break',
  broken: 'break',
  frozen: 'freeze',
  froze: 'freeze',
  torn: 'tear',
  shook: 'shake',
  shaken: 'shake',
  slept: 'sleep',
  crept: 'creep',
  drank: 'drink',
  lit: 'light',
  caught: 'catch',
  fought: 'fight',
  forgot: 'forget',
  forgotten: 'forget',
  shone: 'shine',
  flew: 'fly',
  flown: 'fly',
  grew: 'grow',
  grown: 'grow',
  ran: 'run',
  stood: 'stand',
  sat: 'sit',
  felt: 'feel',
  kept: 'keep',
  left: 'leave',
  lost: 'lose',
  spoke: 'speak',
  spoken: 'speak',
  swelled: 'swell',
  swollen: 'swell',
  clung: 'cling',
  spun: 'spin',
  wound: 'wind',
  unwound: 'unwind',
  worse: 'bad',
  worst: 'worst',
  happier: 'happy',
  happiest: 'happy',
  sadder: 'sad',
  saddest: 'sad',
  heavier: 'heavy',
  heaviest: 'heavy',
  lighter: 'lighter',
  calmer: 'calm',
  calmest: 'calm',
  warmer: 'warm',
  warmest: 'warm',
  gentler: 'gentle',
  gentlest: 'gentle',
  lonelier: 'lonely',
  loneliest: 'lonely',
  emptier: 'empty',
  emptiest: 'empty',
  angrier: 'angry',
  angriest: 'angry',
  brighter: 'brighter',
  brightest: 'bright',
  darker: 'dark',
  darkest: 'dark',
  steadier: 'steady',
  steadiest: 'steady',
  clearer: 'clearer',
};

/**
 * Generate ordered morphological lemma candidates for an English surface token.
 */
export function lemmatizeCandidates(word: string): string[] {
  const out: string[] = [];
  const push = (w: string) => {
    if (w.length >= 3 && w !== word && !out.includes(w)) {
      out.push(w);
    }
  };

  if (IRREGULAR_LEMMAS[word]) {
    push(IRREGULAR_LEMMAS[word]);
  }

  if (word.length <= 3) return out;

  if (word.endsWith('ies') && word.length > 4) push(`${word.slice(0, -3)}y`);
  if (word.endsWith('ied') && word.length > 4) push(`${word.slice(0, -3)}y`);
  if (word.endsWith('ier') && word.length > 4) push(`${word.slice(0, -3)}y`);
  if (word.endsWith('iest') && word.length > 5) push(`${word.slice(0, -4)}y`);
  if (word.endsWith('ily') && word.length > 5) push(`${word.slice(0, -3)}y`);
  if (word.endsWith('iness') && word.length > 6) push(`${word.slice(0, -5)}y`);

  if (word.endsWith('ing') && word.length > 5) {
    const base = word.slice(0, -3);
    push(base);
    push(`${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      push(base.slice(0, -1));
    }
    if (base.endsWith('ck')) push(base.slice(0, -1));
    if (base.endsWith('y')) push(`${base.slice(0, -1)}ie`);
  }

  if (word.endsWith('ed') && word.length > 4) {
    const base = word.slice(0, -2);
    push(base);
    push(`${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      push(base.slice(0, -1));
    }
  }

  if (word.endsWith('ment') && word.length > 6) push(word.slice(0, -4));
  if (word.endsWith('ness') && word.length > 6) {
    const base = word.slice(0, -4);
    push(base);
    if (base.endsWith('i')) push(`${base.slice(0, -1)}y`);
  }
  if (word.endsWith('ful') && word.length > 5) push(word.slice(0, -3));
  if (word.endsWith('less') && word.length > 6) push(word.slice(0, -4));
  if (word.endsWith('ly') && word.length > 4) {
    const base = word.slice(0, -2);
    push(base);
    if (base.endsWith('i')) push(`${base.slice(0, -1)}y`);
    if (base.endsWith('b')) push(`${base}le`);
  }
  if (word.endsWith('est') && word.length > 5) {
    const base = word.slice(0, -3);
    push(base);
    push(`${base}e`);
  }
  if (word.endsWith('er') && word.length > 4) {
    const base = word.slice(0, -2);
    push(base);
    push(`${base}e`);
  }
  if (word.endsWith('es') && word.length > 4) {
    push(word.slice(0, -2));
    push(word.slice(0, -1));
  } else if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
    push(word.slice(0, -1));
  }

  return out;
}

export interface ImplicitImageryEntry {
  phrase: string;
  weights: EmotionWeights;
  vad: VadVector;
  selfContainedNegation?: boolean;
}

/**
 * Embodied somatic metaphors (Kövecses 2000) and literary / environmental diary imagery
 * that convey authentic affect even when ZERO explicit emotion adjectives appear.
 */
export const IMPLICIT_IMAGERY_PATTERNS: readonly ImplicitImageryEntry[] = [
  // Melancholy: cold/abandoned objects, still interior solitude, downward posture
  {
    phrase: 'tea went cold',
    weights: { melancholy: 1.4, nostalgia: 0.45 },
    vad: { valence: -0.62, arousal: 0.14, dominance: 0.24 },
  },
  {
    phrase: 'coffee went cold',
    weights: { melancholy: 1.35, nostalgia: 0.4 },
    vad: { valence: -0.6, arousal: 0.16, dominance: 0.25 },
  },
  {
    phrase: 'cup went cold',
    weights: { melancholy: 1.35, nostalgia: 0.4 },
    vad: { valence: -0.6, arousal: 0.15, dominance: 0.25 },
  },
  {
    phrase: 'went cold',
    weights: { melancholy: 1.15, nostalgia: 0.35 },
    vad: { valence: -0.58, arousal: 0.16, dominance: 0.26 },
  },
  {
    phrase: 'rain streak the glass',
    weights: { melancholy: 0.95, nostalgia: 0.45, calm: 0.2 },
    vad: { valence: -0.45, arousal: 0.16, dominance: 0.32 },
  },
  {
    phrase: 'rain streaking the glass',
    weights: { melancholy: 0.95, nostalgia: 0.45, calm: 0.2 },
    vad: { valence: -0.45, arousal: 0.16, dominance: 0.32 },
  },
  {
    phrase: 'rain streaked the glass',
    weights: { melancholy: 0.95, nostalgia: 0.45, calm: 0.2 },
    vad: { valence: -0.45, arousal: 0.16, dominance: 0.32 },
  },
  {
    phrase: 'sat by the window watching',
    weights: { melancholy: 0.65, nostalgia: 0.45, calm: 0.35 },
    vad: { valence: -0.25, arousal: 0.15, dominance: 0.32 },
  },
  {
    phrase: 'stared out the window',
    weights: { melancholy: 1.05, nostalgia: 0.5 },
    vad: { valence: -0.5, arousal: 0.16, dominance: 0.26 },
  },
  {
    phrase: 'stared at the ceiling',
    weights: { melancholy: 1.1, anxiety: 0.85 },
    vad: { valence: -0.62, arousal: 0.45, dominance: 0.2 },
  },
  {
    phrase: 'stared at the wall',
    weights: { melancholy: 1.25 },
    vad: { valence: -0.68, arousal: 0.14, dominance: 0.2 },
  },
  {
    phrase: 'silent room',
    weights: { melancholy: 0.95, calm: 0.35 },
    vad: { valence: -0.4, arousal: 0.14, dominance: 0.32 },
  },
  {
    phrase: 'quiet house',
    weights: { melancholy: 0.9, nostalgia: 0.45 },
    vad: { valence: -0.35, arousal: 0.15, dominance: 0.34 },
  },
  {
    phrase: 'dark room',
    weights: { melancholy: 1.15 },
    vad: { valence: -0.65, arousal: 0.16, dominance: 0.22 },
  },
  {
    phrase: 'lights off',
    weights: { melancholy: 0.85, calm: 0.3 },
    vad: { valence: -0.35, arousal: 0.14, dominance: 0.32 },
  },
  {
    phrase: 'shoulders slumped',
    weights: { melancholy: 1.25, frustration: 0.4 },
    vad: { valence: -0.68, arousal: 0.2, dominance: 0.2 },
  },
  {
    phrase: 'dragged my feet',
    weights: { melancholy: 1.05, frustration: 0.55 },
    vad: { valence: -0.58, arousal: 0.22, dominance: 0.28 },
  },
  {
    phrase: 'voice cracked',
    weights: { melancholy: 1.35, anxiety: 0.35 },
    vad: { valence: -0.7, arousal: 0.36, dominance: 0.2 },
  },
  {
    phrase: 'eyes stung',
    weights: { melancholy: 1.35, nostalgia: 0.3 },
    vad: { valence: -0.7, arousal: 0.28, dominance: 0.22 },
  },
  {
    phrase: 'sink full of dishes',
    weights: { melancholy: 0.9, frustration: 0.75 },
    vad: { valence: -0.55, arousal: 0.3, dominance: 0.28 },
  },
  {
    phrase: 'unopened messages',
    weights: { melancholy: 0.85, anxiety: 0.85 },
    vad: { valence: -0.55, arousal: 0.48, dominance: 0.24 },
  },
  {
    phrase: "couldn't bring myself to",
    weights: { melancholy: 1.35, anxiety: 0.35 },
    vad: { valence: -0.7, arousal: 0.2, dominance: 0.18 },
    selfContainedNegation: true,
  },
  {
    phrase: 'pulled the blanket over',
    weights: { melancholy: 0.95, calm: 0.3 },
    vad: { valence: -0.45, arousal: 0.16, dominance: 0.24 },
  },
  {
    phrase: 'curled up in bed',
    weights: { melancholy: 0.95, calm: 0.35 },
    vad: { valence: -0.4, arousal: 0.16, dominance: 0.26 },
  },
  {
    phrase: 'left on read',
    weights: { melancholy: 1.05, anxiety: 0.65, frustration: 0.4 },
    vad: { valence: -0.62, arousal: 0.48, dominance: 0.24 },
  },
  {
    phrase: 'empty chair',
    weights: { melancholy: 1.35, nostalgia: 0.85 },
    vad: { valence: -0.68, arousal: 0.18, dominance: 0.22 },
  },

  // Communal warmth, gratitude & serene shared moments (zero emotion adjectives)
  {
    phrase: 'stayed on the porch',
    weights: { calm: 1.05, gratitude: 0.8, nostalgia: 0.45 },
    vad: { valence: 0.68, arousal: 0.2, dominance: 0.64 },
  },
  {
    phrase: 'on the porch',
    weights: { calm: 0.85, gratitude: 0.55, nostalgia: 0.4 },
    vad: { valence: 0.58, arousal: 0.22, dominance: 0.62 },
  },
  {
    phrase: 'passing around',
    weights: { gratitude: 1.05, joy: 0.85 },
    vad: { valence: 0.78, arousal: 0.42, dominance: 0.66 },
  },
  {
    phrase: 'last slice of pie',
    weights: { gratitude: 0.95, joy: 0.8, nostalgia: 0.55 },
    vad: { valence: 0.76, arousal: 0.34, dominance: 0.64 },
  },
  {
    phrase: 'crickets sang',
    weights: { calm: 1.05, wonder: 0.65, nostalgia: 0.55 },
    vad: { valence: 0.66, arousal: 0.2, dominance: 0.52 },
  },
  {
    phrase: 'crickets chirping',
    weights: { calm: 0.95, wonder: 0.5, nostalgia: 0.45 },
    vad: { valence: 0.62, arousal: 0.2, dominance: 0.54 },
  },
  {
    phrase: 'shared table',
    weights: { gratitude: 1.15, joy: 0.75 },
    vad: { valence: 0.8, arousal: 0.38, dominance: 0.64 },
  },
  {
    phrase: 'around the table',
    weights: { gratitude: 1.05, joy: 0.7, calm: 0.35 },
    vad: { valence: 0.76, arousal: 0.38, dominance: 0.64 },
  },
  {
    phrase: 'stayed up talking',
    weights: { gratitude: 1.05, joy: 0.85, nostalgia: 0.4 },
    vad: { valence: 0.78, arousal: 0.44, dominance: 0.65 },
  },
  {
    phrase: 'warm bread',
    weights: { gratitude: 0.85, calm: 0.65, joy: 0.4 },
    vad: { valence: 0.72, arousal: 0.28, dominance: 0.64 },
  },
  {
    phrase: 'made me coffee',
    weights: { gratitude: 1.2, joy: 0.55 },
    vad: { valence: 0.78, arousal: 0.32, dominance: 0.62 },
  },
  {
    phrase: 'brought me soup',
    weights: { gratitude: 1.35, calm: 0.45 },
    vad: { valence: 0.8, arousal: 0.26, dominance: 0.6 },
  },
  {
    phrase: 'handwritten note',
    weights: { gratitude: 1.2, nostalgia: 0.65, joy: 0.45 },
    vad: { valence: 0.74, arousal: 0.3, dominance: 0.58 },
  },

  // Late-night work pressure, emails, obstruction & friction (zero emotion adjectives)
  {
    phrase: 'emails landed at',
    weights: { frustration: 1.2, anxiety: 1.15 },
    vad: { valence: -0.7, arousal: 0.82, dominance: 0.42 },
  },
  {
    phrase: 'email landed at',
    weights: { frustration: 1.15, anxiety: 1.05 },
    vad: { valence: -0.68, arousal: 0.8, dominance: 0.42 },
  },
  {
    phrase: 'at 11pm',
    weights: { anxiety: 0.95, frustration: 0.9 },
    vad: { valence: -0.6, arousal: 0.78, dominance: 0.36 },
  },
  {
    phrase: 'at midnight',
    weights: { anxiety: 0.8, frustration: 0.65, melancholy: 0.35 },
    vad: { valence: -0.5, arousal: 0.68, dominance: 0.34 },
  },
  {
    phrase: 'at 2am',
    weights: { anxiety: 1.05, melancholy: 0.55 },
    vad: { valence: -0.62, arousal: 0.72, dominance: 0.25 },
  },
  {
    phrase: 'at 3am',
    weights: { anxiety: 1.1, melancholy: 0.6 },
    vad: { valence: -0.65, arousal: 0.72, dominance: 0.24 },
  },
  {
    phrase: "still don't match",
    weights: { frustration: 1.45, anxiety: 0.65 },
    vad: { valence: -0.74, arousal: 0.78, dominance: 0.56 },
    selfContainedNegation: true,
  },
  {
    phrase: "still doesn't match",
    weights: { frustration: 1.45, anxiety: 0.65 },
    vad: { valence: -0.74, arousal: 0.78, dominance: 0.56 },
    selfContainedNegation: true,
  },
  {
    phrase: "still don't work",
    weights: { frustration: 1.45, anxiety: 0.5 },
    vad: { valence: -0.76, arousal: 0.8, dominance: 0.58 },
    selfContainedNegation: true,
  },
  {
    phrase: "still doesn't work",
    weights: { frustration: 1.45, anxiety: 0.5 },
    vad: { valence: -0.76, arousal: 0.8, dominance: 0.58 },
    selfContainedNegation: true,
  },
  {
    phrase: 'asking why',
    weights: { anxiety: 0.7, frustration: 0.75 },
    vad: { valence: -0.52, arousal: 0.72, dominance: 0.42 },
  },
  {
    phrase: 'jaw clenched',
    weights: { frustration: 1.35, anxiety: 0.75 },
    vad: { valence: -0.72, arousal: 0.82, dominance: 0.62 },
  },
  {
    phrase: 'clenched my jaw',
    weights: { frustration: 1.35, anxiety: 0.75 },
    vad: { valence: -0.72, arousal: 0.82, dominance: 0.62 },
  },
  {
    phrase: 'gritted my teeth',
    weights: { frustration: 1.4, anxiety: 0.45 },
    vad: { valence: -0.74, arousal: 0.82, dominance: 0.7 },
  },
  {
    phrase: 'bit my tongue',
    weights: { frustration: 1.35, anxiety: 0.4 },
    vad: { valence: -0.68, arousal: 0.74, dominance: 0.56 },
  },
  {
    phrase: 'blood boiling',
    weights: { frustration: 1.6 },
    vad: { valence: -0.82, arousal: 0.9, dominance: 0.78 },
  },
  {
    phrase: 'boiling over',
    weights: { frustration: 1.55 },
    vad: { valence: -0.8, arousal: 0.88, dominance: 0.76 },
  },
  {
    phrase: 'temples throbbing',
    weights: { frustration: 1.2, anxiety: 0.85 },
    vad: { valence: -0.68, arousal: 0.78, dominance: 0.42 },
  },
  {
    phrase: 'refused to listen',
    weights: { frustration: 1.5 },
    vad: { valence: -0.78, arousal: 0.82, dominance: 0.72 },
  },
  {
    phrase: 'talked over me',
    weights: { frustration: 1.45 },
    vad: { valence: -0.75, arousal: 0.8, dominance: 0.66 },
  },
  {
    phrase: 'moved the goalposts',
    weights: { frustration: 1.5 },
    vad: { valence: -0.78, arousal: 0.8, dominance: 0.68 },
  },

  // Somatic anxiety (low dominance + high arousal)
  {
    phrase: 'stomach dropped',
    weights: { anxiety: 1.55, melancholy: 0.35 },
    vad: { valence: -0.75, arousal: 0.86, dominance: 0.18 },
  },
  {
    phrase: 'stomach churned',
    weights: { anxiety: 1.45 },
    vad: { valence: -0.7, arousal: 0.84, dominance: 0.22 },
  },
  {
    phrase: 'shallow breaths',
    weights: { anxiety: 1.4 },
    vad: { valence: -0.66, arousal: 0.82, dominance: 0.22 },
  },
  {
    phrase: 'palms sweating',
    weights: { anxiety: 1.35 },
    vad: { valence: -0.64, arousal: 0.84, dominance: 0.22 },
  },
  {
    phrase: 'cold sweat',
    weights: { anxiety: 1.5 },
    vad: { valence: -0.74, arousal: 0.88, dominance: 0.18 },
  },
  {
    phrase: 'pulse spiked',
    weights: { anxiety: 1.35, excitement: 0.3 },
    vad: { valence: -0.58, arousal: 0.9, dominance: 0.24 },
  },
  {
    phrase: 'throat constricted',
    weights: { anxiety: 1.45, melancholy: 0.4 },
    vad: { valence: -0.72, arousal: 0.82, dominance: 0.2 },
  },
  {
    phrase: 'checking my phone every',
    weights: { anxiety: 1.25 },
    vad: { valence: -0.58, arousal: 0.78, dominance: 0.26 },
  },
  {
    phrase: "mind wouldn't stop",
    weights: { anxiety: 1.45 },
    vad: { valence: -0.68, arousal: 0.84, dominance: 0.2 },
    selfContainedNegation: true,
  },
  {
    phrase: "couldn't sit still",
    weights: { anxiety: 1.15, excitement: 0.45 },
    vad: { valence: -0.32, arousal: 0.86, dominance: 0.32 },
    selfContainedNegation: true,
  },

  // Expansive dawn / open road / nature wonder & hope (zero emotion adjectives)
  {
    phrase: 'open road',
    weights: { hope: 1.25, excitement: 0.65, wonder: 0.55 },
    vad: { valence: 0.76, arousal: 0.56, dominance: 0.72 },
  },
  {
    phrase: 'opened up ahead',
    weights: { hope: 1.35, wonder: 0.75, excitement: 0.45 },
    vad: { valence: 0.76, arousal: 0.52, dominance: 0.64 },
  },
  {
    phrase: 'sky turned rose gold',
    weights: { wonder: 1.45, hope: 0.75, calm: 0.45 },
    vad: { valence: 0.8, arousal: 0.48, dominance: 0.42 },
  },
  {
    phrase: 'sky turned gold',
    weights: { wonder: 1.35, hope: 0.75, calm: 0.4 },
    vad: { valence: 0.78, arousal: 0.48, dominance: 0.44 },
  },
  {
    phrase: 'first light',
    weights: { hope: 1.2, wonder: 0.8, calm: 0.5 },
    vad: { valence: 0.72, arousal: 0.4, dominance: 0.56 },
  },
  {
    phrase: 'light spilled',
    weights: { wonder: 1.15, joy: 0.65, calm: 0.45 },
    vad: { valence: 0.76, arousal: 0.42, dominance: 0.48 },
  },
  {
    phrase: 'stretched out before',
    weights: { wonder: 1.15, hope: 0.85 },
    vad: { valence: 0.72, arousal: 0.48, dominance: 0.44 },
  },
  {
    phrase: 'tiny under the stars',
    weights: { wonder: 1.6, calm: 0.45 },
    vad: { valence: 0.74, arousal: 0.52, dominance: 0.26 },
  },
  {
    phrase: 'open window',
    weights: { calm: 0.85, hope: 0.65 },
    vad: { valence: 0.62, arousal: 0.28, dominance: 0.64 },
  },
  {
    phrase: 'fresh breeze',
    weights: { calm: 0.85, hope: 0.55, joy: 0.35 },
    vad: { valence: 0.68, arousal: 0.32, dominance: 0.64 },
  },
  {
    phrase: 'sun on my face',
    weights: { calm: 0.95, joy: 0.9, gratitude: 0.45 },
    vad: { valence: 0.82, arousal: 0.34, dominance: 0.68 },
  },

  // Completion, release & somatic calm/pride (zero emotion adjectives)
  {
    phrase: 'closed my laptop',
    weights: { calm: 1.05, joy: 0.65, hope: 0.4 },
    vad: { valence: 0.64, arousal: 0.26, dominance: 0.76 },
  },
  {
    phrase: 'saved the final draft',
    weights: { joy: 1.2, calm: 0.95, hope: 0.65 },
    vad: { valence: 0.8, arousal: 0.42, dominance: 0.82 },
  },
  {
    phrase: 'submitted the final',
    weights: { joy: 1.15, calm: 0.95, hope: 0.55 },
    vad: { valence: 0.78, arousal: 0.44, dominance: 0.8 },
  },
  {
    phrase: 'turned the last page',
    weights: { calm: 0.95, joy: 0.7, nostalgia: 0.45 },
    vad: { valence: 0.66, arousal: 0.24, dominance: 0.7 },
  },
  {
    phrase: 'hit publish',
    weights: { joy: 1.15, excitement: 0.85, hope: 0.6 },
    vad: { valence: 0.8, arousal: 0.68, dominance: 0.8 },
  },
  {
    phrase: 'leaned back in my chair',
    weights: { calm: 1.15, joy: 0.55 },
    vad: { valence: 0.66, arousal: 0.18, dominance: 0.76 },
  },
  {
    phrase: 'shoulders dropped',
    weights: { calm: 1.4, hope: 0.35 },
    vad: { valence: 0.66, arousal: 0.16, dominance: 0.72 },
  },
  {
    phrase: 'unclenched my jaw',
    weights: { calm: 1.4, hope: 0.35 },
    vad: { valence: 0.64, arousal: 0.18, dominance: 0.72 },
  },
  {
    phrase: 'jaw unclenched',
    weights: { calm: 1.4, hope: 0.35 },
    vad: { valence: 0.64, arousal: 0.18, dominance: 0.72 },
  },
  {
    phrase: 'long slow exhale',
    weights: { calm: 1.45 },
    vad: { valence: 0.62, arousal: 0.14, dominance: 0.7 },
  },
  {
    phrase: 'let out a long breath',
    weights: { calm: 1.35, hope: 0.3 },
    vad: { valence: 0.58, arousal: 0.18, dominance: 0.68 },
  },
  {
    phrase: 'spring in my step',
    weights: { joy: 1.35, excitement: 0.65, hope: 0.45 },
    vad: { valence: 0.86, arousal: 0.68, dominance: 0.8 },
  },
  {
    phrase: 'eyes lit up',
    weights: { joy: 1.2, wonder: 0.8, excitement: 0.65 },
    vad: { valence: 0.84, arousal: 0.7, dominance: 0.62 },
  },
  {
    phrase: 'chest felt light',
    weights: { calm: 1.15, joy: 1.0, hope: 0.55 },
    vad: { valence: 0.82, arousal: 0.34, dominance: 0.74 },
  },
  {
    phrase: 'butterflies in my stomach',
    weights: { excitement: 1.25, anxiety: 0.75, hope: 0.4 },
    vad: { valence: 0.36, arousal: 0.82, dominance: 0.42 },
  },
  {
    phrase: 'barefoot in the grass',
    weights: { calm: 1.2, joy: 0.75, wonder: 0.4 },
    vad: { valence: 0.78, arousal: 0.24, dominance: 0.68 },
  },
  {
    phrase: 'three weeks of late nights',
    weights: { frustration: 0.65, anxiety: 0.55, melancholy: 0.35 },
    vad: { valence: -0.48, arousal: 0.56, dominance: 0.44 },
  },
  {
    phrase: 'late nights',
    weights: { anxiety: 0.45, melancholy: 0.35, frustration: 0.35 },
    vad: { valence: -0.35, arousal: 0.5, dominance: 0.42 },
  },
];

/**
 * Literary and somatic single-word lemmas (looked up via lemmatizer too!)
 */
export const LITERARY_LEMMA_LEXICON: Record<string, EmotionWeights> = {
  unravel: { anxiety: 1.15, melancholy: 0.8 },
  linger: { nostalgia: 0.75, melancholy: 0.35, calm: 0.25 },
  glisten: { wonder: 0.95, joy: 0.4, calm: 0.3 },
  thaw: { hope: 1.0, calm: 0.55 },
  fray: { anxiety: 1.0, frustration: 0.75 },
  gnaw: { anxiety: 1.15, melancholy: 0.45 },
  crumble: { melancholy: 1.15, anxiety: 0.6 },
  shatter: { melancholy: 1.4, anxiety: 0.5 },
  soar: { joy: 1.1, excitement: 0.9, hope: 0.65 },
  brim: { gratitude: 0.9, joy: 0.85 },
  overflow: { gratitude: 0.85, joy: 0.85 },
  unclench: { calm: 1.3 },
  clench: { frustration: 1.1, anxiety: 0.75 },
  slump: { melancholy: 1.15, frustration: 0.35 },
  dwindle: { melancholy: 0.9, nostalgia: 0.45 },
  drift: { calm: 0.45, nostalgia: 0.4 },
  bloom: { hope: 0.85, joy: 0.55, wonder: 0.35 },
  shimmer: { wonder: 1.1, calm: 0.35 },
  tremble: { anxiety: 1.25 },
  weep: { melancholy: 1.35 },
  mourn: { melancholy: 1.4 },
  grieve: { melancholy: 1.5 },
  yearn: { nostalgia: 1.05, melancholy: 0.65 },
  ache: { melancholy: 1.1, nostalgia: 0.35 },
  exhale: { calm: 1.05 },
  bask: { calm: 1.1, joy: 0.7, gratitude: 0.4 },
  savor: { gratitude: 1.05, calm: 0.75, joy: 0.6 },
  savour: { gratitude: 1.05, calm: 0.75, joy: 0.6 },
  relish: { joy: 1.05, gratitude: 0.55 },
  fume: { frustration: 1.45 },
  seethe: { frustration: 1.55 },
  bristle: { frustration: 1.25, anxiety: 0.35 },
  flinch: { anxiety: 1.2 },
  brace: { anxiety: 0.95 },
  hover: { anxiety: 0.65, wonder: 0.35 },
  loom: { anxiety: 1.15, melancholy: 0.35 },
  suffocate: { anxiety: 1.45, frustration: 0.45 },
  drown: { anxiety: 1.25, melancholy: 0.95 },
  spiral: { anxiety: 1.25, melancholy: 0.35 },
  radiate: { joy: 1.1, gratitude: 0.45 },
  beam: { joy: 1.0, gratitude: 0.35 },
  crackle: { excitement: 0.85, wonder: 0.35 },
  hum: { calm: 0.45, excitement: 0.4 },
};

/**
 * LIWC-inspired function-word, temporal, and cognitive mechanism sets (Tausczik & Pennebaker 2010).
 */
const FIRST_PERSON_SINGULAR = new Set([
  'i', "i'm", "i've", "i'd", "i'll", 'me', 'my', 'mine', 'myself',
]);

const FIRST_PERSON_PLURAL = new Set([
  'we', "we're", "we've", "we'd", "we'll", 'us', 'our', 'ours', 'ourselves',
]);

const OTHER_AGENCY_WORDS = new Set([
  'they', "they're", "they've", 'them', 'their', 'he', 'him', 'his', 'she', 'her',
  'someone', 'nobody', 'boss', 'client', 'manager', 'team', 'coworker', 'coworkers', 'airline', 'company',
]);

const RETROSPECTIVE_WORDS = new Set([
  'remember', 'remembered', 'remembering', 'memories', 'memory', 'childhood',
  'ago', 'yesterday', 'past', 'former', 'old', 'faded', 'vintage', 'once', 'hometown', 'summers',
]);

const PROSPECTIVE_WORDS = new Set([
  'tomorrow', 'soon', 'ahead', 'future', 'next', 'upcoming', 'will', 'gonna',
  'someday', 'plan', 'planning', 'begin', 'chapter', 'horizon', 'potential',
]);

const TENTATIVE_HEDGE_WORDS = new Set([
  'maybe', 'perhaps', 'might', 'may', 'possibly', 'probably', 'suppose', 'guess',
  'wondering', 'wondered', 'uncertain', 'unsure', 'doubt', 'unsure', 'if', 'whether', 'somehow',
]);

const INSIGHT_SHIFT_WORDS = new Set([
  'realized', 'realize', 'understood', 'understand', 'finally', 'clicked', 'resolved',
  'clarity', 'perspective', 'learned', 'discovered', 'accepted', 'forgave', 'finished', 'completed', 'solved',
]);

const ABSOLUTIST_WORDS = new Set([
  'always', 'never', 'nothing', 'everything', 'completely', 'constantly', 'totally', 'entirely', 'forever',
]);

const GOAL_OBSTRUCTION_WORDS = new Set([
  'blocked', 'broken', 'breaking', 'crashed', 'crash', 'failed', 'failure', 'delayed', 'cancelled',
  'canceled', 'stuck', 'wrong', 'mistake', 'mismatch', 'bug', 'bugs', 'refused', 'ignored',
  'dismissed', 'unfair', 'pointless', 'endless', 'circular', 'wasted', 'traffic', 'again', 'mismatch',
]);

const LOW_CONTROL_WORDS = new Set([
  'helpless', 'powerless', 'paralyzed', 'trapped', 'spinning', 'spiraling', 'overwhelmed',
  'shaking', 'trembling', 'dread', 'panic', 'terrified', 'afraid', 'scared', 'unsure', 'uncertain',
  'alone', 'empty', 'hollow', 'lost', 'numb',
]);

const VASTNESS_NOVELTY_WORDS = new Set([
  'vast', 'infinite', 'endless', 'towering', 'cosmos', 'stars', 'starlight', 'aurora', 'horizon',
  'galaxy', 'ocean', 'mountain', 'canyon', 'ridge', 'sky', 'sunset', 'sunrise', 'twilight',
  'breathtaking', 'speechless', 'miracle', 'unbelievable', 'extraordinary', 'suddenly', 'unexpected',
]);

export interface PsycholinguisticProfile {
  firstPersonSingularRate: number;
  firstPersonPluralRate: number;
  otherAgencyCount: number;
  retrospectiveCount: number;
  prospectiveCount: number;
  tentativeCount: number;
  insightCount: number;
  absolutistCount: number;
  obstructionCount: number;
  lowControlCount: number;
  vastnessCount: number;
  /** Appraisal-derived shifts to clause/entry VAD space (Scherer CPM / ISEAR). */
  appraisalDominanceShift: number;
  appraisalArousalShift: number;
  appraisalValenceHint: number;
}

export function extractPsycholinguisticProfile(lowerWords: string[]): PsycholinguisticProfile {
  const n = Math.max(1, lowerWords.length);
  let fps = 0;
  let fpp = 0;
  let otherAgencyCount = 0;
  let retrospectiveCount = 0;
  let prospectiveCount = 0;
  let tentativeCount = 0;
  let insightCount = 0;
  let absolutistCount = 0;
  let obstructionCount = 0;
  let lowControlCount = 0;
  let vastnessCount = 0;

  for (let i = 0; i < lowerWords.length; i += 1) {
    const w = lowerWords[i];
    const next = lowerWords[i + 1] ?? '';

    if (FIRST_PERSON_SINGULAR.has(w)) fps += 1;
    if (FIRST_PERSON_PLURAL.has(w)) fpp += 1;
    if (OTHER_AGENCY_WORDS.has(w)) otherAgencyCount += 1;
    if (RETROSPECTIVE_WORDS.has(w)) retrospectiveCount += 1;
    if (w === 'used' && next === 'to') retrospectiveCount += 2;
    if (w === 'back' && next === 'then') retrospectiveCount += 2;
    if (PROSPECTIVE_WORDS.has(w)) prospectiveCount += 1;
    if (TENTATIVE_HEDGE_WORDS.has(w)) tentativeCount += 1;
    if (w === 'what' && next === 'if') {
      tentativeCount += 2;
      lowControlCount += 1;
    }
    if (w === 'not' && next === 'sure') tentativeCount += 2;
    if (INSIGHT_SHIFT_WORDS.has(w)) insightCount += 1;
    if (ABSOLUTIST_WORDS.has(w)) absolutistCount += 1;
    if (GOAL_OBSTRUCTION_WORDS.has(w)) obstructionCount += 1;
    if (LOW_CONTROL_WORDS.has(w)) lowControlCount += 1;
    if (VASTNESS_NOVELTY_WORDS.has(w)) vastnessCount += 1;
  }

  const firstPersonSingularRate = fps / n;
  const firstPersonPluralRate = fpp / n;

  // Scherer Appraisal Dominance Shift:
  // - High obstruction + other-agency raises dominance (fight / frustration)
  // - High low-control + tentative hedging + heavy I-rumination lowers dominance (fear / sadness)
  // - Vastness lowers ego dominance slightly (awe / wonder)
  // - Insight / completion mastery raises dominance (coping control)
  let appraisalDominanceShift = 0;
  if (obstructionCount > 0) {
    appraisalDominanceShift += Math.min(0.22, obstructionCount * 0.08 + (otherAgencyCount > 0 ? 0.08 : 0));
  }
  if (lowControlCount > 0 || tentativeCount >= 2) {
    appraisalDominanceShift -= Math.min(0.26, lowControlCount * 0.09 + tentativeCount * 0.04);
  }
  if (firstPersonSingularRate > 0.12 && firstPersonPluralRate === 0) {
    appraisalDominanceShift -= 0.05;
  }
  if (vastnessCount >= 2) {
    appraisalDominanceShift -= 0.09;
  }
  if (insightCount > 0) {
    appraisalDominanceShift += Math.min(0.14, insightCount * 0.06);
  }

  let appraisalArousalShift = 0;
  if (absolutistCount >= 2) appraisalArousalShift += 0.05;
  if (obstructionCount >= 2) appraisalArousalShift += 0.06;

  let appraisalValenceHint = 0;
  if (firstPersonPluralRate >= 0.04 && obstructionCount === 0 && lowControlCount === 0) {
    appraisalValenceHint += 0.08;
  }

  return {
    firstPersonSingularRate,
    firstPersonPluralRate,
    otherAgencyCount,
    retrospectiveCount,
    prospectiveCount,
    tentativeCount,
    insightCount,
    absolutistCount,
    obstructionCount,
    lowControlCount,
    vastnessCount,
    appraisalDominanceShift,
    appraisalArousalShift,
    appraisalValenceHint,
  };
}

/**
 * Intra-clause & cross-sentence sarcasm / deadpan irony detection grounded in
 * Riloff et al. (2013) positive-sentiment / negative-situation incongruity + VADER pragmatics.
 */
const IRONIC_PRAISE_PHRASES = [
  'oh great',
  'just great',
  'just wonderful',
  'just fantastic',
  'just awesome',
  'just what i needed',
  'how lovely',
  'how wonderful',
  'how fantastic',
  'love it when',
  'nothing better than',
  'thrilled to spend',
  'absolutely thrilled',
  'so glad another',
  'another perfect day',
  'another wonderful day',
  'another fantastic day',
  'another great day',
  'everything went exactly as planned',
  'went exactly as planned',
  'could have been an email',
  'should have been an email',
  'best day ever',
  'living the dream',
  'just my luck',
  'love that for me',
];

const HARD_SARCASM_INCONGRUITY_PHRASES = [
  'could have been an email',
  'should have been an email',
  'just what i needed',
  'nothing better than',
  'thrilled to spend',
];

const HYPERBOLIC_POSITIVE_CUES = new Set([
  'great', 'perfect', 'thrilled', 'delighted', 'wonderful', 'fantastic', 'lovely',
  'awesome', 'amazing', 'brilliant', 'splendid', 'best', 'love', 'excited', 'glad', 'ecstatic',
]);

const DRUDGERY_OR_FRICTION_MARKERS = new Set([
  'another', 'third', 'fourth', 'fifth', 'broken', 'broke', 'crashed', 'crash', 'traffic',
  'delayed', 'cancelled', 'canceled', 'bug', 'bugs', 'build', 'mistake', 'failed', 'failing',
  'stuck', 'waiting', 'email', 'emails', 'meeting', 'meetings', 'soaked', 'flat', 'tire',
  'deadlines', 'deadline', '6pm', '11pm', 'midnight', 'monday', 'again', 'still', 'hours',
  'wasted', 'down', 'late', 'outage', 'pointless', 'useless', 'overtime', 'hold', 'paperwork',
  'spreadsheet', 'chore', 'chores', 'nothing', 'tedious', 'boring', 'monotonous',
  'spilled', 'rejected', 'rejection', 'missed', 'train', 'bus', 'flight', 'shirt', 'ruined',
  'burned', 'locked', 'lost',
]);

const GENUINE_WARMTH_SHIELD = new Set([
  'friend', 'friends', 'sister', 'brother', 'mom', 'mother', 'dad', 'father', 'daughter',
  'son', 'newborn', 'family', 'croissants', 'tickets', 'concert', 'safely', 'residency',
  'accepted', 'opportunity', 'graduated', 'grateful', 'thankful', 'cherished', 'sunlit',
  'radiant', 'laughter', 'laughed', 'smiling', 'smile', 'porch', 'pie', 'stars', 'aurora',
]);

const DEADPAN_OPENER_RE =
  /^\s*(?:oh\s+|just\s+|how\s+)?(?:great|wonderful|perfect|fantastic|lovely|awesome|brilliant|thrilling|amazing|splendid)\.\s*$/i;

export function hasSarcasticFrictionContext(sentenceLowerWords: string[]): boolean {
  const joined = ` ${sentenceLowerWords.join(' ')} `;
  if (HARD_SARCASM_INCONGRUITY_PHRASES.some((p) => joined.includes(` ${p} `))) {
    // Allow "just what I needed" ONLY if paired with genuine warmth and zero friction
    const hasWarmShield = sentenceLowerWords.some((w) => GENUINE_WARMTH_SHIELD.has(w));
    const hasFriction = sentenceLowerWords.some((w) => DRUDGERY_OR_FRICTION_MARKERS.has(w));
    if (joined.includes(' could have been an email ') || joined.includes(' should have been an email ')) {
      return true;
    }
    if (hasFriction || !hasWarmShield) return true;
  }

  const hasWarmShield = sentenceLowerWords.some((w) => GENUINE_WARMTH_SHIELD.has(w));
  const hasIronicFrame = IRONIC_PRAISE_PHRASES.some((p) => joined.includes(` ${p} `));
  const hasHyperbolicPos = sentenceLowerWords.some((w) => HYPERBOLIC_POSITIVE_CUES.has(w));
  let frictionHits = 0;
  for (const w of sentenceLowerWords) {
    if (DRUDGERY_OR_FRICTION_MARKERS.has(w)) frictionHits += 1;
  }

  if (hasIronicFrame && frictionHits >= 1) return true;
  // Riloff incongruity: hyperbolic praise colliding directly with drudgery/multiple mundane annoyances (e.g., "third meeting", "another pointless email")
  if (hasHyperbolicPos && frictionHits >= 2 && !hasWarmShield) return true;

  return false;
}

export interface EntrySarcasmResult {
  sentenceFlags: boolean[];
  anySarcasm: boolean;
}

/**
 * 2-stage entry-level sarcasm detector:
 * Stage 1 flags direct intra-sentence incongruity (Riloff et al. 2013) and flat-period deadpan openers.
 * Stage 2 retroactively propagates an ironic lens onto adjacent deadpan hyperbole ("Great.",
 * "Another perfect day where everything went exactly as planned.") when paired with a sarcastic
 * or deadpan-incongruous companion sentence.
 */
export function detectEntrySarcasm(
  sentences: Array<{ text: string; lowerWords: string[] }>
): EntrySarcasmResult {
  if (sentences.length === 0) return { sentenceFlags: [], anySarcasm: false };

  const hardFlags = sentences.map((s) => hasSarcasticFrictionContext(s.lowerWords));
  const deadpanOpeners = sentences.map((s) => DEADPAN_OPENER_RE.test(s.text));
  const flatHyperbole = sentences.map((s) => {
    const trimmed = s.text.trim();
    if (trimmed.endsWith('!')) return false;
    const joined = ` ${s.lowerWords.join(' ')} `;
    const hasWarmShield = s.lowerWords.some((w) => GENUINE_WARMTH_SHIELD.has(w));
    if (hasWarmShield) return false;
    if (
      joined.includes(' another perfect day ') ||
      joined.includes(' another wonderful day ') ||
      joined.includes(' another great day ') ||
      joined.includes(' everything went exactly as planned ') ||
      joined.includes(' went exactly as planned ') ||
      joined.includes(' absolutely thrilled ') ||
      joined.includes(' just wonderful ') ||
      joined.includes(' just fantastic ') ||
      joined.includes(' best day ever ') ||
      joined.includes(' living the dream ') ||
      joined.includes(' what a great day ') ||
      joined.includes(' such a great day ') ||
      joined.includes(' love that for me ')
    ) {
      return true;
    }
    return DEADPAN_OPENER_RE.test(trimmed);
  });

  const sentenceHasMisfortune = sentences.map((s) => {
    const joined = ` ${s.lowerWords.join(' ')} `;
    if (
      joined.includes(' missed my train ') ||
      joined.includes(' missed the train ') ||
      joined.includes(' missed my bus ') ||
      joined.includes(' missed the bus ') ||
      joined.includes(' missed my flight ') ||
      joined.includes(' spilled coffee ') ||
      joined.includes(' got rejected ') ||
      joined.includes(' rejected again ') ||
      joined.includes(' broken build ') ||
      joined.includes(' stuck in traffic ') ||
      joined.includes(' flat tire ') ||
      joined.includes(' could have been an email ')
    ) {
      return true;
    }
    let hits = 0;
    for (const w of s.lowerWords) {
      if (DRUDGERY_OR_FRICTION_MARKERS.has(w)) hits += 1;
    }
    return hits >= 3;
  });

  const sentenceFlags = [...hardFlags];

  // Deadpan opener ("Great." / "Fantastic.") followed by "Another ...", misfortune, or flat hyperbole
  for (let i = 0; i < sentences.length; i += 1) {
    if (deadpanOpeners[i] && i + 1 < sentences.length) {
      const nextWords = sentences[i + 1].lowerWords;
      const nextJoined = ` ${nextWords.join(' ')} `;
      if (
        nextWords[0] === 'another' ||
        nextJoined.includes(' of course ') ||
        flatHyperbole[i + 1] ||
        hardFlags[i + 1] ||
        sentenceHasMisfortune[i + 1]
      ) {
        sentenceFlags[i] = true;
        sentenceFlags[i + 1] = true;
      }
    }
  }

  // Cross-sentence Riloff incongruity: misfortune/friction paired with flat hyperbole ("Best day ever.") or deadpan opener ("Fantastic.")
  const anyMisfortune = sentenceHasMisfortune.some(Boolean);
  const anyDeadpanOrHyperbole = flatHyperbole.some(Boolean) || deadpanOpeners.some(Boolean);
  if (anyMisfortune && anyDeadpanOrHyperbole && sentences.length <= 6) {
    for (let i = 0; i < sentences.length; i += 1) {
      if (flatHyperbole[i] || deadpanOpeners[i] || sentenceHasMisfortune[i]) {
        sentenceFlags[i] = true;
      }
    }
  }

  // Cross-sentence retroactive flip: if ANY hard sarcasm or deadpan pair fired in a short entry,
  // propagate irony to adjacent flat deadpan-hyperbole sentences.
  const hasConfirmedSarcasm = sentenceFlags.some(Boolean);
  if (hasConfirmedSarcasm && sentences.length <= 6) {
    for (let i = 0; i < sentences.length; i += 1) {
      if (flatHyperbole[i] || deadpanOpeners[i]) {
        sentenceFlags[i] = true;
      }
    }
  }

  return {
    sentenceFlags,
    anySarcasm: sentenceFlags.some(Boolean),
  };
}

export function isIronicPraisePhrase(phrase: string): boolean {
  return IRONIC_PRAISE_PHRASES.includes(phrase);
}

/**
 * Compute 3D VAD Gaussian proximity across all 10 emotions.
 * Separates anger/frustration (high D) from anxiety (low D, high A) from melancholy (low D, low A)
 * and wonder (low-mid D, high V) from joy/excitement (high D, high V).
 */
export function computeVadResonance(vad: VadVector): Record<EmotionId, number> {
  const sigmaV = 0.46;
  const sigmaA = 0.34;
  const sigmaD = 0.32;

  const resonance = {} as Record<EmotionId, number>;
  for (const [id, anchor] of Object.entries(EMOTION_VAD) as Array<[EmotionId, VadVector]>) {
    const dv = (vad.valence - anchor.valence) / sigmaV;
    const da = (vad.arousal - anchor.arousal) / sigmaA;
    const dd = (vad.dominance - anchor.dominance) / sigmaD;
    const distSq = dv * dv + da * da + dd * dd;
    resonance[id] = Math.exp(-0.5 * distSq);
  }
  return resonance;
}

/**
 * Plutchik (1980) emotion dyad reinforcement:
 * Gently strengthens authentic secondary compounds when their parent components AND
 * corresponding temporal/appraisal cues co-occur (never reviving explicitly negated emotions).
 */
export function applyPlutchikDyads(
  scores: Record<EmotionId, number>,
  profile: PsycholinguisticProfile,
  globallySuppressed: Set<EmotionId>
): void {
  const boost = (target: EmotionId, amount: number) => {
    if (amount <= 0 || globallySuppressed.has(target)) return;
    // Only reinforce an already-present emotion OR a strong unmistakable dyad
    if (scores[target] > 0 || amount >= 0.42) {
      scores[target] += amount;
    }
  };

  // 1. Bittersweet Nostalgia dyad: Melancholy + (Joy or Gratitude) + Retrospective focus
  if (scores.melancholy >= 0.5 && (scores.joy >= 0.4 || scores.gratitude >= 0.4) && profile.retrospectiveCount >= 1) {
    const blend = Math.sqrt(scores.melancholy * Math.max(scores.joy, scores.gratitude));
    boost('nostalgia', Math.min(0.75, blend * 0.32));
  }

  // 2. Plutchik Optimism dyad: Excitement/Anticipation + Joy + Prospective focus -> Hope
  if (scores.excitement >= 0.6 && scores.joy >= 0.5 && profile.prospectiveCount >= 1) {
    const blend = Math.sqrt(scores.excitement * scores.joy);
    boost('hope', Math.min(0.65, blend * 0.24));
  }

  // 3. Plutchik Awe dyad: Vastness/Novelty + (Calm or Excitement) -> Wonder
  if (profile.vastnessCount >= 2 && (scores.calm >= 0.4 || scores.excitement >= 0.4 || scores.hope >= 0.4)) {
    const base = Math.max(scores.calm, scores.excitement, scores.hope);
    boost('wonder', Math.min(0.7, base * 0.28));
  }

  // 4. Warm Social Gratitude dyad: Joy + Calm + First-Person Plural ("we/us/our")
  if (scores.joy >= 0.6 && scores.calm >= 0.5 && profile.firstPersonPluralRate >= 0.04) {
    const blend = Math.sqrt(scores.joy * scores.calm);
    boost('gratitude', Math.min(0.55, blend * 0.24));
  }

  // 5. Appraisal-driven LIWC refinements (subtle, respectful of explicit scores)
  // Future uncertainty + negative tension -> Anxiety
  if (profile.tentativeCount >= 2 && (scores.anxiety > 0 || scores.frustration > 0)) {
    boost('anxiety', Math.min(0.4, profile.tentativeCount * 0.14));
  }
  // Other-agency goal obstruction -> Frustration dominance separation
  if (profile.obstructionCount >= 2 && (scores.frustration > 0 || scores.anxiety > 0)) {
    boost('frustration', Math.min(0.55, profile.obstructionCount * 0.16 + (profile.otherAgencyCount > 0 ? 0.18 : 0)));
  }
}

/**
 * Blend the 3D VAD coordinates implied by an emotion weight map.
 */
export function weightsToVad(weights: EmotionWeights): VadVector {
  let sum = 0;
  let v = 0;
  let a = 0;
  let d = 0;
  for (const [id, w] of Object.entries(weights) as Array<[EmotionId, number]>) {
    if (w <= 0) continue;
    const anchor = EMOTION_VAD[id];
    v += anchor.valence * w;
    a += anchor.arousal * w;
    d += anchor.dominance * w;
    sum += w;
  }
  if (sum <= 0) return { valence: 0, arousal: 0.3, dominance: 0.5 };
  return { valence: v / sum, arousal: a / sum, dominance: d / sum };
}
