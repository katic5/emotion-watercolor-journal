import type {
  ArcPoint,
  CompositionId,
  EmotionAnalysis,
  EmotionId,
  EmotionalRelationship,
  ExperienceDimensions,
  ExperienceMoment,
  ExperientialState,
  LifeMotifId,
} from '../emotion/types';
import {
  concentratePigment,
  EMOTION_PALETTES,
  getPalette,
  hexToRgb,
  mixRgb,
  type EmotionPalette,
  type RGB,
  type TendrilDirection,
} from './palettes';
import { getPigment, type PigmentId } from './pigments';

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

export interface PaintedRegion {
  readonly id: string;
  readonly momentId: string;
  readonly role: 'dominant' | 'supporting' | 'accent';
  readonly emotion: EmotionId;
  readonly state: ExperientialState;
  readonly motif?: LifeMotifId;
  readonly pigmentId: PigmentId;
  readonly pigmentName: string;
  readonly headline: string;
  readonly explanation: string;
  readonly visualRationale: string;
  readonly quote: string;
  readonly bounds: {
    readonly cx: number;
    readonly cy: number;
    readonly rx: number;
    readonly ry: number;
  };
  readonly startT: number;
  readonly endT: number;
}

/**
 * Unpainted dry-paper fissure cutting cleanly across the canvas for the `fracture` composition.
 */
export interface FractureLine {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly halfWidth: number;
  readonly jagPhase: number;
  readonly jagAmp: number;
}

/**
 * Wide curved hake / Frankenthaler soak-stain wash ribbon rendered directly through the
 * 6-band Kubelka-Munk optical buffer + cold-press PaperField. Supports edge-bleeding off
 * canvas borders, hake bristle streaking, lost-and-found side edges, and dry paper-peak scumbling.
 */
