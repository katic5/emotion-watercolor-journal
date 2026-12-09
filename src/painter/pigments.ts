/**
 * 6-Band Spectral Kubelka-Munk Optical Engine & Historical Watercolor Pigment Archive.
 *
 * Grounded in:
 * - Curtis, Anderson, Seims, Fleischer & Salesin (SIGGRAPH 1997), "Computer-Generated Watercolor"
 *   (exact Kubelka-Munk K/S derivation from white/black substrate reflectance Rw/Rb, two-layer
 *   optical glaze compositing, and pigment granulation / capillary edge darkening parameters).
 * - Bruce MacEvoy's Handprint pigment archive (Color Index mineral & organic watercolor pigments:
 *   PB29 French Ultramarine, PB66 Natural Indigo, PB35 Cerulean, PG18 Viridian, PG23 Terre Verte,
 *   PY43 Yellow Ochre, PY150 Nickel Azo Gold, PV19 Quinacridone Rose, PR101 Venetian Oxblood,
 *   PR177 Deep Ruby, PR254 Pyrrol Coral, PBr7 Burnt Umber/Sienna, PO48 Quinacridone Gold,
 *   PV15 Ultramarine Violet, PBk11 Payne's Slate, PB16 Phthalo-Cobalt Teal).
 */

export interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** 6 spectral wavelength bands: 440nm, 485nm, 530nm, 575nm, 610nm, 655nm. */
export type Spectral6 = readonly [number, number, number, number, number, number];

export const SPECTRAL_BANDS = 6;
export const KM_LUT_STEPS = 96;
export const KM_LUT_MAX_X = 3.2;

/**
 * Warm archival 300gsm cold-press cotton rag paper spectral reflectance (~#f4f0e8 in sRGB).
 */
export const PAPER_SPECTRUM: Spectral6 = [0.818, 0.858, 0.884, 0.902, 0.912, 0.914];

export interface PigmentDefinition {
  readonly id: PigmentId;
  readonly code: string;           // Historical Color Index code (e.g. "PB29", "PY43", "PV19")
  readonly name: string;           // Traditional artist pigment name
  readonly rw: Spectral6;          // Spectral reflectance over pure white at unit glaze thickness x = 1
  readonly opacity: number;        // Rb / Rw scattering ratio (0.03 = transparent glaze, 0.22 = semi-opaque earth)
  readonly granulation: number;    // 0..1 mineral settling into cold-press paper valleys (Handprint)
  readonly staining: number;       // 0..1 fiber binding strength (low = lifts/backruns freely in tarashikomi)
  readonly edgeDarkening: number;  // 0..1 capillary perimeter pigment pooling strength
  readonly diffusion: number;      // 0..1 wet-on-wet lateral feathering rate
}

export interface WatercolorPigment extends PigmentDefinition {
  readonly K: Spectral6;           // Derived Kubelka-Munk spectral absorption coefficients
  readonly S: Spectral6;           // Derived Kubelka-Munk spectral scattering coefficients
  readonly lutR: Float32Array;     // Precomputed R(x) table [KM_LUT_STEPS * 6]
  readonly lutT: Float32Array;     // Precomputed T(x) table [KM_LUT_STEPS * 6]
  readonly previewRgb: RGB;        // Calibrated sRGB preview over archival cotton paper at x = 1
}

export type PigmentId =
  | 'french_ultramarine'
  | 'natural_indigo'
  | 'ultramarine_violet'
  | 'terre_verte'
  | 'yellow_ochre'
  | 'nickel_azo_gold'
  | 'pyrrol_coral'
  | 'cerulean_blue'
  | 'quinacridone_rose'
  | 'ruby_alizarin'
  | 'quinacridone_gold'
  | 'viridian_sage'
  | 'warm_sand_sienna'
  | 'rose_madder'
  | 'venetian_terracotta'
  | 'dawn_lavender'
  | 'cobalt_teal'
  | 'burnt_sienna'
  | 'sepia_umber'
  | 'paynes_slate'
  | 'prussian_steel'
  | 'oxblood_crimson'
  | 'twilight_ultramarine'
  | 'phthalo_teal'
  | 'starlight_gold';

