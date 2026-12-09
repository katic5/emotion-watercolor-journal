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
  readonly isReflectionLayer?: boolean;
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
    rel === 'coexisting-tension' ||
    rel === 'culmination' ||
    rel === 'interrupted'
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
    const validAll = rawMoments.filter((m) => m && m.emotion in EMOTION_PALETTES);
    const baseValid = validAll.filter((m) => !m.isReflectionLayer).slice(0, 3);
    const reflectionValid = validAll.filter((m) => Boolean(m.isReflectionLayer)).slice(0, 1);
    const valid = [...baseValid, ...reflectionValid];
    if (valid.length > 0) {
      const sum =
        valid.reduce(
          (acc, m) => acc + (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33),
          0
        ) || 1;
      return valid.map((m, idx) => ({
        ...m,
        id: m.id || (m.isReflectionLayer ? 'moment-reflection' : `moment-${idx + 1}`),
        role: m.isReflectionLayer
          ? 'accent'
          : m.role || (idx === 0 ? 'dominant' : idx === 1 ? 'supporting' : 'accent'),
        position: clamp(
          m.position,
          0,
          1,
          valid.length === 1 ? 0.5 : idx / Math.max(1, valid.length - 1)
        ),
        weight: (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33) / sum,
        intensity: clamp(m.intensity, 0.1, 1, 0.6),
        quote: m.quote || '',
        isReflectionLayer: m.isReflectionLayer ? true : undefined,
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
  dimensions: ExperienceDimensions,
  isLowConfAmbivalence = false,
  isShortDistress = false,
  isGriefAbsence = false
): CompositionId {
  const suggested = (analysis as Partial<EmotionAnalysis>).suggestedComposition;
  if (isShortDistress && suggested === 'stillness') {
    return analysis.primary === 'anxiety' ? 'labyrinth' : 'descent';
  }
  if (relationship === 'coexisting-tension' && suggested === 'passage') {
    return 'descent';
  }
  if (suggested && VALID_COMPOSITIONS.has(suggested)) {
    return suggested;
  }
  if (isLowConfAmbivalence) return 'solitude';
  if (isShortDistress) return analysis.primary === 'anxiety' ? 'labyrinth' : 'descent';
  if (relationship === 'culmination') return 'ascent';
  if (relationship === 'interrupted') return 'collision';
  if (isGriefAbsence) return 'solitude';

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

const UNIVERSAL_PIGMENT_FALLBACKS: readonly PigmentId[] = [
  'paynes_slate',
  'sepia_umber',
  'natural_indigo',
  'warm_sand_sienna',
  'prussian_steel',
  'burnt_sienna',
  'viridian_sage',
  'yellow_ochre',
  'rose_madder',
  'french_ultramarine',
  'cerulean_blue',
  'quinacridone_gold',
];

function isNegativeHeavyMoment(moment: ExperienceMoment): boolean {
  return (
    moment.emotion === 'melancholy' ||
    moment.emotion === 'anxiety' ||
    moment.emotion === 'frustration' ||
    moment.state === 'grief' ||
    moment.state === 'loneliness' ||
    moment.state === 'anger' ||
    moment.state === 'exasperation' ||
    moment.state === 'shame' ||
    moment.state === 'guilt' ||
    moment.state === 'disappointment' ||
    moment.state === 'envy' ||
    moment.state === 'overwhelm' ||
    moment.state === 'tension'
  );
}

function chooseUniqueMomentPigment(
  moment: ExperienceMoment,
  role: 'dominant' | 'supporting' | 'accent',
  compRng: Rng,
  usedPigments: Set<PigmentId>,
  isLowConfAmbivalence: boolean,
  isShortDistress: boolean,
  relationship: EmotionalRelationship = 'singular-focus'
): PigmentId {
  const candidates: PigmentId[] = [];
  const pushUnique = (...ids: PigmentId[]): void => {
    for (const id of ids) {
      if (!candidates.includes(id)) {
        candidates.push(id);
      }
    }
  };

  if (isLowConfAmbivalence) {
    // Grounded, understated muted slate & warm sand (never bright pastel or serene turquoise)
    pushUnique('paynes_slate', 'warm_sand_sienna', 'sepia_umber', 'prussian_steel');
  } else if (isShortDistress) {
    // Heavy, authentic dark mineral slate/indigo/umber weight for short distress phrases ("fix me", "not okay")
    if (moment.state === 'anger') {
      pushUnique('oxblood_crimson', 'paynes_slate', 'sepia_umber', 'natural_indigo');
    } else if (moment.state === 'exasperation') {
      pushUnique('burnt_sienna', 'paynes_slate', 'sepia_umber', 'natural_indigo');
    } else if (
      moment.state === 'overwhelm' ||
      moment.state === 'tension' ||
      moment.emotion === 'anxiety'
    ) {
      pushUnique('paynes_slate', 'prussian_steel', 'natural_indigo', 'sepia_umber');
    } else {
      pushUnique('natural_indigo', 'sepia_umber', 'paynes_slate', 'prussian_steel');
    }
  } else {
    if (moment.motif === 'achievement-light' && !isNegativeHeavyMoment(moment)) {
      pushUnique('nickel_azo_gold', 'quinacridone_gold', 'starlight_gold', 'yellow_ochre');
    }
    if (
      relationship === 'coexisting-tension' &&
      !isNegativeHeavyMoment(moment) &&
      (moment.emotion === 'joy' ||
        moment.emotion === 'excitement' ||
        moment.emotion === 'hope' ||
        moment.state === 'anticipation' ||
        moment.state === 'pride')
    ) {
      pushUnique('quinacridone_gold', 'nickel_azo_gold', 'yellow_ochre', 'pyrrol_coral');
    }
    if (moment.motif === 'work-rhythm') {
      if (moment.state === 'anger') {
        pushUnique('oxblood_crimson', 'ruby_alizarin', 'paynes_slate');
      } else if (moment.state === 'exasperation' || moment.emotion === 'frustration') {
        pushUnique('burnt_sienna', 'sepia_umber', 'paynes_slate');
      } else {
        pushUnique('yellow_ochre', 'quinacridone_gold', 'warm_sand_sienna');
      }
    }
    if (moment.motif === 'family-warmth' && !isNegativeHeavyMoment(moment)) {
      if (moment.state === 'tenderness') {
        pushUnique('rose_madder', 'yellow_ochre', 'venetian_terracotta');
      } else if (moment.emotion === 'joy') {
        pushUnique('quinacridone_gold', 'rose_madder', 'yellow_ochre');
      } else {
        pushUnique('rose_madder', 'venetian_terracotta', 'quinacridone_gold');
      }
    }

    const stateProfile = STATE_CRAFT_PROFILES[moment.state];
    if (stateProfile) {
      if (moment.state === 'boredom') {
        // Boredom stays strictly muted sand/slate/steel/umber (never serene emerald/cerulean!)
        if (role === 'dominant') {
          pushUnique('warm_sand_sienna', 'paynes_slate', 'prussian_steel', 'sepia_umber');
        } else if (role === 'supporting') {
          pushUnique('paynes_slate', 'prussian_steel', 'sepia_umber', 'warm_sand_sienna');
        } else {
          pushUnique('prussian_steel', 'sepia_umber', 'paynes_slate', 'warm_sand_sienna');
        }
      } else if (role === 'dominant') {
        pushUnique(
          stateProfile.dominant,
          stateProfile.supporting,
          stateProfile.accent,
          stateProfile.deep
        );
      } else if (role === 'supporting') {
        pushUnique(
          stateProfile.supporting,
          stateProfile.accent,
          stateProfile.dominant,
          stateProfile.deep
        );
      } else {
        pushUnique(
          stateProfile.accent,
          stateProfile.deep,
          stateProfile.supporting,
          stateProfile.dominant
        );
      }
    }

    if (moment.state === 'fatigue' && moment.emotion !== 'frustration') {
      pushUnique('natural_indigo', 'prussian_steel', 'sepia_umber', 'paynes_slate');
    }
    if (moment.state === 'grief') {
      pushUnique('natural_indigo', 'paynes_slate', 'french_ultramarine', 'sepia_umber');
    }
    if (moment.state === 'stillness' && moment.emotion === 'calm') {
      pushUnique('viridian_sage', 'cerulean_blue', 'warm_sand_sienna', 'terre_verte');
    }

    const pal = getPalette(moment.emotion);
    if (moment.state !== 'boredom' && moment.state !== 'exasperation') {
      const picked =
        role === 'accent'
          ? compRng.pick(pal.pigments.accents)
          : role === 'dominant'
            ? pal.pigments.washes[0]
            : compRng.pick(pal.pigments.pools);
      pushUnique(
        picked,
        ...pal.pigments.washes,
        ...pal.pigments.pools,
        ...pal.pigments.accents,
        chooseDeepChiaroscuroPigment(moment.emotion)
      );
    } else if (moment.state === 'exasperation') {
      // Keep exasperation in dry earth/slate tones, never hot crimson!
      pushUnique('burnt_sienna', 'sepia_umber', 'paynes_slate', 'warm_sand_sienna', 'prussian_steel');
    }
  }

  pushUnique(...UNIVERSAL_PIGMENT_FALLBACKS);

  const chosen = candidates.find((id) => !usedPigments.has(id)) ?? candidates[0];
  usedPigments.add(chosen);
  return chosen;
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

interface RegionMarkSummary {
  readonly hasFlatWash: boolean;
  readonly hasDryBrush: boolean;
  readonly hasWetStroke: boolean;
  readonly hasDrip: boolean;
  readonly hasTendril: boolean;
  readonly hasPool: boolean;
}

type RationaleBuilder = (pigmentName: string) => string;

const MOTIF_RATIONALES: Record<LifeMotifId, readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder]> = {
  'work-rhythm': [
    (p) => `Sweeping ${p} washes layered with rhythmic vertical strokes carry the steady cadence of sustained effort.`,
    (p) => `Measured ${p} brushwork repeats in upright strokes across the grain, echoing hours spent staying with a task.`,
    (p) => `Grounded ${p} pigment settles beneath fine calligraphic bars to mark the closing tempo of the workday.`,
  ],
  'family-warmth': [
    (p) => `Broad, warm ${p} soak-stain folds gather around a glowing center to hold the closeness of home and family.`,
    (p) => `Softly layered ${p} glazes overlap wet-into-wet near the heart of the sheet like familiar voices in a warm room.`,
    (p) => `An inviting wash of ${p} lingers along the quiet outer margin, carrying domestic comfort into the open paper.`,
  ],
  'reading-solitude': [
    (p) => `Translucent ${p} glazes open outward into generous breathing paper to mirror quiet hours spent in your own company.`,
    (p) => `Thin concentric veils of ${p} drift slowly across dry cotton grain, leaving wide quiet space around the center.`,
    (p) => `A hushed edge of ${p} fades gently into bare rag paper like the stillness after closing a book.`,
  ],
  'missing-someone': [
    (p) => `Deep ${p} pools rest across open cotton space from a pale distant echo, holding both presence and absence.`,
    (p) => `A faint detached wash of ${p} hovers across bare paper, marking distance without erasing closeness.`,
    (p) => `Granulated ${p} settles softly along the quiet margin like a memory that stays near even across silence.`,
  ],
  'decision-fork': [
    (p) => `Two sweeping ${p} currents part cleanly from a shared center to echo standing between open paths.`,
    (p) => `Diverging ${p} brushwork pulls gently in opposite directions while leaving a breathing gap between choices.`,
    (p) => `Split ${p} glazes pause along a clean edge of bare paper where the next step remains open.`,
  ],
  'love-intertwine': [
    (p) => `Layered ${p} washes and curving sable ribbons weave softly wet-into-wet to hold closeness and shared warmth.`,
    (p) => `Interlocking bands of ${p} bleed across one another without harsh seams, mirroring quiet mutual care.`,
    (p) => `A tender arc of ${p} folds back toward the center in luminous translucent pigment.`,
  ],
  'interrupted-effort': [
    (p) => `A sweeping ${p} brush drag breaks abruptly against rough cold-press tooth where forward momentum stalled.`,
    (p) => `Dry-scumbled ${p} bristles catch and fray across the paper grain, leaving resistance visible where progress stopped.`,
    (p) => `Compressed ${p} pigment halts short against dry cotton paper, holding the heavy pause of unfinished effort.`,
  ],
  'recovery-return': [
    (p) => `Warm translucent ${p} light blooms back across pale mist as steadiness returns to the sheet.`,
    (p) => `Airy ${p} glazes widen gently out of shadowed texture, marking energy slowly finding its footing again.`,
    (p) => `Soft ${p} washes lift along the upper edge as heavier marks recede beneath open cotton paper.`,
  ],
  'uncertainty-mist': [
    (p) => `Wide, lost-edged ${p} veils dissolve seamlessly into cotton paper where the day still feels open and unfinished.`,
    (p) => `Unanchored ${p} mist softens across the grain with no sharp boundary, echoing questions left suspended.`,
    (p) => `Pale drifting ${p} blurs quietly outward into bare paper where clarity has not settled yet.`,
  ],
  'achievement-light': [
    (p) => `A radiant ${p} glaze spills across the upper light of the sheet to honor what you carried across the finish line.`,
    (p) => `Luminous ${p} pigment rises in clean layered translucency, catching open brightness above the grounded base.`,
    (p) => `A clear crest of ${p} opens toward the top margin to mark hard-won completion.`,
  ],
};

const COEXISTING_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `${p} sweeps across its own vivid territory while interpenetrating its counterpart along a luminous shared seam.`,
  (p) => `Layered ${p} holds an opposing mineral identity across the canvas, crossing the center without dissolving into grey.`,
  (p) => `A concentrated vein of ${p} bridges the boundary between both simultaneous feelings while keeping their contrast intact.`,
];

const REFLECTION_LAYER_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `A luminous reflection over-glaze of ${p} settles gently across the existing washes, evolving the painting with what you added.`,
  (p) => `Translucent ${p} blooms softly over the earlier mineral layers as a contemplative reflection glaze.`,
  (p) => `An added veil of ${p} glides across open grain to hold the second look you wrote back to yourself.`,
];

const GRIEF_ABSENCE_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `Deep mineral ${p} gathers heavily to one side beside a conspicuous empty stretch of bare cotton paper to hold what is missing.`,
  (p) => `A pale, receding trace of ${p} rests far across the open paper void like an echo left behind after something has gone.`,
  (p) => `Granulated ${p} anchors the lower margin with slow gravity runs while leaving the upper space conspicuously bare.`,
];

const CULMINATION_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `Grounded preparatory washes gather steadily into a concentrated warm glow of ${p}, marking hard-won light emerging on the sheet.`,
  (p) => `Translucent ${p} blooms luminously around the rising golden core, holding the warmth of being seen in a crowning moment.`,
  (p) => `Soft layered ${p} opens upward from measured earth tones toward bright upper cotton paper.`,
];

