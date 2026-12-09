import type { EmotionId } from '../emotion/types';
import type { PigmentId, RGB } from './pigments';

export type { RGB };

export type CompositionMotif =
  | 'weeping-tendrils'
  | 'buoyant-blossoms'
  | 'bursting-arcs'
  | 'tranquil-reeds'
  | 'embracing-heart'
  | 'ascending-dawn'
  | 'wistful-veils'
  | 'trembling-eddies'
  | 'drybrush-collision'
  | 'constellation-spores';

export type TendrilDirection =
  | 'weeping'
  | 'rising'
  | 'swaying'
  | 'arcing'
  | 'embracing'
  | 'trembling'
  | 'ascending'
  | 'drifting';

export interface EmotionChoreography {
  readonly motif: CompositionMotif;
  readonly verticalAnchor: number;     // 0 = top, 1 = bottom
  readonly spreadX: number;            // Horizontal cluster breadth
  readonly spreadY: number;            // Vertical cluster breadth
  readonly aspectRatio: number;        // >1 wider horizontal washes, <1 taller blooms
  readonly tiltAngle: number;          // Preferred radians tilt for washes
  readonly bloomWetness: number;       // 0..1 higher = softer wet-on-wet diffusion
  readonly capillaryStrength: number;  // 0..1 backrun rim concentration
  readonly granulation: number;        // 0..1 mineral pigment flocculation
  readonly tendrilCount: readonly [number, number];
  readonly tendrilDirection: TendrilDirection;
  readonly sporeHaloScale: number;     // 0..1.5 prominence of dandelion/wet-drop halos
  readonly wetStrokeCount: readonly [number, number]; // Expressive curving wet sable brushstrokes
  readonly dryBrushCount: readonly [number, number];  // Painterly dry-brush sweeps
  readonly splatterDensity: number;    // 0..1 varied-scale organic watercolor pigment splatters
  readonly negativeSpaceBias: number;  // 0..1 higher = more breathing open cotton paper
}

export interface EmotionPalette {
  readonly id: EmotionId;
  readonly swatch: string;
  readonly ambient: readonly [string, string];
  readonly washes: readonly [string, string, string];
  readonly pools: readonly [string, string];
  readonly accents: readonly [string, string];
  readonly inks: readonly [string, string];
  readonly halos: readonly [string, string];
  /** Historical physical watercolor pigments for 6-band Kubelka-Munk optical glazing. */
  readonly pigments: {
    readonly swatch: PigmentId;
    readonly washes: readonly PigmentId[];
    readonly pools: readonly PigmentId[];
    readonly accents: readonly PigmentId[];
  };
  readonly style: EmotionChoreography;
}

export const ALL_EMOTION_IDS: readonly EmotionId[] = [
  'joy',
  'excitement',
  'calm',
  'gratitude',
  'hope',
  'nostalgia',
  'melancholy',
  'anxiety',
  'frustration',
  'wonder',
] as const;