const RAW_PIGMENTS: readonly PigmentDefinition[] = [
  // Melancholy & Indigo family (Sample 1 cousins)
  {
    id: 'french_ultramarine',
    code: 'PB29',
    name: 'French Ultramarine',
    rw: [0.68, 0.56, 0.45, 0.17, 0.12, 0.20],
    opacity: 0.06,
    granulation: 0.88,
    staining: 0.34,
    edgeDarkening: 0.62,
    diffusion: 0.82,
  },
  {
    id: 'natural_indigo',
    code: 'PB66',
    name: 'Natural Indigo',
    rw: [0.34, 0.26, 0.16, 0.10, 0.08, 0.12],
    opacity: 0.07,
    granulation: 0.64,
    staining: 0.56,
    edgeDarkening: 0.72,
    diffusion: 0.78,
  },
  {
    id: 'ultramarine_violet',
    code: 'PV15',
    name: 'Ultramarine Violet',
    rw: [0.62, 0.42, 0.30, 0.25, 0.34, 0.50],
    opacity: 0.08,
    granulation: 0.82,
    staining: 0.3,
    edgeDarkening: 0.58,
    diffusion: 0.84,
  },
  {
    id: 'terre_verte',
    code: 'PG23',
    name: 'Terre Verte Olive',
    rw: [0.16, 0.22, 0.34, 0.32, 0.24, 0.18],
    opacity: 0.14,
    granulation: 0.76,
    staining: 0.28,
    edgeDarkening: 0.55,
    diffusion: 0.76,
  },

  // Joy & Luminous Golden family
  {
    id: 'yellow_ochre',
    code: 'PY43',
    name: 'Yellow Ochre',
    rw: [0.10, 0.20, 0.58, 0.82, 0.88, 0.82],
    opacity: 0.2,
    granulation: 0.58,
    staining: 0.38,
    edgeDarkening: 0.52,
    diffusion: 0.72,
  },
  {
    id: 'nickel_azo_gold',
    code: 'PY150',
    name: 'Nickel Azo Honey Gold',
    rw: [0.08, 0.24, 0.72, 0.90, 0.92, 0.84],
    opacity: 0.05,
    granulation: 0.18,
    staining: 0.62,
    edgeDarkening: 0.48,
    diffusion: 0.86,
  },
  {
    id: 'pyrrol_coral',
    code: 'PR254',
    name: 'Sunlit Coral Vermilion',
    rw: [0.24, 0.20, 0.28, 0.48, 0.84, 0.90],
    opacity: 0.09,
    granulation: 0.2,
    staining: 0.68,
    edgeDarkening: 0.58,
    diffusion: 0.78,
  },
  {
    id: 'cerulean_blue',
    code: 'PB35',
    name: 'Cerulean Blue',
    rw: [0.64, 0.76, 0.56, 0.26, 0.12, 0.12],
    opacity: 0.22,
    granulation: 0.8,
    staining: 0.24,
    edgeDarkening: 0.6,
    diffusion: 0.7,
  },

  // Excitement & Sample 2 Ruby/Rose/Gold/Viridian family
  {
    id: 'quinacridone_rose',
    code: 'PV19',
    name: 'Quinacridone Rose',
    rw: [0.46, 0.20, 0.10, 0.14, 0.58, 0.93],
    opacity: 0.04,
    granulation: 0.14,
    staining: 0.74,
    edgeDarkening: 0.64,
    diffusion: 0.84,
  },
  {
    id: 'ruby_alizarin',
    code: 'PR177',
    name: 'Anthraquinoid Ruby',
    rw: [0.14, 0.06, 0.04, 0.07, 0.38, 0.74],
    opacity: 0.05,
    granulation: 0.22,
    staining: 0.78,
    edgeDarkening: 0.76,
    diffusion: 0.74,
  },
  {
    id: 'quinacridone_gold',
    code: 'PO48',
    name: 'Quinacridone Gold',
    rw: [0.09, 0.16, 0.48, 0.78, 0.90, 0.86],
    opacity: 0.05,
    granulation: 0.24,
    staining: 0.64,
    edgeDarkening: 0.56,
    diffusion: 0.82,
  },
  {
    id: 'viridian_sage',
    code: 'PG18',
    name: 'Viridian Eucalyptus',
    rw: [0.34, 0.50, 0.52, 0.36, 0.18, 0.16],
    opacity: 0.08,
    granulation: 0.84,
    staining: 0.22,
    edgeDarkening: 0.52,
    diffusion: 0.78,
  },

  // Calm & Gratitude & Hope family
  {
    id: 'warm_sand_sienna',
    code: 'PBr7',
    name: 'Raw Sienna Sand',
    rw: [0.42, 0.48, 0.58, 0.68, 0.74, 0.72],
    opacity: 0.16,
    granulation: 0.48,
    staining: 0.32,
    edgeDarkening: 0.34,
    diffusion: 0.88,
  },
  {
    id: 'rose_madder',
    code: 'NR9',
    name: 'Rose Madder Genuine',
    rw: [0.46, 0.34, 0.30, 0.36, 0.64, 0.80],
    opacity: 0.06,
    granulation: 0.26,
    staining: 0.44,
    edgeDarkening: 0.48,
    diffusion: 0.86,
  },
  {
    id: 'venetian_terracotta',
    code: 'PR101',
    name: 'Venetian Terracotta Blush',
    rw: [0.24, 0.22, 0.28, 0.42, 0.68, 0.74],
    opacity: 0.18,
    granulation: 0.54,
    staining: 0.46,
    edgeDarkening: 0.54,
    diffusion: 0.74,
  },
  {
    id: 'dawn_lavender',
    code: 'PV15+PW6',
    name: 'Dawn Lavender',
    rw: [0.76, 0.56, 0.44, 0.42, 0.54, 0.68],
    opacity: 0.18,
    granulation: 0.52,
    staining: 0.28,
    edgeDarkening: 0.44,
    diffusion: 0.86,
  },
  {
    id: 'cobalt_teal',
    code: 'PG50',
    name: 'Cobalt Spring Teal',
    rw: [0.46, 0.68, 0.64, 0.40, 0.18, 0.16],
    opacity: 0.2,
    granulation: 0.68,
    staining: 0.3,
    edgeDarkening: 0.48,
    diffusion: 0.8,
  },

  // Nostalgia, Anxiety & Frustration family
  {
    id: 'burnt_sienna',
    code: 'PBr7',
    name: 'Burnt Sienna',
    rw: [0.14, 0.14, 0.20, 0.34, 0.58, 0.64],
    opacity: 0.12,
    granulation: 0.74,
    staining: 0.46,
    edgeDarkening: 0.68,
    diffusion: 0.72,
  },
  {
    id: 'sepia_umber',
    code: 'PBr7',
    name: 'Raw Umber Sepia',
    rw: [0.16, 0.18, 0.22, 0.28, 0.36, 0.34],
    opacity: 0.14,
    granulation: 0.82,
    staining: 0.42,
    edgeDarkening: 0.72,
    diffusion: 0.66,
  },
  {
    id: 'paynes_slate',
    code: 'PBk11+PB29',
    name: "Payne's Storm Slate",
    rw: [0.36, 0.34, 0.28, 0.22, 0.18, 0.20],
    opacity: 0.1,
    granulation: 0.78,
    staining: 0.48,
    edgeDarkening: 0.82,
    diffusion: 0.64,
  },
  {
    id: 'prussian_steel',
    code: 'PB27',
    name: 'Prussian Steel Blue',
    rw: [0.44, 0.48, 0.38, 0.24, 0.16, 0.18],
    opacity: 0.06,
    granulation: 0.52,
    staining: 0.72,
    edgeDarkening: 0.78,
    diffusion: 0.68,
  },
  {
    id: 'oxblood_crimson',
    code: 'PR101',
    name: 'Caput Mortuum Oxblood',
    rw: [0.14, 0.09, 0.08, 0.12, 0.30, 0.48],
    opacity: 0.14,
    granulation: 0.72,
    staining: 0.64,
    edgeDarkening: 0.88,
    diffusion: 0.54,
  },

  // Wonder family
  {
    id: 'twilight_ultramarine',
    code: 'PB29',
    name: 'Deep French Ultramarine',
    rw: [0.56, 0.38, 0.22, 0.12, 0.12, 0.24],
    opacity: 0.06,
    granulation: 0.9,
    staining: 0.36,
    edgeDarkening: 0.66,
    diffusion: 0.82,
  },
  {
    id: 'phthalo_teal',
    code: 'PB16',
    name: 'Iridescent Phthalo Teal',
    rw: [0.38, 0.60, 0.54, 0.28, 0.10, 0.10],
    opacity: 0.05,
    granulation: 0.34,
    staining: 0.76,
    edgeDarkening: 0.58,
    diffusion: 0.86,
  },
  {
    id: 'starlight_gold',
    code: 'PY110',
    name: 'Starlight Aureolin Gold',
    rw: [0.22, 0.38, 0.76, 0.90, 0.92, 0.86],
    opacity: 0.08,
    granulation: 0.26,
    staining: 0.42,
    edgeDarkening: 0.4,
    diffusion: 0.88,
  },
];