const INTERRUPTED_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `A broad, glowing wash of ${p} opens softly across the paper before an abrupt darker current cuts across its edge.`,
  (p) => `A razor-sharp dark intrusion of ${p} slices diagonally into the warm field with crisp capillary bite and flung spray.`,
  (p) => `Concentrated ${p} marks the sudden seam where an unhurried warm expanse met abrupt disruption.`,
];

const SUPPRESSED_ANGER_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `A dense, burning core of ${p} stays tightly contained beneath a pale, composed translucent veil across the surface.`,
  (p) => `Compressed wet-on-dry ${p} pigment grips the interior paper grain with dark capillary heat held firmly in check.`,
  (p) => `Restrained ${p} layers press inward under a flat muted wash, keeping raw tension visible beneath control.`,
];

const STATE_RATIONALES: Partial<
  Record<ExperientialState, readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder]>
> = {
  anger: [
    (p) => `Sharp, high-contrast ${p} slashes and flung pigment spray collide along dark capillary ridges to carry raw heat.`,
    (p) => `Crisp wet-on-dry ${p} edges bite fiercely into the grain with jagged bristle drags and concentrated dark pooling.`,
    (p) => `Dense ${p} cuts snap across the seam in rapid calligraphic strokes and restless flung droplets.`,
  ],
  exasperation: [
    (p) => `Heavy, dry-dragged ${p} washes catch across rough cold-press paper grain with grinding bristle friction.`,
    (p) => `Weathered ${p} dry-brush scrapes press dense, dusty texture across the sheet where patience wore thin.`,
    (p) => `Muted ${p} granulation settles in gritty, reluctant layers along the margin with sparse dry flecks.`,
  ],
  boredom: [
    (p) => `A pale, low-contrast horizontal veil of ${p} rests flat across the sheet with muted edges and detachment.`,
    (p) => `Thin, level bands of ${p} drift evenly across the grain with minimal tonal lift or movement.`,
    (p) => `Faint ${p} washes level off into blank cotton paper, holding the flat drag of slow hours.`,
  ],
  shame: [
    (p) => `Dense ${p} pigment pulls tightly inward with dark granulated weight, keeping a stark ring of bare paper around it.`,
    (p) => `Heavy ${p} settles deep into the paper valleys in a compact, guarded knot with restrained downward gravity.`,
    (p) => `Muted ${p} gathers close to the center with low spread and shadowed capillary edges.`,
  ],
  guilt: [
    (p) => `Heavy ${p} settles inward with subdued gravity and dark mineral granulation beneath an uncrowded expanse of paper.`,
    (p) => `Compact ${p} washes fold back on themselves with deep interior weight and a single faint drip.`,
    (p) => `Subdued ${p} clings tightly to the lower grain without reaching outward across the sheet.`,
  ],
  disappointment: [
    (p) => `Muted ${p} washes slump downward, thinning into pale fading edges as momentum drains away.`,
    (p) => `Tapering ${p} pigment loses density toward the lower paper, trailing off in faint translucent drips.`,
    (p) => `Subdued ${p} settles low with soft lost boundaries where expectation gave way.`,
  ],
  tenderness: [
    (p) => `Ultra-translucent ${p} glazes fold softly wet-into-wet with whisper-lost edges and warm pale undertones.`,
    (p) => `Delicate staining washes of ${p} feather seamlessly across the grain without a single harsh contour.`,
    (p) => `Airy layers of ${p} cushion the center in luminous, unhurried softness.`,
  ],
  envy: [
    (p) => `A taut, off-center ${p} wash pulls against a crisp dark shadow seam to hold cold, asymmetric tension.`,
    (p) => `Sharp wet-on-dry ${p} edges pinch tightly beside shadowed mineral pigment in a narrow, guarded wedge.`,
    (p) => `Cool granulated ${p} cuts cleanly across the grain with a fine, restrained tension stroke.`,
  ],
  pride: [
    (p) => `Grounded ${p} rises cleanly in luminous layered glazes, carrying steady warmth upward across open light.`,
    (p) => `Expanding diagonals of ${p} lift from a firm earth anchor into clear upper brightness.`,
    (p) => `Upright brushwork in ${p} opens cleanly across the higher paper with steady, unhurried stature.`,
  ],
  relief: [
    (p) => `Wide, airy ${p} washes open outward from receding dark mist like a long, unhurried exhale across the sheet.`,
    (p) => `Pale luminous ${p} expands smoothly across the paper as tight, shadowed texture loosens behind it.`,
    (p) => `Open translucent ${p} stretches freely toward the edge, letting the composition breathe again.`,
  ],
};