export const EMOTION_PALETTES: Readonly<Record<EmotionId, EmotionPalette>> = {
  melancholy: {
    id: 'melancholy',
    swatch: '#575f94',
    ambient: ['#b5b9d6', '#c9ccc0'],
    washes: ['#7f86b8', '#686ea1', '#959ac4'],
    pools: ['#3d4678', '#525785'],
    accents: ['#646d50', '#818a68'],
    inks: ['#313863', '#464b6b'],
    halos: ['#8085b8', '#9ba0c9'],
    pigments: {
      swatch: 'french_ultramarine',
      washes: ['french_ultramarine', 'ultramarine_violet', 'natural_indigo'],
      pools: ['natural_indigo', 'french_ultramarine'],
      accents: ['terre_verte'],
    },
    style: {
      motif: 'weeping-tendrils',
      verticalAnchor: 0.68,
      spreadX: 0.72,
      spreadY: 0.56,
      aspectRatio: 1.14,
      tiltAngle: -0.1,
      bloomWetness: 0.9,
      capillaryStrength: 0.42,
      granulation: 0.68,
      tendrilCount: [13, 18],
      tendrilDirection: 'weeping',
      sporeHaloScale: 1.48,
      wetStrokeCount: [0, 0],
      dryBrushCount: [0, 0],
      splatterDensity: 0.14,
      negativeSpaceBias: 0.74,
    },
  },

  joy: {
    id: 'joy',
    swatch: '#e8a838',
    ambient: ['#f5cfa0', '#f5b8ad'],
    washes: ['#ebb75b', '#f2bd85', '#eb8d73'],
    pools: ['#de8649', '#e39b3d'],
    accents: ['#7fb0cc', '#9ac4d9'],
    inks: ['#b8663b', '#c4862d'],
    halos: ['#f5c96e', '#f2a488'],
    pigments: {
      swatch: 'yellow_ochre',
      washes: ['yellow_ochre', 'nickel_azo_gold', 'pyrrol_coral'],
      pools: ['quinacridone_gold', 'pyrrol_coral'],
      accents: ['cerulean_blue'],
    },
    style: {
      motif: 'buoyant-blossoms',
      verticalAnchor: 0.44,
      spreadX: 0.76,
      spreadY: 0.6,
      aspectRatio: 1.18,
      tiltAngle: -0.18,
      bloomWetness: 0.82,
      capillaryStrength: 0.4,
      granulation: 0.4,
      tendrilCount: [7, 11],
      tendrilDirection: 'rising',
      sporeHaloScale: 1.05,
      wetStrokeCount: [1, 2],
      dryBrushCount: [0, 0],
      splatterDensity: 0.74,
      negativeSpaceBias: 0.72,
    },
  },

  excitement: {
    id: 'excitement',
    swatch: '#f03e6b',
    ambient: ['#f5adc0', '#f5d4a2'],
    washes: ['#f08278', '#ed688c', '#ebb654'],
    pools: ['#bf262d', '#d94564'],
    accents: ['#58877a', '#7fa8a0'],
    inks: ['#9c222a', '#446b60'],
    halos: ['#f5967f', '#f082a5'],
    pigments: {
      swatch: 'quinacridone_rose',
      washes: ['quinacridone_rose', 'pyrrol_coral', 'quinacridone_gold'],
      pools: ['ruby_alizarin', 'quinacridone_rose'],
      accents: ['viridian_sage', 'yellow_ochre'],
    },
    style: {
      motif: 'bursting-arcs',
      verticalAnchor: 0.48,
      spreadX: 0.8,
      spreadY: 0.68,
      aspectRatio: 1.22,
      tiltAngle: -0.32,
      bloomWetness: 0.78,
      capillaryStrength: 0.56,
      granulation: 0.5,
      tendrilCount: [3, 6],
      tendrilDirection: 'arcing',
      sporeHaloScale: 0.78,
      wetStrokeCount: [2, 4],
      dryBrushCount: [0, 0],
      splatterDensity: 1.0,
      negativeSpaceBias: 0.58,
    },
  },

  calm: {
    id: 'calm',
    swatch: '#5f9489',
    ambient: ['#b8d1ca', '#d6d4c5'],
    washes: ['#8ba896', '#8cb3c4', '#d4c6ae'],
    pools: ['#54827b', '#6d94a6'],
    accents: ['#9eb5a8', '#c4b89f'],
    inks: ['#446962', '#52707d'],
    halos: ['#a2bfb6', '#a9c4d1'],
    pigments: {
      swatch: 'viridian_sage',
      washes: ['viridian_sage', 'cerulean_blue', 'warm_sand_sienna'],
      pools: ['viridian_sage', 'cobalt_teal'],
      accents: ['warm_sand_sienna', 'terre_verte'],
    },
    style: {
      motif: 'tranquil-reeds',
      verticalAnchor: 0.56,
      spreadX: 0.84,
      spreadY: 0.42,
      aspectRatio: 1.72,
      tiltAngle: 0.03,
      bloomWetness: 0.94,
      capillaryStrength: 0.28,
      granulation: 0.48,
      tendrilCount: [6, 10],
      tendrilDirection: 'swaying',
      sporeHaloScale: 0.78,
      wetStrokeCount: [0, 1],
      dryBrushCount: [0, 0],
      splatterDensity: 0.14,
      negativeSpaceBias: 0.84,
    },
  },

  gratitude: {
    id: 'gratitude',
    swatch: '#cc7b76',
    ambient: ['#ebbeb8', '#ebd7b5'],
    washes: ['#d18f97', '#d48d74', '#e3c691'],
    pools: ['#9c596b', '#b56e59'],
    accents: ['#a3849e', '#d6b27c'],
    inks: ['#804958', '#8f5f52'],
    halos: ['#e3b3a8', '#e6cea1'],
    pigments: {
      swatch: 'venetian_terracotta',
      washes: ['rose_madder', 'venetian_terracotta', 'yellow_ochre'],
      pools: ['rose_madder', 'venetian_terracotta'],
      accents: ['dawn_lavender', 'quinacridone_gold'],
    },
    style: {
      motif: 'embracing-heart',
      verticalAnchor: 0.52,
      spreadX: 0.64,
      spreadY: 0.54,
      aspectRatio: 1.15,
      tiltAngle: 0.08,
      bloomWetness: 0.85,
      capillaryStrength: 0.42,
      granulation: 0.42,
      tendrilCount: [6, 10],
      tendrilDirection: 'embracing',
      sporeHaloScale: 0.92,
      wetStrokeCount: [2, 3],
      dryBrushCount: [0, 0],
      splatterDensity: 0.52,
      negativeSpaceBias: 0.7,
    },
  },

  hope: {
    id: 'hope',
    swatch: '#a387cf',
    ambient: ['#cfc3e8', '#f5d4b5'],
    washes: ['#a996cf', '#f0bc8e', '#74b8b0'],
    pools: ['#7e6db5', '#558c96'],
    accents: ['#91bfd9', '#f0d484'],
    inks: ['#5e5894', '#487d7a'],
    halos: ['#cabce6', '#f7d2a8'],
    pigments: {
      swatch: 'dawn_lavender',
      washes: ['dawn_lavender', 'quinacridone_gold', 'cobalt_teal'],
      pools: ['ultramarine_violet', 'cobalt_teal'],
      accents: ['cerulean_blue', 'starlight_gold'],
    },
    style: {
      motif: 'ascending-dawn',
      verticalAnchor: 0.46,
      spreadX: 0.78,
      spreadY: 0.64,
      aspectRatio: 1.24,
      tiltAngle: -0.42,
      bloomWetness: 0.87,
      capillaryStrength: 0.36,
      granulation: 0.4,
      tendrilCount: [8, 12],
      tendrilDirection: 'ascending',
      sporeHaloScale: 1.15,
      wetStrokeCount: [1, 2],
      dryBrushCount: [0, 0],
      splatterDensity: 0.56,
      negativeSpaceBias: 0.75,
    },
  },

  nostalgia: {
    id: 'nostalgia',
    swatch: '#b8816c',
    ambient: ['#dec3ba', '#c5cedb'],
    washes: ['#bc8a86', '#cf9f69', '#677c9c'],
    pools: ['#82585c', '#4e6180'],
    accents: ['#87947c', '#c7a47b'],
    inks: ['#5e484a', '#465873'],
    halos: ['#d4ae8c', '#9da9bf'],
    pigments: {
      swatch: 'burnt_sienna',
      washes: ['rose_madder', 'burnt_sienna', 'prussian_steel'],
      pools: ['sepia_umber', 'natural_indigo'],
      accents: ['terre_verte', 'yellow_ochre'],
    },
    style: {
      motif: 'wistful-veils',
      verticalAnchor: 0.56,
      spreadX: 0.76,
      spreadY: 0.58,
      aspectRatio: 1.38,
      tiltAngle: 0.14,
      bloomWetness: 0.84,
      capillaryStrength: 0.58,
      granulation: 0.78,
      tendrilCount: [8, 12],
      tendrilDirection: 'drifting',
      sporeHaloScale: 0.96,
      wetStrokeCount: [1, 2],
      dryBrushCount: [0, 1],
      splatterDensity: 0.34,
      negativeSpaceBias: 0.68,
    },
  },

  anxiety: {
    id: 'anxiety',
    swatch: '#576f94',
    ambient: ['#b8c4d6', '#e0c4b8'],
    washes: ['#607596', '#798fad', '#767d8a'],
    pools: ['#3d4e6e', '#505b70'],
    accents: ['#bd6348', '#9e5742'],
    inks: ['#364154', '#8f4734'],
    halos: ['#8497b5', '#b07868'],
    pigments: {
      swatch: 'paynes_slate',
      washes: ['paynes_slate', 'prussian_steel', 'french_ultramarine'],
      pools: ['paynes_slate', 'natural_indigo'],
      accents: ['burnt_sienna', 'venetian_terracotta'],
    },
    style: {
      motif: 'trembling-eddies',
      verticalAnchor: 0.54,
      spreadX: 0.66,
      spreadY: 0.62,
      aspectRatio: 1.08,
      tiltAngle: -0.25,
      bloomWetness: 0.64,
      capillaryStrength: 0.78,
      granulation: 0.72,
      tendrilCount: [9, 14],
      tendrilDirection: 'trembling',
      sporeHaloScale: 0.48,
      wetStrokeCount: [2, 3],
      dryBrushCount: [1, 2],
      splatterDensity: 0.68,
      negativeSpaceBias: 0.54,
    },
  },

  frustration: {
    id: 'frustration',
    swatch: '#9c2d35',
    ambient: ['#dbadaa', '#c9bcb8'],
    washes: ['#962b35', '#8a4a2d', '#454b63'],
    pools: ['#661822', '#33384a'],
    accents: ['#bf5130', '#753927'],
    inks: ['#4a161d', '#2c3040'],
    halos: ['#b54d47', '#945a40'],
    pigments: {
      swatch: 'oxblood_crimson',
      washes: ['oxblood_crimson', 'burnt_sienna', 'paynes_slate'],
      pools: ['oxblood_crimson', 'sepia_umber'],
      accents: ['pyrrol_coral', 'burnt_sienna'],
    },
    style: {
      motif: 'drybrush-collision',
      verticalAnchor: 0.52,
      spreadX: 0.78,
      spreadY: 0.64,
      aspectRatio: 1.65,
      tiltAngle: -0.48,
      bloomWetness: 0.5,
      capillaryStrength: 0.9,
      granulation: 0.78,
      tendrilCount: [3, 6],
      tendrilDirection: 'trembling',
      sporeHaloScale: 0.3,
      wetStrokeCount: [3, 5],
      dryBrushCount: [4, 7],
      splatterDensity: 0.88,
      negativeSpaceBias: 0.54,
    },
  },

  wonder: {
    id: 'wonder',
    swatch: '#485ca3',
    ambient: ['#b8c0e0', '#b8d9db'],
    washes: ['#41559e', '#469ba3', '#8264b0'],
    pools: ['#283570', '#2e7482'],
    accents: ['#e8c974', '#a58cd4'],
    inks: ['#2a3773', '#2e6f7a'],
    halos: ['#9884c9', '#ebd288'],
    pigments: {
      swatch: 'twilight_ultramarine',
      washes: ['twilight_ultramarine', 'phthalo_teal', 'ultramarine_violet'],
      pools: ['twilight_ultramarine', 'phthalo_teal'],
      accents: ['starlight_gold', 'dawn_lavender'],
    },
    style: {
      motif: 'constellation-spores',
      verticalAnchor: 0.45,
      spreadX: 0.82,
      spreadY: 0.68,
      aspectRatio: 1.12,
      tiltAngle: -0.22,
      bloomWetness: 0.9,
      capillaryStrength: 0.44,
      granulation: 0.76,
      tendrilCount: [10, 15],
      tendrilDirection: 'ascending',
      sporeHaloScale: 1.32,
      wetStrokeCount: [0, 2],
      dryBrushCount: [0, 0],
      splatterDensity: 0.66,
      negativeSpaceBias: 0.78,
    },
  },
};

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(rgb: RGB): string {
  const toHex = (n: number) =>
    Math.round(Math.max(0, Math.min(255, n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function rgbToCss(rgb: RGB, alpha = 1): string {
  const r = Math.round(Math.max(0, Math.min(255, rgb.r)));
  const g = Math.round(Math.max(0, Math.min(255, rgb.g)));
  const b = Math.round(Math.max(0, Math.min(255, rgb.b)));
  if (alpha >= 0.999) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(4)})`;
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  };
}

/**
 * Slightly concentrates & darkens pigment to mimic capillary drying backrun.
 */
export function concentratePigment(rgb: RGB, amount = 0.22): RGB {
  const avg = (rgb.r + rgb.g + rgb.b) / 3;
  const satBoost = 1 + amount * 0.45;
  const darken = 1 - amount;
  return {
    r: Math.max(0, Math.min(255, (avg + (rgb.r - avg) * satBoost) * darken)),
    g: Math.max(0, Math.min(255, (avg + (rgb.g - avg) * satBoost) * darken)),
    b: Math.max(0, Math.min(255, (avg + (rgb.b - avg) * satBoost) * darken)),
  };
}

/**
 * Lightens pigment toward warm paper tone for pale outer wet bleed.
 */
export function dilutePigment(rgb: RGB, amount = 0.35): RGB {
  return mixRgb(rgb, { r: 244, g: 240, b: 232 }, amount);
}

export function getPalette(emotion: EmotionId): EmotionPalette {
  return EMOTION_PALETTES[emotion];
}

export function getEmotionSwatch(emotion: EmotionId): string {
  return EMOTION_PALETTES[emotion].swatch;
}