export interface FlatWashSpec {
  readonly id: number;
  readonly regionId: string;
  readonly emotion: EmotionId;
  readonly pigmentId: PigmentId;
  readonly p0: Point2D;           // Start point (may extend beyond 0..1 to bleed off paper edge!)
  readonly p1: Point2D;           // Quadratic control point
  readonly p2: Point2D;           // End point (may extend beyond 0..1)
  readonly widthStart: number;    // Normalized to min(w, h)
  readonly widthEnd: number;      // Normalized to min(w, h)
  readonly opacity: number;       // Optical glaze strength
  readonly wetness: number;       // 0..1 overall diffusion softness
  readonly crispSide: -1 | 0 | 1; // Lost-and-found side: +1 crisp right edge, -1 crisp left edge, 0 soft both
  readonly capillary: number;     // 0..1 edge darkening on crisp side & lift-off bead
  readonly granulation: number;   // 0..1 paper-valley mineral settling
  readonly scumble: number;       // 0..1 dry-wash peak catching (pigment kisses raised paper peaks!)
  readonly bristleTexture: number;// 0..1 longitudinal Japanese hake bristle streaks
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface BloomSpec {
  readonly id: number;
  readonly regionId: string;
  readonly role: BloomRole;
  readonly emotion: EmotionId;
  readonly pigmentId: PigmentId;
  readonly arcPosition: number;
  readonly cx: number;            // May extend slightly outside 0..1 for natural edge-bleeding!
  readonly cy: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly rotation: number;
  readonly color: RGB;
  readonly coreColor: RGB;
  readonly opacity: number;
  readonly wetness: number;
  readonly capillary: number;
  readonly granulation: number;
  readonly crispEdgeAngle: number;// Radians direction of the crisp wet-on-dry "found" edge
  readonly edgeAsymmetry: number; // 0..1 lost-and-found edge contrast (0 = uniform, 0.85 = dramatic lost/found)
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
  readonly vertices: readonly Point2D[];
}

export interface WetStrokeSpec {
  readonly id: number;
  readonly regionId: string;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly points: readonly Point2D[];
  readonly color: RGB;
  readonly bleedColor: RGB;
  readonly widthNorm: number;
  readonly opacity: number;
  readonly wetness: number;
  readonly calligraphic?: boolean; // Thick loaded entry -> swift turn -> delicate dry feibai exit
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface DryBrushSpec {
  readonly id: number;
  readonly regionId: string;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly start: Point2D;
  readonly control: Point2D;
  readonly end: Point2D;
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
  readonly regionId: string;
  readonly emotion: EmotionId;
  readonly arcPosition: number;
  readonly direction: TendrilDirection;
  readonly spine: readonly Point2D[];
  readonly crownIndex: number;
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

/**
 * Translucent gravity watercolor drip trailing downward off a heavy wet pigment pool
 * and terminating in a characteristic darker capillary tear-drop bead.
 */
export interface DripSpec {
  readonly id: number;
  readonly regionId: string;
  readonly emotion: EmotionId;
  readonly startX: number;
  readonly startY: number;
  readonly length: number;
  readonly drift: number;
  readonly widthNorm: number;
  readonly color: RGB;
  readonly opacity: number;
  readonly startT: number;
  readonly endT: number;
  readonly seed: number;
}

export interface SplatterDot {
  readonly regionId: string;
  readonly x: number;
  readonly y: number;
  readonly radiusNorm: number;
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
  readonly compositionSeed: number;
  readonly textureSeed: number;
  readonly compositionId: CompositionId;
  readonly relationship: EmotionalRelationship;
  readonly primary: EmotionId;
  readonly emotions: readonly EmotionAnalysis['emotions'][number][];
  readonly arc: readonly ArcPoint[];
  readonly regions: readonly PaintedRegion[];
  readonly fracture?: FractureLine;
  readonly flatWashes: readonly FlatWashSpec[];
  readonly blooms: readonly BloomSpec[];
  readonly wetStrokes: readonly WetStrokeSpec[];
  readonly dryBrushes: readonly DryBrushSpec[];
  readonly tendrils: readonly TendrilSpec[];
  readonly drips: readonly DripSpec[];
  readonly splatters: readonly SplatterDot[];
  readonly paperToothStrength: number;
}

export interface DirectOptions {
  readonly compositionSeed?: number;
  readonly textureSeedOffset?: number;
}

export const ALL_COMPOSITION_IDS: readonly CompositionId[] = [
  'horizon',
  'ascent',
  'descent',
  'collision',
  'embrace',
  'solitude',
  'eruption',
  'labyrinth',
  'passage',
  'constellation',
  'fracture',
  'stillness',
] as const;

const VALID_COMPOSITIONS = new Set<string>(ALL_COMPOSITION_IDS);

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

export function clamp(value: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

/**
 * Uniformly translates (and only if needed, uniformly scales) a polyline so every point rests
 * inside [margin, 1 - margin] WITHOUT per-point axis clamping (preventing flat edges / L-kinks).
 */
export function fitCurveWithinMargin(pts: readonly Point2D[], margin = 0.08): Point2D[] {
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

/**
 * Generates an irregular organic base polygon via recursive midpoint displacement.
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
    const radius = 0.72 + rng.range(0, 0.48);
    pts.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      variance: rng.range(0.55, 1.4),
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

function defaultStateForEmotion(emotion: EmotionId): ExperientialState {
  switch (emotion) {
    case 'calm':
      return 'stillness';
    case 'gratitude':
      return 'intimacy';
    case 'joy':
      return 'contentment';
    case 'excitement':
      return 'anticipation';
    case 'hope':
      return 'relief';
    case 'nostalgia':
      return 'ambivalence';
    case 'melancholy':
      return 'loneliness';
    case 'anxiety':
      return 'overwhelm';
    case 'frustration':
      return 'tension';
    case 'wonder':
      return 'awe';
  }
}

function defaultDimensions(analysis: EmotionAnalysis): ExperienceDimensions {
  const existing = (analysis as Partial<EmotionAnalysis>).dimensions;
  if (existing && Number.isFinite(existing.energy)) {
    return {
      energy: clamp(existing.energy, 0, 1, 0.45),
      intensity: clamp(existing.intensity, 0, 1, 0.5),
      control: clamp(existing.control, 0, 1, 0.5),
      connection: clamp(existing.connection, 0, 1, 0.45),
      clarity: clamp(existing.clarity, 0, 1, 0.55),
      conflict: clamp(existing.conflict, 0, 1, 0.25),
      pace: clamp(existing.pace, 0, 1, 0.45),
      resolution: clamp(existing.resolution, 0, 1, 0.55),
      significance: clamp(existing.significance, 0, 1, 0.45),
    };
  }
  const arousal = clamp(analysis.arousal ?? 0.45, 0, 1, 0.45);
  const valence = clamp(analysis.valence ?? 0, -1, 1, 0);
  const complexity = clamp(analysis.complexity ?? 0.35, 0, 1, 0.35);
  return {
    energy: arousal,
    intensity: clamp(0.35 + arousal * 0.45 + Math.abs(valence) * 0.2, 0.15, 0.95),
    control: analysis.primary === 'anxiety' || analysis.primary === 'melancholy' ? 0.3 : 0.6,
    connection: analysis.primary === 'gratitude' ? 0.8 : 0.45,
    clarity: clamp(0.65 - complexity * 0.3, 0.2, 0.9),
    conflict: analysis.primary === 'frustration' || analysis.primary === 'anxiety' ? 0.72 : complexity * 0.4,
    pace: arousal,
    resolution: valence > 0.1 ? 0.7 : 0.38,
    significance: 0.45,
  };
}

function normalizeEmotions(analysis: EmotionAnalysis): EmotionAnalysis['emotions'][number][] {
  const valid = (analysis.emotions ?? []).filter(
    (e) => e && e.id in EMOTION_PALETTES && Number.isFinite(e.weight) && e.weight > 0
  );
  if (valid.length === 0) {
    const primary: EmotionId = analysis.primary in EMOTION_PALETTES ? analysis.primary : 'calm';
    return [
      {
        id: primary,
        label: primary[0].toUpperCase() + primary.slice(1),
        weight: 1,
        intensity: 0.55,
        headline: primary[0].toUpperCase() + primary.slice(1),
        explanation: 'A quiet trace rested across the page today.',
      },
    ];
  }
  const top = [...valid].sort((a, b) => b.weight - a.weight).slice(0, 4);
  const sum = top.reduce((acc, e) => acc + e.weight, 0) || 1;
  return top.map((e) => ({ ...e, weight: e.weight / sum }));
}

function normalizeArc(
  analysis: EmotionAnalysis,
  emotions: readonly EmotionAnalysis['emotions'][number][]
): ArcPoint[] {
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

function resolveRelationship(
  analysis: EmotionAnalysis,
  moments: readonly ExperienceMoment[],
  arc: readonly ArcPoint[]
): EmotionalRelationship {
  const rel = (analysis as Partial<EmotionAnalysis>).relationship;
  if (
    rel === 'singular-focus' ||
    rel === 'harmonic-resonance' ||
    rel === 'chronological-shift' ||
    rel === 'coexisting-tension'
  ) {
    return rel;
  }
  if (moments.length <= 1) return 'singular-focus';
  if (arc.length >= 2 && arc[0].emotion !== arc[arc.length - 1].emotion) {
    return 'chronological-shift';
  }
  return 'harmonic-resonance';
}

function resolveMoments(
  analysis: EmotionAnalysis,
  emotions: readonly EmotionAnalysis['emotions'][number][],
  arc: readonly ArcPoint[]
): ExperienceMoment[] {
  const rawMoments = (analysis as Partial<EmotionAnalysis>).moments;
  if (Array.isArray(rawMoments) && rawMoments.length > 0) {
    const valid = rawMoments.filter((m) => m && m.emotion in EMOTION_PALETTES).slice(0, 3);
    if (valid.length > 0) {
      const sum =
        valid.reduce(
          (acc, m) => acc + (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33),
          0
        ) || 1;
      return valid.map((m, idx) => ({
        ...m,
        id: m.id || `moment-${idx + 1}`,
        role: m.role || (idx === 0 ? 'dominant' : idx === 1 ? 'supporting' : 'accent'),
        position: clamp(
          m.position,
          0,
          1,
          valid.length === 1 ? 0.5 : idx / Math.max(1, valid.length - 1)
        ),
        weight: (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33) / sum,
        intensity: clamp(m.intensity, 0.1, 1, 0.6),
        quote: m.quote || '',
      }));
    }
  }

  const hasArcShift = arc.length >= 2 && arc[0].emotion !== arc[arc.length - 1].emotion;
  const pickCount =
    emotions.length === 1 || emotions[0].weight > 0.78 ? 1 : Math.min(3, emotions.length);
  const roles: readonly ('dominant' | 'supporting' | 'accent')[] = [
    'dominant',
    'supporting',
    'accent',
  ];

  if (hasArcShift && pickCount >= 2) {
    const startEmo = arc[0].emotion;
    const endEmo = arc[arc.length - 1].emotion;
    const startScore = emotions.find((e) => e.id === startEmo) ?? emotions[0];
    const endScore = emotions.find((e) => e.id === endEmo) ?? emotions[1] ?? emotions[0];
    const list = [
      { score: startScore, pos: 0.15 },
      { score: endScore, pos: 0.85 },
    ];
    if (pickCount === 3) {
      const mid = emotions.find((e) => e.id !== startEmo && e.id !== endEmo);
      if (mid) {
        list.splice(1, 0, { score: mid, pos: 0.5 });
      }
    }
    const sum = list.reduce((a, x) => a + x.score.weight, 0) || 1;
    return list.map((item, idx) => ({
      id: `moment-${idx + 1}`,
      role: item.score.id === emotions[0].id ? 'dominant' : roles[Math.min(2, idx + 1)],
      position: item.pos,
      emotion: item.score.id,
      state: defaultStateForEmotion(item.score.id),
      weight: item.score.weight / sum,
      intensity: clamp(item.score.intensity, 0.2, 1, 0.6),
      headline: item.score.headline || item.score.label,
      explanation: item.score.explanation || '',
      quote: item.score.quote || '',
    }));
  }

  const chosen = emotions.slice(0, pickCount);
  const sum = chosen.reduce((a, e) => a + e.weight, 0) || 1;
  return chosen.map((e, idx) => ({
    id: `moment-${idx + 1}`,
    role: roles[idx],
    position: chosen.length === 1 ? 0.5 : idx / (chosen.length - 1),
    emotion: e.id,
    state: defaultStateForEmotion(e.id),
    weight: e.weight / sum,
    intensity: clamp(e.intensity, 0.2, 1, 0.6),
    headline: e.headline || e.label,
    explanation: e.explanation || '',
    quote: e.quote || '',
  }));
}

function resolveCompositionId(
  analysis: EmotionAnalysis,
  moments: readonly ExperienceMoment[],
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions
): CompositionId {
  const suggested = (analysis as Partial<EmotionAnalysis>).suggestedComposition;
  if (suggested && VALID_COMPOSITIONS.has(suggested)) {
    return suggested;
  }
  const leadState = analysis.primaryState ?? moments[0]?.state;
  if (leadState === 'anger') return dimensions.conflict > 0.72 ? 'fracture' : 'collision';
  if (leadState === 'exasperation') return moments.length >= 2 ? 'passage' : 'collision';
  if (leadState === 'boredom') return 'stillness';
  if (leadState === 'shame' || leadState === 'guilt') return 'solitude';
  if (leadState === 'disappointment') return 'descent';
  if (leadState === 'tenderness') return 'embrace';
  if (leadState === 'envy') return 'fracture';
  if (leadState === 'pride') return 'ascent';
  if (leadState === 'relief') return 'horizon';

  if (relationship === 'chronological-shift') return 'passage';
  const primary = analysis.primary;
  if (primary === 'calm') {
    return dimensions.energy < 0.22 && moments.length === 1 ? 'stillness' : 'horizon';
  }
  if (primary === 'melancholy') return 'descent';
  if (primary === 'frustration') return dimensions.conflict > 0.72 ? 'fracture' : 'collision';
  if (primary === 'anxiety') return 'labyrinth';
  if (primary === 'excitement') return 'eruption';
  if (primary === 'gratitude') return 'embrace';
  if (primary === 'hope') return 'ascent';
  if (primary === 'wonder') return 'constellation';
  if (primary === 'nostalgia') return 'solitude';
  return 'ascent';
}

interface StateCraftProfile {
  readonly dominant: PigmentId;
  readonly supporting: PigmentId;
  readonly deep: PigmentId;
  readonly accent: PigmentId;
  readonly wetnessDelta: number;
  readonly capillaryOverride?: number;
  readonly scumbleBoost: number;
  readonly bristleBoost: number;
  readonly opacityScale: number;
  readonly spreadScale: number;
}

/**
 * Cowen & Keltner (2019) state-to-pigment & optical behavior profiles grounded in
 * Bruce MacEvoy's Handprint mineral watercolor pigment physics.
 */
const STATE_CRAFT_PROFILES: Partial<Record<ExperientialState, StateCraftProfile>> = {
  anger: {
    dominant: 'oxblood_crimson',
    supporting: 'ruby_alizarin',
    deep: 'paynes_slate',
    accent: 'paynes_slate',
    wetnessDelta: -0.18,
    capillaryOverride: 0.94,
    scumbleBoost: 0.14,
    bristleBoost: 0.16,
    opacityScale: 1.14,
    spreadScale: 1.06,
  },
  exasperation: {
    dominant: 'burnt_sienna',
    supporting: 'sepia_umber',
    deep: 'paynes_slate',
    accent: 'paynes_slate',
    wetnessDelta: -0.16,
    capillaryOverride: 0.78,
    scumbleBoost: 0.44,
    bristleBoost: 0.34,
    opacityScale: 0.96,
    spreadScale: 0.96,
  },
  boredom: {
    dominant: 'warm_sand_sienna',
    supporting: 'paynes_slate',
    deep: 'paynes_slate',
    accent: 'warm_sand_sienna',
    wetnessDelta: 0.08,
    capillaryOverride: 0.14,
    scumbleBoost: 0.14,
    bristleBoost: 0.12,
    opacityScale: 0.56,
    spreadScale: 1.0,
  },
  shame: {
    dominant: 'sepia_umber',
    supporting: 'natural_indigo',
    deep: 'sepia_umber',
    accent: 'paynes_slate',
    wetnessDelta: -0.06,
    capillaryOverride: 0.74,
    scumbleBoost: 0.06,
    bristleBoost: 0.04,
    opacityScale: 1.08,
    spreadScale: 0.68,
  },
  guilt: {
    dominant: 'natural_indigo',
    supporting: 'sepia_umber',
    deep: 'sepia_umber',
    accent: 'paynes_slate',
    wetnessDelta: -0.05,
    capillaryOverride: 0.72,
    scumbleBoost: 0.06,
    bristleBoost: 0.04,
    opacityScale: 1.06,
    spreadScale: 0.7,
  },
  disappointment: {
    dominant: 'prussian_steel',
    supporting: 'sepia_umber',
    deep: 'sepia_umber',
    accent: 'warm_sand_sienna',
    wetnessDelta: 0.08,
    capillaryOverride: 0.28,
    scumbleBoost: 0.06,
    bristleBoost: 0.08,
    opacityScale: 0.82,
    spreadScale: 0.94,
  },
  tenderness: {
    dominant: 'rose_madder',
    supporting: 'yellow_ochre',
    deep: 'rose_madder',
    accent: 'yellow_ochre',
    wetnessDelta: 0.12,
    capillaryOverride: 0.18,
    scumbleBoost: -0.1,
    bristleBoost: -0.14,
    opacityScale: 0.74,
    spreadScale: 1.06,
  },
  envy: {
    dominant: 'viridian_sage',
    supporting: 'paynes_slate',
    deep: 'paynes_slate',
    accent: 'terre_verte',
    wetnessDelta: -0.2,
    capillaryOverride: 0.92,
    scumbleBoost: 0.12,
    bristleBoost: 0.16,
    opacityScale: 1.02,
    spreadScale: 0.94,
  },
  pride: {
    dominant: 'yellow_ochre',
    supporting: 'quinacridone_gold',
    deep: 'quinacridone_gold',
    accent: 'nickel_azo_gold',
    wetnessDelta: 0.02,
    capillaryOverride: 0.44,
    scumbleBoost: 0.04,
    bristleBoost: 0.08,
    opacityScale: 1.04,
    spreadScale: 1.04,
  },
  relief: {
    dominant: 'cerulean_blue',
    supporting: 'viridian_sage',
    deep: 'prussian_steel',
    accent: 'viridian_sage',
    wetnessDelta: 0.1,
    capillaryOverride: 0.24,
    scumbleBoost: -0.04,
    bristleBoost: -0.04,
    opacityScale: 0.82,
    spreadScale: 1.12,
  },
};

function chooseMomentPigment(
  moment: ExperienceMoment,
  role: 'dominant' | 'supporting' | 'accent',
  compRng: Rng
): PigmentId {
  if (moment.motif === 'achievement-light') {
    return 'nickel_azo_gold';
  }
  if (moment.motif === 'work-rhythm') {
    if (moment.state === 'anger') return 'oxblood_crimson';
    if (moment.state === 'exasperation' || moment.emotion === 'frustration') return 'burnt_sienna';
    return 'yellow_ochre';
  }
  if (moment.motif === 'family-warmth') {
    if (moment.state === 'tenderness') return 'rose_madder';
    return moment.emotion === 'joy' ? 'quinacridone_gold' : 'rose_madder';
  }

  const stateProfile = STATE_CRAFT_PROFILES[moment.state];
  if (stateProfile) {
    if (role === 'dominant') return stateProfile.dominant;
    if (role === 'supporting') return stateProfile.supporting;
    return stateProfile.accent;
  }

  if (moment.state === 'fatigue' && moment.emotion !== 'frustration') {
    return 'natural_indigo';
  }
  if (moment.state === 'grief') {
    return 'natural_indigo';
  }
  if (moment.state === 'stillness' && moment.emotion === 'calm') {
    return 'viridian_sage';
  }

  const pal = getPalette(moment.emotion);
  if (role === 'accent') {
    return compRng.pick(pal.pigments.accents);
  }
  if (role === 'dominant') {
    return pal.pigments.washes[0];
  }
  return compRng.pick(pal.pigments.pools);
}

/**
 * Selects a deeper mineral chiaroscuro anchor pigment harmonized with the moment's emotion
 * so every fine-art composition carries rich four-stop value contrast (light -> mid -> deep dark).
 */
function chooseDeepChiaroscuroPigment(emotion: EmotionId): PigmentId {
  switch (emotion) {
    case 'melancholy':
      return 'natural_indigo';
    case 'anxiety':
      return 'paynes_slate';
    case 'frustration':
      return 'oxblood_crimson';
    case 'excitement':
      return 'ruby_alizarin';
    case 'joy':
      return 'quinacridone_gold';
    case 'gratitude':
      return 'venetian_terracotta';
    case 'calm':
      return 'viridian_sage';
    case 'hope':
      return 'cobalt_teal';
    case 'nostalgia':
      return 'sepia_umber';
    case 'wonder':
      return 'twilight_ultramarine';
  }
}

function buildVisualRationale(
  compositionId: CompositionId,
  moment: ExperienceMoment,
  pigmentName: string,
  relationship: EmotionalRelationship
): string {
  if (moment.motif) {
    switch (moment.motif) {
      case 'work-rhythm':
        return `Sweeping ${pigmentName} washes layered with rhythmic calligraphic marks carry the steady cadence of your sustained work.`;
      case 'family-warmth':
        return `Broad, warm ${pigmentName} soak-stain folds gather around a glowing hearth center to hold the closeness of home and family.`;
      case 'reading-solitude':
        return `Translucent ${pigmentName} glazes open outward into generous breathing paper to mirror quiet hours spent in good company with yourself.`;
      case 'missing-someone':
        return `Deep ${pigmentName} pools rest across open cotton space from a pale distant echo, holding both presence and the silence of absence.`;
      case 'decision-fork':
        return `Two sweeping ${pigmentName} currents part cleanly from a shared center to echo standing between open paths.`;
      case 'love-intertwine':
        return `Layered ${pigmentName} washes and curving sable ribbons weave softly wet-into-wet to hold closeness and shared warmth.`;
      case 'interrupted-effort':
        return `A bold sweeping ${pigmentName} brush movement breaks cleanly across dry paper tooth where momentum was cut short.`;
      case 'recovery-return':
        return `Warm translucent ${pigmentName} light blooms back across pale mist as steadiness returns to the sheet.`;
      case 'uncertainty-mist':
        return `Wide, lost-edged ${pigmentName} veils dissolve seamlessly into cotton paper where the day still feels open and unfinished.`;
      case 'achievement-light':
        return `A radiant ${pigmentName} glaze spills across the upper light of the sheet to honor what you carried across the finish line.`;
    }
  }

  if (relationship === 'coexisting-tension') {
    return `${pigmentName} commands its own sweeping territory on the sheet so this feeling stays whole beside the tension across from it.`;
  }

  switch (moment.state) {
    case 'anger':
      return `Sharp, high-contrast ${pigmentName} slashes and flung pigment spray collide along dark capillary ridges to carry the heat of anger.`;
    case 'exasperation':
      return `Heavy, dry-dragged ${pigmentName} washes catch across rough cold-press paper grain with grinding bristle friction rather than open flow.`;
    case 'boredom':
      return `A pale, low-contrast horizontal veil of ${pigmentName} rests flat across the sheet with muted edges and unhurried detachment.`;
    case 'shame':
      return `Dense ${pigmentName} pigment pulls tightly inward with dark granulated weight, keeping a quiet ring of untouched paper around it.`;
    case 'guilt':
      return `Heavy ${pigmentName} settles inward with quiet gravity and dark mineral granulation beneath an uncrowded expanse of paper.`;
    case 'disappointment':
      return `Muted ${pigmentName} washes slump softly downward, thinning into pale fading edges as momentum drains away.`;
    case 'tenderness':
      return `Ultra-translucent ${pigmentName} glazes fold softly wet-into-wet with whisper-lost edges and warm pale undertones.`;
    case 'envy':
      return `A taut, off-center ${pigmentName} wash pulls against a crisp dark shadow seam to hold cold, asymmetric tension.`;
    case 'pride':
      return `Grounded ${pigmentName} rises cleanly in luminous layered glazes, carrying steady warmth upward across open light.`;
    case 'relief':
      return `Wide, airy ${pigmentName} washes open outward from receding dark mist like a long, unhurried exhale across the sheet.`;
    default:
      break;
  }

  switch (compositionId) {
    case 'stillness':
      return `Broad, whisper-pale horizontal veils of ${pigmentName} stretch quietly across open cotton paper in luminous rest.`;
    case 'horizon':
      return `Edge-to-edge horizontal ${pigmentName} hake washes settle beneath a wide glowing sky of bare rag paper.`;
    case 'ascent':
      return `Sweeping diagonal ${pigmentName} washes and calligraphic lifts surge upward from grounded shadow toward upper-right light.`;
    case 'descent':
      return `Heavy mineral ${pigmentName} glazes pool across the lower paper with translucent gravity runs falling through quiet mist.`;
    case 'collision':
      return `Forceful opposing ${pigmentName} slashes, scumbled dry-brush drags, and flung spray meet along a sharp kinetic seam.`;
    case 'embrace':
      return `Expansive curving ${pigmentName} soak-stain folds wrap softly around a warm, protected center.`;
    case 'solitude':
      return `A gossamer atmospheric veil frames a deeply glazed ${pigmentName} center and calligraphic line inside generous quiet paper.`;
    case 'eruption':
      return `Luminous ${pigmentName} washes burst outward across the sheet with sweeping sable arcs and radiant pigment spray.`;
    case 'labyrinth':
      return `Layered stormy ${pigmentName} eddies entangle with swift looping calligraphic currents and tense dry-brush grain.`;
    case 'passage':
      return `Sweeping ${pigmentName} glazes carry this chapter of your day seamlessly across the panoramic left to right flow.`;
    case 'constellation':
      return `A twilight ${pigmentName} nebula veil suspends luminous mineral orbs and starry mist across wide nocturnal space.`;
    case 'fracture':
      return `Deeply layered ${pigmentName} washes pull sharply away from a stark dry-paper fissure lined with dark capillary edges.`;
  }
}

interface Territory {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
}

/**
 * Assigns generous, sculptural spatial territories to the 1..3 moments.
 * Regions command the sheet like real museum paintings while staying cleanly distinct
 * for hit-testing, chronological reversal, and coexisting-tension polarity!
 */
function assignMomentTerritories(
  compositionId: CompositionId,
  moments: readonly ExperienceMoment[],
  relationship: EmotionalRelationship,
  compRng: Rng
): Territory[] {
  const n = moments.length;

  // Simultaneous conflicting emotions: commanding opposing/vertical territories at full strength!
  if (
    relationship === 'coexisting-tension' &&
    n >= 2 &&
    compositionId !== 'passage' &&
    compositionId !== 'fracture' &&
    compositionId !== 'collision'
  ) {
    const hasHighSignificance =
      moments.some((m) => m.motif === 'achievement-light' || m.state === 'pride') &&
      moments.some(
        (m) => m.state === 'grief' || m.motif === 'missing-someone' || m.emotion === 'melancholy'
      );

    if (hasHighSignificance) {
      // Graduation + missing father: radiant upper golden sweep vs monumental lower indigo abyss!
      return moments.map((m, idx) => {
        const isBright =
          m.emotion === 'joy' ||
          m.emotion === 'hope' ||
          m.emotion === 'excitement' ||
          m.state === 'pride' ||
          m.motif === 'achievement-light';
        if (isBright) {
          return {
            cx: 0.56 + compRng.range(-0.05, 0.05),
            cy: 0.25 + compRng.range(-0.03, 0.03),
            rx: 0.36,
            ry: 0.2,
          };
        }
        if (idx <= 1) {
          return {
            cx: 0.44 + compRng.range(-0.05, 0.05),
            cy: 0.74 + compRng.range(-0.03, 0.03),
            rx: 0.4,
            ry: 0.22,
          };
        }
        return { cx: 0.78, cy: 0.52, rx: 0.18, ry: 0.16 };
      });
    }

    // Exhausted + relaxed or dual tension: bold left/lower heavy anchor vs expansive right opening field
    return moments.map((m, idx) => {
      const isHeavy =
        m.state === 'fatigue' ||
        m.state === 'grief' ||
        m.state === 'tension' ||
        m.state === 'overwhelm' ||
        m.state === 'anger' ||
        m.state === 'exasperation' ||
        m.state === 'shame' ||
        m.state === 'guilt' ||
        m.state === 'disappointment' ||
        m.state === 'envy' ||
        m.emotion === 'anxiety' ||
        m.emotion === 'melancholy' ||
        m.emotion === 'frustration';
      if (isHeavy) {
        return {
          cx: 0.32 + compRng.range(-0.04, 0.04),
          cy: 0.62 + compRng.range(-0.04, 0.04),
          rx: 0.28,
          ry: 0.24,
        };
      }
      if (idx <= 1) {
        return {
          cx: 0.7 + compRng.range(-0.04, 0.04),
          cy: 0.46 + compRng.range(-0.04, 0.04),
          rx: 0.3,
          ry: 0.24,
        };
      }
      return { cx: 0.52, cy: 0.28, rx: 0.2, ry: 0.16 };
    });
  }

  switch (compositionId) {
    case 'stillness':
      return moments.map((_, idx) =>
        idx === 0
          ? { cx: 0.5 + compRng.range(-0.05, 0.05), cy: 0.54 + compRng.range(-0.03, 0.03), rx: 0.36, ry: 0.15 }
          : { cx: 0.56 + compRng.range(-0.04, 0.04), cy: 0.44 + compRng.range(-0.03, 0.03), rx: 0.28, ry: 0.12 }
      );

    case 'solitude':
      return moments.map((m, idx) => {
        if (m.state === 'shame' || m.state === 'guilt') {
          return idx === 0
            ? { cx: 0.48 + compRng.range(-0.04, 0.04), cy: 0.6 + compRng.range(-0.03, 0.03), rx: 0.19, ry: 0.17 }
            : { cx: 0.56 + compRng.range(-0.04, 0.04), cy: 0.56 + compRng.range(-0.03, 0.03), rx: 0.16, ry: 0.14 };
        }
        if (m.motif === 'missing-someone' && idx === 1) {
          return { cx: 0.78 + compRng.range(-0.04, 0.04), cy: 0.32 + compRng.range(-0.04, 0.04), rx: 0.18, ry: 0.15 };
        }
        if (idx === 0) {
          const side = compRng.chance(0.55) ? 0.36 : 0.62;
          return { cx: side + compRng.range(-0.04, 0.04), cy: 0.58 + compRng.range(-0.04, 0.04), rx: 0.26, ry: 0.22 };
        }
        return { cx: 0.72 + compRng.range(-0.05, 0.05), cy: 0.36 + compRng.range(-0.05, 0.05), rx: 0.18, ry: 0.15 };
      });

    case 'horizon':
      return moments.map((_, idx) => {
        const yBands = [0.64, 0.76, 0.5];
        const xOffsets = [0.5, 0.46, 0.54];
        return {
          cx: xOffsets[idx % 3] + compRng.range(-0.03, 0.03),
          cy: yBands[idx % 3] + compRng.range(-0.02, 0.02),
          rx: 0.46,
          ry: 0.12,
        };
      });

    case 'descent':
      return moments.map((_, idx) => {
        const xs = n === 1 ? [0.48] : n === 2 ? [0.32, 0.68] : [0.22, 0.52, 0.78];
        return {
          cx: xs[idx] + compRng.range(-0.04, 0.04),
          cy: 0.76 + compRng.range(-0.04, 0.04),
          rx: 0.3,
          ry: 0.2,
        };
      });

    case 'ascent':
      return moments.map((_, idx) => {
        const u = n === 1 ? 0.52 : idx / (n - 1);
        return {
          cx: 0.2 + u * 0.6 + compRng.range(-0.03, 0.03),
          cy: 0.76 - u * 0.52 + compRng.range(-0.03, 0.03),
          rx: 0.28,
          ry: 0.22,
        };
      });

    case 'embrace':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.49, cy: 0.53, rx: 0.34, ry: 0.3 };
        if (idx === 1) return { cx: 0.52 + compRng.range(-0.04, 0.04), cy: 0.5 + compRng.range(-0.03, 0.03), rx: 0.2, ry: 0.18 };
        return { cx: 0.48, cy: 0.48, rx: 0.14, ry: 0.13 };
      });

    case 'collision':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.28 + compRng.range(-0.03, 0.03), cy: 0.38 + compRng.range(-0.04, 0.04), rx: 0.32, ry: 0.25 };
        if (idx === 1) return { cx: 0.72 + compRng.range(-0.03, 0.03), cy: 0.62 + compRng.range(-0.04, 0.04), rx: 0.32, ry: 0.25 };
        return { cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.18 };
      });