const COMPOSITION_RATIONALES: Record<
  CompositionId,
  readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder]
> = {
  stillness: [
    (p) => `Broad, whisper-pale horizontal veils of ${p} stretch quietly across open cotton paper in unhurried stillness.`,
    (p) => `Gossamer layers of ${p} rest level across the sheet, letting bare cotton paper carry most of the light.`,
    (p) => `A faint floating band of ${p} softens quietly into the upper grain with almost no edge resistance.`,
  ],
  horizon: [
    (p) => `Edge-to-edge horizontal ${p} hake washes settle beneath a wide open expanse of bare rag paper.`,
    (p) => `Layered ${p} strata run cleanly from margin to margin, anchoring the lower plane with deep mineral grain.`,
    (p) => `A pale upper reflection of ${p} feathers gently along the horizon seam.`,
  ],
  ascent: [
    (p) => `Sweeping diagonal ${p} washes and calligraphic lifts surge upward from grounded shadow toward upper-right light.`,
    (p) => `Rising bands of ${p} gather momentum across the middle sheet, thinning into brighter air as they climb.`,
    (p) => `Luminous ${p} pigment spills off the upper corner in airy ascending arcs and fine spray.`,
  ],
  descent: [
    (p) => `Heavy mineral ${p} glazes pool across the lower paper with translucent gravity runs falling through pale mist.`,
    (p) => `Dense ${p} sediment settles deeply into the cold-press valleys while delicate weeping threads descend from above.`,
    (p) => `Low-lying ${p} washes gather weight along the bottom edge, leaving the upper sheet bare and sparse.`,
  ],
  collision: [
    (p) => `Forceful opposing ${p} slashes, scumbled dry-brush drags, and flung spray meet along a sharp kinetic seam.`,
    (p) => `Counter-sweeping ${p} masses drive inward from the opposite edge with bristled friction and dark capillary bite.`,
    (p) => `High-contrast ${p} accents concentrate right at the impact point where the opposing currents lock together.`,
  ],
  embrace: [
    (p) => `Expansive curving ${p} soak-stain folds wrap softly around a warm, protected center.`,
    (p) => `Nested translucent layers of ${p} cradle the interior with slow, sweeping wet-on-wet ribbons.`,
    (p) => `A gentle inner glow of ${p} radiates quietly from the heart of the enveloping washes.`,
  ],
  solitude: [
    (p) => `A gossamer atmospheric veil frames a deeply glazed ${p} center inside generous untouched paper.`,
    (p) => `Granulated ${p} pools off-center, balanced by a wide expanse of uncrowded cotton rag.`,
    (p) => `A distant pale echo of ${p} hovers across bare paper to hold open spatial distance.`,
  ],
  eruption: [
    (p) => `Luminous ${p} washes burst outward across the sheet with sweeping sable arcs and radiant pigment spray.`,
    (p) => `Counter-sweeping ${p} currents throw vibrant layered droplets and expressive curved brushwork into the margins.`,
    (p) => `Rich velvety ${p} pools anchor the outward kinetic pulse with bright contrasting spray.`,
  ],
  labyrinth: [
    (p) => `Layered stormy ${p} eddies entangle with swift looping calligraphic currents and tense dry-brush grain.`,
    (p) => `Coiling ${p} washes double back across sharp capillary rims, mirroring restless circling thoughts.`,
    (p) => `Tightly wound ${p} ink threads weave across dense shadowed glazes in the middle of the sheet.`,
  ],
  passage: [
    (p) => `Sweeping ${p} glazes enter cleanly from the opening edge, setting the first chapter of the day across the paper.`,
    (p) => `Interlocking ${p} washes carry the middle transition wet-into-wet, bridging how the day turned.`,
    (p) => `Expansive ${p} pigment opens toward the closing right margin to hold how the day finally settled.`,
  ],
  constellation: [
    (p) => `A twilight ${p} nebula veil suspends luminous mineral orbs and starry mist across wide nocturnal space.`,
    (p) => `Separated glowing islands of ${p} float across dark atmospheric pigment with fine feathery spore halos.`,
    (p) => `Scattered ${p} droplets and pale ascending filaments connect quiet focal points across the open sky.`,
  ],
  fracture: [
    (p) => `Deeply layered ${p} washes pull sharply away from a stark dry-paper fissure lined with dark capillary edges.`,
    (p) => `Opposing ${p} pigment masses brace against the torn cotton rift with bristled dry-brush drag and gravity runs.`,
    (p) => `Dense ${p} granulation concentrates right along the raw paper divide, holding the sharp split intact.`,
  ],
};

const LOW_CONF_AMBIVALENCE_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `Muted ${p} rests in an understated, open veil across raw cotton paper, holding neutral space without forcing a mood.`,
  (p) => `Subdued graphite-toned ${p} settles beside warm rag paper, leaving room for whatever has not been named yet.`,
  (p) => `A faint, restrained trace of ${p} lingers along the grain as an open placeholder rather than a fixed verdict.`,
];

const SHORT_DISTRESS_RATIONALES: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder] = [
  (p) => `Heavy ${p} settles low in dense mineral granulation, holding raw strain and weight against bare cotton paper.`,
  (p) => `Darkened ${p} pigment presses tightly into the paper valleys with tense dry grain and subdued downward gravity.`,
  (p) => `Muted ${p} gathers in a compact shadowed core, staying honest to heaviness without reaching for easy brightness.`,
];

function rationaleSkeleton(sentence: string, pigmentName: string): string {
  return sentence.split(pigmentName).join('{PIGMENT}').toLowerCase().trim();
}

interface RationaleFlags {
  readonly isLowConfAmbivalence: boolean;
  readonly isShortDistress: boolean;
  readonly isGriefAbsence: boolean;
  readonly isCulmination: boolean;
  readonly isInterrupted: boolean;
  readonly isSuppressedAnger: boolean;
}