/**
 * Exact Curtis et al. (SIGGRAPH 1997) inverse Kubelka-Munk derivation of absorption K
 * and scattering S from measured reflectances over white (Rw) and black (Rb) at x = 1.
 */
export function deriveKMChannel(rwRaw: number, rbRaw: number): { K: number; S: number } {
  const rw = Math.max(0.015, Math.min(0.985, rwRaw));
  const rb = Math.max(0.002, Math.min(rw - 0.005, rbRaw));

  const a = (1 + rb - rw + rw * rb) / (2 * rb);
  const b = Math.sqrt(Math.max(1e-8, a * a - 1));

  const num = Math.max(1e-7, 1 - rb * (a - b));
  const den = Math.max(1e-7, 1 - rb * (a + b));
  const S = Math.max(1e-5, Math.log(num / den) / (2 * b));
  const K = Math.max(1e-5, S * (a - 1));
  return { K, S };
}

/**
 * Exact forward Kubelka-Munk single-layer reflectance R(x) and transmittance T(x)
 * for one wavelength band given absorption K, scattering S, and optical film thickness x.
 */
export function evaluateKMChannel(K: number, S: number, x: number): { R: number; T: number } {
  if (x <= 1e-6) {
    return { R: 0, T: 1 };
  }
  if (S <= 1e-6) {
    // Pure Beer-Lambert transparent dye limit
    return { R: 0, T: Math.exp(-K * x) };
  }
  const a = 1 + K / S;
  const b = Math.sqrt(Math.max(1e-10, a * a - 1));
  const bsx = Math.min(20, b * S * x);
  const sh = Math.sinh(bsx);
  const ch = Math.cosh(bsx);
  const denom = a * sh + b * ch;
  if (denom <= 1e-12) {
    return { R: 0, T: 1 };
  }
  return {
    R: sh / denom,
    T: b / denom,
  };
}