    case 'eruption':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.48 + compRng.range(-0.04, 0.04), cy: 0.5 + compRng.range(-0.04, 0.04), rx: 0.32, ry: 0.28 };
        const angle = idx === 1 ? -0.58 : 2.5;
        return {
          cx: clamp(0.5 + Math.cos(angle) * 0.28, 0.2, 0.82),
          cy: clamp(0.5 + Math.sin(angle) * 0.22, 0.22, 0.78),
          rx: 0.24,
          ry: 0.2,
        };
      });

    case 'labyrinth':
      return moments.map((_, idx) => {
        const offsets = [
          { dx: 0, dy: 0 },
          { dx: -0.14, dy: 0.09 },
          { dx: 0.14, dy: -0.08 },
        ];
        const o = offsets[idx % 3];
        return {
          cx: 0.49 + o.dx + compRng.range(-0.02, 0.02),
          cy: 0.5 + o.dy + compRng.range(-0.02, 0.02),
          rx: 0.26,
          ry: 0.24,
        };
      });

    case 'constellation':
      return moments.map((_, idx) => {
        const slots =
          n === 1
            ? [{ cx: 0.5, cy: 0.46 }]
            : n === 2
              ? [{ cx: 0.32, cy: 0.56 }, { cx: 0.7, cy: 0.34 }]
              : [{ cx: 0.22, cy: 0.6 }, { cx: 0.52, cy: 0.34 }, { cx: 0.78, cy: 0.52 }];
        const s = slots[idx];
        return { cx: s.cx, cy: s.cy, rx: 0.24, ry: 0.22 };
      });

    case 'fracture':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.24, cy: 0.52, rx: 0.24, ry: 0.32 };
        if (idx === 1) return { cx: 0.76, cy: 0.48, rx: 0.24, ry: 0.32 };
        return { cx: 0.24, cy: 0.28, rx: 0.18, ry: 0.18 };
      });

    case 'passage':
    default: {
      // Sweeping panoramic 3-act narrative (Frankenthaler / Zao Wou-Ki):
      // Territories interlock seamlessly left -> center -> right with diagonal visual flow!
      const sorted = [...moments].sort((a, b) => a.position - b.position);
      const posMap = new Map<string, Territory>();
      sorted.forEach((m, idx) => {
        const slotX =
          sorted.length === 1
            ? 0.5
            : sorted.length === 2
              ? idx === 0
                ? 0.24
                : 0.76
              : idx === 0
                ? 0.2
                : idx === 1
                  ? 0.5
                  : 0.8;
        // Organic diagonal / wave cadence across height so it NEVER looks like 3 blobs on a flat horizontal ruler!
        const isLight =
          m.emotion === 'hope' ||
          m.emotion === 'joy' ||
          m.emotion === 'calm' ||
          m.state === 'tenderness' ||
          m.state === 'pride' ||
          m.state === 'relief' ||
          m.motif === 'family-warmth';
        const isHeavy =
          m.state === 'fatigue' ||
          m.state === 'grief' ||
          m.state === 'shame' ||
          m.state === 'guilt' ||
          m.state === 'disappointment' ||
          m.state === 'exasperation' ||
          m.state === 'boredom' ||
          m.emotion === 'melancholy' ||
          m.emotion === 'anxiety';
        let slotY = 0.54;
        if (sorted.length === 3) {
          slotY = idx === 0 ? 0.56 : idx === 1 ? (isHeavy ? 0.64 : 0.52) : isLight ? 0.42 : 0.58;
        } else if (sorted.length === 2) {
          slotY = idx === 0 ? (isHeavy ? 0.62 : 0.46) : isLight ? 0.4 : 0.64;
        }
        posMap.set(m.id, {
          cx: slotX + compRng.range(-0.025, 0.025),
          cy: slotY + compRng.range(-0.03, 0.03),
          rx: sorted.length === 3 ? 0.22 : 0.28,
          ry: 0.26,
        });
      });
      return moments.map((m) => posMap.get(m.id) ?? { cx: 0.5, cy: 0.54, rx: 0.24, ry: 0.24 });
    }
  }
}

function makeSmoothCurveStroke(
  id: number,
  regionId: string,
  emotion: EmotionId,
  arcPosition: number,
  originX: number,
  originY: number,
  angle: number,
  arcSpan: number,
  bendRatio: number,
  sWaveRatio: number,
  color: RGB,
  bleedColor: RGB,
  widthNorm: number,
  opacity: number,
  wetness: number,
  startT: number,
  endT: number,
  texRng: Rng,
  calligraphic = false
): WetStrokeSpec {
  const curveBend = arcSpan * bendRatio;
  const sWave = arcSpan * sWaveRatio;
  const rawPts: Point2D[] = [];
  const segs = 10;
  for (let s = 0; s <= segs; s++) {
    const u = s / segs;
    const along = (u - 0.5) * arcSpan;
    const perp = Math.sin(u * Math.PI) * curveBend + Math.sin(u * Math.PI * 2) * sWave;
    rawPts.push({
      x: originX + Math.cos(angle) * along - Math.sin(angle) * perp,
      y: originY + Math.sin(angle) * along + Math.cos(angle) * perp,
    });
  }
  return {
    id,
    regionId,
    emotion,
    arcPosition,
    points: fitCurveWithinMargin(rawPts, 0.06),
    color,
    bleedColor,
    widthNorm,
    opacity,
    wetness,
    calligraphic,
    startT,
    endT,
    seed: texRng.int(1, 1_000_000),
  };
}

/**
 * The v4 Fine-Art Artistic Director:
 * Orchestrates museum-grade abstract watercolor compositions inspired by Zao Wou-Ki,
 * Helen Frankenthaler, J.M.W. Turner, Joan Mitchell, Georgia O'Keeffe, and Wu Guanzhong.
 * Features monumental edge-bleeding soak-stain fields, lost-and-found directional edges,
 * four-stop chiaroscuro value depth, hake flat washes, calligraphic strokes, scumbled dry
 * paper-peak drags, and translucent gravity drips — while preserving strict 1..3 region
 * spotlighting and unmistakable 12-composition grayscale diversity!
 */