function buildVisualRationale(
  compositionId: CompositionId,
  moment: ExperienceMoment,
  pigmentName: string,
  relationship: EmotionalRelationship,
  regionIndex: number,
  territory: Territory,
  marks: RegionMarkSummary,
  usedRationaleKeys: Set<string>,
  flags: RationaleFlags
): string {
  const orderedCandidates: RationaleBuilder[] = [];

  const pushRotated = (pool: readonly [RationaleBuilder, RationaleBuilder, RationaleBuilder]): void => {
    const start = regionIndex % pool.length;
    for (let i = 0; i < pool.length; i++) {
      orderedCandidates.push(pool[(start + i) % pool.length]);
    }
  };

  if (moment.isReflectionLayer) {
    pushRotated(REFLECTION_LAYER_RATIONALES);
  } else if (flags.isLowConfAmbivalence) {
    pushRotated(LOW_CONF_AMBIVALENCE_RATIONALES);
  } else if (flags.isShortDistress) {
    pushRotated(SHORT_DISTRESS_RATIONALES);
  } else {
    if (flags.isSuppressedAnger) {
      pushRotated(SUPPRESSED_ANGER_RATIONALES);
    }
    if (flags.isGriefAbsence) {
      pushRotated(GRIEF_ABSENCE_RATIONALES);
    }
    if (flags.isCulmination) {
      pushRotated(CULMINATION_RATIONALES);
    }
    if (flags.isInterrupted) {
      pushRotated(INTERRUPTED_RATIONALES);
    }
    if (relationship === 'coexisting-tension') {
      pushRotated(COEXISTING_RATIONALES);
    }
    const isPositiveOnlyMotif =
      moment.motif === 'family-warmth' ||
      moment.motif === 'achievement-light' ||
      moment.motif === 'reading-solitude' ||
      moment.motif === 'love-intertwine';
    if (moment.motif && !(isPositiveOnlyMotif && isNegativeHeavyMoment(moment))) {
      pushRotated(MOTIF_RATIONALES[moment.motif]);
    }
    const statePool = STATE_RATIONALES[moment.state];
    if (statePool) {
      pushRotated(statePool);
    }
    pushRotated(COMPOSITION_RATIONALES[compositionId]);
  }

  // Mark-grounded painterly fallbacks keyed by role & territory so two regions NEVER collide!
  const spatialZone =
    territory.cx < 0.36
      ? 'along the opening left margin'
      : territory.cx > 0.64
        ? 'toward the closing right edge'
        : territory.cy < 0.4
          ? 'across the upper sheet'
          : territory.cy > 0.64
            ? 'along the grounded lower plane'
            : 'through the heart of the canvas';

  if (marks.hasDryBrush) {
    orderedCandidates.push(
      (p) => `Scumbled dry-brush drags of ${p} catch the raised paper tooth ${spatialZone}, registering tangible friction.`
    );
  }
  if (marks.hasDrip) {
    orderedCandidates.push(
      (p) => `Weighted ${p} pigment gathers ${spatialZone} before releasing slow translucent gravity runs down the grain.`
    );
  }
  if (marks.hasWetStroke) {
    orderedCandidates.push(
      (p) => `Expressive calligraphic ${p} brushwork sweeps ${spatialZone}, anchoring this moment inside the layered washes.`
    );
  }
  if (marks.hasTendril) {
    orderedCandidates.push(
      (p) => `Fine ink-bleed filaments in ${p} trace delicate movement ${spatialZone} across the surrounding wash.`
    );
  }
  if (marks.hasPool) {
    orderedCandidates.push(
      (p) => `Concentrated ${p} pools settle deeply into cold-press valleys ${spatialZone} to ground the tonal contrast.`
    );
  }
  if (marks.hasFlatWash) {
    orderedCandidates.push(
      (p) => `Wide layered hake washes of ${p} glide ${spatialZone} with directional lost-and-found edges.`
    );
  }
  orderedCandidates.push(
    (p) => `Layered mineral glazes of ${p} hold the ${moment.role} presence ${spatialZone} in measured optical depth.`,
    (p) => `Subtle translucent ${p} staining bridges the surrounding texture ${spatialZone} without crowding bare paper.`
  );

  for (const builder of orderedCandidates) {
    const candidate = builder(pigmentName);
    const key = rationaleSkeleton(candidate, pigmentName);
    if (!usedRationaleKeys.has(key)) {
      usedRationaleKeys.add(key);
      return candidate;
    }
  }

  const fallback = `Layered ${pigmentName} brushwork holds region ${regionIndex + 1} ${spatialZone}.`;
  usedRationaleKeys.add(rationaleSkeleton(fallback, pigmentName));
  return fallback;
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
  compRng: Rng,
  isGriefAbsence = false,
  isCulmination = false
): Territory[] {
  const n = moments.length;

  // Grief / ritual absence ("two cups for tea... Dad died... put one back"):
  // Heavy mineral presence anchored off-center beside a conspicuous empty raw-paper void + pale distant echo!
  if (isGriefAbsence && relationship !== 'coexisting-tension') {
    return moments.map((m, idx) => {
      if (idx === 0) {
        return {
          cx: 0.27 + compRng.range(-0.03, 0.03),
          cy: 0.62 + compRng.range(-0.03, 0.03),
          rx: 0.27,
          ry: 0.25,
        };
      }
      if (idx === 1 && (m.motif === 'missing-someone' || n === 2)) {
        return {
          cx: 0.8 + compRng.range(-0.03, 0.03),
          cy: 0.3 + compRng.range(-0.03, 0.03),
          rx: 0.16,
          ry: 0.14,
        };
      }
      return {
        cx: 0.24 + compRng.range(-0.03, 0.03),
        cy: 0.8 + compRng.range(-0.02, 0.02),
        rx: 0.22,
        ry: 0.16,
      };
    });
  }

  // Quiet Accomplishment / Culmination (e.g. piano piece + "She clapped"):
  // Grounded preparation gathering into concentrated warm golden light cradled by tender witness!
  if (isCulmination && relationship !== 'coexisting-tension') {
    return moments.map((m, idx) => {
      const isWitness =
        m.state === 'tenderness' ||
        m.state === 'intimacy' ||
        m.motif === 'family-warmth' ||
        m.emotion === 'gratitude';
      if (n === 1) {
        return {
          cx: 0.56 + compRng.range(-0.03, 0.03),
          cy: 0.46 + compRng.range(-0.03, 0.03),
          rx: 0.3,
          ry: 0.24,
        };
      }
      if (isWitness && idx > 0) {
        return {
          cx: 0.66 + compRng.range(-0.03, 0.03),
          cy: 0.36 + compRng.range(-0.03, 0.03),
          rx: 0.28,
          ry: 0.22,
        };
      }
      if (idx === 0) {
        return {
          cx: 0.44 + compRng.range(-0.03, 0.03),
          cy: 0.56 + compRng.range(-0.03, 0.03),
          rx: 0.3,
          ry: 0.24,
        };
      }
      if (idx === 1) {
        return {
          cx: 0.64 + compRng.range(-0.03, 0.03),
          cy: 0.38 + compRng.range(-0.03, 0.03),
          rx: 0.28,
          ry: 0.22,
        };
      }
      return { cx: 0.28, cy: 0.68, rx: 0.2, ry: 0.18 };
    });
  }

  // Happiness interrupted by bad news: broad open warm field cut abruptly by a sharp dark intrusion!
  if (relationship === 'interrupted' && n >= 2) {
    return moments.map((m, idx) => {
      const isIntrusion =
        idx > 0 &&
        (m.emotion === 'frustration' ||
          m.emotion === 'anxiety' ||
          m.emotion === 'melancholy' ||
          m.state === 'anger' ||
          m.state === 'grief' ||
          m.state === 'disappointment' ||
          m.state === 'overwhelm' ||
          m.state === 'tension' ||
          idx === 1);
      if (!isIntrusion && idx === 0) {
        return {
          cx: 0.36 + compRng.range(-0.03, 0.03),
          cy: 0.48 + compRng.range(-0.03, 0.03),
          rx: 0.36,
          ry: 0.28,
        };
      }
      if (isIntrusion && idx === 1) {
        return {
          cx: 0.72 + compRng.range(-0.03, 0.03),
          cy: 0.56 + compRng.range(-0.03, 0.03),
          rx: 0.24,
          ry: 0.24,
        };
      }
      return { cx: 0.54, cy: 0.52, rx: 0.2, ry: 0.18 };
    });
  }

  // Simultaneous conflicting emotions: commanding opposing/interpenetrating territories at full strength!
  if (
    relationship === 'coexisting-tension' &&
    n >= 2 &&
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

    // Simultaneous joy & heartbreak (e.g. sister leaving for dream job):
    // Two vibrant contrasting identities sweeping across a glowing interpenetrating diagonal seam!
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
          cx: 0.34 + compRng.range(-0.04, 0.04),
          cy: 0.64 + compRng.range(-0.04, 0.04),
          rx: 0.32,
          ry: 0.24,
        };
      }
      if (idx <= 1) {
        return {
          cx: 0.66 + compRng.range(-0.04, 0.04),
          cy: 0.36 + compRng.range(-0.04, 0.04),
          rx: 0.32,
          ry: 0.24,
        };
      }
      return { cx: 0.52, cy: 0.26, rx: 0.2, ry: 0.16 };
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
  const allMoments = resolveMoments(analysis, emotions, arc);
  const baseMoments = allMoments.filter((m) => !m.isReflectionLayer);
  const reflectionMoments = allMoments.filter((m) => Boolean(m.isReflectionLayer));
  const moments = baseMoments.length > 0 ? baseMoments : allMoments;
  const relationship = resolveRelationship(analysis, moments, arc);

  const isLowConfAmbivalence =
    Boolean(analysis.needsClarification) ||
    ((analysis.primaryState === 'ambivalence' ||
      (moments.length === 1 && moments[0].state === 'ambivalence')) &&
      analysis.confidence !== undefined &&
      analysis.confidence <= 0.35);

  const isShortDistress =
    !isLowConfAmbivalence &&
    analysis.wordCount > 0 &&
    analysis.wordCount <= 8 &&
    analysis.valence <= -0.25 &&
    (analysis.primary === 'melancholy' ||
      analysis.primary === 'anxiety' ||
      analysis.primary === 'frustration' ||
      analysis.primaryState === 'overwhelm' ||
      analysis.primaryState === 'tension' ||
      analysis.primaryState === 'grief' ||
      analysis.primaryState === 'fatigue' ||
      analysis.primaryState === 'shame' ||
      analysis.primaryState === 'guilt');

  const isGriefAbsence =
    !isLowConfAmbivalence &&
    relationship !== 'coexisting-tension' &&
    (analysis.primaryState === 'grief' ||
      moments.some((m) => m.state === 'grief') ||
      (moments.some((m) => m.motif === 'missing-someone') && analysis.valence <= -0.15));

  const isCulmination =
    !isLowConfAmbivalence &&
    !isGriefAbsence &&
    relationship !== 'coexisting-tension' &&
    (relationship === 'culmination' ||
      (moments.some((m) => m.state === 'pride' || m.motif === 'achievement-light') &&
        moments.some(
          (m) => m.state === 'tenderness' || m.state === 'intimacy' || m.motif === 'family-warmth'
        )));

  const isInterrupted = !isLowConfAmbivalence && relationship === 'interrupted' && moments.length >= 2;

  const isSuppressedAngerEntry =
    !isLowConfAmbivalence &&
    !isShortDistress &&
    (dimensions.energy <= 0.4 && dimensions.control >= 0.62 ||
      dimensions.pace <= 0.35 && dimensions.control >= 0.68);

  const compositionId = resolveCompositionId(
    analysis,
    moments,
    relationship,
    dimensions,
    isLowConfAmbivalence,
    isShortDistress,
    isGriefAbsence
  );

  const rawSeed = options.compositionSeed ?? analysis.seed;
  const compositionSeed =
    (Number.isFinite(rawSeed) ? Math.abs(Math.floor(rawSeed)) : 104729) || 104729;
  const textureOffset = Math.floor(
    Number.isFinite(options.textureSeedOffset ?? 0) ? (options.textureSeedOffset ?? 0) : 0
  );
  const textureSeed = (compositionSeed ^ Math.imul(textureOffset + 1, 2654435761)) >>> 0;

  const compRng = createRng(compositionSeed);
  const texRng = createRng(textureSeed);

  // Assign territories strictly on baseMoments so appending a reflection glaze NEVER reshuffles earlier regions!
  const baseTerritories = assignMomentTerritories(
    compositionId,
    moments,
    relationship,
    compRng,
    isGriefAbsence,
    isCulmination
  );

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

  const usedPigments = new Set<PigmentId>();
  const baseRegions: PaintedRegion[] = moments.map((moment, idx) => {
    const pigmentId = chooseUniqueMomentPigment(
      moment,
      moment.role,
      compRng,
      usedPigments,
      isLowConfAmbivalence,
      isShortDistress,
      relationship
    );
    const pigment = getPigment(pigmentId);
    const territory = baseTerritories[idx];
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
      visualRationale: '',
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

  // Derive reflection glaze territory & pigment using an isolated RNG so base regions stay bit-for-bit identical!
  const reflRng = createRng((compositionSeed ^ 0x51f15e) >>> 0);
  const reflectionTerritories: Territory[] = reflectionMoments.map(() => {
    const meanX =
      baseTerritories.reduce((sum, t) => sum + t.cx, 0) / Math.max(1, baseTerritories.length);
    const meanY =
      baseTerritories.reduce((sum, t) => sum + t.cy, 0) / Math.max(1, baseTerritories.length);
    const rcx = clamp(
      (meanX < 0.5 ? meanX + 0.24 : meanX - 0.24) + reflRng.range(-0.04, 0.04),
      0.24,
      0.76
    );
    const rcy = clamp(
      (meanY > 0.52 ? meanY - 0.22 : meanY + 0.2) + reflRng.range(-0.04, 0.04),
      0.24,
      0.76
    );
    return { cx: rcx, cy: rcy, rx: 0.26, ry: 0.22 };
  });

  const reflectionRegions: PaintedRegion[] = reflectionMoments.map((moment, rIdx) => {
    const pigmentId = chooseUniqueMomentPigment(
      moment,
      'accent',
      reflRng,
      usedPigments,
      false,
      false
    );
    const pigment = getPigment(pigmentId);
    const territory = reflectionTerritories[rIdx];
    return {
      id: `region-${baseRegions.length + rIdx + 1}`,
      momentId: moment.id,
      role: 'accent',
      emotion: moment.emotion,
      state: moment.state,
      motif: moment.motif,
      pigmentId,
      pigmentName: pigment.name,
      headline: moment.headline,
      explanation: moment.explanation,
      visualRationale: '',
      quote: moment.quote,
      bounds: {
        cx: territory.cx,
        cy: territory.cy,
        rx: territory.rx,
        ry: territory.ry,
      },
      startT: 0.66,
      endT: 0.96,
      isReflectionLayer: true,
    };
  });

  const regions = baseRegions;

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

  // Dimensional tone-control modulation so "More intense", "More peaceful", "More complicated",
  // and "More minimal" visibly reshape opacity, edge crispness, wash spread, and stroke depth across ALL emotions!
  const intensityDelta = clamp(dimensions.intensity - 0.52, -0.45, 0.48);
  const conflictDelta = clamp(dimensions.conflict - 0.32, -0.32, 0.68);
  const energyDelta = clamp(dimensions.energy - 0.45, -0.45, 0.55);
  const dimOpacityMult = clamp(1 + intensityDelta * 0.65 + energyDelta * 0.14, 0.56, 1.48);
  const dimWidthScale = clamp(1 + intensityDelta * 0.28 + energyDelta * 0.08, 0.74, 1.3);
  const dimCapillaryDelta = intensityDelta * 0.36 + conflictDelta * 0.32;
  const dimWetnessDelta = -intensityDelta * 0.14 - Math.max(0, conflictDelta) * 0.16;
  const dimScumbleDelta = Math.max(0, conflictDelta) * 0.24 + Math.max(0, intensityDelta) * 0.16;
  const dimBristleDelta = intensityDelta * 0.16 + Math.max(0, conflictDelta) * 0.16;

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
    const widthScale = (profile && profile.spreadScale < 0.85 ? 0.78 : 1) * dimWidthScale;
    const modOpacity = (profile ? opacity * profile.opacityScale : opacity) * dimOpacityMult;
    const modWetness = (profile ? wetness + profile.wetnessDelta : wetness) + dimWetnessDelta;
    const baseCap =
      profile?.capillaryOverride !== undefined
        ? capillary * 0.4 + profile.capillaryOverride * 0.6
        : capillary;
    const modCapillary = baseCap + dimCapillaryDelta;
    const modScumble = (profile ? scumble + profile.scumbleBoost : scumble) + dimScumbleDelta;
    const modBristle =
      (profile ? bristleTexture + profile.bristleBoost : bristleTexture) + dimBristleDelta;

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
    const spreadScale = (profile ? profile.spreadScale : 1) * clamp(1 + intensityDelta * 0.24, 0.8, 1.24);
    const modOpacity = (profile ? opacity * profile.opacityScale : opacity) * dimOpacityMult;
    const modWetness = (profile ? wetness + profile.wetnessDelta : wetness) + dimWetnessDelta;
    const baseCap =
      profile?.capillaryOverride !== undefined
        ? capillary * 0.4 + profile.capillaryOverride * 0.6
        : capillary;
    const modCapillary = baseCap + dimCapillaryDelta;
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
      rotation: rotation + conflictDelta * 0.18,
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
    const stateColors: readonly RGB[] | null = isShortDistress
      ? [
          getPigment(region.pigmentId).previewRgb,
          getPigment('paynes_slate').previewRgb,
          getPigment('sepia_umber').previewRgb,
        ]
      : stateProfile
        ? [
            getPigment(stateProfile.dominant).previewRgb,
            getPigment(stateProfile.supporting).previewRgb,
            concentratePigment(getPigment(stateProfile.deep).previewRgb, 0.2),
            getPigment(stateProfile.accent).previewRgb,
          ]
        : null;
    const scaledCount = Math.max(
      0,
      Math.round(count * clamp(1 + intensityDelta * 0.45 + energyDelta * 0.2, 0.45, 1.55))
    );
    const arcPos = moments.find((m) => m.id === region.momentId)?.position ?? 0.5;
    for (let i = 0; i < scaledCount; i++) {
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
    const altPigment: PigmentId = isShortDistress
      ? region.pigmentId === 'paynes_slate'
        ? 'sepia_umber'
        : 'paynes_slate'
      : stateProfile
        ? stateProfile.supporting === region.pigmentId
          ? stateProfile.dominant
          : stateProfile.supporting
        : pal.pigments.pools[0] === region.pigmentId
          ? pal.pigments.washes[Math.min(1, pal.pigments.washes.length - 1)]
          : pal.pigments.pools[0];
    const accentPigment: PigmentId = isShortDistress
      ? 'prussian_steel'
      : stateProfile
        ? stateProfile.accent
        : pal.pigments.accents[0];
    const deepPigment: PigmentId = isShortDistress
      ? region.pigmentId === 'natural_indigo'
        ? 'paynes_slate'
        : 'natural_indigo'
      : stateProfile
        ? stateProfile.deep
        : chooseDeepChiaroscuroPigment(region.emotion);
    const inkRgb = isShortDistress
      ? concentratePigment(getPigment(deepPigment).previewRgb, 0.3)
      : stateProfile
        ? concentratePigment(getPigment(stateProfile.deep).previewRgb, 0.28)
        : hexToRgb(pal.inks[0]);
    const haloRgb = isShortDistress
      ? getPigment('paynes_slate').previewRgb
      : stateProfile
        ? getPigment(stateProfile.supporting).previewRgb
        : hexToRgb(pal.halos[0]);
    const washRgb = getPigment(region.pigmentId).previewRgb;
    const deepRgb = getPigment(deepPigment).previewRgb;

    // Dedicated Muted Low-Confidence Ambivalence veil ("hmm", "idk", "just a day"):
    // Grounded, understated Payne's Slate + Warm Sand Sienna (NEVER turquoise/bright serene calm!).
    if (isLowConfAmbivalence) {
      const spanLeft = regions.length === 1 ? 0.08 : clamp(cx - 0.3, 0.04, 0.42);
      const spanRight = regions.length === 1 ? 0.92 : clamp(cx + 0.3, 0.58, 0.96);
      const midX = (spanLeft + spanRight) * 0.5;
      pushFlatWash(
        region,
        'warm_sand_sienna',
        { x: spanLeft, y: cy + 0.04 },
        { x: midX, y: cy - 0.02 },
        { x: spanRight, y: cy + 0.02 },
        0.2,
        0.18,
        0.24,
        0.94,
        0,
        0.14,
        0.54,
        0.2,
        0.42,
        0
      );
      pushFlatWash(
        region,
        'paynes_slate',
        { x: spanLeft + 0.06, y: cy - 0.02 },
        { x: midX + 0.02, y: cy + 0.03 },
        { x: spanRight - 0.08, y: cy - 0.01 },
        0.14,
        0.12,
        0.3,
        0.88,
        1,
        0.34,
        0.74,
        0.24,
        0.5,
        0.18
      );
      if (idx === 0) {
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            midX,
            cy + 0.04,
            -0.06,
            0.34,
            0.05,
            0.02,
            concentratePigment(getPigment('paynes_slate').previewRgb, 0.2),
            getPigment('warm_sand_sienna').previewRgb,
            0.012,
            0.24,
            0.84,
            region.startT + 0.32,
            Math.min(0.88, region.endT),
            texRng,
            true
          )
        );
      }
      return;
    }

    // Dedicated Boredom flat-disengagement veil:
    // Pale muted Raw Sienna Sand + Payne's Slate low-contrast horizontal bands (NEVER lush calm!).
    if (region.state === 'boredom') {
      const spanLeft = regions.length === 1 ? -0.06 : clamp(cx - 0.34, -0.08, 0.4);
      const spanRight = regions.length === 1 ? 1.06 : clamp(cx + 0.34, 0.6, 1.08);
      const midX = (spanLeft + spanRight) * 0.5;
      const bandPrimary = region.pigmentId;
      const bandSecondary: PigmentId =
        region.pigmentId === 'paynes_slate' ? 'warm_sand_sienna' : 'paynes_slate';
      pushFlatWash(
        region,
        bandPrimary,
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
        bandSecondary,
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
          bandPrimary,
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

    // =========================================================================
    // v6 EMOTIONAL GEOMETRY ARCHITECTURES (Grief Absence, Culmination,
    // Interrupted Intrusion, Suppressed Anger, Interpenetrating Coexisting Tension)
    // =========================================================================

    // 1. Grief / Ritual Absence ("two cups for tea... Dad died... put one back"):
    // Heavy brooding natural_indigo/sepia_umber presence anchoring the left margin beside a
    // CONSPICUOUS EMPTY RAW-PAPER VOID and a faint receding echo across the gap!
    if (isGriefAbsence) {
      const isDistantEchoSlot = cx > 0.6;
      if (isDistantEchoSlot) {
        pushBloom(
          region,
          'atmosphere',
          region.pigmentId,
          cx,
          cy,
          0.14,
          0.11,
          0.14,
          0.28,
          0.95,
          0.22,
          0.66,
          0.26,
          Math.PI * 0.5,
          0.54
        );
        pushFlatWash(
          region,
          region.pigmentId,
          { x: cx - 0.1, y: cy + 0.04 },
          { x: cx + 0.02, y: cy - 0.02 },
          { x: cx + 0.14, y: cy + 0.02 },
          0.08,
          0.11,
          0.2,
          0.96,
          0,
          0.14,
          0.58,
          0.16,
          0.32,
          0.3
        );
      } else {
        // Monumental heavy presence bleeding off the left/lower-left edge, halting cleanly
        // before the conspicuous empty cotton-paper void on the right!
        pushFlatWash(
          region,
          region.pigmentId,
          { x: -0.14, y: 0.44 },
          { x: 0.14, y: 0.6 },
          { x: 0.42, y: 0.78 },
          0.42,
          0.3,
          0.56,
          0.84,
          1,
          0.66,
          0.86,
          0.18,
          0.48,
          0
        );
        pushBloom(
          region,
          'focal',
          'sepia_umber',
          cx - 0.02,
          cy + 0.06,
          0.22,
          0.18,
          -0.16,
          0.62,
          0.8,
          0.64,
          0.88,
          0.14,
          0.12,
          0.78
        );
        pushBloom(
          region,
          'pool',
          'natural_indigo',
          cx - 0.06,
          cy + 0.1,
          0.14,
          0.11,
          -0.1,
          0.84,
          0.72,
          0.76,
          0.9,
          0.24,
          0.1,
          0.74
        );
        pushDrip(region, cx - 0.05, cy + 0.08, 0.2, 0.006, deepRgb, 0.4, 0.1);
        pushDrip(region, cx + 0.07, cy + 0.12, 0.16, 0.005, inkRgb, 0.32, 0.35);
        for (let k = 0; k < 3; k++) {
          const sx = clamp(0.14 + k * 0.09 + compRng.range(-0.015, 0.015), 0.08, 0.38);
          const sy = compRng.range(0.28, 0.44);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 10 }, (_, s) => {
              const u = s / 9;
              return { x: sx + Math.sin(u * Math.PI * 1.6 + k) * 0.01, y: sy + 0.3 * u };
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
            haloRadiusNorm: 0.032,
            haloOpacity: 0.38,
            hasWisps: true,
            startT: clamp(region.startT + 0.34 + k * 0.05, 0.36, 0.76),
            endT: Math.min(0.94, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        // When solo grief region, place the faint receding echo across the conspicuous empty paper void
        if (regions.length === 1) {
          pushBloom(
            region,
            'atmosphere',
            'french_ultramarine',
            0.82,
            0.3,
            0.12,
            0.095,
            0.18,
            0.24,
            0.95,
            0.2,
            0.64,
            0.36,
            Math.PI * 0.5,
            0.52
          );
        }
      }
      return;
    }

    // 2. Quiet Accomplishment / Culmination ("played the whole piece on piano... She clapped"):
    // Grounded preparatory undertone gradually concentrating into glowing warm golden-amber light
    // softly cradled by luminous rose-madder warmth!
    if (isCulmination) {
      const isWitnessSlot =
        idx > 0 &&
        (region.state === 'tenderness' ||
          region.state === 'intimacy' ||
          region.motif === 'family-warmth' ||
          region.emotion === 'gratitude');
      if (isWitnessSlot || idx === 1) {
        // Luminous staining Rose Madder + Quinacridone Gold halo cradling the emerging light
        pushFlatWash(
          region,
          'rose_madder',
          { x: 0.42, y: 0.56 },
          { x: cx, y: cy },
          { x: 1.08, y: 0.14 },
          0.26,
          0.34,
          0.42,
          0.95,
          -1,
          0.2,
          0.3,
          0.08,
          0.3,
          0.08
        );
        pushBloom(
          region,
          'focal',
          region.pigmentId,
          cx,
          cy,
          0.24,
          0.18,
          -0.24,
          0.5,
          0.94,
          0.22,
          0.3,
          0.18,
          -0.3,
          0.48
        );
        pushBloom(
          region,
          'atmosphere',
          'quinacridone_gold',
          cx + 0.08,
          cy - 0.06,
          0.26,
          0.18,
          -0.2,
          0.34,
          0.96,
          0.16,
          0.24,
          0.28,
          -0.2,
          0.42
        );
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx - 0.02,
            cy + 0.04,
            -0.44,
            0.38,
            -0.16,
            0.04,
            concentratePigment(getPigment('rose_madder').previewRgb, 0.18),
            washRgb,
            0.022,
            0.34,
            0.9,
            region.startT + 0.3,
            Math.min(0.9, region.endT),
            texRng,
            true
          )
        );
      } else {
        // Grounded lower-left preparatory sand/earth mist gathering into concentrated glowing gold core!
        pushFlatWash(
          region,
          'warm_sand_sienna',
          { x: -0.08, y: 0.84 },
          { x: 0.24, y: 0.68 },
          { x: 0.58, y: 0.48 },
          0.3,
          0.22,
          0.32,
          0.92,
          1,
          0.24,
          0.54,
          0.18,
          0.44,
          0
        );
        pushFlatWash(
          region,
          'yellow_ochre',
          { x: 0.18, y: 0.68 },
          { x: cx + 0.04, y: cy - 0.02 },
          { x: 0.88, y: 0.24 },
          0.2,
          0.3,
          0.48,
          0.88,
          -1,
          0.34,
          0.44,
          0.14,
          0.42,
          0.12
        );
        pushBloom(
          region,
          'pool',
          'nickel_azo_gold',
          cx + 0.06,
          cy - 0.06,
          0.2,
          0.16,
          -0.28,
          0.74,
          0.86,
          0.34,
          0.32,
          0.2,
          -0.3,
          0.58
        );
        pushBloom(
          region,
          'atmosphere',
          'starlight_gold',
          cx + 0.12,
          cy - 0.1,
          0.3,
          0.2,
          -0.22,
          0.36,
          0.95,
          0.14,
          0.24,
          0.3,
          -0.25,
          0.44
        );
      }
      return;
    }

    // 3. Happiness Interrupted by Bad News:
    // Broad glowing warm wash abruptly cut into by a sharp-edged dark mineral intrusion!
    if (isInterrupted) {
      const isIntrusionSlot =
        idx > 0 &&
        (region.emotion === 'frustration' ||
          region.emotion === 'anxiety' ||
          region.emotion === 'melancholy' ||
          region.state === 'anger' ||
          region.state === 'grief' ||
          region.state === 'disappointment' ||
          region.state === 'overwhelm' ||
          region.state === 'tension' ||
          idx === 1);
      if (!isIntrusionSlot) {
        // Broad open warm soak-stain washing gently across the left & upper-center sheet
        pushFlatWash(
          region,
          region.pigmentId,
          { x: -0.12, y: 0.62 },
          { x: 0.34, y: 0.4 },
          { x: 0.78, y: 0.44 },
          0.42,
          0.32,
          0.46,
          0.92,
          -1,
          0.26,
          0.42,
          0.12,
          0.38,
          0
        );
        pushBloom(
          region,
          'focal',
          altPigment,
          cx,
          cy - 0.02,
          0.26,
          0.2,
          -0.14,
          0.52,
          0.9,
          0.28,
          0.38,
          0.14,
          Math.PI * 0.4,
          0.56
        );
      } else {
        // Razor-sharp wet-on-dry dark mineral wedge slashing abruptly into the warm wash!
        const intrudePigment: PigmentId =
          region.state === 'anger' || region.emotion === 'frustration'
            ? 'oxblood_crimson'
            : 'paynes_slate';
        pushFlatWash(
          region,
          intrudePigment,
          { x: 1.14, y: 0.34 },
          { x: 0.76, y: 0.5 },
          { x: 0.44, y: 0.6 },
          0.34,
          0.16,
          0.74,
          0.42,
          1,
          0.95,
          0.84,
          0.36,
          0.74,
          0.12
        );
        pushBloom(
          region,
          'pool',
          deepPigment,
          0.56,
          0.54,
          0.16,
          0.12,
          -0.44,
          0.86,
          0.44,
          0.95,
          0.86,
          0.2,
          2.6,
          0.88
        );
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            0.66,
            0.52,
            -2.66,
            0.46,
            -0.12,
            0.04,
            inkRgb,
            deepRgb,
            0.032,
            0.66,
            0.52,
            region.startT + 0.24,
            Math.min(0.86, region.endT),
            texRng,
            true
          )
        );
        const [is0, ic0, ie0] = fitCurveWithinMargin(
          [
            { x: 0.88, y: 0.4 },
            { x: 0.64, y: 0.52 },
            { x: 0.42, y: 0.6 },
          ],
          0.06
        );
        dryBrushes.push({
          id: dryId++,
          regionId: region.id,
          emotion: region.emotion,
          arcPosition: moment.position,
          start: is0,
          control: ic0,
          end: ie0,
          color: inkRgb,
          widthNorm: 0.064,
          bristles: 17,
          opacity: 0.46,
          startT: region.startT + 0.28,
          endT: Math.min(0.9, region.endT),
          seed: texRng.int(1, 1_000_000),
        });
        pushSplatterCloud(region, 0.56, 0.54, 0.28, 88, -2.66);
      }
      return;
    }

    // 4. Suppressed Anger (high control + low outward kinetic energy):
    // Deep concentrated dark oxblood/slate mineral core glimpsed underneath a pale composed surface veil!
    if (region.state === 'anger' && isSuppressedAngerEntry) {
      pushBloom(
        region,
        'pool',
        'oxblood_crimson',
        cx,
        cy + 0.02,
        0.15,
        0.115,
        -0.18,
        0.88,
        0.48,
        0.94,
        0.84,
        0.06,
        -0.2,
        0.82
      );
      pushBloom(
        region,
        'focal',
        'paynes_slate',
        cx + 0.03,
        cy + 0.03,
        0.12,
        0.095,
        0.2,
        0.78,
        0.5,
        0.92,
        0.86,
        0.14,
        2.8,
        0.78
      );
      // Restrained pale translucent surface veil holding the burning core beneath
      pushFlatWash(
        region,
        'warm_sand_sienna',
        { x: 0.08, y: cy - 0.02 },
        { x: 0.5, y: cy },
        { x: 0.92, y: cy - 0.01 },
        0.22,
        0.2,
        0.24,
        0.94,
        0,
        0.16,
        0.46,
        0.24,
        0.48,
        0.24
      );
      const [ss, sc, se] = fitCurveWithinMargin(
        [
          { x: cx - 0.14, y: cy + 0.02 },
          { x: cx, y: cy - 0.01 },
          { x: cx + 0.14, y: cy + 0.02 },
        ],
        0.08
      );
      dryBrushes.push({
        id: dryId++,
        regionId: region.id,
        emotion: region.emotion,
        arcPosition: moment.position,
        start: ss,
        control: sc,
        end: se,
        color: concentratePigment(getPigment('oxblood_crimson').previewRgb, 0.3),
        widthNorm: 0.044,
        bristles: 16,
        opacity: 0.42,
        startT: region.startT + 0.24,
        endT: Math.min(0.86, region.endT),
        seed: texRng.int(1, 1_000_000),
      });
      return;
    }

    // 5. Monumental Coexisting-Tension:
    // - Graduation + Missing Father (high significance): radiant upper gold sky over lower indigo abyss
    // - Simultaneous Joy & Heartbreak (e.g. sister leaving for dream job): vibrant interpenetrating identities
    //   crossing a luminous shared diagonal seam while keeping their own vivid pigment purity!
    if (
      relationship === 'coexisting-tension' &&
      regions.length >= 2 &&
      compositionId !== 'fracture' &&
      compositionId !== 'collision'
    ) {
      const hasHighSignificance =
        moments.some((m) => m.motif === 'achievement-light' || m.state === 'pride') &&
        moments.some(
          (m) => m.state === 'grief' || m.motif === 'missing-someone' || m.emotion === 'melancholy'
        );
      const isWarmBright =
        region.emotion === 'joy' ||
        region.emotion === 'excitement' ||
        region.emotion === 'hope' ||
        region.emotion === 'gratitude' ||
        region.state === 'pride' ||
        region.state === 'anticipation' ||
        region.state === 'tenderness' ||
        cy < 0.42;

      if (hasHighSignificance) {
        if (isWarmBright) {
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
          pushDrip(region, cx - 0.16, cy + 0.04, 0.18, 0.006, deepRgb, 0.36, 0);
          pushDrip(region, cx + 0.02, cy + 0.06, 0.15, 0.005, inkRgb, 0.3, 0.3);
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
      } else if (isWarmBright) {
        // Vibrant golden/luminous sweep entering from upper-right & interpenetrating across the shared center seam!
        const isGoldenPrimary =
          region.pigmentId === 'quinacridone_gold' ||
          region.pigmentId === 'nickel_azo_gold' ||
          region.pigmentId === 'yellow_ochre';
        const warmFocalPigment: PigmentId = isGoldenPrimary
          ? region.pigmentId === 'nickel_azo_gold'
            ? 'quinacridone_gold'
            : 'nickel_azo_gold'
          : altPigment;
        const warmAccentPigment: PigmentId = isGoldenPrimary ? 'starlight_gold' : accentPigment;
        pushFlatWash(
          region,
          region.pigmentId,
          { x: 1.14, y: 0.18 },
          { x: cx, y: cy },
          { x: 0.36, y: 0.54 },
          0.38,
          0.22,
          0.54,
          0.88,
          -1,
          0.42,
          0.38,
          0.16,
          0.44,
          0
        );
        pushBloom(
          region,
          'focal',
          warmFocalPigment,
          cx + 0.04,
          cy - 0.02,
          0.24,
          0.17,
          -0.36,
          0.6,
          0.86,
          0.4,
          0.36,
          0.14,
          -0.4,
          0.66
        );
        pushBloom(
          region,
          'accent',
          warmAccentPigment,
          clamp(cx + 0.14, 0.58, 0.92),
          clamp(cy - 0.1, 0.14, 0.42),
          0.16,
          0.12,
          -0.22,
          0.46,
          0.9,
          0.28,
          0.32,
          0.24,
          -0.2,
          0.56
        );
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx - 0.04,
            cy + 0.04,
            -0.54,
            0.42,
            -0.16,
            0.05,
            concentratePigment(washRgb, 0.2),
            washRgb,
            0.026,
            0.42,
            0.86,
            region.startT + 0.26,
            Math.min(0.88, region.endT),
            texRng,
            true
          )
        );
      } else {
        // Deep heartbreak/heavy identity entering from lower-left & interpenetrating across the shared center seam!
        pushFlatWash(
          region,
          region.pigmentId,
          { x: -0.14, y: 0.84 },
          { x: cx, y: cy },
          { x: 0.64, y: 0.46 },
          0.38,
          0.22,
          0.56,
          0.84,
          1,
          0.64,
          0.82,
          0.18,
          0.48,
          0.04
        );
        pushBloom(
          region,
          'focal',
          altPigment,
          cx - 0.04,
          cy + 0.02,
          0.24,
          0.17,
          0.22,
          0.62,
          0.8,
          0.62,
          0.84,
          0.16,
          -0.6,
          0.74
        );
        pushBloom(
          region,
          'pool',
          deepPigment,
          cx - 0.1,
          cy + 0.08,
          0.15,
          0.11,
          -0.12,
          0.8,
          0.74,
          0.72,
          0.88,
          0.24,
          -0.45,
          0.7
        );
        pushDrip(region, cx - 0.08, cy + 0.08, 0.18, 0.0055, deepRgb, 0.36, 0.15);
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

    // Dimensional tone-control expressive accents ("More intense" / "More complicated")
    // Guarantees tone controls visibly shift the canvas across ALL emotions including calm & gratitude!
    if (idx === 0) {
      if (dimensions.intensity >= 0.72) {
        if (compositionId !== 'constellation') {
          pushBloom(
            region,
            'pool',
            deepPigment,
            cx + compRng.range(-0.04, 0.04),
            cy + compRng.range(-0.03, 0.03),
            0.17,
            0.13,
            -0.28,
            0.72,
            0.66,
            0.74,
            0.78,
            0.22,
            -0.35,
            0.76
          );
        }
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx,
            cy,
            -0.34,
            0.44,
            0.16,
            0.05,
            mixRgb(inkRgb, deepRgb, 0.45),
            washRgb,
            0.028,
            0.48,
            0.76,
            region.startT + 0.28,
            Math.min(0.9, region.endT),
            texRng,
            true
          )
        );
      }
      if (dimensions.conflict >= 0.56) {
        pushFlatWash(
          region,
          altPigment,
          { x: clamp(cx - 0.26, -0.08, 0.72), y: clamp(cy + 0.16, 0.14, 0.94) },
          { x: cx + 0.02, y: cy - 0.04 },
          { x: clamp(cx + 0.28, 0.28, 1.08), y: clamp(cy - 0.14, 0.06, 0.86) },
          0.15,
          0.19,
          0.46,
          0.6,
          -1,
          0.78,
          0.74,
          0.32,
          0.64,
          0.2
        );
      }
    }

    // Authentic muted mineral weight & strain for short distress entries ("fix me", "not okay", "too much")
    if (isShortDistress && idx === 0) {
      pushBloom(
        region,
        'pool',
        deepPigment,
        cx,
        clamp(cy + 0.04, 0.35, 0.78),
        0.16,
        0.13,
        -0.14,
        0.78,
        0.66,
        0.78,
        0.88,
        0.22,
        -Math.PI * 0.45,
        0.74
      );
      pushDrip(region, cx - 0.03, clamp(cy + 0.06, 0.35, 0.78), 0.17, 0.0055, deepRgb, 0.36, 0.28);
      if (
        region.state === 'overwhelm' ||
        region.state === 'tension' ||
        region.emotion === 'anxiety'
      ) {
        const [ds, dc, de] = fitCurveWithinMargin(
          [
            { x: cx - 0.19, y: cy + 0.07 },
            { x: cx, y: cy - 0.03 },
            { x: cx + 0.19, y: cy - 0.04 },
          ],
          0.07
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
          bristles: 16,
          opacity: 0.36,
          startT: region.startT + 0.28,
          endT: Math.min(0.88, region.endT),
          seed: texRng.int(1, 1_000_000),
        });
      }
    }
  });

  // =========================================================================
  // EVOLVING REFLECTION OVER-GLAZE LAYER (v6 #102)
  // Glazes a luminous translucent Kubelka-Munk layer OVER the intact base painting
  // using isolated RNG so adding a reflection never reshuffles earlier regions!
  // =========================================================================
  const reflTexRng = createRng((textureSeed ^ 0x73c1a9) >>> 0);
  reflectionRegions.forEach((region, rIdx) => {
    const moment = reflectionMoments[rIdx];
    const { cx, cy } = region.bounds;
    const pigment = getPigment(region.pigmentId);
    const washRgb = pigment.previewRgb;
    const inkRgb = concentratePigment(washRgb, 0.26);

    flatWashes.push({
      id: washId++,
      regionId: region.id,
      emotion: region.emotion,
      pigmentId: region.pigmentId,
      p0: { x: clamp(cx - 0.28, -0.06, 0.72), y: clamp(cy + 0.12, 0.14, 0.94) },
      p1: { x: cx, y: clamp(cy - 0.06, 0.12, 0.88) },
      p2: { x: clamp(cx + 0.3, 0.28, 1.06), y: clamp(cy - 0.04, 0.1, 0.9) },
      widthStart: 0.18,
      widthEnd: 0.26,
      opacity: 0.3,
      wetness: 0.96,
      crispSide: 0,
      capillary: 0.22,
      granulation: clamp(pigment.granulation, 0.24, 0.78),
      scumble: 0.12,
      bristleTexture: 0.3,
      startT: 0.66,
      endT: 0.92,
      seed: reflTexRng.int(1, 1_000_000),
    });

    blooms.push({
      id: bloomId++,
      regionId: region.id,
      role: 'atmosphere',
      emotion: region.emotion,
      pigmentId: region.pigmentId,
      arcPosition: moment.position,
      cx,
      cy,
      radiusX: 0.2,
      radiusY: 0.16,
      rotation: reflRng.range(-0.4, 0.4),
      color: washRgb,
      coreColor: concentratePigment(washRgb, 0.18),
      opacity: 0.36,
      wetness: 0.95,
      capillary: 0.24,
      granulation: clamp(pigment.granulation, 0.24, 0.76),
      crispEdgeAngle: reflRng.range(-Math.PI, Math.PI),
      edgeAsymmetry: 0.48,
      startT: 0.72,
      endT: 0.95,
      seed: reflTexRng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(reflTexRng, 10, 4, 0.26),
    });

    wetStrokes.push(
      makeSmoothCurveStroke(
        wetId++,
        region.id,
        region.emotion,
        moment.position,
        cx,
        cy,
        reflRng.range(-0.48, 0.28),
        0.34,
        0.14,
        0.04,
        inkRgb,
        washRgb,
        0.015,
        0.34,
        0.9,
        0.78,
        0.96,
        reflTexRng,
        true
      )
    );
  });

  // Finalize unique, truthful visualRationale for every region using actual rendered marks
  const combinedRegions: PaintedRegion[] = [...baseRegions, ...reflectionRegions];
  const combinedMoments: ExperienceMoment[] = [...moments, ...reflectionMoments];
  const combinedTerritories: Territory[] = [...baseTerritories, ...reflectionTerritories];
  const usedRationaleKeys = new Set<string>();
  const finalRegions: PaintedRegion[] = combinedRegions.map((region, idx) => {
    const moment = combinedMoments[idx];
    const territory = combinedTerritories[idx];
    const marks: RegionMarkSummary = {
      hasFlatWash: flatWashes.some((w) => w.regionId === region.id),
      hasDryBrush: dryBrushes.some((d) => d.regionId === region.id),
      hasWetStroke: wetStrokes.some((s) => s.regionId === region.id),
      hasDrip: drips.some((d) => d.regionId === region.id),
      hasTendril: tendrils.some((t) => t.regionId === region.id),
      hasPool: blooms.some((b) => b.regionId === region.id && b.role === 'pool'),
    };
    return {
      ...region,
      visualRationale: buildVisualRationale(
        compositionId,
        moment,
        region.pigmentName,
        relationship,
        idx,
        territory,
        marks,
        usedRationaleKeys,
        {
          isLowConfAmbivalence,
          isShortDistress,
          isGriefAbsence,
          isCulmination,
          isInterrupted,
          isSuppressedAnger: region.state === 'anger' && isSuppressedAngerEntry,
        }
      ),
    };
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
    regions: finalRegions,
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
