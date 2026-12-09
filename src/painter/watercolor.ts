import type { ArcPoint, EmotionAnalysis, EmotionId, EmotionScore } from '../emotion/types';
import {
  concentratePigment,
  dilutePigment,
  EMOTION_PALETTES,
  getPalette,
  hexToRgb,
  mixRgb,
  rgbToCss,
  type EmotionChoreography,
  type EmotionPalette,
  type RGB,
  type TendrilDirection,
} from './palettes';
import {
  applyPaperToothOverlay,
  drawWatercolorPaper,
  getPaperField,
  samplePaperHeight,
  type PaperField,
} from './paper';
import {
  getPigment,
  glazePigmentIntoBuffer,
  KM_LUT_MAX_X,
  PAPER_SPECTRUM,
  SPECTRAL_BANDS,
  spectralToRgb,
  type PigmentId,
  type WatercolorPigment,
} from './pigments';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Rng {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (min: number, max: number) => number;
  gaussian: () => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (probability: number) => boolean;
}

export type BloomRole = 'atmosphere' | 'focal' | 'pool' | 'accent';

export interface BloomSpec {
  readonly id: number;
  readonly role: BloomRole;
  readonly emotion: EmotionId;
  readonly pigmentId: PigmentId;    // Historical mineral/organic watercolor pigment for KM glazing
  readonly arcPosition: number;     // 0..1 spatial arc origin
  readonly cx: number;              // Normalized 0..1
  readonly cy: number;              // Normalized 0..1
  readonly radiusX: number;         // Normalized to min(w, h)
  readonly radiusY: number;         // Normalized to min(w, h)
  readonly rotation: number;        // Radians
  readonly color: RGB;
  readonly coreColor: RGB;
  readonly opacity: number;         // Optical wash strength (drives KM film thickness)
  readonly wetness: number;         // 0..1 controls wet-on-wet feathering & diffusion
  readonly capillary: number;       // 0..1 capillary perimeter backrun concentration
  readonly granulation: number;     // 0..1 cold-press valley granulation intensity
  readonly startT: number;          // Animation appearance start 0..1
  readonly endT: number;            // Animation mature time 0..1
  readonly seed: number;
  readonly vertices: readonly Point2D[]; // Unit-radius organic base contour
}

export interface WetStrokeSpec {
  readonly id: number;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly points: readonly Point2D[]; // Normalized 0..1 coordinates
  readonly color: RGB;
  readonly bleedColor: RGB;
  readonly widthNorm: number;       // Normalized to min(w, h)
  readonly opacity: number;
  readonly wetness: number;
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface DryBrushSpec {
  readonly id: number;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly start: Point2D;          // Normalized 0..1
  readonly control: Point2D;        // Normalized 0..1
  readonly end: Point2D;            // Normalized 0..1
  readonly color: RGB;
  readonly widthNorm: number;
  readonly bristles: number;
  readonly opacity: number;
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface TendrilSpec {
  readonly id: number;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly direction: TendrilDirection;
  readonly spine: readonly Point2D[]; // Normalized 0..1
  readonly crownIndex: number;        // Index of the spore/blossom tip in spine
  readonly inkColor: RGB;
  readonly haloColor: RGB;
  readonly stemWidthNorm: number;
  readonly haloRadiusNorm: number;
  readonly haloOpacity: number;
  readonly hasWisps: boolean;
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface SplatterDot {
  readonly x: number;               // Normalized 0..1
  readonly y: number;               // Normalized 0..1
  readonly radiusNorm: number;      // Normalized to min(w, h)
  readonly elongation: number;
  readonly angle: number;
  readonly color: RGB;
  readonly opacity: number;
  readonly softBleed: boolean;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly startT: number;
}

export interface CompositionPlan {
  readonly seed: number;
  readonly primary: EmotionId;
  readonly emotions: readonly EmotionScore[];
  readonly arc: readonly ArcPoint[];
  readonly blooms: readonly BloomSpec[];
  readonly wetStrokes: readonly WetStrokeSpec[];
  readonly dryBrushes: readonly DryBrushSpec[];
  readonly tendrils: readonly TendrilSpec[];
  readonly splatters: readonly SplatterDot[];
  readonly paperToothStrength: number;
}

interface SpectralBloomSprite {
  readonly spec: BloomSpec;
  readonly canvas: HTMLCanvasElement;
  readonly normLeft: number;
  readonly normTop: number;
  readonly normWidth: number;
  readonly normHeight: number;
}

export interface RenderResources {
  readonly plan: CompositionPlan;
  readonly bloomSprites: readonly SpectralBloomSprite[];
  readonly finalSpectralCanvas: HTMLCanvasElement | null;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly dpr: number;
}

/**
 * Deterministic Mulberry32 PRNG for reproducible paintings & repaints.
 */
export function createRng(seed: number): Rng {
  let state = (Math.floor(Number.isFinite(seed) ? seed : 1337) >>> 0) || 0x9e3779b9;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const range = (min: number, max: number): number => min + (max - min) * next();

  const int = (min: number, max: number): number => {
    if (max <= min) return Math.round(min);
    return Math.floor(range(min, max + 0.999999));
  };

  const gaussian = (): number => {
    const u1 = Math.max(1e-7, next());
    const u2 = next();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(-2.6, Math.min(2.6, z));
  };

  const pick = <T>(items: readonly T[]): T => {
    const idx = Math.min(items.length - 1, Math.floor(next() * items.length));
    return items[idx];
  };

  const chance = (probability: number): boolean => next() < probability;

  return { next, range, int, gaussian, pick, chance };
}

function clamp(value: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Uniformly translates (and only if needed, uniformly scales) a polyline so every point rests
 * inside [margin, 1 - margin] WITHOUT per-point axis clamping (preventing flat edges / L-kinks).
 */
function fitCurveWithinMargin(pts: readonly Point2D[], margin = 0.1): Point2D[] {
  if (pts.length === 0) return [];
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const innerSpan = Math.max(0.1, 1 - margin * 2);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = Math.min(
    1,
    spanX > innerSpan ? innerSpan / spanX : 1,
    spanY > innerSpan ? innerSpan / spanY : 1
  );

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const scaledMinX = cx + (minX - cx) * scale;
  const scaledMaxX = cx + (maxX - cx) * scale;
  const scaledMinY = cy + (minY - cy) * scale;
  const scaledMaxY = cy + (maxY - cy) * scale;

  let shiftX = 0;
  let shiftY = 0;
  if (scaledMinX < margin) shiftX = margin - scaledMinX;
  else if (scaledMaxX > 1 - margin) shiftX = 1 - margin - scaledMaxX;

  if (scaledMinY < margin) shiftY = margin - scaledMinY;
  else if (scaledMaxY > 1 - margin) shiftY = 1 - margin - scaledMaxY;

  return pts.map((p) => ({
    x: cx + (p.x - cx) * scale + shiftX,
    y: cy + (p.y - cy) * scale + shiftY,
  }));
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function segmentProgress(globalT: number, startT: number, endT: number): number {
  if (globalT <= startT) return 0;
  if (globalT >= endT || endT <= startT) return 1;
  return (globalT - startT) / (endT - startT);
}

/**
 * Generates an irregular organic base polygon via recursive midpoint displacement
 * (Tyler Hobbs wet-watercolor polygon subdivision). Returns normalized contour around (0,0).
 */
export function generateOrganicPolygon(
  rng: Rng,
  baseSides = 10,
  subdivisions = 4,
  irregularity = 0.28
): Point2D[] {
  let pts: { x: number; y: number; variance: number }[] = [];
  const startAngle = rng.range(0, Math.PI * 2);

  for (let i = 0; i < baseSides; i++) {
    const angle = startAngle + (i / baseSides) * Math.PI * 2 + rng.range(-0.18, 0.18);
    const radius = 0.78 + rng.range(0, 0.38);
    pts.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      variance: rng.range(0.55, 1.35),
    });
  }

  let dispScale = irregularity;
  for (let iter = 0; iter < subdivisions; iter++) {
    const nextPts: { x: number; y: number; variance: number }[] = [];
    const len = pts.length;
    for (let i = 0; i < len; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % len];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;

      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const edgeLen = Math.hypot(ex, ey) || 0.001;
      const nx = ey / edgeLen;
      const ny = -ex / edgeLen;
      const localVar = (a.variance + b.variance) * 0.5;
      const jitter = rng.gaussian() * dispScale * edgeLen * localVar;

      nextPts.push(a);
      nextPts.push({
        x: mx + nx * jitter,
        y: my + ny * jitter,
        variance: clamp(localVar + rng.range(-0.2, 0.2), 0.35, 1.5),
      });
    }
    pts = nextPts;
    dispScale *= 0.62;
  }

  return pts.map((p) => ({ x: p.x, y: p.y }));
}

/**
 * Samples an organic polygon contour into a fast 256-bin polar radius LUT r(theta)
 * for smooth pixel-level wet-mask & capillary distance evaluation.
 */
function buildPolarContourLut(vertices: readonly Point2D[], bins = 256): Float32Array {
  const lut = new Float32Array(bins);
  const n = vertices.length;
  if (n < 3) {
    lut.fill(1);
    return lut;
  }

  // Compute angle & radius for each vertex, then smoothly interpolate across polar bins
  const angles = new Float32Array(n);
  const radii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(vertices[i].y, vertices[i].x);
    angles[i] = a < 0 ? a + Math.PI * 2 : a;
    radii[i] = Math.max(0.35, Math.min(1.65, Math.hypot(vertices[i].x, vertices[i].y)));
  }

  // Bucket vertices into polar bins and fill gaps via circular smoothing
  const counts = new Float32Array(bins);
  for (let i = 0; i < n; i++) {
    const idx = Math.floor((angles[i] / (Math.PI * 2)) * bins) % bins;
    lut[idx] += radii[i];
    counts[idx] += 1;
  }
  for (let i = 0; i < bins; i++) {
    if (counts[i] > 0) {
      lut[i] /= counts[i];
    }
  }

  // Fill empty bins by nearest-neighbor interpolation along circle
  for (let i = 0; i < bins; i++) {
    if (counts[i] > 0) continue;
    let prev = i;
    let dPrev = 0;
    while (counts[prev] === 0 && dPrev < bins) {
      prev = (prev - 1 + bins) % bins;
      dPrev++;
    }
    let next = i;
    let dNext = 0;
    while (counts[next] === 0 && dNext < bins) {
      next = (next + 1) % bins;
      dNext++;
    }
    const denom = dPrev + dNext || 1;
    lut[i] = (lut[prev] * dNext + lut[next] * dPrev) / denom;
  }

  // Two gentle circular Gaussian smoothing passes to ensure silky spline curvature
  const temp = new Float32Array(bins);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < bins; i++) {
      const m2 = lut[(i - 2 + bins) % bins];
      const m1 = lut[(i - 1 + bins) % bins];
      const c = lut[i];
      const p1 = lut[(i + 1) % bins];
      const p2 = lut[(i + 2) % bins];
      temp[i] = m2 * 0.1 + m1 * 0.22 + c * 0.36 + p1 * 0.22 + p2 * 0.1;
    }
    lut.set(temp);
  }
  return lut;
}