/**
 * Exact Kubelka two-layer optical glazing equation:
 * composites a translucent upper glaze (R1, T1) over an underlying substrate/layer (R2).
 */
export function compositeKMChannel(r1: number, t1: number, r2: number): number {
  const denom = Math.max(1e-6, 1 - r1 * r2);
  return Math.max(0, Math.min(1, r1 + (t1 * t1 * r2) / denom));
}

function linearToSrgbByte(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const gamma = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, gamma * 255)));
}

/**
 * Integrates a 6-band spectral reflectance curve [440, 485, 530, 575, 610, 655nm] into sRGB.
 * Positive normalized color-matching weights guarantee neutral flat spectra stay neutral and
 * blue + yellow subtractive overlaps peak cleanly at 530-575nm (luminous natural green!).
 */
export function spectralToRgb(s: Spectral6 | Float32Array, offset = 0): RGB {
  const s0 = s[offset];
  const s1 = s[offset + 1];
  const s2 = s[offset + 2];
  const s3 = s[offset + 3];
  const s4 = s[offset + 4];
  const s5 = s[offset + 5];

  const rLin = 0.09 * s0 + 0.03 * s2 + 0.25 * s3 + 0.34 * s4 + 0.29 * s5;
  const gLin = 0.01 * s0 + 0.14 * s1 + 0.44 * s2 + 0.33 * s3 + 0.08 * s4;
  const bLin = 0.56 * s0 + 0.39 * s1 + 0.05 * s2;

  return {
    r: linearToSrgbByte(rLin),
    g: linearToSrgbByte(gLin),
    b: linearToSrgbByte(bLin),
  };
}

/**
 * Evaluates a single pigment glaze of thickness `x` over a 6-band substrate spectrum.
 */
export function glazePigmentOverSubstrate(
  pigment: WatercolorPigment,
  thickness: number,
  substrate: Spectral6 = PAPER_SPECTRUM
): [number, number, number, number, number, number] {
  const out: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  for (let b = 0; b < SPECTRAL_BANDS; b++) {
    const { R, T } = evaluateKMChannel(pigment.K[b], pigment.S[b], thickness);
    out[b] = compositeKMChannel(R, T, substrate[b]);
  }
  return out;
}