export function directComposition(
  analysis: EmotionAnalysis,
  options: DirectOptions = {}
): CompositionPlan {
  const emotions = normalizeEmotions(analysis);
  const arc = normalizeArc(analysis, emotions);
  const dimensions = defaultDimensions(analysis);
  const moments = resolveMoments(analysis, emotions, arc);
  const relationship = resolveRelationship(analysis, moments, arc);
  const compositionId = resolveCompositionId(analysis, moments, relationship, dimensions);

  const rawSeed = options.compositionSeed ?? analysis.seed;
  const compositionSeed =
    (Number.isFinite(rawSeed) ? Math.abs(Math.floor(rawSeed)) : 104729) || 104729;
  const textureOffset = Math.floor(
    Number.isFinite(options.textureSeedOffset ?? 0) ? (options.textureSeedOffset ?? 0) : 0
  );
  const textureSeed = (compositionSeed ^ Math.imul(textureOffset + 1, 2654435761)) >>> 0;

  const compRng = createRng(compositionSeed);
  const texRng = createRng(textureSeed);

  const territories = assignMomentTerritories(compositionId, moments, relationship, compRng);

  const animOrderIndices = moments.map((_, idx) => idx);
  if (compositionId === 'passage' || relationship === 'chronological-shift') {
    animOrderIndices.sort((a, b) => moments[a].position - moments[b].position);
  }

  const slotTiming = new Map<number, { startT: number; endT: number }>();
  const mCount = moments.length;
  animOrderIndices.forEach((origIdx, orderPos) => {
    const startT = mCount === 1 ? 0.03 : 0.03 + orderPos * (0.54 / mCount);
    const endT = Math.min(0.94, startT + (mCount === 1 ? 0.84 : 0.46));
    slotTiming.set(origIdx, { startT, endT });
  });

  const regions: PaintedRegion[] = moments.map((moment, idx) => {
    const pigmentId = chooseMomentPigment(moment, moment.role, compRng);
    const pigment = getPigment(pigmentId);
    const territory = territories[idx];
    const timing = slotTiming.get(idx) ?? { startT: 0.04, endT: 0.88 };
    return {
      id: `region-${idx + 1}`,
      momentId: moment.id,
      role: moment.role,
      emotion: moment.emotion,
      state: moment.state,
      motif: moment.motif,
      pigmentId,
      pigmentName: pigment.name,
      headline: moment.headline,
      explanation: moment.explanation,
      visualRationale: buildVisualRationale(compositionId, moment, pigment.name, relationship),
      quote: moment.quote,
      bounds: {
        cx: territory.cx,
        cy: territory.cy,
        rx: territory.rx,
        ry: territory.ry,
      },
      startT: timing.startT,
      endT: timing.endT,
    };
  });

  const fracture: FractureLine | undefined =
    compositionId === 'fracture'
      ? {
          x0: 0.56 + compRng.range(-0.04, 0.04),
          y0: 0.0,
          x1: 0.44 + compRng.range(-0.04, 0.04),
          y1: 1.0,
          halfWidth: 0.044,
          jagPhase: texRng.range(0, Math.PI * 2),
          jagAmp: 0.018,
        }
      : undefined;

  const flatWashes: FlatWashSpec[] = [];
  const blooms: BloomSpec[] = [];
  const wetStrokes: WetStrokeSpec[] = [];
  const dryBrushes: DryBrushSpec[] = [];
  const tendrils: TendrilSpec[] = [];
  const drips: DripSpec[] = [];
  const splatters: SplatterDot[] = [];

  let washId = 0;
  let bloomId = 0;
  let wetId = 0;
  let dryId = 0;
  let tendrilId = 0;
  let dripId = 0;

  const pushFlatWash = (
    region: PaintedRegion,
    pigmentId: PigmentId,
    p0: Point2D,
    p1: Point2D,
    p2: Point2D,
    widthStart: number,
    widthEnd: number,
    opacity: number,
    wetness: number,
    crispSide: -1 | 0 | 1,
    capillary: number,
    granulation: number,
    scumble: number,
    bristleTexture: number,
    localDelay: number
  ): void => {
    const profile = STATE_CRAFT_PROFILES[region.state];
    const contract = (pt: Point2D): Point2D =>
      profile && profile.spreadScale < 0.85
        ? {
            x: region.bounds.cx + (pt.x - region.bounds.cx) * profile.spreadScale,
            y: region.bounds.cy + (pt.y - region.bounds.cy) * profile.spreadScale,
          }
        : pt;
    const widthScale = profile && profile.spreadScale < 0.85 ? 0.78 : 1;
    const modOpacity = profile ? opacity * profile.opacityScale : opacity;
    const modWetness = profile ? wetness + profile.wetnessDelta : wetness;
    const modCapillary =
      profile?.capillaryOverride !== undefined
        ? capillary * 0.4 + profile.capillaryOverride * 0.6
        : capillary;
    const modScumble = profile ? scumble + profile.scumbleBoost : scumble;
    const modBristle = profile ? bristleTexture + profile.bristleBoost : bristleTexture;

    const startT = clamp(region.startT + localDelay * (region.endT - region.startT) * 0.45, 0, 0.72);
    const endT = clamp(startT + 0.28, startT + 0.1, 0.94);
    flatWashes.push({
      id: washId++,
      regionId: region.id,
      emotion: region.emotion,
      pigmentId,
      p0: contract(p0),
      p1: contract(p1),
      p2: contract(p2),
      widthStart: Math.max(0.04, widthStart * widthScale),
      widthEnd: Math.max(0.04, widthEnd * widthScale),
      opacity: clamp(modOpacity, 0.08, 0.96),
      wetness: clamp(modWetness, 0.2, 0.98),
      crispSide,
      capillary: clamp(modCapillary, 0.04, 0.98),
      granulation: clamp(granulation, 0.1, 0.98),
      scumble: clamp(modScumble, 0, 0.92),
      bristleTexture: clamp(modBristle, 0, 1),
      startT,
      endT,
      seed: texRng.int(1, 1_000_000),
    });
  };

  const pushBloom = (
    region: PaintedRegion,
    role: BloomRole,
    pigmentId: PigmentId,
    cx: number,
    cy: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    opacity: number,
    wetness: number,
    capillary: number,
    granulation: number,
    localDelay: number,
    crispEdgeAngle?: number,
    edgeAsymmetry = 0.62,
    baseSides = 10
  ): void => {
    const profile = STATE_CRAFT_PROFILES[region.state];
    const spreadScale = profile ? profile.spreadScale : 1;
    const modOpacity = profile ? opacity * profile.opacityScale : opacity;
    const modWetness = profile ? wetness + profile.wetnessDelta : wetness;
    const modCapillary =
      profile?.capillaryOverride !== undefined
        ? capillary * 0.4 + profile.capillaryOverride * 0.6
        : capillary;
    const adjCx =
      profile && profile.spreadScale < 0.85
        ? region.bounds.cx + (cx - region.bounds.cx) * profile.spreadScale
        : cx;
    const adjCy =
      profile && profile.spreadScale < 0.85
        ? region.bounds.cy + (cy - region.bounds.cy) * profile.spreadScale
        : cy;

    const pigment = getPigment(pigmentId);
    const startT = clamp(region.startT + localDelay * (region.endT - region.startT) * 0.5, 0, 0.78);
    const endT = clamp(startT + 0.25, startT + 0.08, 0.94);
    const edgeAng = crispEdgeAngle ?? compRng.range(-Math.PI, Math.PI);
    blooms.push({
      id: bloomId++,
      regionId: region.id,
      role,
      emotion: region.emotion,
      pigmentId,
      arcPosition: moments.find((m) => m.id === region.momentId)?.position ?? 0.5,
      cx: clamp(adjCx, -0.22, 1.22),
      cy: clamp(adjCy, -0.22, 1.22),
      radiusX: Math.max(0.025, radiusX * spreadScale),
      radiusY: Math.max(0.025, radiusY * spreadScale),
      rotation,
      color: pigment.previewRgb,
      coreColor: concentratePigment(pigment.previewRgb, 0.22),
      opacity: clamp(modOpacity, 0.12, 0.96),
      wetness: clamp(modWetness, 0.22, 0.98),
      capillary: clamp(modCapillary, 0.05, 0.98),
      granulation: clamp(granulation, 0.1, 0.98),
      crispEdgeAngle: edgeAng,
      edgeAsymmetry: clamp(edgeAsymmetry, 0, 0.92),
      startT,
      endT,
      seed: texRng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(texRng, baseSides, 4, 0.28),
    });
  };

  const pushDrip = (
    region: PaintedRegion,
    startX: number,
    startY: number,
    length: number,
    widthNorm: number,
    color: RGB,
    opacity: number,
    localDelay: number
  ): void => {
    const startT = clamp(region.startT + 0.34 + localDelay * 0.18, 0.35, 0.8);
    drips.push({
      id: dripId++,
      regionId: region.id,
      emotion: region.emotion,
      startX: clamp(startX, 0.05, 0.95),
      startY: clamp(startY, 0.1, 0.86),
      length: clamp(length, 0.07, 0.32),
      drift: texRng.range(-0.014, 0.014),
      widthNorm,
      color,
      opacity,
      startT,
      endT: Math.min(0.96, startT + 0.2),
      seed: texRng.int(1, 1_000_000),
    });
  };

  const pushSplatterCloud = (
    region: PaintedRegion,
    cx: number,
    cy: number,
    spread: number,
    count: number,
    biasAngle?: number
  ): void => {
    const pal = getPalette(region.emotion);
    const stateProfile = STATE_CRAFT_PROFILES[region.state];
    const stateColors: readonly RGB[] | null = stateProfile
      ? [
          getPigment(stateProfile.dominant).previewRgb,
          getPigment(stateProfile.supporting).previewRgb,
          concentratePigment(getPigment(stateProfile.deep).previewRgb, 0.2),
          getPigment(stateProfile.accent).previewRgb,
        ]
      : null;
    const arcPos = moments.find((m) => m.id === region.momentId)?.position ?? 0.5;
    for (let i = 0; i < count; i++) {
      const ang =
        biasAngle !== undefined
          ? biasAngle + texRng.gaussian() * 0.58
          : texRng.range(0, Math.PI * 2);
      const dist = Math.abs(texRng.gaussian()) * spread;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist;
      if (x < 0.02 || x > 0.98 || y < 0.02 || y > 0.98) continue;

      const color = stateColors
        ? texRng.pick(stateColors)
        : hexToRgb(
            texRng.chance(0.45)
              ? texRng.pick(pal.pools)
              : texRng.chance(0.75)
                ? texRng.pick(pal.washes)
                : texRng.pick(pal.accents)
          );
      const roll = texRng.next();
      const radiusNorm =
        roll < 0.72
          ? texRng.range(0.0011, 0.0025)
          : roll < 0.93
            ? texRng.range(0.0025, 0.0052)
            : texRng.range(0.0052, 0.0086);
      splatters.push({
        regionId: region.id,
        x,
        y,
        radiusNorm,
        elongation: texRng.range(1.0, 1.58),
        angle: ang,
        color,
        opacity: roll > 0.78 ? texRng.range(0.24, 0.44) : texRng.range(0.32, 0.72),
        softBleed: roll > 0.78,
        emotion: region.emotion,
        arcPosition: arcPos,
        startT: clamp(region.startT + 0.36 + texRng.range(0, 0.24), 0.56, 0.96),
      });
    }
  };

  const constellationCenters: Point2D[] = [];

  // =========================================================================
  // COMPOSE EACH REGION WITH MUSEUM-GRADE FINE-ART ARCHITECTURE
  // =========================================================================
  regions.forEach((region, idx) => {
    const moment = moments[idx];
    const pal: EmotionPalette = getPalette(region.emotion);
    const stateProfile = STATE_CRAFT_PROFILES[region.state];
    const { cx, cy } = region.bounds;
    const altPigment: PigmentId = stateProfile
      ? stateProfile.supporting === region.pigmentId
        ? stateProfile.dominant
        : stateProfile.supporting
      : pal.pigments.pools[0] === region.pigmentId
        ? pal.pigments.washes[Math.min(1, pal.pigments.washes.length - 1)]
        : pal.pigments.pools[0];
    const accentPigment: PigmentId = stateProfile ? stateProfile.accent : pal.pigments.accents[0];
    const deepPigment: PigmentId = stateProfile
      ? stateProfile.deep
      : chooseDeepChiaroscuroPigment(region.emotion);
    const inkRgb = stateProfile
      ? concentratePigment(getPigment(stateProfile.deep).previewRgb, 0.28)
      : hexToRgb(pal.inks[0]);
    const haloRgb = stateProfile
      ? getPigment(stateProfile.supporting).previewRgb
      : hexToRgb(pal.halos[0]);
    const washRgb = getPigment(region.pigmentId).previewRgb;
    const deepRgb = getPigment(deepPigment).previewRgb;

    // Dedicated Boredom flat-disengagement veil:
    // Pale muted Raw Sienna Sand + Payne's Slate low-contrast horizontal bands (NEVER lush calm!).
    if (region.state === 'boredom') {
      const spanLeft = regions.length === 1 ? -0.06 : clamp(cx - 0.34, -0.08, 0.4);
      const spanRight = regions.length === 1 ? 1.06 : clamp(cx + 0.34, 0.6, 1.08);
      const midX = (spanLeft + spanRight) * 0.5;
      pushFlatWash(
        region,
        'warm_sand_sienna',
        { x: spanLeft, y: cy - 0.02 },
        { x: midX, y: cy - 0.015 },
        { x: spanRight, y: cy - 0.02 },
        0.16,
        0.16,
        0.42,
        0.92,
        0,
        0.12,
        0.48,
        0.22,
        0.46,
        0
      );
      pushFlatWash(
        region,
        'paynes_slate',
        { x: spanLeft + 0.04, y: cy + 0.08 },
        { x: midX, y: cy + 0.085 },
        { x: spanRight - 0.04, y: cy + 0.08 },
        0.1,
        0.1,
        0.36,
        0.94,
        0,
        0.1,
        0.52,
        0.18,
        0.44,
        0.22
      );
      if (regions.length === 1) {
        pushFlatWash(
          region,
          'warm_sand_sienna',
          { x: 0.08, y: cy - 0.14 },
          { x: 0.5, y: cy - 0.14 },
          { x: 0.92, y: cy - 0.135 },
          0.08,
          0.08,
          0.28,
          0.95,
          0,
          0.08,
          0.42,
          0.16,
          0.38,
          0.36
        );
      }
      return;
    }

    // Special monumental coexisting-tension treatment (e.g. Graduation + Missing Father):
    // Radiant golden soak-stain sky above vs brooding dark mineral lower abyss below!
    if (
      relationship === 'coexisting-tension' &&
      regions.length >= 2 &&
      compositionId !== 'passage' &&
      compositionId !== 'fracture' &&
      compositionId !== 'collision'
    ) {
      const isUpperLight = cy < 0.42;
      if (isUpperLight) {
        // Luminous Frankenthaler/Turner golden veil entering softly from upper-center & spilling off top-right!
        pushFlatWash(
          region,
          region.pigmentId,
          { x: 0.04, y: 0.34 },
          { x: 0.56, y: 0.14 },
          { x: 1.18, y: 0.2 },
          0.26,
          0.36,
          0.38,
          0.92,
          -1,
          0.36,
          0.34,
          0.18,
          0.38,
          0
        );
        pushBloom(region, 'focal', 'nickel_azo_gold', cx, cy, 0.28, 0.16, -0.14, 0.58, 0.88, 0.34, 0.3, 0.14, Math.PI * 0.5, 0.68);
        pushBloom(region, 'atmosphere', 'starlight_gold', cx + 0.16, cy - 0.04, 0.32, 0.2, -0.1, 0.3, 0.94, 0.16, 0.22, 0.24, Math.PI * 0.5, 0.5);
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx + 0.02,
            cy + 0.03,
            -0.2,
            0.42,
            -0.14,
            0.04,
            concentratePigment(washRgb, 0.16),
            washRgb,
            0.024,
            0.34,
            0.88,
            region.startT + 0.28,
            Math.min(0.88, region.endT),
            texRng,
            true
          )
        );
      } else {
        // Monumental brooding Zao Wou-Ki dark mineral abyss sweeping off left & bottom-right edges + drips!
        pushFlatWash(
          region,
          region.pigmentId,
          { x: -0.16, y: 0.72 },
          { x: 0.44, y: 0.64 },
          { x: 1.16, y: 0.88 },
          0.38,
          0.32,
          0.46,
          0.86,
          1,
          0.62,
          0.8,
          0.18,
          0.46,
          0
        );
        pushBloom(region, 'focal', altPigment, cx - 0.06, cy, 0.28, 0.18, 0.1, 0.6, 0.8, 0.64, 0.82, 0.14, -Math.PI * 0.52, 0.78);
        pushBloom(region, 'pool', deepPigment, cx - 0.14, cy + 0.06, 0.16, 0.12, -0.12, 0.82, 0.74, 0.72, 0.86, 0.24, -Math.PI * 0.45, 0.7);
        // Translucent gravity drips falling softly off the deep indigo edge
        pushDrip(region, cx - 0.16, cy + 0.04, 0.18, 0.006, deepRgb, 0.36, 0);
        pushDrip(region, cx + 0.02, cy + 0.06, 0.15, 0.005, inkRgb, 0.3, 0.3);
        // Quiet vertical weeping ink filaments rising gently toward the golden light above
        for (let k = 0; k < 4; k++) {
          const sx = clamp(cx - 0.22 + k * 0.13 + compRng.range(-0.02, 0.02), 0.1, 0.88);
          const sy = compRng.range(0.46, 0.58);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 10 }, (_, s) => {
              const u = s / 9;
              return { x: sx + Math.sin(u * Math.PI * 1.8 + k) * 0.01, y: sy + 0.28 * u };
            }),
            0.05
          );
          tendrils.push({
            id: tendrilId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            direction: 'weeping',
            spine: pts,
            crownIndex: 0,
            inkColor: inkRgb,
            haloColor: haloRgb,
            stemWidthNorm: 0.0022,
            haloRadiusNorm: 0.03,
            haloOpacity: 0.36,
            hasWisps: true,
            startT: clamp(region.startT + 0.34 + k * 0.04, 0.36, 0.76),
            endT: Math.min(0.94, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
      }
      return;
    }

    switch (compositionId) {
      case 'stillness': {
        // Agnes Martin / late Turner luminous minimalist veil:
        // Broad, gossamer horizontal atmospheric bands stretching gracefully across 55-78% width,
        // leaving ~65-72% glowing cotton paper! ZERO tendrils, ZERO splatters, ZERO heavy strokes!
        if (idx === 0) {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.06, y: cy + 0.02 },
            { x: 0.5, y: cy - 0.02 },
            { x: 0.94, y: cy + 0.01 },
            0.16,
            0.13,
            0.22,
            0.97,
            1,
            0.16,
            0.52,
            0.22,
            0.42,
            0
          );
          pushFlatWash(
            region,
            altPigment,
            { x: 0.18, y: cy + 0.08 },
            { x: 0.54, y: cy + 0.06 },
            { x: 0.88, y: cy + 0.09 },
            0.09,
            0.08,
            0.18,
            0.96,
            0,
            0.12,
            0.46,
            0.18,
            0.34,
            0.26
          );
        } else if (idx === 1) {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.16, y: cy - 0.02 },
            { x: 0.52, y: cy - 0.04 },
            { x: 0.86, y: cy },
            0.1,
            0.08,
            0.16,
            0.97,
            0,
            0.1,
            0.4,
            0.14,
            0.3,
            0.3
          );
        }
        break;
      }

      case 'solitude': {
        // Wu Guanzhong / Zen ink-wash architectural asymmetry:
        // Sweeping gossamer atmospheric mist bleeding off one corner, framing a deeply layered
        // sculptural focal mineral wash + 1-2 poetic calligraphic lines (~55-62% open liubai paper!).
        if (idx === 0) {
          const anchorLeft = cx < 0.5;
          // Gossamer atmospheric mist entering softly off the lower corner
          pushFlatWash(
            region,
            region.pigmentId,
            { x: anchorLeft ? -0.14 : 1.14, y: 0.92 },
            { x: anchorLeft ? 0.22 : 0.78, y: 0.68 },
            { x: anchorLeft ? 0.54 : 0.46, y: 0.54 },
            0.34,
            0.18,
            0.22,
            0.95,
            0,
            0.16,
            0.56,
            0.24,
            0.38,
            0
          );
          // Richly layered lost-and-found focal sculptural wash (found crisp top edge, lost misty base!)
          pushBloom(
            region,
            'focal',
            region.pigmentId,
            cx,
            cy,
            0.2,
            0.155,
            compRng.range(-0.22, 0.22),
            0.54,
            0.84,
            0.52,
            0.72,
            0.14,
            -Math.PI * 0.42,
            0.78
          );
          // Deep mineral interior chiaroscuro heart
          pushBloom(
            region,
            'pool',
            deepPigment,
            cx + (anchorLeft ? -0.04 : 0.04),
            cy + 0.02,
            0.095,
            0.075,
            compRng.range(-0.3, 0.3),
            0.72,
            0.76,
            0.58,
            0.78,
            0.26,
            -Math.PI * 0.35,
            0.68
          );
          // Single quiet Wu Guanzhong calligraphic accent line anchoring the focal space
          // (suppressed for inward-folding shame & guilt so they stay heavy and quiet)
          if (region.state !== 'shame' && region.state !== 'guilt') {
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                cx + (anchorLeft ? 0.06 : -0.06),
                cy - 0.04,
                anchorLeft ? -0.42 : -2.72,
                0.3,
                0.16 * (anchorLeft ? -1 : 1),
                0.05,
                inkRgb,
                washRgb,
                0.014,
                0.44,
                0.82,
                region.startT + 0.34,
                Math.min(0.88, region.endT),
                texRng,
                true
              )
            );
          }
        } else {
          // Distant subtle echo wash across open paper
          pushBloom(
            region,
            'atmosphere',
            region.pigmentId,
            cx,
            cy,
            0.15,
            0.11,
            0.12,
            0.32,
            0.92,
            0.26,
            0.58,
            0.22,
            Math.PI * 0.5,
            0.6
          );
        }
        break;
      }

      case 'horizon': {
        // Monumental J.M.W. Turner / Mark Rothko edge-to-edge layered horizontal bands!
        // Bleeds cleanly off BOTH left & right paper edges beneath a glowing upper cotton sky!
        // ZERO tendrils, ZERO splatters!
        if (idx === 0) {
          // Whisper-pale upper sky atmosphere grazing the horizon
          pushFlatWash(
            region,
            accentPigment,
            { x: -0.14, y: 0.44 },
            { x: 0.5, y: 0.4 },
            { x: 1.14, y: 0.45 },
            0.22,
            0.2,
            0.2,
            0.96,
            -1,
            0.16,
            0.44,
            0.18,
            0.35,
            0
          );
          // Primary sweeping horizon band with crisp found upper waterline & lost watery reflection below!
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.14, y: cy - 0.02 },
            { x: 0.48, y: cy - 0.05 },
            { x: 1.14, y: cy - 0.01 },
            0.24,
            0.28,
            0.52,
            0.88,
            1,
            0.58,
            0.68,
            0.2,
            0.62,
            0.12
          );
          // Deep luminous mineral horizon seam (chiaroscuro depth!)
          pushFlatWash(
            region,
            deepPigment,
            { x: -0.1, y: cy + 0.02 },
            { x: 0.52, y: cy + 0.0 },
            { x: 1.12, y: cy + 0.03 },
            0.09,
            0.11,
            0.58,
            0.78,
            1,
            0.66,
            0.74,
            0.28,
            0.68,
            0.24
          );
          // Lower atmospheric reflection glaze bleeding gently toward bottom edge
          pushFlatWash(
            region,
            altPigment,
            { x: -0.12, y: cy + 0.14 },
            { x: 0.46, y: cy + 0.17 },
            { x: 1.12, y: cy + 0.13 },
            0.22,
            0.18,
            0.34,
            0.94,
            0,
            0.22,
            0.58,
            0.26,
            0.48,
            0.32
          );
        } else {
          // Harmonious secondary horizontal stratum bleeding off both edges
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.12, y: cy },
            { x: 0.52, y: cy - 0.03 },
            { x: 1.12, y: cy + 0.02 },
            0.18,
            0.2,
            0.38,
            0.92,
            1,
            0.34,
            0.56,
            0.22,
            0.52,
            0.18
          );
        }
        break;
      }

      case 'descent': {
        // Zao Wou-Ki / Sumi-e brooding depth:
        // Heavy mineral washes sweeping across the ENTIRE lower half bleeding off bottom edges,
        // translucent gravity drips + quiet poetic weeping ink trails descending from the upper void!
        if (idx === 0) {
          // Brooding upper-mid atmospheric mist
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.12, y: 0.62 },
            { x: 0.44, y: 0.54 },
            { x: 1.12, y: 0.7 },
            0.34,
            0.3,
            0.38,
            0.9,
            1,
            0.48,
            0.76,
            0.16,
            0.46,
            0
          );
          // Heavy lower ground soak-stain bleeding off bottom edge!
          pushFlatWash(
            region,
            deepPigment,
            { x: -0.1, y: 0.86 },
            { x: 0.42, y: 0.78 },
            { x: 1.08, y: 0.92 },
            0.34,
            0.28,
            0.66,
            0.78,
            1,
            0.72,
            0.86,
            0.12,
            0.4,
            0.16
          );
          pushBloom(region, 'pool', deepPigment, cx, cy + 0.04, 0.22, 0.16, -0.12, 0.8, 0.76, 0.68, 0.86, 0.24, -Math.PI * 0.48, 0.76);
          pushBloom(region, 'accent', accentPigment, clamp(cx + 0.28, 0.22, 0.84), 0.74, 0.16, 0.12, 0.14, 0.56, 0.84, 0.48, 0.78, 0.3, -Math.PI * 0.5, 0.66);
          // Translucent gravity drips falling off the wet heavy ridge
          pushDrip(region, cx - 0.12, 0.62, 0.24, 0.007, deepRgb, 0.42, 0);
          pushDrip(region, cx + 0.08, 0.64, 0.2, 0.006, inkRgb, 0.34, 0.25);
          pushDrip(region, clamp(cx + 0.26, 0.2, 0.85), 0.68, 0.18, 0.005, deepRgb, 0.3, 0.5);
        } else {
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.24, 0.17, 0.12, 0.58, 0.84, 0.56, 0.78, 0.14, -Math.PI * 0.5, 0.72);
          pushDrip(region, cx, cy - 0.04, 0.18, 0.006, inkRgb, 0.34, 0.2);
        }

        // Delicate Sample 1 weeping vertical ink-bleed trails descending from the empty upper void
        const stemCount = idx === 0 ? 5 : 3;
        for (let k = 0; k < stemCount; k++) {
          const sx = clamp(
            (idx === 0 ? 0.16 : 0.54) + k * 0.11 + compRng.range(-0.02, 0.02),
            0.09,
            0.91
          );
          const sy = compRng.range(0.24, 0.48);
          const len = compRng.range(0.26, 0.42);
          const phase = texRng.range(0, Math.PI * 2);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 11 }, (_, s) => {
              const u = s / 10;
              return {
                x: sx + Math.sin(u * Math.PI * 2 + phase) * 0.012 + texRng.gaussian() * 0.002,
                y: sy + len * u,
              };
            }),
            0.05
          );
          tendrils.push({
            id: tendrilId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            direction: 'weeping',
            spine: pts,
            crownIndex: 0,
            inkColor: inkRgb,
            haloColor: haloRgb,
            stemWidthNorm: 0.0024,
            haloRadiusNorm: 0.036,
            haloOpacity: 0.44,
            hasWisps: true,
            startT: clamp(region.startT + 0.34 + k * 0.04, 0.36, 0.76),
            endT: Math.min(0.95, region.endT + 0.06),
            seed: texRng.int(1, 1_000_000),
          });
        }
        break;
      }

      case 'ascent': {
        // Georgia O'Keeffe / Zao Wou-Ki monumental diagonal upward surge:
        // Deep grounded anchor spilling off lower-left -> broad soaring hake washes lifting across 80%
        // of the canvas into luminous golden/lavender mist off upper-right!
        const liftAngle = -0.64 + compRng.range(-0.08, 0.08);
        if (idx === 0) {
          // Grounded darker diagonal soak-stain surge launching from beyond bottom-left edge
          pushFlatWash(
            region,
            deepPigment,
            { x: -0.1, y: 1.04 },
            { x: 0.28, y: 0.68 },
            { x: 0.64, y: 0.4 },
            0.34,
            0.2,
            0.54,
            0.84,
            -1,
            0.6,
            0.66,
            0.18,
            0.52,
            0
          );
          // Soaring sweeping mid-wash carrying light upward off upper-right edge!
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.04, y: 0.9 },
            { x: 0.5, y: 0.48 },
            { x: 1.12, y: 0.06 },
            0.28,
            0.36,
            0.44,
            0.9,
            1,
            0.36,
            0.48,
            0.22,
            0.48,
            0.14
          );
          pushBloom(region, 'focal', altPigment, 0.34, 0.64, 0.22, 0.13, liftAngle, 0.56, 0.82, 0.46, 0.54, 0.2, liftAngle - Math.PI * 0.5, 0.74);
        } else {
          // Luminous upper-right light spill bleeding off the top-right edge
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.38, y: 0.54 },
            { x: 0.72, y: 0.28 },
            { x: 1.12, y: -0.04 },
            0.24,
            0.34,
            0.46,
            0.9,
            -1,
            0.34,
            0.42,
            0.2,
            0.44,
            0.1
          );
          pushBloom(region, 'focal', accentPigment, cx, cy, 0.24, 0.15, liftAngle, 0.52, 0.88, 0.34, 0.38, 0.2, liftAngle + Math.PI * 0.5, 0.66);
        }

        // Dynamic upward calligraphic Zao Wou-Ki sweeps cutting through the rising mist
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            idx === 0 ? 0.36 : 0.68,
            idx === 0 ? 0.62 : 0.32,
            liftAngle,
            0.46,
            -0.16,
            0.05,
            mixRgb(inkRgb, deepRgb, 0.45),
            washRgb,
            0.024,
            0.44,
            0.84,
            region.startT + 0.26,
            Math.min(0.88, region.endT),
            texRng,
            true
          )
        );
        // Fine ascending light filaments lifting into the upper-right sky
        const riseCount = idx === 0 ? 3 : 2;
        for (let k = 0; k < riseCount; k++) {
          const bx = clamp(cx + (k - 1) * 0.08, 0.1, 0.86);
          const by = clamp(cy + 0.12, 0.28, 0.9);
          const hLen = compRng.range(0.28, 0.42);
          const lean = compRng.range(0.12, 0.2);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 10 }, (_, s) => {
              const u = s / 9;
              return { x: bx + lean * u + Math.sin(u * Math.PI) * 0.016, y: by - hLen * u };
            }),
            0.05
          );
          tendrils.push({
            id: tendrilId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            direction: 'ascending',
            spine: pts,
            crownIndex: pts.length - 1,
            inkColor: inkRgb,
            haloColor: haloRgb,
            stemWidthNorm: 0.0022,
            haloRadiusNorm: 0.032,
            haloOpacity: 0.38,
            hasWisps: true,
            startT: clamp(region.startT + 0.38 + k * 0.05, 0.42, 0.78),
            endT: Math.min(0.95, region.endT + 0.05),
            seed: texRng.int(1, 1_000_000),
          });
        }
        pushSplatterCloud(region, cx + 0.08, cy - 0.08, 0.22, 34, liftAngle);
        break;
      }

      case 'embrace': {
        // Georgia O'Keeffe / Helen Frankenthaler monumental curving soak-stain folds:
        // Lush, expansive curving translucent petals sweeping around a radiant warm heart (60-72% canvas!)
        // ZERO jagged angles, ZERO dry-brush, ZERO splatters, ZERO literal parentheses!
        if (idx === 0) {
          // Monumental outer curving rose/blush soak-stain sweeping from off bottom-left around the heart
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.08, y: 0.88 },
            { x: 0.46, y: 0.82 },
            { x: 0.92, y: 0.36 },
            0.34,
            0.26,
            0.36,
            0.92,
            -1,
            0.34,
            0.4,
            0.14,
            0.42,
            0
          );
          // Enveloping upper-left warm fold curving gently over the center
          pushFlatWash(
            region,
            accentPigment,
            { x: 0.08, y: 0.26 },
            { x: 0.52, y: 0.16 },
            { x: 0.96, y: 0.62 },
            0.26,
            0.3,
            0.32,
            0.92,
            1,
            0.3,
            0.36,
            0.12,
            0.38,
            0.12
          );
          // Deeply layered warm cradling mid-bloom & glowing intimate heart
          const isTenderEmbrace = region.state === 'tenderness';
          pushBloom(
            region,
            'focal',
            isTenderEmbrace ? 'rose_madder' : altPigment,
            cx - 0.02,
            cy + 0.02,
            0.24,
            0.2,
            -0.16,
            isTenderEmbrace ? 0.48 : 0.56,
            isTenderEmbrace ? 0.96 : 0.86,
            isTenderEmbrace ? 0.16 : 0.38,
            0.34,
            0.2,
            Math.PI * 0.65,
            isTenderEmbrace ? 0.36 : 0.66
          );
          pushBloom(
            region,
            'pool',
            isTenderEmbrace ? 'yellow_ochre' : deepPigment,
            cx + 0.02,
            cy,
            0.14,
            0.12,
            0.12,
            isTenderEmbrace ? 0.36 : 0.66,
            isTenderEmbrace ? 0.94 : 0.82,
            isTenderEmbrace ? 0.16 : 0.4,
            0.34,
            0.28,
            -Math.PI * 0.35,
            isTenderEmbrace ? 0.32 : 0.6
          );
          // Broad tender curving sable wash sweep cradling the warmth
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx - 0.02,
              cy + 0.15,
              -0.16,
              0.52,
              0.24,
              0.04,
              isTenderEmbrace ? washRgb : mixRgb(inkRgb, washRgb, 0.5),
              washRgb,
              0.046,
              isTenderEmbrace ? 0.18 : 0.3,
              0.94,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
        } else {
          // Nested glowing golden/rose warmth radiating inside the embrace
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.22, y: 0.58 },
            { x: 0.5, y: 0.44 },
            { x: 0.78, y: 0.54 },
            0.2,
            0.18,
            0.44,
            0.9,
            0,
            0.28,
            0.34,
            0.1,
            0.34,
            0.14
          );
          pushBloom(region, 'pool', region.pigmentId, cx, cy, 0.15, 0.13, 0.1, 0.64, 0.85, 0.36, 0.36, 0.24, Math.PI * 0.25, 0.55);
        }
        break;
      }

      case 'collision': {
        // Joan Mitchell / Franz Kline dramatic edge-to-edge diagonal clash!
        // Two huge opposing painterly surges slashing inward from opposite corners into a high-tension seam!
        // ZERO flower tendrils!
        const isLeftSurge = idx % 2 === 0;
        const surgeAngle = isLeftSurge ? 0.54 : -2.6;
        if (isLeftSurge) {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.12, y: 0.14 },
            { x: 0.26, y: 0.34 },
            { x: 0.6, y: 0.56 },
            0.36,
            0.22,
            0.62,
            0.56,
            1,
            0.88,
            0.78,
            0.34,
            0.72,
            0
          );
          pushFlatWash(
            region,
            deepPigment,
            { x: -0.06, y: 0.32 },
            { x: 0.28, y: 0.44 },
            { x: 0.54, y: 0.54 },
            0.2,
            0.14,
            0.76,
            0.48,
            -1,
            0.92,
            0.84,
            0.38,
            0.76,
            0.14
          );
          pushBloom(region, 'pool', deepPigment, 0.42, 0.46, 0.16, 0.11, 0.52, 0.84, 0.52, 0.9, 0.82, 0.2, 0.52, 0.82);
        } else {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 1.12, y: 0.86 },
            { x: 0.74, y: 0.66 },
            { x: 0.42, y: 0.44 },
            0.36,
            0.22,
            0.62,
            0.56,
            -1,
            0.88,
            0.78,
            0.34,
            0.72,
            0
          );
          pushFlatWash(
            region,
            deepPigment,
            { x: 1.06, y: 0.66 },
            { x: 0.72, y: 0.56 },
            { x: 0.46, y: 0.48 },
            0.2,
            0.14,
            0.76,
            0.48,
            1,
            0.92,
            0.84,
            0.38,
            0.76,
            0.14
          );
          pushBloom(region, 'pool', deepPigment, 0.58, 0.54, 0.16, 0.11, -0.52, 0.84, 0.52, 0.9, 0.82, 0.2, -2.62, 0.82);
        }

        // Fierce sweeping calligraphic slash driving into the collision seam
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            isLeftSurge ? 0.34 : 0.66,
            isLeftSurge ? 0.42 : 0.58,
            isLeftSurge ? 0.5 : -0.5,
            0.48,
            isLeftSurge ? 0.14 : -0.14,
            0.05,
            inkRgb,
            deepRgb,
            0.032,
            0.62,
            0.6,
            region.startT + 0.24,
            Math.min(0.84, region.endT),
            texRng,
            true
          )
        );

        // Forceful scumbled dry-brush drags slashing across the collision axis
        const isExasperationCollision = region.state === 'exasperation';
        const isAngerCollision = region.state === 'anger';
        const dryPerSide = isExasperationCollision ? 4 : 3;
        for (let k = 0; k < dryPerSide; k++) {
          const ang = isExasperationCollision
            ? (isLeftSurge ? 0.12 : -0.12) + compRng.range(-0.12, 0.12)
            : (isLeftSurge ? 0.48 : -0.48) + compRng.range(-0.2, 0.2);
          const len = compRng.range(0.36, 0.56);
          const scx = clamp(cx + (isLeftSurge ? 0.1 : -0.1) + compRng.range(-0.04, 0.04), 0.18, 0.82);
          const scy = clamp(cy + (k - 1) * 0.08, 0.16, 0.84);
          const dx = Math.cos(ang) * len * 0.5;
          const dy = Math.sin(ang) * len * 0.5;
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: scx - dx, y: scy - dy },
              { x: scx - dy * 0.14, y: scy + dx * 0.14 },
              { x: scx + dx, y: scy + dy },
            ],
            0.06
          );
          dryBrushes.push({
            id: dryId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            start: s,
            control: c,
            end: e,
            color: inkRgb,
            widthNorm: compRng.range(0.048, isExasperationCollision ? 0.092 : 0.082),
            bristles: isExasperationCollision ? 19 : 16,
            opacity: compRng.range(0.3, isExasperationCollision ? 0.5 : 0.46),
            startT: clamp(region.startT + 0.28 + k * 0.06, 0.32, 0.74),
            endT: Math.min(0.9, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        if (!isExasperationCollision) {
          pushDrip(region, isLeftSurge ? 0.44 : 0.56, 0.52, 0.22, 0.006, deepRgb, 0.42, 0.2);
        }
        const collisionSplatterCount = isExasperationCollision
          ? idx === 0
            ? 24
            : 16
          : isAngerCollision
            ? idx === 0
              ? 175
              : 120
            : idx === 0
              ? 140
              : 95;
        pushSplatterCloud(region, 0.5, 0.5, 0.32, collisionSplatterCount, surgeAngle);
        break;
      }

      case 'eruption': {
        // Joan Mitchell / Kandinsky / Sample 2 exhilarating painterly burst (68-82% presence!):
        // Expansive asymmetric sweeping soak-stain waves + velvety ruby/gold/rose pools + joyful spray (ZERO pinwheel spokes!)
        if (idx === 0) {
          // Broad diagonal exuberant sweep surging from off lower-left across the heart toward upper-right
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.12, y: 0.78 },
            { x: 0.44, y: 0.44 },
            { x: 1.14, y: 0.18 },
            0.34,
            0.4,
            0.44,
            0.86,
            1,
            0.46,
            0.42,
            0.22,
            0.46,
            0
          );
          // Warm golden-coral counter-wave sweeping up from center-bottom toward upper-left
          pushFlatWash(
            region,
            accentPigment,
            { x: 0.08, y: 0.16 },
            { x: 0.48, y: 0.5 },
            { x: 0.94, y: 0.94 },
            0.24,
            0.34,
            0.38,
            0.88,
            -1,
            0.42,
            0.44,
            0.18,
            0.42,
            0.1
          );
          // Asymmetric vibrant Sample-2 velvet wet-in-wet blooms & glowing golden/rose pools!
          pushBloom(region, 'pool', deepPigment, cx - 0.06, cy + 0.03, 0.16, 0.14, 0.2, 0.86, 0.78, 0.58, 0.42, 0.12, -0.4, 0.62);
          pushBloom(region, 'focal', region.pigmentId, cx + 0.14, cy - 0.12, 0.22, 0.17, -0.4, 0.56, 0.84, 0.46, 0.38, 0.18, 0.6, 0.68);
          pushBloom(region, 'focal', 'quinacridone_gold', cx - 0.22, cy - 0.06, 0.2, 0.16, 0.35, 0.52, 0.86, 0.4, 0.36, 0.22, 2.2, 0.64);
          pushBloom(region, 'accent', 'viridian_sage', cx + 0.22, cy + 0.18, 0.15, 0.12, -0.3, 0.5, 0.84, 0.48, 0.72, 0.26, -1.1, 0.7);

          // Expressive Sample-2 contrasting sage & crimson curved calligraphic sable arcs
          for (let k = 0; k < 3; k++) {
            const ang = [-0.55, 2.35, 0.75][k] + compRng.range(-0.2, 0.2);
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                cx + Math.cos(ang) * 0.18,
                cy + Math.sin(ang) * 0.14,
                ang,
                0.38,
                0.2 * (k % 2 === 0 ? 1 : -1),
                0.06,
                k === 0 ? hexToRgb(pal.accents[0]) : inkRgb,
                washRgb,
                0.028,
                0.48,
                0.82,
                region.startT + 0.24 + k * 0.06,
                Math.min(0.88, region.endT),
                texRng,
                true
              )
            );
          }
          pushDrip(region, cx - 0.06, cy + 0.1, 0.22, 0.006, deepRgb, 0.36, 0.15);
          pushSplatterCloud(region, cx, cy, 0.44, 340);
        } else {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: cx - 0.22, y: cy + 0.14 },
            { x: cx, y: cy - 0.04 },
            { x: cx + 0.28, y: cy - 0.18 },
            0.24,
            0.3,
            0.46,
            0.86,
            1,
            0.44,
            0.44,
            0.2,
            0.44,
            0.08
          );
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.2, 0.15, compRng.range(-0.6, 0.6), 0.56, 0.82, 0.5, 0.42, 0.14, 0.3, 0.68);
          pushSplatterCloud(region, cx, cy, 0.32, 140);
        }
        break;
      }

      case 'labyrinth': {
        // Cy Twombly / Zao Wou-Ki turbulent anxious storm:
        // Deeply layered overlapping stormy washes spanning 55-70% of canvas + dense sweeping
        // calligraphic loops + scumbled dry-brush tension + nervous tangled ink currents!
        if (idx === 0) {
          // Brooding sweeping storm under-wash coiling across center
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.06, y: 0.64 },
            { x: 0.46, y: 0.22 },
            { x: 0.92, y: 0.58 },
            0.28,
            0.26,
            0.42,
            0.72,
            1,
            0.76,
            0.78,
            0.28,
            0.62,
            0
          );
          pushFlatWash(
            region,
            deepPigment,
            { x: 0.86, y: 0.34 },
            { x: 0.46, y: 0.78 },
            { x: 0.14, y: 0.42 },
            0.22,
            0.2,
            0.52,
            0.62,
            -1,
            0.84,
            0.82,
            0.32,
            0.68,
            0.14
          );
        }
        const eddyCount = idx === 0 ? 3 : 2;
        for (let k = 0; k < eddyCount; k++) {
          const ang = (k / eddyCount) * Math.PI * 2 + compRng.range(-0.4, 0.4);
          const dist = compRng.range(0.05, 0.16);
          pushBloom(
            region,
            k === 0 ? 'pool' : 'focal',
            k % 2 === 0 ? region.pigmentId : deepPigment,
            cx + Math.cos(ang) * dist,
            cy + Math.sin(ang) * dist,
            0.14,
            0.115,
            compRng.range(-0.8, 0.8),
            0.58,
            0.58,
            0.88,
            0.78,
            k * 0.1,
            ang,
            0.82
          );
        }

        // Scumbled dry-brush tension drags cutting across the turbulent eddies
        const [ds, dc, de] = fitCurveWithinMargin(
          [
            { x: cx - 0.24, y: cy + 0.12 },
            { x: cx + 0.02, y: cy - 0.08 },
            { x: cx + 0.24, y: cy - 0.06 },
          ],
          0.08
        );
        dryBrushes.push({
          id: dryId++,
          regionId: region.id,
          emotion: region.emotion,
          arcPosition: moment.position,
          start: ds,
          control: dc,
          end: de,
          color: inkRgb,
          widthNorm: 0.052,
          bristles: 15,
          opacity: 0.34,
          startT: region.startT + 0.24,
          endT: Math.min(0.86, region.endT),
          seed: texRng.int(1, 1_000_000),
        });

        // Bold sweeping calligraphic loops + fine tangled Cy Twombly ink currents
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx,
            cy,
            compRng.range(-Math.PI, Math.PI),
            0.38,
            0.26 * (idx % 2 === 0 ? 1 : -1),
            0.11,
            inkRgb,
            deepRgb,
            0.022,
            0.48,
            0.66,
            region.startT + 0.24,
            Math.min(0.84, region.endT),
            texRng,
            true
          )
        );
        const loopCount = idx === 0 ? 9 : 5;
        for (let k = 0; k < loopCount; k++) {
          const startAng = compRng.range(0, Math.PI * 2);
          const sweep = compRng.range(2.4, 4.6) * (k % 2 === 0 ? 1 : -1);
          const rStart = compRng.range(0.06, 0.2);
          const rEnd = compRng.range(0.12, 0.3);
          const lcx = cx + compRng.range(-0.1, 0.1);
          const lcy = cy + compRng.range(-0.09, 0.09);
          const steps = 18;
          const rawLoop: Point2D[] = [];
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const a = startAng + sweep * u;
            const rad = rStart + (rEnd - rStart) * u + Math.sin(u * Math.PI * 4) * 0.015;
            rawLoop.push({
              x: lcx + Math.cos(a) * rad,
              y: lcy + Math.sin(a) * rad * 0.86,
            });
          }
          tendrils.push({
            id: tendrilId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            direction: 'trembling',
            spine: fitCurveWithinMargin(rawLoop, 0.07),
            crownIndex: rawLoop.length - 1,
            inkColor: k % 3 === 0 ? hexToRgb(pal.accents[0]) : inkRgb,
            haloColor: haloRgb,
            stemWidthNorm: 0.0022,
            haloRadiusNorm: 0.004,
            haloOpacity: 0,
            hasWisps: false,
            startT: clamp(region.startT + 0.26 + k * 0.03, 0.28, 0.78),
            endT: Math.min(0.95, region.endT + 0.06),
            seed: texRng.int(1, 1_000_000),
          });
        }
        break;
      }

      case 'constellation': {
        // Paul Klee / Zao Wou-Ki nocturnal cosmos:
        // Sweeping twilight nebula veil diagonally across the sheet, illuminated by varied-scale
        // glowing watercolor orbs, feathery spore halos, fine starlight mist & delicate threads!
        if (idx === 0) {
          // Deep luminous twilight nebula sweep bleeding diagonally off corners
          pushFlatWash(
            region,
            'twilight_ultramarine',
            { x: -0.14, y: 0.86 },
            { x: 0.46, y: 0.44 },
            { x: 1.12, y: 0.08 },
            0.42,
            0.36,
            0.34,
            0.94,
            0,
            0.22,
            0.84,
            0.2,
            0.4,
            0
          );
          pushFlatWash(
            region,
            'phthalo_teal',
            { x: 0.08, y: 0.76 },
            { x: 0.56, y: 0.52 },
            { x: 1.08, y: 0.28 },
            0.24,
            0.26,
            0.26,
            0.94,
            1,
            0.24,
            0.52,
            0.16,
            0.34,
            0.12
          );
        }
        const ptsForRegion = idx === 0 ? 4 : 3;
        const localPoints: Point2D[] = [];
        for (let k = 0; k < ptsForRegion; k++) {
          let chosen: Point2D | null = null;
          for (let attempt = 0; attempt < 28; attempt++) {
            const px = clamp(cx + compRng.range(-0.26, 0.26), 0.1, 0.9);
            const py = clamp(cy + compRng.range(-0.26, 0.26), 0.1, 0.86);
            const tooClose = constellationCenters.some((c) => Math.hypot(c.x - px, c.y - py) < 0.145);
            if (!tooClose) {
              chosen = { x: px, y: py };
              break;
            }
          }
          if (!chosen) continue;
          constellationCenters.push(chosen);
          localPoints.push(chosen);

          const ptR = compRng.range(0.042, 0.078);
          const ptPigment = k === 0 ? region.pigmentId : k === 1 ? accentPigment : altPigment;
          pushBloom(
            region,
            k === 0 ? 'pool' : 'focal',
            ptPigment,
            chosen.x,
            chosen.y,
            ptR,
            ptR * compRng.range(0.86, 1.14),
            compRng.range(-0.5, 0.5),
            0.7,
            0.84,
            0.46,
            0.74,
            0.14 + k * 0.1,
            undefined,
            0.5,
            9
          );

          if (k < 2) {
            const stemH = compRng.range(0.11, 0.19);
            const pts = fitCurveWithinMargin(
              Array.from({ length: 8 }, (_, s) => {
                const u = s / 7;
                return { x: chosen!.x + Math.sin(u * Math.PI) * 0.01, y: chosen!.y + stemH * u };
              }),
              0.06
            );
            tendrils.push({
              id: tendrilId++,
              regionId: region.id,
              emotion: region.emotion,
              arcPosition: moment.position,
              direction: 'ascending',
              spine: pts,
              crownIndex: 0,
              inkColor: inkRgb,
              haloColor: haloRgb,
              stemWidthNorm: 0.0018,
              haloRadiusNorm: 0.032,
              haloOpacity: 0.42,
              hasWisps: true,
              startT: clamp(region.startT + 0.34 + k * 0.08, 0.36, 0.78),
              endT: Math.min(0.95, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
        }
        for (const p of localPoints) {
          pushSplatterCloud(region, p.x, p.y, 0.15, 22);
        }
        break;
      }

      case 'fracture': {
        // Clyfford Still / Franz Kline monumental split:
        // Two massive edge-bleeding deeply layered fields spanning left & right edges, violently
        // torn apart by a stark raw cotton-paper diagonal fissure lined with dark capillary rims!
        const isLeftHalf = cx < 0.5;
        if (isLeftHalf) {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.14, y: 0.24 },
            { x: 0.2, y: 0.46 },
            { x: 0.54, y: 0.74 },
            0.44,
            0.38,
            0.58,
            0.64,
            1,
            0.84,
            0.8,
            0.26,
            0.62,
            0
          );
          pushFlatWash(
            region,
            deepPigment,
            { x: -0.1, y: 0.76 },
            { x: 0.22, y: 0.64 },
            { x: 0.5, y: 0.52 },
            0.32,
            0.26,
            0.72,
            0.54,
            -1,
            0.9,
            0.84,
            0.3,
            0.68,
            0.14
          );
          pushBloom(region, 'pool', deepPigment, 0.38, cy, 0.2, 0.22, -0.2, 0.8, 0.54, 0.94, 0.84, 0.2, 0, 0.82);
          pushDrip(region, 0.43, cy + 0.08, 0.24, 0.006, deepRgb, 0.44, 0.25);
        } else {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 1.14, y: 0.72 },
            { x: 0.8, y: 0.5 },
            { x: 0.46, y: 0.28 },
            0.44,
            0.38,
            0.58,
            0.64,
            -1,
            0.84,
            0.8,
            0.26,
            0.62,
            0
          );
          pushFlatWash(
            region,
            deepPigment,
            { x: 1.1, y: 0.26 },
            { x: 0.78, y: 0.38 },
            { x: 0.5, y: 0.52 },
            0.32,
            0.26,
            0.72,
            0.54,
            1,
            0.9,
            0.84,
            0.3,
            0.68,
            0.14
          );
          pushBloom(region, 'pool', deepPigment, 0.62, cy, 0.2, 0.22, 0.2, 0.8, 0.54, 0.94, 0.84, 0.2, Math.PI, 0.82);
          pushDrip(region, 0.57, cy + 0.06, 0.22, 0.006, deepRgb, 0.44, 0.25);
        }

        for (let k = 0; k < 2; k++) {
          const edgeX = isLeftHalf ? 0.44 : 0.56;
          const outDir = isLeftHalf ? Math.PI + compRng.range(-0.35, 0.35) : compRng.range(-0.35, 0.35);
          const len = compRng.range(0.24, 0.38);
          const sy = clamp(cy + (k === 0 ? -0.14 : 0.14), 0.18, 0.82);
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: edgeX, y: sy },
              { x: edgeX + Math.cos(outDir) * len * 0.5, y: sy + Math.sin(outDir) * len * 0.5 + 0.03 },
              { x: edgeX + Math.cos(outDir) * len, y: sy + Math.sin(outDir) * len },
            ],
            0.06
          );
          dryBrushes.push({
            id: dryId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            start: s,
            control: c,
            end: e,
            color: inkRgb,
            widthNorm: compRng.range(0.044, 0.068),
            bristles: 15,
            opacity: 0.4,
            startT: clamp(region.startT + 0.3 + k * 0.08, 0.34, 0.74),
            endT: Math.min(0.9, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        pushSplatterCloud(
          region,
          cx,
          cy,
          0.24,
          region.state === 'exasperation' ? 18 : region.state === 'anger' ? 92 : 52
        );
        break;
      }

      case 'passage':
      default: {
        // Frankenthaler / Zao Wou-Ki Monumental Panoramic Narrative (DIRECTLY FIXING "3 floating dabs"!):
        // Sweeping unified atmospheric ground + interlocking edge-bleeding territories + 4-stop chiaroscuro
        // value contrast + lost-and-found edges + expressive calligraphic rhythm!
        const isLeftSlot = cx < 0.36;
        const isRightSlot = cx > 0.64;
        const isAnxiousPhase = region.emotion === 'anxiety' || region.state === 'overwhelm';
        const isAngerPhase = region.state === 'anger';
        const isExasperationPhase = region.state === 'exasperation';
        const isFrustratedPhase =
          !isAngerPhase &&
          !isExasperationPhase &&
          (region.emotion === 'frustration' || region.state === 'tension');
        const isHighFrictionPhase =
          isAnxiousPhase ||
          isFrustratedPhase ||
          isAngerPhase ||
          isExasperationPhase ||
          region.state === 'envy';
        const isCalmPhase =
          region.emotion === 'calm' ||
          region.state === 'stillness' ||
          region.state === 'relief' ||
          region.state === 'tenderness';
        const isFatiguePhase = region.state === 'fatigue';

        // 1. Overarching panoramic atmospheric ground veil on the first painted region to unite the sheet!
        if (idx === 0) {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.14, y: 0.64 },
            { x: 0.48, y: 0.5 },
            { x: 1.14, y: 0.44 },
            0.44,
            0.38,
            0.2,
            0.96,
            0,
            0.14,
            0.52,
            0.22,
            0.44,
            0
          );
        }

        // 2. Sculptural edge-bleeding territory wash for THIS phase (NEVER a tiny isolated round dot!)
        if (isLeftSlot) {
          // Enters monumentally off the left edge and sweeps organically toward center-sheet
          pushFlatWash(
            region,
            region.pigmentId,
            { x: -0.14, y: cy + 0.14 },
            { x: 0.14, y: cy - 0.04 },
            { x: 0.46, y: cy + 0.02 },
            0.42,
            0.26,
            isCalmPhase ? 0.38 : 0.5,
            isHighFrictionPhase ? 0.64 : 0.86,
            1,
            isHighFrictionPhase ? 0.78 : 0.46,
            0.66,
            0.24,
            0.58,
            0.04
          );
          pushBloom(
            region,
            'focal',
            altPigment,
            cx - 0.02,
            cy + 0.02,
            0.22,
            0.18,
            -0.24,
            0.54,
            isHighFrictionPhase ? 0.62 : 0.84,
            0.56,
            0.7,
            0.14,
            0.35,
            0.76
          );
        } else if (isRightSlot) {
          // Opens expansively from center-right and spills luminously off the right edge!
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.54, y: cy + 0.08 },
            { x: 0.82, y: cy - 0.08 },
            { x: 1.16, y: cy - 0.02 },
            0.28,
            0.46,
            isCalmPhase ? 0.4 : 0.52,
            isHighFrictionPhase ? 0.62 : 0.9,
            -1,
            isHighFrictionPhase ? 0.8 : 0.38,
            0.58,
            0.22,
            0.52,
            0.06
          );
          pushBloom(
            region,
            isCalmPhase ? 'atmosphere' : 'focal',
            altPigment,
            cx + 0.04,
            cy,
            0.25,
            0.19,
            0.18,
            isCalmPhase ? 0.42 : 0.56,
            isCalmPhase ? 0.92 : 0.84,
            0.4,
            0.62,
            0.16,
            Math.PI * 0.75,
            0.72
          );
          // Warm glowing accent wash tucked softly toward the far right light
          pushBloom(
            region,
            'accent',
            accentPigment,
            clamp(cx + 0.1, 0.65, 0.94),
            cy - 0.08,
            0.16,
            0.12,
            -0.18,
            0.42,
            0.9,
            0.26,
            0.44,
            0.28,
            -Math.PI * 0.3,
            0.6
          );
        } else {
          // Sculptural central transition mass interlocking wet-into-wet with left & right!
          pushFlatWash(
            region,
            region.pigmentId,
            { x: 0.26, y: cy + 0.14 },
            { x: 0.5, y: cy - 0.06 },
            { x: 0.76, y: cy + 0.04 },
            0.24,
            0.3,
            0.52,
            isFatiguePhase ? 0.86 : 0.82,
            1,
            0.54,
            0.7,
            0.22,
            0.54,
            0.06
          );
          pushBloom(
            region,
            'focal',
            altPigment,
            cx,
            cy,
            0.22,
            0.17,
            -0.16,
            0.58,
            0.82,
            0.52,
            0.72,
            0.16,
            -Math.PI * 0.45,
            0.78
          );
        }

        // 3. Deep Chiaroscuro Anchor + Expressive Phase-Specific Brushwork (Zao Wou-Ki / Wu Guanzhong)
        if (isFatiguePhase) {
          pushBloom(region, 'pool', deepPigment, cx - 0.02, cy + 0.05, 0.16, 0.11, -0.08, 0.74, 0.8, 0.56, 0.8, 0.24, -Math.PI * 0.5, 0.74);
          pushDrip(region, cx - 0.03, cy + 0.08, 0.16, 0.005, deepRgb, 0.32, 0.25);
        } else if (isAnxiousPhase) {
          pushBloom(region, 'pool', deepPigment, cx, cy + 0.02, 0.14, 0.12, -0.25, 0.78, 0.54, 0.88, 0.82, 0.2, -0.4, 0.84);
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy,
              -0.45,
              0.3,
              0.24,
              0.1,
              inkRgb,
              deepRgb,
              0.02,
              0.5,
              0.66,
              region.startT + 0.24,
              Math.min(0.86, region.endT),
              texRng,
              true
            )
          );
          for (let k = 0; k < 4; k++) {
            const ang = compRng.range(-Math.PI * 0.8, -Math.PI * 0.1);
            const rawLoop = Array.from({ length: 14 }, (_, s) => {
              const u = s / 13;
              return {
                x: cx + (k - 1.5) * 0.045 + Math.cos(ang) * 0.2 * u + Math.sin(u * Math.PI * 3.4) * 0.016,
                y: cy + 0.06 + Math.sin(ang) * 0.18 * u + Math.cos(u * Math.PI * 2.5) * 0.012,
              };
            });
            tendrils.push({
              id: tendrilId++,
              regionId: region.id,
              emotion: region.emotion,
              arcPosition: moment.position,
              direction: 'trembling',
              spine: fitCurveWithinMargin(rawLoop, 0.07),
              crownIndex: rawLoop.length - 1,
              inkColor: inkRgb,
              haloColor: haloRgb,
              stemWidthNorm: 0.002,
              haloRadiusNorm: 0.004,
              haloOpacity: 0,
              hasWisps: false,
              startT: clamp(region.startT + 0.28 + k * 0.045, 0.3, 0.78),
              endT: Math.min(0.92, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
        } else if (isAngerPhase) {
          // Scorching oxblood/ruby/slate slash + high-contrast capillary pool + intense directional spray
          pushBloom(region, 'pool', deepPigment, cx, cy, 0.16, 0.12, -0.52, 0.86, 0.46, 0.95, 0.84, 0.18, -0.52, 0.86);
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy,
              -0.52,
              0.42,
              0.14 * (idx % 2 === 0 ? 1 : -1),
              0.05,
              inkRgb,
              deepRgb,
              0.032,
              0.66,
              0.56,
              region.startT + 0.22,
              Math.min(0.86, region.endT),
              texRng,
              true
            )
          );
          const [as, ac, ae] = fitCurveWithinMargin(
            [
              { x: cx - 0.18, y: cy + 0.13 },
              { x: cx, y: cy - 0.02 },
              { x: cx + 0.2, y: cy - 0.13 },
            ],
            0.07
          );
          dryBrushes.push({
            id: dryId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            start: as,
            control: ac,
            end: ae,
            color: inkRgb,
            widthNorm: 0.06,
            bristles: 16,
            opacity: 0.44,
            startT: region.startT + 0.26,
            endT: Math.min(0.88, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
          pushSplatterCloud(region, cx, cy, 0.28, 86, -0.52);
        } else if (isExasperationPhase) {
          // Heavy, dry grinding burnt-sienna/sepia/slate friction drags (ZERO fiery crimson spray!)
          pushFlatWash(
            region,
            altPigment,
            { x: cx - 0.22, y: cy + 0.04 },
            { x: cx, y: cy - 0.02 },
            { x: cx + 0.24, y: cy + 0.05 },
            0.18,
            0.16,
            0.54,
            0.48,
            1,
            0.78,
            0.88,
            0.72,
            0.88,
            0.16
          );
          for (let g = 0; g < 2; g++) {
            const gy = cy + (g === 0 ? -0.05 : 0.06);
            const [es, ec, ee] = fitCurveWithinMargin(
              [
                { x: cx - 0.2, y: gy + 0.02 },
                { x: cx, y: gy - 0.015 },
                { x: cx + 0.21, y: gy + 0.015 },
              ],
              0.07
            );
            dryBrushes.push({
              id: dryId++,
              regionId: region.id,
              emotion: region.emotion,
              arcPosition: moment.position,
              start: es,
              control: ec,
              end: ee,
              color: g === 0 ? inkRgb : washRgb,
              widthNorm: 0.064,
              bristles: 19,
              opacity: 0.42,
              startT: clamp(region.startT + 0.24 + g * 0.08, 0.26, 0.74),
              endT: Math.min(0.88, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
          pushSplatterCloud(region, cx, cy, 0.2, 16);
        } else if (isFrustratedPhase) {
          pushBloom(region, 'pool', deepPigment, cx, cy, 0.16, 0.12, -0.46, 0.8, 0.5, 0.9, 0.84, 0.2, -0.46, 0.84);
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: cx - 0.16, y: cy + 0.12 },
              { x: cx + 0.01, y: cy - 0.03 },
              { x: cx + 0.18, y: cy - 0.12 },
            ],
            0.07
          );
          dryBrushes.push({
            id: dryId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            start: s,
            control: c,
            end: e,
            color: inkRgb,
            widthNorm: 0.056,
            bristles: 15,
            opacity: 0.38,
            startT: region.startT + 0.26,
            endT: Math.min(0.88, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        } else if (!isCalmPhase) {
          // Deep mineral focal accent + lyrical calligraphic gesture unifying the wash
          pushBloom(
            region,
            'pool',
            deepPigment,
            cx + compRng.range(-0.05, 0.05),
            cy + compRng.range(-0.04, 0.04),
            0.12,
            0.095,
            compRng.range(-0.4, 0.4),
            0.72,
            0.76,
            0.58,
            0.68,
            0.22,
            compRng.range(-Math.PI, Math.PI),
            0.72
          );
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy - 0.02,
              compRng.range(-0.55, 0.35),
              0.34,
              compRng.range(0.12, 0.22) * (idx % 2 === 0 ? 1 : -1),
              0.05,
              mixRgb(inkRgb, deepRgb, 0.4),
              washRgb,
              0.022,
              0.42,
              0.82,
              region.startT + 0.28,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
          if (region.emotion === 'excitement' || region.emotion === 'joy' || region.emotion === 'wonder') {
            pushSplatterCloud(region, cx, cy, 0.24, 65);
          }
        } else if (region.state !== 'tenderness') {
          // Quiet horizontal calligraphic breeze accent across calm opening
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.02,
              cy + 0.04,
              -0.06,
              0.36,
              0.06,
              0.03,
              mixRgb(inkRgb, washRgb, 0.55),
              washRgb,
              0.016,
              0.28,
              0.9,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
        }
        break;
      }
    }

    // =========================================================================
    // COWEN & KELTNER STATE-SPECIFIC MINERAL & BRUSH CHOREOGRAPHY (v5)
    // Ensures distinct states never share identical wash geometry or texture!
    // =========================================================================
    if (compositionId !== 'stillness' && compositionId !== 'constellation') {
      switch (region.state) {
        case 'exasperation': {
          // Extra heavy dry scumbled paper-tooth drag when exasperation appears outside passage
          if (compositionId !== 'passage') {
            pushFlatWash(
              region,
              'burnt_sienna',
              { x: cx - 0.24, y: cy + 0.03 },
              { x: cx, y: cy - 0.02 },
              { x: cx + 0.24, y: cy + 0.04 },
              0.2,
              0.17,
              0.52,
              0.46,
              1,
              0.76,
              0.9,
              0.76,
              0.9,
              0.18
            );
            const [es, ec, ee] = fitCurveWithinMargin(
              [
                { x: cx - 0.22, y: cy + 0.04 },
                { x: cx, y: cy - 0.01 },
                { x: cx + 0.22, y: cy + 0.03 },
              ],
              0.07
            );
            dryBrushes.push({
              id: dryId++,
              regionId: region.id,
              emotion: region.emotion,
              arcPosition: moment.position,
              start: es,
              control: ec,
              end: ee,
              color: inkRgb,
              widthNorm: 0.066,
              bristles: 19,
              opacity: 0.44,
              startT: region.startT + 0.3,
              endT: Math.min(0.9, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
          break;
        }

        case 'anger': {
          // Extra scorching crimson/slate capillary slash & flung spray outside collision/passage
          if (compositionId !== 'collision' && compositionId !== 'passage') {
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                cx,
                cy,
                -0.54,
                0.42,
                0.15,
                0.04,
                inkRgb,
                getPigment('oxblood_crimson').previewRgb,
                0.032,
                0.66,
                0.54,
                region.startT + 0.24,
                Math.min(0.86, region.endT),
                texRng,
                true
              )
            );
            pushSplatterCloud(region, cx, cy, 0.28, 72, -0.54);
          }
          break;
        }

        case 'shame':
        case 'guilt': {
          // Inward-contracting dense dark umber/indigo core with quiet gravity & wide surrounding air
          pushBloom(
            region,
            'pool',
            region.state === 'shame' ? 'sepia_umber' : 'natural_indigo',
            cx,
            cy + 0.02,
            0.13,
            0.11,
            0.12,
            0.84,
            0.68,
            0.76,
            0.9,
            0.22,
            Math.PI * 0.5,
            0.44
          );
          pushDrip(region, cx - 0.02, cy + 0.05, 0.13, 0.0045, deepRgb, 0.32, 0.2);
          break;
        }

        case 'disappointment': {
          // Deflated downward-tapering slump in muted Prussian Steel -> Sepia Umber with soft fading edge
          pushFlatWash(
            region,
            'prussian_steel',
            { x: cx - 0.16, y: cy - 0.09 },
            { x: cx + 0.02, y: cy + 0.02 },
            { x: cx + 0.2, y: cy + 0.18 },
            0.22,
            0.09,
            0.42,
            0.93,
            -1,
            0.24,
            0.72,
            0.18,
            0.42,
            0.14
          );
          pushBloom(
            region,
            'atmosphere',
            'sepia_umber',
            cx + 0.08,
            cy + 0.1,
            0.16,
            0.11,
            0.28,
            0.34,
            0.94,
            0.2,
            0.66,
            0.26,
            Math.PI * 0.4,
            0.46
          );
          pushDrip(region, cx + 0.04, cy + 0.08, 0.14, 0.0045, deepRgb, 0.24, 0.3);
          break;
        }

        case 'tenderness': {
          // Ultra-translucent staining Rose Madder + whisper-pale Yellow Ochre enveloping embrace with lost edges
          pushFlatWash(
            region,
            'rose_madder',
            { x: cx - 0.24, y: cy + 0.12 },
            { x: cx, y: cy - 0.08 },
            { x: cx + 0.24, y: cy + 0.08 },
            0.28,
            0.26,
            0.44,
            0.97,
            0,
            0.14,
            0.26,
            0.04,
            0.22,
            0.12
          );
          pushBloom(
            region,
            'atmosphere',
            'yellow_ochre',
            cx + 0.04,
            cy - 0.03,
            0.18,
            0.15,
            -0.1,
            0.24,
            0.96,
            0.12,
            0.26,
            0.22,
            Math.PI * 0.25,
            0.3
          );
          break;
        }

        case 'envy': {
          // Taut, asymmetric Viridian Sage + Payne's Slate sharp-edged tension wedge + crisp fine tension stroke
          pushFlatWash(
            region,
            'viridian_sage',
            { x: cx - 0.18, y: cy + 0.12 },
            { x: cx + 0.02, y: cy - 0.06 },
            { x: cx + 0.22, y: cy - 0.14 },
            0.16,
            0.24,
            0.54,
            0.44,
            1,
            0.94,
            0.78,
            0.26,
            0.62,
            0.12
          );
          pushBloom(
            region,
            'pool',
            'paynes_slate',
            cx + 0.06,
            cy - 0.02,
            0.12,
            0.085,
            -0.42,
            0.72,
            0.46,
            0.94,
            0.82,
            0.22,
            -0.42,
            0.9
          );
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.02,
              cy,
              -0.46,
              0.36,
              0.1,
              0.02,
              inkRgb,
              getPigment('viridian_sage').previewRgb,
              0.014,
              0.56,
              0.52,
              region.startT + 0.28,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
          break;
        }

        case 'pride': {
          // Grounded Yellow Ochre base rising into luminous expanding Quinacridone Gold lift
          pushFlatWash(
            region,
            'quinacridone_gold',
            { x: cx - 0.16, y: cy + 0.14 },
            { x: cx, y: cy - 0.02 },
            { x: cx + 0.22, y: cy - 0.2 },
            0.18,
            0.3,
            0.5,
            0.86,
            1,
            0.42,
            0.44,
            0.16,
            0.46,
            0.12
          );
          pushBloom(
            region,
            'focal',
            'yellow_ochre',
            cx - 0.04,
            cy + 0.06,
            0.16,
            0.12,
            -0.36,
            0.62,
            0.82,
            0.46,
            0.58,
            0.2,
            -0.36,
            0.64
          );
          break;
        }

        case 'relief': {
          // Receding pale Prussian Steel mist opening wide into luminous Cerulean Blue + Viridian Sage exhale
          pushBloom(
            region,
            'atmosphere',
            'prussian_steel',
            clamp(cx - 0.16, 0.08, 0.78),
            cy + 0.04,
            0.14,
            0.12,
            0.12,
            0.3,
            0.95,
            0.22,
            0.66,
            0.06,
            Math.PI,
            0.52
          );
          pushFlatWash(
            region,
            'cerulean_blue',
            { x: cx - 0.12, y: cy + 0.04 },
            { x: cx + 0.08, y: cy - 0.04 },
            { x: cx + 0.34, y: cy - 0.08 },
            0.18,
            0.34,
            0.4,
            0.95,
            -1,
            0.22,
            0.56,
            0.12,
            0.34,
            0.16
          );
          pushBloom(
            region,
            'atmosphere',
            'viridian_sage',
            clamp(cx + 0.12, 0.2, 0.92),
            cy - 0.04,
            0.2,
            0.14,
            -0.12,
            0.34,
            0.95,
            0.2,
            0.6,
            0.24,
            -0.2,
            0.48
          );
          break;
        }

        default:
          break;
      }
    }

    // =========================================================================
    // ABSTRACT LIFE MOTIFS (SCULPTURAL FINE-ART ACCENTS)
    // =========================================================================
    if (moment.motif && compositionId !== 'stillness') {
      switch (moment.motif) {
        case 'work-rhythm': {
          // 5 expressive, hand-brushed calligraphic ochre/umber verticals echoing steady hours of focus
          const barCount = 5;
          const barSpacing = 0.042;
          const startX = clamp(cx - ((barCount - 1) * barSpacing) * 0.5, 0.08, 0.72);
          for (let b = 0; b < barCount; b++) {
            const bx = startX + b * barSpacing + compRng.range(-0.005, 0.005);
            const by = cy + compRng.range(-0.03, 0.03);
            const barH = 0.22 + compRng.range(0, 0.12);
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                bx,
                by,
                -Math.PI * 0.47 + compRng.range(-0.07, 0.07),
                barH,
                0.06 * (b % 2 === 0 ? 1 : -1),
                0.02,
                concentratePigment(washRgb, 0.2),
                washRgb,
                0.02 + compRng.range(-0.003, 0.005),
                0.46 + compRng.range(-0.06, 0.06),
                0.8,
                clamp(region.startT + 0.12 + b * 0.04, 0.08, 0.72),
                Math.min(0.86, region.endT),
                texRng,
                true
              )
            );
          }
          break;
        }

        case 'family-warmth': {
          // Lush nested warm hearth glazes blooming softly around the right/center home glow
          pushBloom(region, 'focal', 'rose_madder', cx, cy, 0.16, 0.13, 0.08, 0.52, 0.88, 0.34, 0.36, 0.16, Math.PI * 0.4, 0.6);
          pushBloom(region, 'pool', 'quinacridone_gold', cx + 0.02, cy - 0.01, 0.09, 0.08, 0, 0.62, 0.86, 0.3, 0.3, 0.26, -Math.PI * 0.3, 0.52);
          break;
        }

        case 'reading-solitude': {
          // Soft concentric luminous ripples opening outward into quiet breathing rag paper
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.26, 0.21, 0.06, 0.22, 0.95, 0.2, 0.44, 0.18, -Math.PI * 0.4, 0.55);
          break;
        }

        case 'missing-someone': {
          // Distant pale translucent echo resting across an expanse of quiet cotton paper
          const echoX = cx < 0.5 ? clamp(cx + 0.38, 0.64, 0.86) : clamp(cx - 0.38, 0.14, 0.36);
          const echoY = clamp(cy - 0.2, 0.16, 0.46);
          pushBloom(region, 'atmosphere', region.pigmentId, echoX, echoY, 0.13, 0.1, 0.1, 0.3, 0.93, 0.28, 0.68, 0.28, Math.PI * 0.5, 0.62);
          break;
        }

        case 'decision-fork': {
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.08,
              cy - 0.07,
              -0.62,
              0.28,
              -0.14,
              0,
              inkRgb,
              washRgb,
              0.02,
              0.44,
              0.8,
              region.startT + 0.24,
              Math.min(0.86, region.endT),
              texRng,
              true
            ),
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.08,
              cy + 0.07,
              0.62,
              0.28,
              0.14,
              0,
              mixRgb(inkRgb, washRgb, 0.45),
              washRgb,
              0.02,
              0.42,
              0.82,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
          break;
        }

        case 'love-intertwine': {
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy - 0.02,
              -0.18,
              0.38,
              0.14,
              0.1,
              washRgb,
              washRgb,
              0.026,
              0.4,
              0.88,
              region.startT + 0.24,
              Math.min(0.86, region.endT),
              texRng,
              true
            ),
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy + 0.02,
              -0.18,
              0.38,
              -0.14,
              -0.1,
              getPigment(accentPigment).previewRgb,
              washRgb,
              0.026,
              0.38,
              0.88,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng,
              true
            )
          );
          break;
        }

        case 'interrupted-effort': {
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: cx - 0.18, y: cy + 0.08 },
              { x: cx - 0.03, y: cy },
              { x: cx + 0.06, y: cy - 0.05 },
            ],
            0.07
          );
          dryBrushes.push({
            id: dryId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            start: s,
            control: c,
            end: e,
            color: inkRgb,
            widthNorm: 0.048,
            bristles: 15,
            opacity: 0.36,
            startT: region.startT + 0.25,
            endT: Math.min(0.86, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
          break;
        }

        case 'recovery-return': {
          pushBloom(region, 'atmosphere', 'quinacridone_gold', cx + 0.06, cy - 0.03, 0.18, 0.13, -0.1, 0.36, 0.92, 0.22, 0.34, 0.24, -0.4, 0.55);
          break;
        }

        case 'uncertainty-mist': {
          pushFlatWash(
            region,
            region.pigmentId,
            { x: cx - 0.22, y: cy + 0.08 },
            { x: cx, y: cy - 0.06 },
            { x: cx + 0.26, y: cy - 0.02 },
            0.22,
            0.28,
            0.24,
            0.97,
            0,
            0.08,
            0.46,
            0.18,
            0.34,
            0.16
          );
          break;
        }

        case 'achievement-light': {
          pushBloom(region, 'pool', 'nickel_azo_gold', cx, cy, 0.15, 0.12, -0.12, 0.72, 0.86, 0.34, 0.26, 0.12, Math.PI * 0.5, 0.62);
          pushBloom(region, 'atmosphere', 'starlight_gold', cx + 0.05, cy - 0.03, 0.28, 0.18, -0.1, 0.34, 0.95, 0.14, 0.22, 0.22, Math.PI * 0.5, 0.45);
          break;
        }
      }
    }
  });

  flatWashes.sort((a, b) => a.startT - b.startT);
  blooms.sort((a, b) => a.startT - b.startT);

  const avgGran =
    blooms.length + flatWashes.length > 0
      ? (blooms.reduce((acc, b) => acc + b.granulation, 0) +
          flatWashes.reduce((acc, w) => acc + w.granulation, 0)) /
        (blooms.length + flatWashes.length)
      : 0.48;

  return {
    seed: textureSeed,
    compositionSeed,
    textureSeed,
    compositionId,
    relationship,
    primary: emotions[0].id,
    emotions,
    arc,
    regions,
    fracture,
    flatWashes,
    blooms,
    wetStrokes,
    dryBrushes,
    tendrils,
    drips,
    splatters,
    paperToothStrength: clamp(0.13 + avgGran * 0.1, 0.12, 0.24),
  };
}

/**
 * Hit-tests a normalized canvas coordinate `(normX, normY)` in `[0, 1]` against the painting's
 * 1..3 `PaintedRegion`s. Returns the closest matching region (preferring inner focal regions
 * when nested, e.g. in `embrace`), or `null` when clicking empty cotton paper!
 */
export function hitTestPaintedRegion(
  regions: readonly PaintedRegion[],
  normX: number,
  normY: number
): PaintedRegion | null {
  if (!Number.isFinite(normX) || !Number.isFinite(normY) || regions.length === 0) {
    return null;
  }

  let bestRegion: PaintedRegion | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const r of regions) {
    const rx = Math.max(0.1, r.bounds.rx * 1.12);
    const ry = Math.max(0.1, r.bounds.ry * 1.12);
    const dx = (normX - r.bounds.cx) / rx;
    const dy = (normY - r.bounds.cy) / ry;
    const ellipDist = Math.hypot(dx, dy);

    if (ellipDist <= 1.05) {
      const areaWeight = Math.sqrt(rx * ry);
      const score = ellipDist * 0.8 + areaWeight * 0.42;
      if (score < bestScore) {
        bestScore = score;
        bestRegion = r;
      }
    }
  }

  return bestRegion;
}