/**
 * Pure physical watercolor pigment thickness evaluator for a single point inside a wash.
 * Combines Curtis et al. (1997) capillary edge darkening, cold-press paper valley granulation,
 * and wet-on-wet tarashikomi softening. Exported for direct physics unit testing!
 */
export function evaluatePhysicalPigmentThickness(params: {
  readonly role: BloomRole;
  readonly rNorm: number;          // Distance normalized by organic contour radius (0 = center, 1 = rim)
  readonly paperHeight: number;    // H(x, y) in [0, 1]: 0 = valley, 1 = peak
  readonly priorWetness: number;   // Existing sheet wetness in [0, 1] (tarashikomi)
  readonly baseStrength: number;   // Base wash thickness factor
  readonly wetness: number;        // 0..1 wash diffusion softness
  readonly capillary: number;      // 0..1 capillary edge darkening strength
  readonly pigment: WatercolorPigment;
  readonly granulationBias: number;// 0..1 choreography granulation boost
  readonly angularVar: number;     // Smooth angular uneven-drying factor [0.3..1.35]
  readonly coreFactor: number;     // Off-center wet core pooling intensity [0..1]
}): { readonly wetMask: number; readonly thickness: number; readonly capillaryBoost: number } {
  const {
    role,
    rNorm,
    paperHeight,
    priorWetness,
    baseStrength,
    wetness,
    capillary,
    pigment,
    granulationBias,
    angularVar,
    coreFactor,
  } = params;

  // Water creeps further into cold-press paper valleys (1 - H) and diffuses wider on already-damp paper
  const effectiveWetness = clamp(wetness + priorWetness * 0.24, 0.22, 0.99);
  const advection = (0.5 - paperHeight) * (0.13 + (1 - effectiveWetness) * 0.11) + priorWetness * 0.07;
  const advectedR = rNorm - advection;

  // Calibrated feather width: atmospheric clouds diffuse broadly; wet-on-dry pools keep crisp scalloped rims
  const feather =
    role === 'atmosphere'
      ? 0.56 + effectiveWetness * 0.36
      : role === 'pool'
        ? 0.24 + effectiveWetness * 0.32
        : 0.14 + effectiveWetness * 0.34;

  const wetMask = 1 - smoothstep(1 - feather * 0.72, 1 + feather * 0.28, advectedR);
  if (wetMask <= 0.002) {
    return { wetMask: 0, thickness: 0, capillaryBoost: 0 };
  }

  // Interior pigment body profile
  let bodyProfile: number;
  if (role === 'atmosphere') {
    bodyProfile = Math.pow(wetMask, 1.35) * (0.72 + coreFactor * 0.38);
  } else if (role === 'pool') {
    // Rich velvety tarashikomi core pooling fading softly into translucent pigment
    const coreGlow = Math.exp(-advectedR * advectedR * 2.4) * (0.78 + coreFactor * 0.42);
    bodyProfile = wetMask * (0.48 + coreGlow * 0.95);
  } else {
    // Luminous translucent watercolor belly with subtle off-center pooling
    bodyProfile = wetMask * (0.64 + coreFactor * 0.28 + advectedR * 0.12);
  }

  // Curtis et al. (1997) capillary edge darkening: pigment migrates to evaporating wet-on-dry rim
  // Dampened where priorWetness is high (wet-on-wet intersections soften instead of forming hard rims!)
  const dryBoundaryFactor = 1 - priorWetness * 0.58;
  const rimDist = (advectedR - 0.88) / 0.072;
  const rimBand = Math.exp(-rimDist * rimDist);
  const rimStrength = role === 'atmosphere' ? capillary * 0.25 : capillary;
  const capillaryBoost =
    rimStrength * pigment.edgeDarkening * rimBand * angularVar * dryBoundaryFactor * wetMask * 0.85;

  // Cold-press cotton paper-valley granulation (Curtis 1997 + Handprint mineral pigment physics)
  // Heavy mineral pigments (PB29, PG18, PBr7) pool strongly in deep valleys (H < 0.45) and leave peaks airy
  const granCoeff = clamp(pigment.granulation * (0.62 + granulationBias * 0.48), 0.06, 0.96);
  const valleyRelief = (0.52 - paperHeight) * 1.85;
  const granMod = clamp(1 + granCoeff * valleyRelief, 1 - granCoeff * 0.64, 1 + granCoeff * 1.08);

  const rawThickness = baseStrength * (bodyProfile + capillaryBoost) * granMod;
  return {
    wetMask,
    thickness: clamp(rawThickness, 0, KM_LUT_MAX_X),
    capillaryBoost,
  };
}

function normalizeEmotions(analysis: EmotionAnalysis): EmotionScore[] {
  const valid = (analysis.emotions ?? []).filter(
    (e) => e && e.id in EMOTION_PALETTES && Number.isFinite(e.weight) && e.weight > 0
  );
  if (valid.length === 0) {
    const primary: EmotionId = analysis.primary in EMOTION_PALETTES ? analysis.primary : 'calm';
    return [
      {
        id: primary,
        label: primary,
        weight: 1,
        intensity: 0.6,
        headline: primary,
        explanation: '',
      },
    ];
  }
  const top = [...valid].sort((a, b) => b.weight - a.weight).slice(0, 4);
  const sum = top.reduce((acc, e) => acc + e.weight, 0) || 1;
  return top.map((e) => ({
    ...e,
    weight: e.weight / sum,
  }));
}

function normalizeArc(analysis: EmotionAnalysis, emotions: readonly EmotionScore[]): ArcPoint[] {
  const raw = (analysis.arc ?? []).filter(
    (pt) => pt && pt.emotion in EMOTION_PALETTES && Number.isFinite(pt.position)
  );
  if (raw.length >= 2) {
    return [...raw].sort((a, b) => a.position - b.position);
  }
  if (raw.length === 1) {
    return [raw[0]];
  }
  return [
    {
      position: 0.5,
      emotion: emotions[0].id,
      valence: clamp(analysis.valence ?? 0, -1, 1, 0),
      arousal: clamp(analysis.arousal ?? 0.4, 0, 1, 0.4),
    },
  ];
}

function pickWeightedEmotion(emotions: readonly EmotionScore[], rng: Rng): EmotionId {
  let roll = rng.next();
  for (const e of emotions) {
    roll -= e.weight;
    if (roll <= 0) {
      return e.id;
    }
  }
  return emotions[0].id;
}

/**
 * Resolves the emotion for a spatial arc position (0 = left/opening, 1 = right/closing).
 */
function resolveEmotionAtArc(
  arcPos: number,
  arc: readonly ArcPoint[],
  emotions: readonly EmotionScore[],
  rng: Rng,
  arcStrength = 0.78
): { emotion: EmotionId; localValence: number; localArousal: number } {
  if (arc.length >= 2) {
    let closest = arc[0];
    let minDist = Math.abs(arcPos - arc[0].position);
    for (let i = 1; i < arc.length; i++) {
      const dist = Math.abs(arcPos - arc[i].position);
      if (dist < minDist) {
        minDist = dist;
        closest = arc[i];
      }
    }
    const useArc = rng.chance(arcStrength);
    const emotion = useArc ? closest.emotion : pickWeightedEmotion(emotions, rng);
    return {
      emotion,
      localValence: clamp(closest.valence, -1, 1, 0),
      localArousal: clamp(closest.arousal, 0, 1, 0.45),
    };
  }

  const chosen = pickWeightedEmotion(emotions, rng);
  return {
    emotion: chosen,
    localValence: clamp(arc[0]?.valence ?? 0, -1, 1, 0),
    localArousal: clamp(arc[0]?.arousal ?? 0.45, 0, 1, 0.45),
  };
}

function blendChoreography(emotions: readonly EmotionScore[]): EmotionChoreography {
  const primaryStyle = getPalette(emotions[0].id).style;
  let verticalAnchor = 0;
  let spreadX = 0;
  let spreadY = 0;
  let aspectRatio = 0;
  let tiltAngle = 0;
  let bloomWetness = 0;
  let capillaryStrength = 0;
  let granulation = 0;
  let tendrilMin = 0;
  let tendrilMax = 0;
  let sporeHaloScale = 0;
  let wetStrokeMin = 0;
  let wetStrokeMax = 0;
  let dryMin = 0;
  let dryMax = 0;
  let splatterDensity = 0;
  let maxSplatter = 0;
  let negativeSpaceBias = 0;

  for (const score of emotions) {
    const s = getPalette(score.id).style;
    const w = score.weight;
    verticalAnchor += s.verticalAnchor * w;
    spreadX += s.spreadX * w;
    spreadY += s.spreadY * w;
    aspectRatio += s.aspectRatio * w;
    tiltAngle += s.tiltAngle * w;
    bloomWetness += s.bloomWetness * w;
    capillaryStrength += s.capillaryStrength * w;
    granulation += s.granulation * w;
    tendrilMin += s.tendrilCount[0] * w;
    tendrilMax += s.tendrilCount[1] * w;
    sporeHaloScale += s.sporeHaloScale * w;
    wetStrokeMin += s.wetStrokeCount[0] * w;
    wetStrokeMax += s.wetStrokeCount[1] * w;
    dryMin += s.dryBrushCount[0] * w;
    dryMax += s.dryBrushCount[1] * w;
    splatterDensity += s.splatterDensity * w;
    if (w >= 0.2 && s.splatterDensity > maxSplatter) {
      maxSplatter = s.splatterDensity;
    }
    negativeSpaceBias += s.negativeSpaceBias * w;
  }
  splatterDensity = splatterDensity * 0.65 + maxSplatter * 0.35;

  return {
    motif: primaryStyle.motif,
    verticalAnchor,
    spreadX,
    spreadY,
    aspectRatio,
    tiltAngle,
    bloomWetness,
    capillaryStrength,
    granulation,
    tendrilCount: [Math.round(tendrilMin), Math.round(tendrilMax)],
    tendrilDirection: primaryStyle.tendrilDirection,
    sporeHaloScale,
    wetStrokeCount: [Math.round(wetStrokeMin), Math.round(wetStrokeMax)],
    dryBrushCount: [Math.round(dryMin), Math.round(dryMax)],
    splatterDensity,
    negativeSpaceBias,
  };
}

function pickPalettePigment(
  palette: EmotionPalette,
  role: BloomRole,
  rng: Rng
): { pigmentId: PigmentId; color: RGB; coreColor: RGB } {
  let pigmentId: PigmentId;
  if (role === 'atmosphere') {
    pigmentId = rng.pick(palette.pigments.washes);
  } else if (role === 'pool') {
    pigmentId = rng.pick(palette.pigments.pools);
  } else if (role === 'accent') {
    pigmentId = rng.pick(palette.pigments.accents);
  } else {
    pigmentId = rng.chance(0.72)
      ? rng.pick(palette.pigments.washes)
      : rng.pick(palette.pigments.pools);
  }
  const pigment = getPigment(pigmentId);
  return {
    pigmentId,
    color: pigment.previewRgb,
    coreColor: concentratePigment(pigment.previewRgb, 0.2),
  };
}