/**
 * Mixes two pigments physically in Kubelka-Munk (K, S) optical space (tarashikomi wet-in-wet mix)
 * and glazes the mixture over a substrate (defaults to archival cotton paper).
 */
export function mixPigmentsKM(
  pigmentA: WatercolorPigment,
  weightA: number,
  pigmentB: WatercolorPigment,
  weightB: number,
  thickness = 1.0,
  substrate: Spectral6 = PAPER_SPECTRUM
): { spectrum: Spectral6; rgb: RGB } {
  const total = Math.max(1e-6, weightA + weightB);
  const wA = weightA / total;
  const wB = weightB / total;
  const spec: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];

  for (let b = 0; b < SPECTRAL_BANDS; b++) {
    const kmix = pigmentA.K[b] * wA + pigmentB.K[b] * wB;
    const smix = pigmentA.S[b] * wA + pigmentB.S[b] * wB;
    const { R, T } = evaluateKMChannel(kmix, smix, thickness);
    spec[b] = compositeKMChannel(R, T, substrate[b]);
  }
  return { spectrum: spec, rgb: spectralToRgb(spec) };
}

function buildWatercolorPigment(def: PigmentDefinition): WatercolorPigment {
  const kArr: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  const sArr: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];

  for (let b = 0; b < SPECTRAL_BANDS; b++) {
    const rw = def.rw[b];
    const rb = Math.max(0.004, rw * def.opacity);
    const { K, S } = deriveKMChannel(rw, rb);
    kArr[b] = K;
    sArr[b] = S;
  }

  const lutR = new Float32Array(KM_LUT_STEPS * SPECTRAL_BANDS);
  const lutT = new Float32Array(KM_LUT_STEPS * SPECTRAL_BANDS);
  for (let step = 0; step < KM_LUT_STEPS; step++) {
    const x = (step / (KM_LUT_STEPS - 1)) * KM_LUT_MAX_X;
    const base = step * SPECTRAL_BANDS;
    for (let b = 0; b < SPECTRAL_BANDS; b++) {
      const { R, T } = evaluateKMChannel(kArr[b], sArr[b], x);
      lutR[base + b] = R;
      lutT[base + b] = T;
    }
  }

  const previewSpec: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  for (let b = 0; b < SPECTRAL_BANDS; b++) {
    const { R, T } = evaluateKMChannel(kArr[b], sArr[b], 0.95);
    previewSpec[b] = compositeKMChannel(R, T, PAPER_SPECTRUM[b]);
  }

  return {
    ...def,
    K: kArr,
    S: sArr,
    lutR,
    lutT,
    previewRgb: spectralToRgb(previewSpec),
  };
}

export const HISTORICAL_PIGMENTS: Readonly<Record<PigmentId, WatercolorPigment>> =
  RAW_PIGMENTS.reduce(
    (acc, def) => {
      acc[def.id] = buildWatercolorPigment(def);
      return acc;
    },
    {} as Record<PigmentId, WatercolorPigment>
  );

export function getPigment(id: PigmentId): WatercolorPigment {
  return HISTORICAL_PIGMENTS[id];
}

/**
 * Fast LUT-based 6-band Kubelka-Munk glazing directly into a flat Float32Array spectral buffer.
 * Zero transcendental math (sinh/cosh) in the inner pixel loop for real-time performance.
 */
export function glazePigmentIntoBuffer(
  buffer: Float32Array,
  pixelOffset: number,
  pigment: WatercolorPigment,
  thickness: number
): void {
  if (thickness <= 1e-4) return;
  const scaled = Math.min(KM_LUT_STEPS - 1.0001, (thickness / KM_LUT_MAX_X) * (KM_LUT_STEPS - 1));
  const i0 = scaled | 0;
  const frac = scaled - i0;
  const b0 = i0 * SPECTRAL_BANDS;
  const b1 = b0 + SPECTRAL_BANDS;
  const lutR = pigment.lutR;
  const lutT = pigment.lutT;

  for (let band = 0; band < SPECTRAL_BANDS; band++) {
    const r1 = lutR[b0 + band] + (lutR[b1 + band] - lutR[b0 + band]) * frac;
    const t1 = lutT[b0 + band] + (lutT[b1 + band] - lutT[b0 + band]) * frac;
    const r2 = buffer[pixelOffset + band];
    const denom = 1 - r1 * r2;
    buffer[pixelOffset + band] = r1 + (t1 * t1 * r2) / (denom > 1e-5 ? denom : 1e-5);
  }
}