/**
 * Generates anchor coordinates tailored to each emotion's visual choreography
 * while preserving generous breathing negative space on the cotton paper.
 */
function pickClusterPosition(
  motif: EmotionChoreography['motif'],
  role: BloomRole,
  index: number,
  arcPos: number,
  valence: number,
  rng: Rng
): Point2D {
  const valenceLift = -valence * 0.06;
  const arcX = clamp(0.14 + arcPos * 0.72 + rng.gaussian() * 0.08, 0.1, 0.9);

  switch (motif) {
    case 'weeping-tendrils': {
      if (role === 'atmosphere' && index === 0) {
        return { x: rng.range(0.6, 0.76), y: rng.range(0.18, 0.3) };
      }
      if (role === 'atmosphere' && index === 1) {
        return { x: rng.range(0.2, 0.36), y: rng.range(0.68, 0.84) };
      }
      if (role === 'accent') {
        return {
          x: index % 2 === 0 ? rng.range(0.62, 0.78) : rng.range(0.32, 0.5),
          y: rng.range(0.68, 0.85),
        };
      }
      return {
        x: clamp(arcX * 0.88 + rng.range(-0.06, 0.06), 0.12, 0.86),
        y: clamp(rng.range(0.54, 0.84) + valenceLift * 0.5, 0.24, 0.88),
      };
    }

    case 'ascending-dawn': {
      const diagY = 0.76 - arcPos * 0.48 + rng.gaussian() * 0.09;
      return {
        x: clamp(0.16 + arcPos * 0.7 + rng.gaussian() * 0.07, 0.12, 0.88),
        y: clamp(diagY + valenceLift, 0.16, 0.84),
      };
    }

    case 'tranquil-reeds': {
      const bandY = role === 'atmosphere' ? rng.range(0.42, 0.66) : rng.range(0.48, 0.72);
      return {
        x: clamp(arcX, 0.14, 0.86),
        y: clamp(bandY + valenceLift * 0.5, 0.28, 0.8),
      };
    }

    case 'embracing-heart': {
      const angle = rng.range(0, Math.PI * 2);
      const dist = role === 'atmosphere' ? rng.range(0.06, 0.18) : rng.range(0.05, 0.24);
      const biasX = (arcPos - 0.5) * 0.24;
      return {
        x: clamp(0.5 + biasX + Math.cos(angle) * dist, 0.18, 0.82),
        y: clamp(0.52 + Math.sin(angle) * dist * 0.85 + valenceLift, 0.2, 0.82),
      };
    }

    case 'bursting-arcs': {
      if (role === 'pool') {
        const focalX = index % 2 === 0 ? rng.range(0.32, 0.46) : rng.range(0.58, 0.74);
        const focalY = index % 2 === 0 ? rng.range(0.46, 0.64) : rng.range(0.4, 0.6);
        return { x: focalX, y: focalY };
      }
      return {
        x: clamp(arcX, 0.14, 0.86),
        y: clamp(rng.range(0.24, 0.76) + valenceLift, 0.16, 0.84),
      };
    }

    case 'trembling-eddies': {
      const cx = 0.44 + (arcPos - 0.5) * 0.36 + rng.gaussian() * 0.1;
      const cy = 0.52 + rng.gaussian() * 0.14;
      return {
        x: clamp(cx, 0.15, 0.85),
        y: clamp(cy, 0.2, 0.82),
      };
    }

    case 'drybrush-collision': {
      const t = clamp(arcPos + rng.gaussian() * 0.1, 0.08, 0.92);
      const y = 0.66 - (t - 0.5) * 0.38 + rng.gaussian() * 0.11;
      return {
        x: clamp(0.16 + t * 0.68, 0.14, 0.86),
        y: clamp(y, 0.2, 0.82),
      };
    }

    case 'constellation-spores': {
      return {
        x: clamp(0.14 + arcPos * 0.72 + rng.gaussian() * 0.09, 0.12, 0.88),
        y: clamp(rng.range(0.2, 0.74) + valenceLift, 0.14, 0.84),
      };
    }

    case 'buoyant-blossoms': {
      return {
        x: clamp(arcX, 0.14, 0.86),
        y: clamp(rng.range(0.24, 0.66) + valenceLift, 0.16, 0.78),
      };
    }

    case 'wistful-veils':
    default: {
      return {
        x: clamp(arcX, 0.14, 0.86),
        y: clamp(rng.range(0.32, 0.74) + valenceLift * 0.6, 0.2, 0.82),
      };
    }
  }
}

/**
 * Pure, deterministic composition planner (independent of Canvas DOM for testability).
 */
export function buildCompositionPlan(
  analysis: EmotionAnalysis,
  seedOffset = 0
): CompositionPlan {
  const emotions = normalizeEmotions(analysis);
  const arc = normalizeArc(analysis, emotions);
  const primary = emotions[0].id;
  const style = blendChoreography(emotions);

  const baseSeed = Number.isFinite(analysis.seed) ? Math.abs(Math.floor(analysis.seed)) : 104729;
  const combinedSeed = (baseSeed + Math.imul(Math.floor(seedOffset) + 1, 2654435761)) >>> 0;
  const rng = createRng(combinedSeed);

  const valence = clamp(analysis.valence ?? 0, -1, 1, 0);
  const arousal = clamp(analysis.arousal ?? 0.45, 0, 1, 0.45);
  const complexity = clamp(analysis.complexity ?? 0.35, 0, 1, 0.35);
  const richness = 0.82 + complexity * 0.34;

  const blooms: BloomSpec[] = [];
  let bloomId = 0;

  // 1. Atmospheric background clouds (2..4 soft luminous Kubelka-Munk washes)
  const atmoCount = style.negativeSpaceBias > 0.78 ? rng.int(2, 3) : rng.int(3, 4);
  for (let i = 0; i < atmoCount; i++) {
    const arcPos = atmoCount === 1 ? 0.5 : i / (atmoCount - 1);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.82);
    const pal = getPalette(resolved.emotion);
    const { pigmentId, color, coreColor } = pickPalettePigment(pal, 'atmosphere', rng);
    const blendedValence = resolved.localValence * 0.65 + valence * 0.35;
    const pos = pickClusterPosition(style.motif, 'atmosphere', i, arcPos, blendedValence, rng);
    const baseR = rng.range(0.2, 0.3) * (1.08 - style.negativeSpaceBias * 0.14);
    const aspect = pal.style.aspectRatio * rng.range(0.88, 1.15);

    blooms.push({
      id: bloomId++,
      role: 'atmosphere',
      emotion: resolved.emotion,
      pigmentId,
      arcPosition: arcPos,
      cx: pos.x,
      cy: pos.y,
      radiusX: baseR * Math.sqrt(aspect),
      radiusY: baseR / Math.sqrt(aspect),
      rotation: pal.style.tiltAngle + rng.range(-0.4, 0.4),
      color,
      coreColor,
      opacity: rng.range(0.28, 0.44),
      wetness: clamp(pal.style.bloomWetness + 0.08, 0.55, 0.98),
      capillary: pal.style.capillaryStrength * 0.32,
      granulation: pal.style.granulation * 0.72,
      startT: 0.0 + i * 0.06,
      endT: 0.34 + i * 0.07,
      seed: rng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(rng, 10, 4, 0.3),
    });
  }

  // 2. Focal wet-on-wet blooms spanning the spatial emotional arc (4..7 blooms)
  const focalCount = Math.round(rng.int(4, 6) * richness);
  for (let i = 0; i < focalCount; i++) {
    const arcPos =
      focalCount <= 1 ? 0.5 : clamp(i / (focalCount - 1) + rng.range(-0.06, 0.06), 0, 1);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.85);
    const pal = getPalette(resolved.emotion);
    const { pigmentId, color, coreColor } = pickPalettePigment(pal, 'focal', rng);
    const pos = pickClusterPosition(style.motif, 'focal', i, arcPos, resolved.localValence, rng);
    const baseR = rng.range(0.11, 0.185) * (1.05 - style.negativeSpaceBias * 0.12);
    const aspect = pal.style.aspectRatio * rng.range(0.82, 1.2);
    const startT = 0.14 + arcPos * 0.3 + rng.range(0, 0.05);

    blooms.push({
      id: bloomId++,
      role: 'focal',
      emotion: resolved.emotion,
      pigmentId,
      arcPosition: arcPos,
      cx: pos.x,
      cy: pos.y,
      radiusX: baseR * Math.sqrt(aspect),
      radiusY: baseR / Math.sqrt(aspect),
      rotation: pal.style.tiltAngle + rng.range(-0.55, 0.55),
      color,
      coreColor,
      opacity: rng.range(0.46, 0.66),
      wetness: clamp(pal.style.bloomWetness - arousal * 0.12, 0.35, 0.95),
      capillary: clamp(pal.style.capillaryStrength + arousal * 0.12, 0.18, 0.95),
      granulation: pal.style.granulation,
      startT,
      endT: Math.min(0.74, startT + 0.24),
      seed: rng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(rng, 11, 4, 0.32),
    });
  }

  // 3. Concentrated deep pooling cores (tarashikomi velvety ruby/indigo/umber cores)
  const poolCount = style.negativeSpaceBias > 0.8 ? 2 : rng.int(2, 4);
  for (let i = 0; i < poolCount; i++) {
    const arcPos =
      poolCount <= 1 ? 0.5 : clamp(0.18 + (i / (poolCount - 1)) * 0.64, 0.1, 0.9);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.8);
    const pal = getPalette(resolved.emotion);
    const { pigmentId, color, coreColor } = pickPalettePigment(pal, 'pool', rng);
    const pos = pickClusterPosition(style.motif, 'pool', i, arcPos, resolved.localValence, rng);
    const baseR = rng.range(0.068, 0.112);
    const startT = 0.26 + i * 0.08;

    blooms.push({
      id: bloomId++,
      role: 'pool',
      emotion: resolved.emotion,
      pigmentId,
      arcPosition: arcPos,
      cx: pos.x,
      cy: pos.y,
      radiusX: baseR * rng.range(0.92, 1.18),
      radiusY: baseR * rng.range(0.88, 1.12),
      rotation: rng.range(-0.7, 0.7),
      color,
      coreColor,
      opacity: rng.range(0.62, 0.88),
      wetness: clamp(pal.style.bloomWetness * 0.82, 0.32, 0.86),
      capillary: clamp(pal.style.capillaryStrength * 1.12, 0.25, 0.98),
      granulation: clamp(pal.style.granulation * 1.15, 0.2, 0.98),
      startT,
      endT: Math.min(0.78, startT + 0.22),
      seed: rng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(rng, 10, 4, 0.3),
    });
  }

  // 4. Signature contrasting mineral accent pools (Terre Verte olive, Cerulean sky, Viridian sage, Starlight gold)
  const accentCount = rng.int(2, 3);
  for (let i = 0; i < accentCount; i++) {
    const arcPos = i === 0 ? rng.range(0.2, 0.45) : rng.range(0.55, 0.84);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.75);
    const pal = getPalette(resolved.emotion);
    const { pigmentId, color, coreColor } = pickPalettePigment(pal, 'accent', rng);
    const pos = pickClusterPosition(style.motif, 'accent', i, arcPos, resolved.localValence, rng);
    const baseR = rng.range(0.06, 0.105);
    const startT = 0.34 + i * 0.08;

    blooms.push({
      id: bloomId++,
      role: 'accent',
      emotion: resolved.emotion,
      pigmentId,
      arcPosition: arcPos,
      cx: pos.x,
      cy: pos.y,
      radiusX: baseR * rng.range(0.9, 1.16),
      radiusY: baseR * rng.range(0.88, 1.14),
      rotation: rng.range(-0.6, 0.6),
      color,
      coreColor,
      opacity: rng.range(0.56, 0.78),
      wetness: clamp(pal.style.bloomWetness, 0.45, 0.92),
      capillary: pal.style.capillaryStrength * 0.82,
      granulation: pal.style.granulation * 0.9,
      startT,
      endT: Math.min(0.8, startT + 0.22),
      seed: rng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(rng, 9, 4, 0.26),
    });
  }

  // Sort blooms chronologically so Kubelka-Munk optical compositing matches progressive reveal order
  blooms.sort((a, b) => a.startT - b.startT);

  // 5. Expressive curving wet sable brushstrokes (inspired by Sample 2's smooth sage-teal ribbons!)
  const wetStrokes: WetStrokeSpec[] = [];
  const rawWetMin = style.wetStrokeCount[0];
  const rawWetMax = style.wetStrokeCount[1] + (arousal > 0.62 ? 1 : 0);
  const wetCount = rawWetMax > 0 ? rng.int(rawWetMin, rawWetMax) : 0;

  const anchorBlooms = blooms.filter((b) => b.role === 'focal' || b.role === 'pool');
  for (let i = 0; i < wetCount; i++) {
    const anchor = anchorBlooms.length > 0 ? anchorBlooms[i % anchorBlooms.length] : blooms[0];
    const arcPos = anchor ? anchor.arcPosition : rng.range(0.2, 0.8);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.72);
    const pal = getPalette(resolved.emotion);

    const colorHex = rng.chance(0.62) ? rng.pick(pal.accents) : rng.pick(pal.inks);
    const color = concentratePigment(hexToRgb(colorHex), 0.14);
    const bleedColor = mixRgb(color, hexToRgb(rng.pick(pal.washes)), 0.35);

    const originX = anchor ? anchor.cx + rng.range(-0.06, 0.06) : rng.range(0.26, 0.74);
    const originY = anchor ? anchor.cy + rng.range(-0.06, 0.06) : rng.range(0.28, 0.72);
    const baseAngle = rng.range(-Math.PI * 0.85, Math.PI * 0.25);
    const arcSpan = rng.range(0.2, 0.32);
    const curveBend = arcSpan * rng.range(0.14, 0.27) * (rng.chance(0.5) ? 1 : -1);
    const sWave = rng.chance(0.42) ? arcSpan * rng.range(0.04, 0.1) * (rng.chance(0.5) ? 1 : -1) : 0;

    const rawPts: Point2D[] = [];
    const segs = 8;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const along = (u - 0.5) * arcSpan;
      const perp = Math.sin(u * Math.PI) * curveBend + Math.sin(u * Math.PI * 2) * sWave;
      rawPts.push({
        x: originX + Math.cos(baseAngle) * along - Math.sin(baseAngle) * perp,
        y: originY + Math.sin(baseAngle) * along + Math.cos(baseAngle) * perp,
      });
    }
    const pts = fitCurveWithinMargin(rawPts, 0.12);

    const startT = 0.4 + i * 0.07;
    wetStrokes.push({
      id: i,
      emotion: resolved.emotion,
      arcPosition: arcPos,
      points: pts,
      color,
      bleedColor,
      widthNorm: rng.range(0.022, 0.036),
      opacity: rng.range(0.38, 0.54),
      wetness: clamp(pal.style.bloomWetness * 0.85, 0.45, 0.9),
      startT,
      endT: Math.min(0.84, startT + 0.24),
      seed: rng.int(1, 1_000_000),
    });
  }

  // 6. Painterly angled dry-brush sweeps anchored through wash clusters
  const dryBrushes: DryBrushSpec[] = [];
  const dryMin = style.dryBrushCount[0];
  const dryMax = style.dryBrushCount[1] + (arousal > 0.78 && style.dryBrushCount[1] > 0 ? 1 : 0);
  const dryCount = dryMax > 0 ? rng.int(dryMin, dryMax) : 0;

  for (let i = 0; i < dryCount; i++) {
    const anchor = anchorBlooms.length > 0 ? anchorBlooms[i % anchorBlooms.length] : blooms[0];
    const arcPos = anchor ? anchor.arcPosition : dryCount <= 1 ? 0.5 : i / (dryCount - 1);
    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.8);
    const pal = getPalette(resolved.emotion);
    const angle = pal.style.tiltAngle + rng.range(-0.32, 0.32);
    const length = rng.range(0.24, 0.42);
    const cx = anchor ? anchor.cx + rng.range(-0.07, 0.07) : clamp(0.22 + arcPos * 0.56, 0.18, 0.82);
    const cy = anchor ? anchor.cy + rng.range(-0.07, 0.07) : rng.range(0.32, 0.68);

    const dx = Math.cos(angle) * length * 0.5;
    const dy = Math.sin(angle) * length * 0.5;
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle);
    const bend = length * rng.range(0.1, 0.22) * (rng.chance(0.5) ? 1 : -1);
    const [fitStart, fitControl, fitEnd] = fitCurveWithinMargin(
      [
        { x: cx - dx, y: cy - dy },
        { x: cx + perpX * bend, y: cy + perpY * bend },
        { x: cx + dx, y: cy + dy },
      ],
      0.09
    );
    const startT = 0.46 + i * 0.055;

    dryBrushes.push({
      id: i,
      emotion: resolved.emotion,
      arcPosition: arcPos,
      start: fitStart,
      control: fitControl,
      end: fitEnd,
      color: hexToRgb(rng.chance(0.55) ? rng.pick(pal.pools) : rng.pick(pal.inks)),
      widthNorm: rng.range(0.036, 0.068),
      bristles: rng.int(12, 18),
      opacity: rng.range(0.22, 0.36),
      startT,
      endT: Math.min(0.86, startT + 0.18),
      seed: rng.int(1, 1_000_000),
    });
  }

  // 7. Signature organic ink-bleed stems, weeping/rising tendrils & feathery dandelion spore halos (Sample 1!)
  const tendrils: TendrilSpec[] = [];
  const tMin = style.tendrilCount[0];
  const tMax = style.tendrilCount[1];
  const tendrilCount = Math.max(0, Math.round(rng.int(tMin, tMax) * (0.85 + complexity * 0.25)));

  for (let i = 0; i < tendrilCount; i++) {
    const pairedWithPrev =
      i > 0 &&
      tendrils.length > 0 &&
      (style.tendrilDirection === 'weeping' ||
        style.tendrilDirection === 'rising' ||
        style.tendrilDirection === 'ascending') &&
      rng.chance(0.28);

    const prev = pairedWithPrev ? tendrils[tendrils.length - 1] : null;
    const arcPos = prev
      ? clamp(prev.arcPosition + rng.range(-0.04, 0.05), 0.05, 0.95)
      : clamp(0.08 + ((i + rng.range(0.15, 0.85)) / Math.max(1, tendrilCount)) * 0.84, 0.06, 0.94);

    const resolved = resolveEmotionAtArc(arcPos, arc, emotions, rng, 0.82);
    const pal = getPalette(resolved.emotion);
    const dir = pal.style.tendrilDirection;

    const spine = buildTendrilSpine(dir, arcPos, prev, rng);
    const crownIndex = dir === 'weeping' || dir === 'drifting' ? 0 : spine.length - 1;
    const haloScale = clamp(pal.style.sporeHaloScale * rng.range(0.72, 1.24), 0.15, 1.6);
    const startT = 0.48 + arcPos * 0.22 + rng.range(0, 0.07);

    tendrils.push({
      id: i,
      emotion: resolved.emotion,
      arcPosition: arcPos,
      direction: dir,
      spine,
      crownIndex,
      inkColor: hexToRgb(rng.pick(pal.inks)),
      haloColor: hexToRgb(rng.pick(pal.halos)),
      stemWidthNorm: dir === 'trembling' ? rng.range(0.0018, 0.003) : rng.range(0.0022, 0.004),
      haloRadiusNorm: 0.036 * haloScale,
      haloOpacity: clamp(0.36 + haloScale * 0.22, 0.22, 0.68),
      hasWisps: haloScale > 0.72,
      startT,
      endT: Math.min(0.92, startT + 0.24),
      seed: rng.int(1, 1_000_000),
    });
  }

  // 8. Expressive organic watercolor pigment splatters & wet mist constellations (Sample 2!)
  const splatters: SplatterDot[] = [];
  const splatterFactor = clamp(style.splatterDensity * 0.8 + arousal * 0.25, 0.08, 1);
  const totalDots = Math.round(
    splatterFactor > 0.5 ? 200 + splatterFactor * 420 : 28 + splatterFactor * 140
  );
  const focalAnchors = blooms.filter((b) => b.role === 'focal' || b.role === 'pool' || b.role === 'accent');

  const flickCount = splatterFactor > 0.4 ? rng.int(4, 5) : 1;
  const flicks = Array.from({ length: flickCount }, (_, idx) => {
    const anchor =
      focalAnchors.length > 0
        ? focalAnchors[Math.floor((idx / Math.max(1, flickCount)) * focalAnchors.length)]
        : blooms[0];
    return {
      cx: anchor ? anchor.cx : rng.range(0.22, 0.78),
      cy: anchor ? anchor.cy : rng.range(0.24, 0.76),
      angle: rng.range(-Math.PI, Math.PI),
      spread: rng.range(0.18, 0.42),
      emotion: anchor ? anchor.emotion : primary,
      arcPos: anchor ? anchor.arcPosition : 0.5,
    };
  });

  for (let i = 0; i < totalDots; i++) {
    const useFlick = rng.chance(0.52);
    let x: number;
    let y: number;
    let angle: number;
    let emotion: EmotionId;

    if (useFlick) {
      const f = rng.pick(flicks);
      const dist = Math.abs(rng.gaussian()) * f.spread;
      const lateral = rng.gaussian() * f.spread * 0.36;
      x = f.cx + Math.cos(f.angle) * dist - Math.sin(f.angle) * lateral;
      y = f.cy + Math.sin(f.angle) * dist + Math.cos(f.angle) * lateral;
      angle = f.angle + rng.range(-0.35, 0.35);
      emotion = rng.chance(0.75)
        ? f.emotion
        : resolveEmotionAtArc(clamp(x, 0, 1), arc, emotions, rng, 0.7).emotion;
    } else {
      const anchor = focalAnchors.length > 0 ? rng.pick(focalAnchors) : null;
      const ax = anchor ? anchor.cx : rng.range(0.2, 0.8);
      const ay = anchor ? anchor.cy : rng.range(0.2, 0.8);
      const r = Math.abs(rng.gaussian()) * rng.range(0.07, 0.26);
      const theta = rng.range(0, Math.PI * 2);
      x = ax + Math.cos(theta) * r;
      y = ay + Math.sin(theta) * r;
      angle = theta;
      emotion =
        anchor && rng.chance(0.72)
          ? anchor.emotion
          : resolveEmotionAtArc(clamp(x, 0, 1), arc, emotions, rng, 0.72).emotion;
    }

    if (x < 0.025 || x > 0.975 || y < 0.025 || y > 0.975) {
      continue;
    }
    const arcPos = clamp((x - 0.1) / 0.8, 0, 1, 0.5);

    const pal = getPalette(emotion);
    const colorRoll = rng.next();
    const rawHex =
      colorRoll < 0.44
        ? rng.pick(pal.pools)
        : colorRoll < 0.8
          ? rng.pick(pal.washes)
          : rng.pick(pal.accents);
    const color = colorRoll < 0.32 ? concentratePigment(hexToRgb(rawHex), 0.14) : hexToRgb(rawHex);

    const sizeRoll = rng.next();
    const radiusNorm =
      sizeRoll < 0.74
        ? rng.range(0.001, 0.0025)
        : sizeRoll < 0.93
          ? rng.range(0.0025, 0.005)
          : rng.range(0.005, 0.0085);

    const softBleed = sizeRoll > 0.76 && rng.chance(0.65);

    splatters.push({
      x,
      y,
      radiusNorm,
      elongation: rng.range(1.0, 1.52),
      angle,
      color,
      opacity: softBleed ? rng.range(0.24, 0.42) : rng.range(0.28, 0.68),
      softBleed,
      emotion,
      arcPosition: arcPos,
      startT: clamp(0.62 + arcPos * 0.22 + rng.range(0, 0.1), 0.58, 0.96),
    });
  }

  return {
    seed: combinedSeed,
    primary,
    emotions,
    arc,
    blooms,
    wetStrokes,
    dryBrushes,
    tendrils,
    splatters,
    paperToothStrength: clamp(0.14 + style.granulation * 0.1, 0.12, 0.24),
  };
}

function buildTendrilSpine(
  dir: TendrilDirection,
  arcPos: number,
  pairedPrev: TendrilSpec | null,
  rng: Rng
): Point2D[] {
  const steps = 11;
  const pts: Point2D[] = [];

  if (dir === 'weeping' || dir === 'drifting') {
    const topX = pairedPrev
      ? clamp(pairedPrev.spine[0].x + rng.range(0.018, 0.044) * (rng.chance(0.5) ? 1 : -1), 0.06, 0.94)
      : clamp(0.07 + arcPos * 0.86 + rng.gaussian() * 0.028, 0.06, 0.94);
    const topY = pairedPrev
      ? clamp(pairedPrev.spine[0].y + rng.range(-0.07, 0.1), 0.11, 0.6)
      : rng.range(0.11, 0.56);
    const height = rng.range(0.17, 0.4);
    const drift = dir === 'drifting' ? rng.range(0.03, 0.08) : rng.range(-0.022, 0.022);
    const swayFreq = rng.range(1.4, 2.6);
    const swayAmp = rng.range(0.007, 0.017);
    const swayPhase = rng.range(0, Math.PI * 2);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const sway = Math.sin(u * Math.PI * swayFreq + swayPhase) * swayAmp * (0.3 + u * 0.7);
      const wobble = rng.gaussian() * 0.0024;
      pts.push({
        x: topX + drift * u + sway + wobble,
        y: topY + height * u,
      });
    }
    return fitCurveWithinMargin(pts, 0.06);
  }

  if (dir === 'rising' || dir === 'ascending') {
    const baseX = pairedPrev
      ? clamp(pairedPrev.spine[0].x + rng.range(-0.03, 0.03), 0.08, 0.92)
      : clamp(0.1 + arcPos * 0.8 + rng.gaussian() * 0.04, 0.08, 0.92);
    const baseY = dir === 'ascending' ? rng.range(0.62, 0.86) - arcPos * 0.16 : rng.range(0.55, 0.84);
    const height = rng.range(0.22, 0.44);
    const lean = dir === 'ascending' ? rng.range(0.03, 0.1) : rng.range(-0.04, 0.04);
    const swayAmp = rng.range(0.008, 0.02);
    const swayPhase = rng.range(0, Math.PI * 2);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const sway = Math.sin(u * Math.PI * 1.8 + swayPhase) * swayAmp;
      pts.push({
        x: baseX + lean * u + sway + rng.gaussian() * 0.0025,
        y: baseY - height * u,
      });
    }
    return fitCurveWithinMargin(pts, 0.07);
  }

  if (dir === 'swaying') {
    const baseX = clamp(0.12 + arcPos * 0.76 + rng.gaussian() * 0.04, 0.08, 0.92);
    const baseY = rng.range(0.68, 0.86);
    const height = rng.range(0.2, 0.36);
    const bend = rng.range(0.04, 0.1) * (rng.chance(0.7) ? 1 : -1);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      pts.push({
        x: baseX + bend * u * u + Math.sin(u * Math.PI) * 0.01,
        y: baseY - height * u,
      });
    }
    return fitCurveWithinMargin(pts, 0.07);
  }

  if (dir === 'embracing') {
    const side = arcPos < 0.5 ? -1 : 1;
    const baseX = clamp(0.5 + side * rng.range(0.14, 0.32), 0.1, 0.9);
    const baseY = rng.range(0.66, 0.84);
    const height = rng.range(0.24, 0.42);
    const inward = -side * rng.range(0.08, 0.18);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const arch = Math.sin(u * Math.PI * 0.85) * inward;
      pts.push({
        x: baseX + arch + rng.gaussian() * 0.0025,
        y: baseY - height * u,
      });
    }
    return fitCurveWithinMargin(pts, 0.08);
  }

  if (dir === 'arcing') {
    const cx = clamp(0.3 + arcPos * 0.4, 0.22, 0.78);
    const cy = rng.range(0.45, 0.68);
    const launchAngle = rng.range(-Math.PI * 0.88, -Math.PI * 0.12);
    const len = rng.range(0.2, 0.36);
    const curve = rng.range(-0.1, 0.1);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = cx + Math.cos(launchAngle) * len * u - Math.sin(launchAngle) * curve * u * u;
      const py = cy + Math.sin(launchAngle) * len * u + Math.cos(launchAngle) * curve * u * u;
      pts.push({
        x: px + rng.gaussian() * 0.003,
        y: py + rng.gaussian() * 0.003,
      });
    }
    return fitCurveWithinMargin(pts, 0.08);
  }

  // 'trembling': organic fluid nervous ink filaments
  const startX = clamp(0.16 + arcPos * 0.68 + rng.gaussian() * 0.06, 0.08, 0.92);
  const startY = rng.range(0.32, 0.78);
  const angle = rng.range(-Math.PI * 0.82, -Math.PI * 0.18);
  const len = rng.range(0.16, 0.3);
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);
  const f1 = rng.range(1.6, 2.7);
  const f2 = rng.range(3.1, 4.4);
  const p1 = rng.range(0, Math.PI * 2);
  const p2 = rng.range(0, Math.PI * 2);
  const arch = rng.range(-0.03, 0.03);
  const tremSteps = 16;

  for (let i = 0; i <= tremSteps; i++) {
    const u = i / tremSteps;
    const envelope = Math.sin(u * Math.PI);
    const flutter =
      (Math.sin(u * Math.PI * f1 + p1) * 0.009 + Math.sin(u * Math.PI * f2 + p2) * 0.0038) *
      envelope;
    const bend = envelope * arch;
    pts.push({
      x: startX + Math.cos(angle) * len * u + perpX * (flutter + bend),
      y: startY + Math.sin(angle) * len * u + perpY * (flutter + bend),
    });
  }
  return fitCurveWithinMargin(pts, 0.07);
}

function setContextFilter(ctx: CanvasRenderingContext2D, filter: string): void {
  if ('filter' in ctx) {
    ctx.filter = filter;
  }
}

/**
 * Runs the 6-band Spectral Kubelka-Munk optical simulation coupled to the cold-press PaperField.
 * Composites every bloom sequentially with physical paper-valley granulation, capillary edge
 * darkening, and tarashikomi wet-on-wet diffusion, producing:
 * - Individual cropped spectral sprites for silky 60fps progressive reveal
 * - Exact full-canvas final Kubelka-Munk optical buffer (`finalSpectralCanvas`)
 */
export function prepareRenderResources(
  plan: CompositionPlan,
  logicalWidth: number,
  logicalHeight: number,
  dpr: number
): RenderResources {
  if (typeof document === 'undefined') {
    return {
      plan,
      bloomSprites: [],
      finalSpectralCanvas: null,
      logicalWidth,
      logicalHeight,
      dpr,
    };
  }

  // Working physical spectral buffer (~480px long side -> ~170k pixels, ~15ms total build!)
  const aspect = logicalWidth / Math.max(1, logicalHeight);
  const maxSimSide = Math.min(520, Math.max(240, Math.round(Math.max(logicalWidth, logicalHeight))));
  const simW = aspect >= 1 ? maxSimSide : Math.max(120, Math.round(maxSimSide * aspect));
  const simH = aspect >= 1 ? Math.max(120, Math.round(maxSimSide / aspect)) : maxSimSide;
  const simMinDim = Math.min(simW, simH);
  const pixelCount = simW * simH;

  const paperField: PaperField = getPaperField(plan.seed);
  // Consistent physical grain scale across resolutions (maps ~1.7 tiles across minDim)
  const grainScale = (paperField.size * 1.75) / Math.max(1, simMinDim);

  // Initialize 6-band spectral buffer matched to archival cotton rag paper luminosity (zero pale halo!)
  const spectral = new Float32Array(pixelCount * SPECTRAL_BANDS);
  const basePaper = new Float32Array(pixelCount * SPECTRAL_BANDS);
  const wetnessMap = new Float32Array(pixelCount);

  for (let y = 0; y < simH; y++) {
    const ty = y * grainScale;
    const row = y * simW;
    for (let x = 0; x < simW; x++) {
      const tx = x * grainScale;
      const h = samplePaperHeight(paperField, tx, ty);
      const paperMod = 0.945 + h * 0.038;
      const base = (row + x) * SPECTRAL_BANDS;
      for (let b = 0; b < SPECTRAL_BANDS; b++) {
        const val = Math.min(0.98, PAPER_SPECTRUM[b] * paperMod);
        spectral[base + b] = val;
        basePaper[base + b] = val;
      }
    }
  }

  const bloomSprites: SpectralBloomSprite[] = [];

  for (const bloom of plan.blooms) {
    const pigment = getPigment(bloom.pigmentId);
    const contourLut = buildPolarContourLut(bloom.vertices, 256);
    const rng = createRng(bloom.seed);

    const cxPx = bloom.cx * simW;
    const cyPx = bloom.cy * simH;
    const rxPx = Math.max(10, bloom.radiusX * simMinDim);
    const ryPx = Math.max(10, bloom.radiusY * simMinDim);
    const cosR = Math.cos(-bloom.rotation);
    const sinR = Math.sin(-bloom.rotation);

    // Off-center gravity/water-pooling core offset & irregular angular backrun phases
    const coreOffX = rng.range(-0.28, 0.28);
    const coreOffY = rng.range(-0.28, 0.28);
    const rimPhase1 = rng.range(0, Math.PI * 2);
    const rimPhase2 = rng.range(0, Math.PI * 2);
    const rimPhase3 = rng.range(0, Math.PI * 2);

    // Tight pixel bounding box with generous wet-feather margin
    const maxBound = Math.max(rxPx, ryPx) * (bloom.role === 'atmosphere' ? 1.85 : 1.55);
    const x0 = Math.max(0, Math.floor(cxPx - maxBound));
    const y0 = Math.max(0, Math.floor(cyPx - maxBound));
    const x1 = Math.min(simW - 1, Math.ceil(cxPx + maxBound));
    const y1 = Math.min(simH - 1, Math.ceil(cyPx + maxBound));
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (bw <= 1 || bh <= 1) continue;

    // Allocate sprite buffer capturing this bloom's exact post-KM optical result
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = bw;
    spriteCanvas.height = bh;
    const sCtx = spriteCanvas.getContext('2d');
    const spriteImg = sCtx ? sCtx.createImageData(bw, bh) : null;
    const sData = spriteImg?.data ?? null;

    // Calibrate optical glaze film thickness to pigment strength and role
    const baseStrength =
      bloom.role === 'atmosphere'
        ? bloom.opacity * 1.15
        : bloom.role === 'pool'
          ? bloom.opacity * 1.55
          : bloom.opacity * 1.25;

    for (let py = y0; py <= y1; py++) {
      const dy = py - cyPx;
      const ty = py * grainScale;
      const rowOff = py * simW;
      const sy = py - y0;

      for (let px = x0; px <= x1; px++) {
        const dx = px - cxPx;
        // Rotate into bloom's organic axis frame
        const lx = dx * cosR - dy * sinR;
        const ly = dx * sinR + dy * cosR;
        const ux = lx / rxPx;
        const uy = ly / ryPx;
        const radialRaw = Math.hypot(ux, uy);
        if (radialRaw > 1.75) continue;

        let ang = Math.atan2(uy, ux);
        if (ang < 0) ang += Math.PI * 2;
        const binFloat = (ang / (Math.PI * 2)) * 256;
        const b0 = Math.floor(binFloat) & 255;
        const b1 = (b0 + 1) & 255;
        const bFrac = binFloat - Math.floor(binFloat);
        const contourR = contourLut[b0] + (contourLut[b1] - contourLut[b0]) * bFrac;

        const rNorm = radialRaw / Math.max(0.35, contourR);
        if (rNorm > 1.48) continue;

        const idx = rowOff + px;
        const h = samplePaperHeight(paperField, px * grainScale, ty);
        const priorWet = wetnessMap[idx];

        // Irregular organic backrun intensity around the drying perimeter
        const angularVar = clamp(
          0.76 +
            Math.sin(ang * 2 + rimPhase1) * 0.32 +
            Math.cos(ang * 4 + rimPhase2) * 0.2 +
            Math.sin(ang * 7 + rimPhase3) * 0.14,
          0.18,
          1.38
        );

        const coreDist = Math.hypot(ux - coreOffX, uy - coreOffY);
        const coreFactor = Math.exp(-coreDist * coreDist * 1.35);

        const { wetMask, thickness } = evaluatePhysicalPigmentThickness({
          role: bloom.role,
          rNorm,
          paperHeight: h,
          priorWetness: priorWet,
          baseStrength,
          wetness: bloom.wetness,
          capillary: bloom.capillary,
          pigment,
          granulationBias: bloom.granulation,
          angularVar,
          coreFactor,
        });

        if (wetMask <= 0.002 || thickness <= 0.001) continue;

        const specOffset = idx * SPECTRAL_BANDS;

        // Subtle tarashikomi wet-into-wet lift: fresh water slightly softens existing low-staining rim
        if (priorWet > 0.22 && pigment.staining < 0.55 && rNorm > 0.72 && rNorm < 1.02) {
          const lift = (1 - pigment.staining) * priorWet * 0.06 * wetMask;
          for (let b = 0; b < SPECTRAL_BANDS; b++) {
            spectral[specOffset + b] += (PAPER_SPECTRUM[b] - spectral[specOffset + b]) * lift;
          }
        }

        // Exact 6-band Kubelka-Munk optical glazing into the shared spectral buffer!
        glazePigmentIntoBuffer(spectral, specOffset, pigment, thickness);

        // Update wet sheet map so subsequent blooms bleed softly when meeting this damp puddle
        const addedWet = wetMask * (0.45 + bloom.wetness * 0.55);
        if (addedWet > wetnessMap[idx]) {
          wetnessMap[idx] = addedWet;
        }

        if (sData) {
          const rgb = spectralToRgb(spectral, specOffset);
          let maxDelta = 0;
          for (let b = 0; b < SPECTRAL_BANDS; b++) {
            const d = Math.abs(basePaper[specOffset + b] - spectral[specOffset + b]);
            if (d > maxDelta) maxDelta = d;
          }
          const sIdx = (sy * bw + (px - x0)) * 4;
          sData[sIdx] = rgb.r;
          sData[sIdx + 1] = rgb.g;
          sData[sIdx + 2] = rgb.b;
          // Ramp alpha directly from optical pigment absorption so dry paper margins have zero pale fringe
          const visAlpha = smoothstep(0.004, 0.09, maxDelta) * smoothstep(0.002, 0.16, wetMask);
          sData[sIdx + 3] = Math.round(visAlpha * 255);
        }
      }
    }

    if (sCtx && spriteImg) {
      sCtx.putImageData(spriteImg, 0, 0);
      bloomSprites.push({
        spec: bloom,
        canvas: spriteCanvas,
        normLeft: x0 / simW,
        normTop: y0 / simH,
        normWidth: bw / simW,
        normHeight: bh / simH,
      });
    }
  }

  // Convert completed 6-band spectral buffer into final exact Kubelka-Munk canvas
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = simW;
  finalCanvas.height = simH;
  const fCtx = finalCanvas.getContext('2d');
  if (fCtx) {
    const img = fCtx.createImageData(simW, simH);
    const out = img.data;
    for (let i = 0; i < pixelCount; i++) {
      const specOff = i * SPECTRAL_BANDS;
      const wet = wetnessMap[i];
      if (wet <= 0.002) continue;
      let maxDelta = 0;
      for (let b = 0; b < SPECTRAL_BANDS; b++) {
        const d = Math.abs(basePaper[specOff + b] - spectral[specOff + b]);
        if (d > maxDelta) maxDelta = d;
      }
      if (maxDelta <= 0.003) continue;
      const rgb = spectralToRgb(spectral, specOff);
      const o = i * 4;
      out[o] = rgb.r;
      out[o + 1] = rgb.g;
      out[o + 2] = rgb.b;
      // Seamless fade strictly by optical pigment attenuation (zero white rim on cotton paper!)
      out[o + 3] = Math.round(smoothstep(0.003, 0.065, maxDelta) * 255);
    }
    fCtx.putImageData(img, 0, 0);
  }

  return {
    plan,
    bloomSprites,
    finalSpectralCanvas: finalCanvas,
    logicalWidth,
    logicalHeight,
    dpr,
  };
}

/**
 * Evaluates a smooth Catmull-Rom curve along a polyline to sample buttery-smooth sable ribbons.
 */
function sampleSmoothCurve(pts: readonly Point2D[], samples: number): Point2D[] {
  if (pts.length < 2) return [...pts];
  const out: Point2D[] = [];
  const last = pts.length - 1;
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * last;
    const idx = Math.min(last - 1, Math.floor(t));
    const u = t - idx;
    const p0 = pts[Math.max(0, idx - 1)];
    const p1 = pts[idx];
    const p2 = pts[Math.min(last, idx + 1)];
    const p3 = pts[Math.min(last, idx + 2)];
    const u2 = u * u;
    const u3 = u2 * u;
    out.push({
      x:
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * u +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
      y:
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * u +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
    });
  }
  return out;
}

/**
 * Traces a continuous tapered sable brush ribbon polygon (zero overlapping joint artifacts!).
 */
function traceTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  curve: readonly Point2D[],
  baseWidth: number,
  totalFraction: number,
  wobbleSeed: number
): void {
  const n = curve.length;
  if (n < 2) return;
  const leftEdge: Point2D[] = [];
  const rightEdge: Point2D[] = [];

  for (let i = 0; i < n; i++) {
    const prev = curve[Math.max(0, i - 1)];
    const next = curve[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    const u = (i / (n - 1)) * totalFraction;
    const belly = Math.sin(clamp(u, 0.02, 0.98) * Math.PI);
    const organic = 0.88 + Math.sin(u * Math.PI * 5.3 + wobbleSeed) * 0.14;
    const halfW = Math.max(0.8, baseWidth * 0.5 * (0.28 + Math.pow(belly, 0.65) * 0.82) * organic);

    leftEdge.push({ x: curve[i].x + nx * halfW, y: curve[i].y + ny * halfW });
    rightEdge.push({ x: curve[i].x - nx * halfW, y: curve[i].y - ny * halfW });
  }

  ctx.beginPath();
  ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
  for (let i = 1; i < leftEdge.length; i++) {
    ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
  }
  for (let i = rightEdge.length - 1; i >= 0; i--) {
    ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
  }
  ctx.closePath();
}

/**
 * Renders expressive wet-on-wet curving sable brushstrokes (Sample 2's smooth sage-teal ribbons!).
 */
function drawWetStroke(
  ctx: CanvasRenderingContext2D,
  stroke: WetStrokeSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number
): void {
  const localT = segmentProgress(progress, stroke.startT, stroke.endT);
  if (localT <= 0.001) return;

  const eased = easeOutCubic(localT);
  const fullCurve = sampleSmoothCurve(
    stroke.points.map((p) => ({ x: p.x * w, y: p.y * h })),
    36
  );
  const activeCount = Math.max(2, Math.round(fullCurve.length * eased));
  const active = fullCurve.slice(0, activeCount);
  if (active.length < 2) return;

  const baseWidth = Math.max(4, stroke.widthNorm * minDim);
  const bleedBlur = Math.max(3, baseWidth * (0.28 + stroke.wetness * 0.24));

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  ctx.save();
  setContextFilter(ctx, `blur(${bleedBlur.toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 1.85, eased, stroke.seed);
  ctx.fillStyle = rgbToCss(stroke.bleedColor, stroke.opacity * 0.36 * Math.min(1, eased * 1.3));
  ctx.fill();
  ctx.restore();

  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.4, bleedBlur * 0.38).toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 0.95, eased, stroke.seed + 1.7);
  ctx.fillStyle = rgbToCss(stroke.color, stroke.opacity * 0.66);
  ctx.fill();
  ctx.restore();

  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1, bleedBlur * 0.25).toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 0.44, eased, stroke.seed + 3.1);
  ctx.fillStyle = rgbToCss(concentratePigment(stroke.color, 0.22), stroke.opacity * 0.42);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Renders painterly watercolor dry-brush sweeps: a soft damp press-down heel that breaks
 * organically into feathered, irregular, paper-tooth-kissed pigment smears.
 */
function drawDryBrush(
  ctx: CanvasRenderingContext2D,
  brush: DryBrushSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number
): void {
  const localT = segmentProgress(progress, brush.startT, brush.endT);
  if (localT <= 0.001) return;

  const eased = easeOutCubic(localT);
  const rng = createRng(brush.seed);

  const sx = brush.start.x * w;
  const sy = brush.start.y * h;
  const cx = brush.control.x * w;
  const cy = brush.control.y * h;
  const ex = brush.end.x * w;
  const ey = brush.end.y * h;
  const baseWidth = Math.max(8, brush.widthNorm * minDim);

  const evalPoint = (u: number): Point2D => {
    const inv = 1 - u;
    return {
      x: inv * inv * sx + 2 * inv * u * cx + u * u * ex,
      y: inv * inv * sy + 2 * inv * u * cy + u * u * ey,
    };
  };

  const evalNormal = (u: number): Point2D => {
    const tx = 2 * (1 - u) * (cx - sx) + 2 * u * (ex - cx);
    const ty = 2 * (1 - u) * (cy - sy) + 2 * u * (ey - cy);
    const len = Math.hypot(tx, ty) || 1;
    return { x: -ty / len, y: tx / len };
  };

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const heelSamples = 24;
  const heelCurve: Point2D[] = [];
  const heelMaxU = Math.min(eased, 0.78);
  if (heelMaxU > 0.04) {
    for (let i = 0; i <= heelSamples; i++) {
      heelCurve.push(evalPoint((i / heelSamples) * heelMaxU));
    }
    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(2.5, baseWidth * 0.16).toFixed(1)}px)`);
    traceTaperedRibbon(ctx, heelCurve, baseWidth * 0.95, heelMaxU, brush.seed + 0.5);
    const washGrad = ctx.createLinearGradient(sx, sy, ex, ey);
    washGrad.addColorStop(0, rgbToCss(dilutePigment(brush.color, 0.12), brush.opacity * 0.44));
    washGrad.addColorStop(0.45, rgbToCss(brush.color, brush.opacity * 0.24));
    washGrad.addColorStop(1, rgbToCss(brush.color, 0));
    ctx.fillStyle = washGrad;
    ctx.fill();
    ctx.restore();
  }

  const halfWidth = baseWidth * 0.5;
  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(0.9, minDim * 0.0028).toFixed(1)}px)`);
  for (let b = 0; b < brush.bristles; b++) {
    const cluster = clamp(rng.gaussian() * 0.46, -1.05, 1.05);
    const bristleStart = rng.range(0, 0.16);
    const bristleEnd = Math.min(eased, rng.range(0.55, 1.0));
    if (bristleEnd <= bristleStart + 0.04) continue;

    const fanDrift = rng.range(-0.18, 0.18);
    const phaseA = rng.range(0, Math.PI * 2);
    const phaseB = rng.range(0, Math.PI * 2);
    const freqA = rng.range(6, 13);
    const freqB = rng.range(14, 24);
    const bristleColor =
      b % 3 === 0 ? concentratePigment(brush.color, 0.2) : dilutePigment(brush.color, 0.08);
    const bristleWidth = Math.max(1.2, (baseWidth / brush.bristles) * rng.range(0.9, 2.3));

    const steps = 28;
    let activeRun: Point2D[] = [];
    const flushRun = (run: Point2D[], midU: number): void => {
      if (run.length < 2) return;
      const tailFade = 1 - Math.pow(midU, 1.35) * 0.65;
      const edgeFade = 1 - Math.min(1, Math.abs(cluster)) * 0.42;
      traceSmoothPolyline(ctx, run);
      ctx.strokeStyle = rgbToCss(
        bristleColor,
        brush.opacity * rng.range(0.45, 0.92) * tailFade * edgeFade
      );
      ctx.lineWidth = Math.max(0.8, bristleWidth * (1.15 - midU * 0.55));
      ctx.stroke();
    };

    for (let s = 0; s <= steps; s++) {
      const u = bristleStart + (s / steps) * (bristleEnd - bristleStart);
      const pt = evalPoint(u);
      const norm = evalNormal(u);
      const taper = 1.08 - u * 0.46;
      const offset = (cluster + fanDrift * u) * halfWidth * taper;
      const px = pt.x + norm.x * offset;
      const py = pt.y + norm.y * offset;

      const toothWave = Math.sin(u * freqA + phaseA) * 0.6 + Math.cos(u * freqB + phaseB) * 0.4;
      const dryThreshold = -0.35 + u * 0.85 + Math.abs(cluster) * 0.25;
      if (toothWave < dryThreshold - 0.35) {
        flushRun(activeRun, u);
        activeRun = [];
        continue;
      }
      activeRun.push({ x: px, y: py });
    }
    flushRun(activeRun, bristleEnd);
  }
  ctx.restore();

  const granuleCount = Math.round(20 * eased);
  for (let g = 0; g < granuleCount; g++) {
    const u = rng.range(0.25, eased);
    const pt = evalPoint(u);
    const norm = evalNormal(u);
    const offset = clamp(rng.gaussian() * 0.52, -1.1, 1.1) * halfWidth * (1.05 - u * 0.35);
    const gr = Math.max(0.7, minDim * rng.range(0.0014, 0.0036));
    ctx.fillStyle = rgbToCss(brush.color, brush.opacity * rng.range(0.25, 0.65) * (1 - u * 0.4));
    ctx.beginPath();
    ctx.ellipse(
      pt.x + norm.x * offset,
      pt.y + norm.y * offset,
      gr * rng.range(1.1, 2.2),
      gr * 0.75,
      Math.atan2(ey - sy, ex - sx) + rng.range(-0.2, 0.2),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders signature organic ink-bleed stems, weeping/rising tendrils & feathery watercolor spore halos (Sample 1!).
 */
function drawTendril(
  ctx: CanvasRenderingContext2D,
  tendril: TendrilSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number
): void {
  const localT = segmentProgress(progress, tendril.startT, tendril.endT);
  if (localT <= 0.001) return;

  const spine = tendril.spine;
  const crownAtStart = tendril.crownIndex === 0;
  const stemProgress = easeInOutQuad(clamp(localT / 0.85, 0, 1));
  const haloProgress = crownAtStart
    ? easeOutCubic(clamp(localT / 0.55, 0, 1))
    : easeOutCubic(clamp((localT - 0.45) / 0.55, 0, 1));

  const maxFloat = (spine.length - 1) * stemProgress;
  const whole = Math.floor(maxFloat);
  const active: Point2D[] = [];
  for (let i = 0; i <= whole && i < spine.length; i++) {
    active.push({ x: spine[i].x * w, y: spine[i].y * h });
  }
  const frac = maxFloat - whole;
  if (frac > 0.001 && whole + 1 < spine.length) {
    const a = spine[whole];
    const b = spine[whole + 1];
    active.push({
      x: (a.x + (b.x - a.x) * frac) * w,
      y: (a.y + (b.y - a.y) * frac) * h,
    });
  }

  const baseW = Math.max(0.8, tendril.stemWidthNorm * minDim);
  const rng = createRng(tendril.seed);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Feathery wet-bleed dandelion/spore halo at crown tip
  if (haloProgress > 0.01 && tendril.haloRadiusNorm > 0.004) {
    const crownPt = spine[tendril.crownIndex];
    const cx = crownPt.x * w;
    const cy = crownPt.y * h;
    const r = Math.max(4, tendril.haloRadiusNorm * minDim) * (0.35 + haloProgress * 0.65);

    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(2.5, r * 0.36).toFixed(1)}px)`);
    for (let k = 0; k < 3; k++) {
      const ox = rng.gaussian() * r * 0.14;
      const oy = rng.gaussian() * r * 0.14;
      const kr = r * rng.range(0.78, 1.15);
      const grad = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, kr);
      grad.addColorStop(0, rgbToCss(tendril.haloColor, tendril.haloOpacity * 0.65 * haloProgress));
      grad.addColorStop(0.55, rgbToCss(tendril.haloColor, tendril.haloOpacity * 0.28 * haloProgress));
      grad.addColorStop(1, rgbToCss(tendril.haloColor, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(
        cx + ox,
        cy + oy,
        kr,
        kr * rng.range(0.84, 1.12),
        rng.range(0, Math.PI),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();

    if (tendril.hasWisps) {
      const wispCount = rng.int(5, 9);
      ctx.save();
      setContextFilter(ctx, `blur(${Math.max(0.8, r * 0.08).toFixed(1)}px)`);
      for (let k = 0; k < wispCount; k++) {
        const ang = (k / wispCount) * Math.PI * 2 + rng.range(-0.35, 0.35);
        const wLen = r * rng.range(0.45, 0.88);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(
          cx + Math.cos(ang + 0.18) * wLen * 0.55,
          cy + Math.sin(ang + 0.18) * wLen * 0.55,
          cx + Math.cos(ang) * wLen,
          cy + Math.sin(ang) * wLen
        );
        ctx.strokeStyle = rgbToCss(tendril.inkColor, 0.16 * haloProgress);
        ctx.lineWidth = Math.max(0.45, baseW * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(0.9, baseW * 0.7).toFixed(1)}px)`);
    const nodeR = Math.max(1.3, baseW * 1.35);
    ctx.fillStyle = rgbToCss(tendril.inkColor, 0.56 * haloProgress);
    ctx.beginPath();
    ctx.ellipse(
      cx + rng.range(-0.6, 0.6),
      cy + rng.range(-0.6, 0.6),
      nodeR * rng.range(0.85, 1.25),
      nodeR * rng.range(0.8, 1.15),
      rng.range(0, Math.PI),
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  // 2. Wobbly organic ink-bleed stem
  if (active.length >= 2) {
    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(1.2, baseW * 1.15).toFixed(1)}px)`);
    traceSmoothPolyline(ctx, active);
    ctx.strokeStyle = rgbToCss(tendril.haloColor, 0.24);
    ctx.lineWidth = baseW * 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(0.4, baseW * 0.28).toFixed(1)}px)`);
    const segCount = active.length - 1;
    for (let i = 0; i < segCount; i++) {
      const u = i / Math.max(1, spine.length - 1);
      const distFromCrown = crownAtStart ? u : 1 - u;
      const taper = 1 - distFromCrown * 0.62;
      const breathe = 0.8 + Math.sin(u * Math.PI * 3.2 + tendril.id) * 0.22;
      const segWidth = Math.max(0.55, baseW * taper * breathe);
      const segAlpha = clamp(0.64 * (1 - distFromCrown * 0.55), 0.16, 0.72);

      ctx.beginPath();
      ctx.moveTo(active[i].x, active[i].y);
      ctx.lineTo(active[i + 1].x, active[i + 1].y);
      ctx.strokeStyle = rgbToCss(tendril.inkColor, segAlpha);
      ctx.lineWidth = segWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders delicate multi-scale watercolor pigment splatters & wet droplets (Sample 2!).
 */
function drawSplatters(
  ctx: CanvasRenderingContext2D,
  splatters: readonly SplatterDot[],
  progress: number,
  w: number,
  h: number,
  minDim: number
): void {
  if (splatters.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  for (let i = 0; i < splatters.length; i++) {
    const d = splatters[i];
    if (d.softBleed) continue;
    const localT = segmentProgress(progress, d.startT, Math.min(1, d.startT + 0.14));
    if (localT <= 0.01) continue;

    const r = Math.max(0.55, d.radiusNorm * minDim) * (0.45 + easeOutCubic(localT) * 0.55);
    ctx.fillStyle = rgbToCss(d.color, d.opacity * localT);
    ctx.beginPath();
    ctx.ellipse(d.x * w, d.y * h, r * d.elongation, r, d.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.2, minDim * 0.004).toFixed(1)}px)`);
  for (let i = 0; i < splatters.length; i++) {
    const d = splatters[i];
    if (!d.softBleed) continue;
    const localT = segmentProgress(progress, d.startT, Math.min(1, d.startT + 0.18));
    if (localT <= 0.01) continue;

    const r = Math.max(1.4, d.radiusNorm * minDim) * (0.4 + easeOutCubic(localT) * 0.6);
    ctx.fillStyle = rgbToCss(d.color, d.opacity * localT);
    ctx.beginPath();
    ctx.ellipse(d.x * w, d.y * h, r * d.elongation, r, d.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();
}

function traceSmoothPolyline(ctx: CanvasRenderingContext2D, pts: readonly Point2D[]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Renders the full composition plan at progress t in [0, 1] onto the target context.
 * Uses exact 6-band Kubelka-Munk spectral glazing + cold-press paper heightfield granulation
 * combined with high-DPI organic ink-bleed tendrils, sable wet ribbons, dry-brush, and splatters.
 */
export function renderCompositionFrame(
  ctx: CanvasRenderingContext2D,
  resources: RenderResources,
  progress: number
): void {
  const t = clamp(progress, 0, 1);
  const { plan, bloomSprites, finalSpectralCanvas, logicalWidth: w, logicalHeight: h, dpr } = resources;
  const minDim = Math.min(w, h);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Archival 300gsm cold-press cotton watercolor paper base (PaperField shaded)
  drawWatercolorPaper(ctx, w, h, dpr, plan.seed);

  // 2. 6-Band Spectral Kubelka-Munk washes with physical paper-valley granulation & capillary rims
  ctx.save();
  if ('imageSmoothingEnabled' in ctx) {
    ctx.imageSmoothingEnabled = true;
  }
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }

  if (t >= 0.999 && finalSpectralCanvas) {
    // Exact full-canvas Kubelka-Munk optical result (zero compositing approximation)
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(finalSpectralCanvas, 0, 0, w, h);
  } else {
    // Progressive wet-on-wet sprite reveal expanding organically across the arc
    ctx.globalCompositeOperation = 'source-over';
    for (const sprite of bloomSprites) {
      const { spec, canvas, normLeft, normTop, normWidth, normHeight } = sprite;
      const localT = segmentProgress(t, spec.startT, spec.endT);
      if (localT <= 0.001) continue;

      const eased = easeOutCubic(localT);
      const scale = 0.52 + eased * 0.48;
      const alpha = clamp(Math.pow(localT, 0.72), 0, 1);

      const fullW = normWidth * w;
      const fullH = normHeight * h;
      const cx = (normLeft + normWidth * 0.5) * w;
      const cy = (normTop + normHeight * 0.5) * h;
      const drawW = fullW * scale;
      const drawH = fullH * scale;

      ctx.globalAlpha = alpha;
      ctx.drawImage(canvas, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
    }
  }
  ctx.restore();

  // 3. Expressive curving wet-bleed sable brushstrokes
  for (const wetStroke of plan.wetStrokes) {
    drawWetStroke(ctx, wetStroke, t, w, h, minDim);
  }

  // 4. Painterly dry-brush sweeps
  for (const dryBrush of plan.dryBrushes) {
    drawDryBrush(ctx, dryBrush, t, w, h, minDim);
  }

  // 5. Delicate organic ink-bleed stems, weeping/rising tendrils & feathery spore halos
  for (const tendril of plan.tendrils) {
    drawTendril(ctx, tendril, t, w, h, minDim);
  }

  // 6. Varied-scale organic watercolor pigment splatters & pinpoint mist
  drawSplatters(ctx, plan.splatters, t, w, h, minDim);

  // 7. Whisper-subtle high-DPI cold-press tooth integration across final painted layers
  if (t > 0.15) {
    applyPaperToothOverlay(ctx, w, h, plan.seed, plan.paperToothStrength * 0.58 * Math.min(1, t));
  }

  ctx.restore();
}

/**
 * Renders a small, organic hand-brushed watercolor pigment dab on a transparent background
 * using our exact 6-band Spectral Kubelka-Munk optical engine + cold-press PaperField granulation
 * and capillary perimeter darkening (inspired by Sample 2's "WHAT I HEARD" painted swatches!).
 */
export function renderHandPaintedSwatch(
  ctx: CanvasRenderingContext2D,
  emotion: EmotionId,
  logicalWidth: number,
  logicalHeight: number,
  dpr: number,
  seed = 0,
  variantIndex = 0
): void {
  const palette = getPalette(emotion in EMOTION_PALETTES ? emotion : 'calm');
  const swatchSeed =
    (Math.imul(variantIndex + 1, 73856093) ^
      Math.imul(Math.floor(seed) + 17, 19349663) ^
      emotion.charCodeAt(0) * 83492791) >>>
    0;
  const rng = createRng(swatchSeed);
  const pigment = getPigment(palette.pigments.swatch);
  const paperField = getPaperField(swatchSeed);

  const pw = Math.max(16, Math.round(logicalWidth * dpr));
  const ph = Math.max(16, Math.round(logicalHeight * dpr));

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);

  // Guard headless mock environments where createImageData / putImageData may be stubbed
  if (typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    ctx.restore();
    return;
  }

  const img = ctx.createImageData(pw, ph);
  const data = img.data;
  const minDim = Math.min(pw, ph);
  const cx = pw * 0.5;
  const cy = ph * 0.5;
  const rx = minDim * rng.range(0.32, 0.37);
  const ry = minDim * rng.range(0.25, 0.31);
  const tilt = rng.range(-0.56, 0.56);
  const cosT = Math.cos(-tilt);
  const sinT = Math.sin(-tilt);

  // Compact irregular hand-brushed dab contour (faceted brush-belly impression, never a circle!)
  const contourLut = buildPolarContourLut(generateOrganicPolygon(rng, 7, 2, 0.22), 256);
  const glazeContourLut = buildPolarContourLut(generateOrganicPolygon(rng, 7, 2, 0.2), 256);
  const glazeOffX = rng.range(-0.14, 0.14);
  const glazeOffY = rng.range(-0.1, 0.14);
  const rimPhase = rng.range(0, Math.PI * 2);
  const grainScale = (paperField.size * 0.82) / Math.max(1, minDim);
  const spec = new Float32Array(SPECTRAL_BANDS);

  // Blend pigment preview softly with target swatch hex for crisp distinct UI identity
  const targetSwatchRgb = hexToRgb(palette.swatch);

  for (let y = 0; y < ph; y++) {
    const dy = y - cy;
    const ty = y * grainScale;
    for (let x = 0; x < pw; x++) {
      const dx = x - cx;
      const lx = dx * cosT - dy * sinT;
      const ly = dx * sinT + dy * cosT;
      const ux = lx / rx;
      const uy = ly / ry;
      const rad = Math.hypot(ux, uy);
      if (rad > 1.55) continue;

      let ang = Math.atan2(uy, ux);
      if (ang < 0) ang += Math.PI * 2;
      const bin = Math.floor((ang / (Math.PI * 2)) * 256) & 255;
      const cR = contourLut[bin];
      const h = samplePaperHeight(paperField, x * grainScale, ty);

      // Subtle paper-tooth modulation along the brush perimeter
      const advectedR = rad / Math.max(0.4, cR) - (0.5 - h) * 0.09;
      const mask1 = 1 - smoothstep(0.84, 1.07, advectedR);

      // Second offset overlapping sable glaze pass (creates authentic layered brush-belly depth)
      const gRad = Math.hypot((ux - glazeOffX) / 0.85, (uy - glazeOffY) / 0.8);
      const advectedG = gRad / Math.max(0.4, glazeContourLut[bin]) - (0.5 - h) * 0.08;
      const mask2 = 1 - smoothstep(0.82, 1.08, advectedG);

      // Warm damp edge halo peeking gently off the bottom-right side of the dab
      const haloRad = Math.hypot((ux - 0.1) / 1.08, (uy - 0.11) / 1.08);
      const haloMask = (1 - smoothstep(0.76, 1.15, haloRad / Math.max(0.4, cR))) * 0.34;

      const combinedMask = Math.max(mask1, mask2 * 0.85, haloMask);
      if (combinedMask <= 0.01) continue;

      // Reset spectral pixel to warm cotton paper reflectance
      for (let b = 0; b < SPECTRAL_BANDS; b++) {
        spec[b] = PAPER_SPECTRUM[b];
      }

      // Capillary rim darkening along one side of the drying brushstroke
      const rimBand = Math.exp(-Math.pow((advectedR - 0.87) / 0.08, 2));
      const rimArc = 0.55 + 0.45 * Math.sin(ang + rimPhase);
      const granMod = clamp(
        1 + pigment.granulation * 0.65 * (0.52 - h) * 1.4,
        0.65,
        1.45
      );

      // Subtle directional brush pressure gradient (brighter top-left, richer pooled bottom-right)
      const pressure = clamp(0.88 + (ux + uy) * 0.22, 0.65, 1.28);

      const thickness1 =
        (mask1 * 0.92 * pressure + haloMask * 0.32 + rimBand * rimArc * 0.48 * mask1) * granMod;
      if (thickness1 > 0.01) {
        glazePigmentIntoBuffer(spec, 0, pigment, thickness1);
      }
      if (mask2 > 0.02) {
        glazePigmentIntoBuffer(spec, 0, pigment, mask2 * 0.42 * granMod);
      }

      const kmRgb = spectralToRgb(spec, 0);
      // Harmonize lightly with emotion's calibrated swatch identity while preserving full KM shading & granulation
      const kmLuma = (kmRgb.r * 0.299 + kmRgb.g * 0.587 + kmRgb.b * 0.114) / 255;
      const baseLuma =
        (pigment.previewRgb.r * 0.299 + pigment.previewRgb.g * 0.587 + pigment.previewRgb.b * 0.114) /
        255;
      const shadeRatio = clamp(kmLuma / Math.max(0.15, baseLuma), 0.68, 1.22);
      const harmonized = mixRgb(kmRgb, {
        r: clamp(targetSwatchRgb.r * shadeRatio, 0, 255),
        g: clamp(targetSwatchRgb.g * shadeRatio, 0, 255),
        b: clamp(targetSwatchRgb.b * shadeRatio, 0, 255),
      }, 0.35);

      const idx = (y * pw + x) * 4;
      data[idx] = Math.round(harmonized.r);
      data[idx + 1] = Math.round(harmonized.g);
      data[idx + 2] = Math.round(harmonized.b);
      data[idx + 3] = Math.round(clamp(combinedMask, 0, 1) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  ctx.restore();
}
