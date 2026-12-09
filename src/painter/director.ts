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
  readonly x0: number;        // Normalized 0..1 top point
  readonly y0: number;
  readonly x1: number;        // Normalized 0..1 bottom point
  readonly y1: number;
  readonly halfWidth: number; // Normalized rift half-width (~0.036..0.048)
  readonly jagPhase: number;
  readonly jagAmp: number;
}

export interface BloomSpec {
  readonly id: number;
  readonly regionId: string;
  readonly role: BloomRole;
  readonly emotion: EmotionId;
  readonly pigmentId: PigmentId;
  readonly arcPosition: number;
  readonly cx: number;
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
  readonly blooms: readonly BloomSpec[];
  readonly wetStrokes: readonly WetStrokeSpec[];
  readonly dryBrushes: readonly DryBrushSpec[];
  readonly tendrils: readonly TendrilSpec[];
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

/**
 * Deterministic Mulberry32 PRNG for reproducible compositions & water flow variations.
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

export function clamp(value: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

/**
 * Uniformly translates (and only if needed, uniformly scales) a polyline so every point rests
 * inside [margin, 1 - margin] WITHOUT per-point axis clamping (preventing flat edges / L-kinks).
 */
export function fitCurveWithinMargin(pts: readonly Point2D[], margin = 0.1): Point2D[] {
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
 * Generates an irregular organic base polygon via recursive midpoint displacement
 * (Tyler Hobbs wet-watercolor polygon subdivision). Driven purely by textureRng so
 * `flow water again` refreshes organic silhouettes without shifting the artist's layout.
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
    const valid = rawMoments
      .filter((m) => m && m.emotion in EMOTION_PALETTES)
      .slice(0, 3);
    if (valid.length > 0) {
      const sum = valid.reduce((acc, m) => acc + (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33), 0) || 1;
      return valid.map((m, idx) => ({
        ...m,
        id: m.id || `moment-${idx + 1}`,
        role: m.role || (idx === 0 ? 'dominant' : idx === 1 ? 'supporting' : 'accent'),
        position: clamp(m.position, 0, 1, valid.length === 1 ? 0.5 : idx / Math.max(1, valid.length - 1)),
        weight: (Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0.33) / sum,
        intensity: clamp(m.intensity, 0.1, 1, 0.6),
        quote: m.quote || '',
      }));
    }
  }

  // Backward-compatible synthesis for v1/v2 EmotionAnalysis entries without `moments`
  const hasArcShift = arc.length >= 2 && arc[0].emotion !== arc[arc.length - 1].emotion;
  const pickCount = emotions.length === 1 || emotions[0].weight > 0.78 ? 1 : Math.min(3, emotions.length);
  const roles: readonly ('dominant' | 'supporting' | 'accent')[] = ['dominant', 'supporting', 'accent'];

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

  // Sensible artistic fallback for legacy entries without suggestedComposition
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

/**
 * Selects a distinct pigment for a moment based on its emotion, state, and role.
 */
function chooseMomentPigment(
  moment: ExperienceMoment,
  role: 'dominant' | 'supporting' | 'accent',
  compRng: Rng
): PigmentId {
  // Experiential state overrides for richer honesty (e.g. fatigue uses deep quiet indigo/slate, NOT irritation red!)
  if (moment.motif === 'work-rhythm') {
    return moment.emotion === 'frustration' ? 'burnt_sienna' : 'yellow_ochre';
  }
  if (moment.motif === 'achievement-light') {
    return 'nickel_azo_gold';
  }
  if (moment.motif === 'family-warmth') {
    return moment.emotion === 'joy' ? 'quinacridone_gold' : 'rose_madder';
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
 * Generates an honest, poetic, dash-free visual rationale linking the painted form & pigment
 * to the user's lived experience (shown when inspecting a spotlighted region!).
 */
function buildVisualRationale(
  compositionId: CompositionId,
  moment: ExperienceMoment,
  pigmentName: string,
  relationship: EmotionalRelationship
): string {
  if (moment.motif) {
    switch (moment.motif) {
      case 'work-rhythm':
        return `Repeated, evenly paced ${pigmentName} brushstrokes carry the steady rhythm of your sustained work.`;
      case 'family-warmth':
        return `Softly nested ${pigmentName} washes gather close around a warm center to hold the feeling of family and belonging.`;
      case 'reading-solitude':
        return `Concentric translucent ${pigmentName} layers open quietly into untouched paper to echo peaceful hours spent with yourself.`;
      case 'missing-someone':
        return `Two separated ${pigmentName} forms rest across wide empty paper, holding both presence and the quiet space left by absence.`;
      case 'decision-fork':
        return `Two diverging ${pigmentName} washes split gently from a shared point to mirror standing between open paths.`;
      case 'love-intertwine':
        return `Paired translucent ${pigmentName} ribbons weave softly wet-into-wet to reflect closeness and shared warmth.`;
      case 'interrupted-effort':
        return `A sweeping ${pigmentName} stroke pauses abruptly at a clean dry break where momentum was pulled away.`;
      case 'recovery-return':
        return `A tender ${pigmentName} glaze blooms softly back into pale space as steadiness begins to return.`;
      case 'uncertainty-mist':
        return `Soft, edgeless ${pigmentName} washes dissolve gently into the rag paper where things still feel open and unfinished.`;
      case 'achievement-light':
        return `A clear, luminous pool of ${pigmentName} glows in the upper light to mark what you carried across the finish line.`;
    }
  }

  if (relationship === 'coexisting-tension') {
    return `${pigmentName} holds its own distinct territory on the sheet so this feeling stays whole alongside the tension beside it.`;
  }

  switch (compositionId) {
    case 'stillness':
      return `A whisper-pale veil of ${pigmentName} leaves most of the cotton paper untouched so the sheet can rest in quiet stillness.`;
    case 'horizon':
      return `Long, unhurried horizontal bands of ${pigmentName} settle gently under an open sky of bare paper.`;
    case 'ascent':
      return `Upward sweeping ${pigmentName} washes lift diagonally from the ground toward brighter open space.`;
    case 'descent':
      return `Heavy ${pigmentName} pigment settles low along the paper with soft gravity trails falling gently downward.`;
    case 'collision':
      return `Forceful opposing ${pigmentName} washes and dry-brush sweeps meet at a sharp seam where pressure collides.`;
    case 'embrace':
      return `Nested ${pigmentName} washes and curved cradling strokes wrap gently around a warm, protected heart.`;
    case 'solitude':
      return `A single quiet island of ${pigmentName} rests inside wide untouched cotton paper with room to breathe.`;
    case 'eruption':
      return `Vibrant ${pigmentName} bursts outward from a dense core with lively arcs and radiant pigment spray.`;
    case 'labyrinth':
      return `Tight overlapping ${pigmentName} eddies and fine looping filaments hold the tangled loop of restless thoughts.`;
    case 'passage':
      return `${pigmentName} marks this stage of your day along the left to right passage across the sheet.`;
    case 'constellation':
      return `Suspended points of ${pigmentName} float apart across open sky like small moments of clarity and awe.`;
    case 'fracture':
      return `Granulated ${pigmentName} pulls sharply away from a clean dry-paper tear where continuity snapped.`;
  }
}

interface Territory {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
}

/**
 * Assigns explicit spatial territories to the 1..3 moments based on compositionId & relationship.
 * Guarantees chronological ordering for `chronological-shift` and non-overlapping spatial
 * polarity for `coexisting-tension` (NEVER averages competing feelings into one centered blob!).
 */
function assignMomentTerritories(
  compositionId: CompositionId,
  moments: readonly ExperienceMoment[],
  relationship: EmotionalRelationship,
  compRng: Rng
): Territory[] {
  const n = moments.length;

  // Special handling for simultaneous conflicting emotions: preserve distinct territories at full honesty!
  if (relationship === 'coexisting-tension' && n >= 2 && compositionId !== 'passage' && compositionId !== 'fracture' && compositionId !== 'collision') {
    const hasHighSignificance = moments.some((m) => m.motif === 'achievement-light' || m.state === 'pride') &&
      moments.some((m) => m.state === 'grief' || m.motif === 'missing-someone' || m.emotion === 'melancholy');

    if (hasHighSignificance) {
      // e.g. Graduation + missing father: radiant upper light vs deep heavy lower anchor!
      return moments.map((m, idx) => {
        const isBright = m.emotion === 'joy' || m.emotion === 'hope' || m.emotion === 'excitement' || m.state === 'pride' || m.motif === 'achievement-light';
        if (isBright) {
          return { cx: 0.54 + compRng.range(-0.06, 0.06), cy: 0.27 + compRng.range(-0.03, 0.03), rx: 0.24, ry: 0.16 };
        }
        if (idx <= 1) {
          return { cx: 0.44 + compRng.range(-0.06, 0.06), cy: 0.72 + compRng.range(-0.03, 0.03), rx: 0.26, ry: 0.16 };
        }
        return { cx: 0.76, cy: 0.52, rx: 0.14, ry: 0.12 };
      });
    }

    // Other coexisting tensions (e.g. exhausted + relaxed): distinct left/lower heavy anchor vs right/open easing wash
    return moments.map((m, idx) => {
      const isHeavy = m.state === 'fatigue' || m.state === 'grief' || m.state === 'tension' || m.state === 'overwhelm' || m.emotion === 'anxiety' || m.emotion === 'melancholy' || m.emotion === 'frustration';
      if (isHeavy) {
        return { cx: 0.34 + compRng.range(-0.04, 0.04), cy: 0.62 + compRng.range(-0.04, 0.04), rx: 0.2, ry: 0.17 };
      }
      if (idx <= 1) {
        return { cx: 0.68 + compRng.range(-0.04, 0.04), cy: 0.48 + compRng.range(-0.04, 0.04), rx: 0.22, ry: 0.17 };
      }
      return { cx: 0.52, cy: 0.3, rx: 0.15, ry: 0.12 };
    });
  }

  switch (compositionId) {
    case 'stillness':
      return moments.map((_, idx) =>
        idx === 0
          ? { cx: 0.48 + compRng.range(-0.06, 0.06), cy: 0.54 + compRng.range(-0.04, 0.04), rx: 0.18, ry: 0.13 }
          : { cx: 0.62 + compRng.range(-0.05, 0.05), cy: 0.48 + compRng.range(-0.04, 0.04), rx: 0.13, ry: 0.1 }
      );

    case 'solitude':
      return moments.map((m, idx) => {
        if (m.motif === 'missing-someone' && idx === 1) {
          return { cx: 0.74 + compRng.range(-0.04, 0.04), cy: 0.36 + compRng.range(-0.04, 0.04), rx: 0.11, ry: 0.1 };
        }
        if (idx === 0) {
          const side = compRng.chance(0.5) ? 0.38 : 0.6;
          return { cx: side + compRng.range(-0.04, 0.04), cy: 0.56 + compRng.range(-0.04, 0.04), rx: 0.15, ry: 0.14 };
        }
        return { cx: 0.68 + compRng.range(-0.05, 0.05), cy: 0.4 + compRng.range(-0.05, 0.05), rx: 0.11, ry: 0.1 };
      });

    case 'horizon':
      return moments.map((_, idx) => {
        const yBands = [0.64, 0.73, 0.56];
        const xOffsets = [0.5, 0.44, 0.58];
        return {
          cx: xOffsets[idx % 3] + compRng.range(-0.04, 0.04),
          cy: yBands[idx % 3] + compRng.range(-0.02, 0.02),
          rx: 0.36,
          ry: 0.09,
        };
      });

    case 'descent':
      return moments.map((_, idx) => {
        const xs = n === 1 ? [0.46] : n === 2 ? [0.34, 0.66] : [0.24, 0.52, 0.76];
        return {
          cx: xs[idx] + compRng.range(-0.04, 0.04),
          cy: 0.74 + compRng.range(-0.04, 0.05),
          rx: 0.2,
          ry: 0.14,
        };
      });

    case 'ascent':
      return moments.map((_, idx) => {
        const u = n === 1 ? 0.52 : idx / (n - 1);
        return {
          cx: 0.22 + u * 0.56 + compRng.range(-0.03, 0.03),
          cy: 0.74 - u * 0.48 + compRng.range(-0.03, 0.03),
          rx: 0.2,
          ry: 0.16,
        };
      });

    case 'embrace':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.5, cy: 0.52, rx: 0.24, ry: 0.22 };
        if (idx === 1) return { cx: 0.5 + compRng.range(-0.04, 0.04), cy: 0.52 + compRng.range(-0.03, 0.03), rx: 0.15, ry: 0.14 };
        return { cx: 0.5 + compRng.range(-0.05, 0.05), cy: 0.48 + compRng.range(-0.04, 0.04), rx: 0.1, ry: 0.1 };
      });

    case 'collision':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.31 + compRng.range(-0.03, 0.03), cy: 0.4 + compRng.range(-0.04, 0.04), rx: 0.22, ry: 0.18 };
        if (idx === 1) return { cx: 0.69 + compRng.range(-0.03, 0.03), cy: 0.6 + compRng.range(-0.04, 0.04), rx: 0.22, ry: 0.18 };
        return { cx: 0.5, cy: 0.5, rx: 0.14, ry: 0.14 };
      });

    case 'eruption':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.49 + compRng.range(-0.04, 0.04), cy: 0.5 + compRng.range(-0.04, 0.04), rx: 0.22, ry: 0.2 };
        const angle = idx === 1 ? -0.65 : 2.4;
        return {
          cx: clamp(0.5 + Math.cos(angle) * 0.24, 0.2, 0.8),
          cy: clamp(0.5 + Math.sin(angle) * 0.2, 0.22, 0.78),
          rx: 0.18,
          ry: 0.15,
        };
      });

    case 'labyrinth':
      return moments.map((_, idx) => {
        const offsets = [
          { dx: 0, dy: 0 },
          { dx: -0.09, dy: 0.07 },
          { dx: 0.09, dy: -0.06 },
        ];
        const o = offsets[idx % 3];
        return {
          cx: 0.49 + o.dx + compRng.range(-0.02, 0.02),
          cy: 0.5 + o.dy + compRng.range(-0.02, 0.02),
          rx: 0.18,
          ry: 0.17,
        };
      });

    case 'constellation':
      return moments.map((_, idx) => {
        const slots =
          n === 1
            ? [{ cx: 0.5, cy: 0.46 }]
            : n === 2
              ? [{ cx: 0.34, cy: 0.54 }, { cx: 0.68, cy: 0.36 }]
              : [{ cx: 0.24, cy: 0.58 }, { cx: 0.52, cy: 0.34 }, { cx: 0.78, cy: 0.52 }];
        const s = slots[idx];
        return { cx: s.cx, cy: s.cy, rx: 0.2, ry: 0.18 };
      });

    case 'fracture':
      return moments.map((_, idx) => {
        if (idx === 0) return { cx: 0.28, cy: 0.52, rx: 0.18, ry: 0.22 };
        if (idx === 1) return { cx: 0.73, cy: 0.48, rx: 0.18, ry: 0.22 };
        return { cx: 0.26, cy: 0.28, rx: 0.13, ry: 0.13 };
      });

    case 'passage':
    default: {
      // Strict chronological left -> center -> right mapping based on moment.position!
      const sorted = [...moments].sort((a, b) => a.position - b.position);
      const posMap = new Map<string, Territory>();
      sorted.forEach((m, idx) => {
        const slotX =
          sorted.length === 1
            ? 0.5
            : sorted.length === 2
              ? idx === 0
                ? 0.27
                : 0.73
              : idx === 0
                ? 0.22
                : idx === 1
                  ? 0.51
                  : 0.79;
        // Rest slightly lower-mid so upper sky of the cotton paper breathes generously!
        const isLightEnding = m.emotion === 'hope' || m.emotion === 'joy' || m.emotion === 'calm' || m.motif === 'family-warmth';
        const isHeavyMid = m.state === 'fatigue' || m.state === 'grief' || m.emotion === 'melancholy';
        const slotY = isHeavyMid ? 0.64 : isLightEnding && idx === sorted.length - 1 ? 0.56 : 0.58;
        posMap.set(m.id, {
          cx: slotX + compRng.range(-0.025, 0.025),
          cy: slotY + compRng.range(-0.03, 0.03),
          rx: sorted.length === 3 ? 0.15 : 0.21,
          ry: 0.17,
        });
      });
      return moments.map((m) => posMap.get(m.id) ?? { cx: 0.5, cy: 0.55, rx: 0.18, ry: 0.16 });
    }
  }
}

/**
 * Generates clean, curved, kink-free sable brushstrokes inside safe sheet bounds.
 */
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
  texRng: Rng
): WetStrokeSpec {
  const curveBend = arcSpan * bendRatio;
  const sWave = arcSpan * sWaveRatio;
  const rawPts: Point2D[] = [];
  const segs = 8;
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
    points: fitCurveWithinMargin(rawPts, 0.11),
    color,
    bleedColor,
    widthNorm,
    opacity,
    wetness,
    startT,
    endT,
    seed: texRng.int(1, 1_000_000),
  };
}

/**
 * The Intermediate Artistic Director:
 * Translates an EmotionAnalysis into a deliberate, structurally distinct CompositionPlan
 * across 12 iconic compositions, 1..3 explorable PaintedRegions, abstract life motifs,
 * and clean separation of `compositionSeed` (intention) vs `textureSeedOffset` (water flow).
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

  // CRITICAL SEPARATION:
  // compRng controls artistic structure, region centers, mark layout, pigments, timing.
  // texRng controls ONLY water flow jitter, organic polygon vertices, granulation & splatter scatter.
  const compRng = createRng(compositionSeed);
  const texRng = createRng(textureSeed);

  const territories = assignMomentTerritories(compositionId, moments, relationship, compRng);

  // Order animation entry chronologically for passage/ascent, or by role (dominant -> accent) otherwise
  const animOrderIndices = moments.map((_, idx) => idx);
  if (compositionId === 'passage' || relationship === 'chronological-shift') {
    animOrderIndices.sort((a, b) => moments[a].position - moments[b].position);
  }

  const slotTiming = new Map<number, { startT: number; endT: number }>();
  const mCount = moments.length;
  animOrderIndices.forEach((origIdx, orderPos) => {
    const startT = mCount === 1 ? 0.04 : 0.04 + orderPos * (0.56 / mCount);
    const endT = Math.min(0.92, startT + (mCount === 1 ? 0.8 : 0.44));
    slotTiming.set(origIdx, { startT, endT });
  });

  // Build the 1..3 PaintedRegions
  const regions: PaintedRegion[] = moments.map((moment, idx) => {
    const pigmentId = chooseMomentPigment(moment, moment.role, compRng);
    const pigment = getPigment(pigmentId);
    const territory = territories[idx];
    const timing = slotTiming.get(idx) ?? { startT: 0.05, endT: 0.85 };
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

  // Optional crisp dry-paper rift for `fracture`
  const fracture: FractureLine | undefined =
    compositionId === 'fracture'
      ? {
          x0: 0.55 + compRng.range(-0.05, 0.05),
          y0: 0.0,
          x1: 0.45 + compRng.range(-0.05, 0.05),
          y1: 1.0,
          halfWidth: 0.042,
          jagPhase: texRng.range(0, Math.PI * 2),
          jagAmp: 0.014,
        }
      : undefined;

  const blooms: BloomSpec[] = [];
  const wetStrokes: WetStrokeSpec[] = [];
  const dryBrushes: DryBrushSpec[] = [];
  const tendrils: TendrilSpec[] = [];
  const splatters: SplatterDot[] = [];

  let bloomId = 0;
  let wetId = 0;
  let dryId = 0;
  let tendrilId = 0;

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
    baseSides = 10
  ): void => {
    const pigment = getPigment(pigmentId);
    const startT = clamp(region.startT + localDelay * (region.endT - region.startT) * 0.5, 0, 0.78);
    const endT = clamp(startT + 0.24, startT + 0.08, 0.94);
    blooms.push({
      id: bloomId++,
      regionId: region.id,
      role,
      emotion: region.emotion,
      pigmentId,
      arcPosition: moments.find((m) => m.id === region.momentId)?.position ?? 0.5,
      cx: clamp(cx, 0.08, 0.92),
      cy: clamp(cy, 0.08, 0.92),
      radiusX: Math.max(0.025, radiusX),
      radiusY: Math.max(0.025, radiusY),
      rotation,
      color: pigment.previewRgb,
      coreColor: concentratePigment(pigment.previewRgb, 0.22),
      opacity: clamp(opacity, 0.12, 0.95),
      wetness: clamp(wetness, 0.25, 0.98),
      capillary: clamp(capillary, 0.05, 0.98),
      granulation: clamp(granulation, 0.1, 0.98),
      startT,
      endT,
      seed: texRng.int(1, 1_000_000),
      vertices: generateOrganicPolygon(texRng, baseSides, 4, 0.26),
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
    const arcPos = moments.find((m) => m.id === region.momentId)?.position ?? 0.5;
    for (let i = 0; i < count; i++) {
      const ang =
        biasAngle !== undefined
          ? biasAngle + texRng.gaussian() * 0.55
          : texRng.range(0, Math.PI * 2);
      const dist = Math.abs(texRng.gaussian()) * spread;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist;
      if (x < 0.03 || x > 0.97 || y < 0.03 || y > 0.97) continue;

      const rawHex = texRng.chance(0.45)
        ? texRng.pick(pal.pools)
        : texRng.chance(0.75)
          ? texRng.pick(pal.washes)
          : texRng.pick(pal.accents);
      const color = hexToRgb(rawHex);
      const roll = texRng.next();
      const radiusNorm =
        roll < 0.72
          ? texRng.range(0.001, 0.0024)
          : roll < 0.93
            ? texRng.range(0.0024, 0.0048)
            : texRng.range(0.0048, 0.008);
      splatters.push({
        regionId: region.id,
        x,
        y,
        radiusNorm,
        elongation: texRng.range(1.0, 1.55),
        angle: ang,
        color,
        opacity: roll > 0.78 ? texRng.range(0.24, 0.42) : texRng.range(0.32, 0.72),
        softBleed: roll > 0.78,
        emotion: region.emotion,
        arcPosition: arcPos,
        startT: clamp(region.startT + 0.35 + texRng.range(0, 0.25), 0.55, 0.95),
      });
    }
  };

  // Constellation pairwise separation tracker so points stay crisp and separated
  const constellationCenters: Point2D[] = [];

  // =========================================================================
  // COMPOSE EACH REGION ACCORDING TO THE CHOSEN STRUCTURAL COMPOSITION
  // =========================================================================
  regions.forEach((region, idx) => {
    const moment = moments[idx];
    const pal: EmotionPalette = getPalette(region.emotion);
    const { cx, cy, rx } = region.bounds;
    const altPigment: PigmentId =
      pal.pigments.pools[0] === region.pigmentId
        ? pal.pigments.washes[Math.min(1, pal.pigments.washes.length - 1)]
        : pal.pigments.pools[0];
    const accentPigment: PigmentId = pal.pigments.accents[0];
    const inkRgb = hexToRgb(pal.inks[0]);
    const haloRgb = hexToRgb(pal.halos[0]);
    const washRgb = getPigment(region.pigmentId).previewRgb;

    switch (compositionId) {
      case 'stillness': {
        // Radical restraint: 1..2 whisper-pale washes occupying only ~15-25% of cotton paper!
        // ZERO tendrils, ZERO splatters, ZERO wet strokes, ZERO dry-brush!
        if (idx === 0) {
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.18, 0.11, compRng.range(-0.1, 0.1), 0.28, 0.96, 0.14, 0.42, 0);
        } else if (idx === 1) {
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.12, 0.08, compRng.range(-0.1, 0.1), 0.22, 0.97, 0.12, 0.38, 0.3);
        }
        break;
      }

      case 'solitude': {
        // Quiet focused island (75-85% untouched cotton paper!). ZERO splatters, ZERO dry-brush!
        pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.115, 0.1, compRng.range(-0.2, 0.2), 0.52, 0.86, 0.42, 0.65, 0);
        if (idx === 0) {
          pushBloom(region, 'atmosphere', region.pigmentId, cx + 0.02, cy + 0.01, 0.155, 0.135, compRng.range(-0.15, 0.15), 0.26, 0.94, 0.18, 0.45, 0.22);
        }
        // Subtle weeping reed ONLY if deep loneliness/melancholy (never for serene reading solitude)
        if (moment.state === 'loneliness' && moment.motif !== 'reading-solitude' && idx === 0) {
          const pts = fitCurveWithinMargin(
            Array.from({ length: 10 }, (_, k) => {
              const u = k / 9;
              return { x: cx + Math.sin(u * Math.PI * 1.5) * 0.012, y: cy - 0.16 + u * 0.26 };
            }),
            0.08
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
            haloRadiusNorm: 0.032,
            haloOpacity: 0.34,
            hasWisps: true,
            startT: region.startT + 0.35,
            endT: Math.min(0.92, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        break;
      }

      case 'horizon': {
        // Long, calm horizontal bands (aspectRatio 3.0..4.4), vast untouched upper sky!
        // ZERO tendrils, ZERO splatters, ZERO dry-brush!
        const bandW = compRng.range(0.38, 0.48);
        const bandH = bandW / compRng.range(3.2, 4.3);
        const tilt = compRng.range(-0.03, 0.03);
        pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, bandW, bandH, tilt, 0.42, 0.93, 0.22, 0.56, 0);
        if (idx === 0) {
          pushBloom(region, 'focal', altPigment, cx + compRng.range(-0.08, 0.08), cy + 0.035, bandW * 0.72, bandH * 0.72, tilt, 0.48, 0.88, 0.32, 0.62, 0.25);
          // Optional single delicate horizontal waterline wash stroke
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              0.5,
              cy + 0.015,
              0.01,
              0.52,
              0.02,
              0,
              mixRgb(inkRgb, washRgb, 0.55),
              washRgb,
              0.014,
              0.24,
              0.92,
              region.startT + 0.35,
              Math.min(0.88, region.endT),
              texRng
            )
          );
        }
        break;
      }

      case 'descent': {
        // Heavy settled washes anchored low along bottom third, wide empty upper sky!
        // When paired with bright coexisting-tension (e.g. graduation + grief), keep the bright upper region
        // luminous and free of weeping stems so the emotional polarity reads with crystalline honesty!
        const isBrightCounterweight =
          relationship === 'coexisting-tension' &&
          (region.emotion === 'joy' ||
            region.emotion === 'hope' ||
            region.emotion === 'excitement' ||
            moment.state === 'pride' ||
            moment.motif === 'achievement-light');

        if (isBrightCounterweight) {
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.2, 0.135, -0.08, 0.42, 0.92, 0.24, 0.34, 0);
          pushBloom(region, 'focal', altPigment, cx + 0.02, cy, 0.12, 0.09, -0.06, 0.56, 0.88, 0.28, 0.3, 0.16);
          break;
        }

        // ZERO splatters, ZERO dry-brush! Soft gravity-pulled weeping tendrils (Sample 1 homage!).
        pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.165, 0.125, compRng.range(-0.18, 0.18), 0.56, 0.88, 0.48, 0.74, 0);
        pushBloom(region, 'pool', altPigment, cx + compRng.range(-0.06, 0.06), clamp(cy + 0.05, 0.66, 0.86), 0.095, 0.08, compRng.range(-0.2, 0.2), 0.76, 0.8, 0.56, 0.8, 0.2);
        if (idx === 0) {
          pushBloom(region, 'accent', accentPigment, clamp(cx + 0.24, 0.2, 0.82), clamp(cy + 0.03, 0.68, 0.86), 0.075, 0.068, 0.1, 0.62, 0.86, 0.44, 0.76, 0.32);
        }
        // Delicate gravity-pulled weeping vertical tendrils descending from mid-height into the pools
        const stemCount = idx === 0 ? 5 : 4;
        for (let k = 0; k < stemCount; k++) {
          const sx = clamp(cx - rx * 0.7 + (k / Math.max(1, stemCount - 1)) * rx * 1.4 + compRng.range(-0.02, 0.02), 0.12, 0.88);
          const sy = compRng.range(0.32, 0.54);
          const len = compRng.range(0.22, 0.36);
          const phase = texRng.range(0, Math.PI * 2);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 11 }, (_, s) => {
              const u = s / 10;
              return {
                x: sx + Math.sin(u * Math.PI * 2 + phase) * 0.011 + texRng.gaussian() * 0.002,
                y: sy + len * u,
              };
            }),
            0.06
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
            stemWidthNorm: 0.0026,
            haloRadiusNorm: 0.036,
            haloOpacity: 0.44,
            hasWisps: true,
            startT: clamp(region.startT + 0.32 + k * 0.04, 0.35, 0.74),
            endT: Math.min(0.94, region.endT + 0.08),
            seed: texRng.int(1, 1_000_000),
          });
        }
        break;
      }

      case 'ascent': {
        // Unbroken sweeping diagonal upward lift climbing bottom-left -> center -> luminous upper-right!
        const liftAngle = -0.66 + compRng.range(-0.08, 0.08);
        pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.24, 0.125, liftAngle, 0.42, 0.9, 0.28, 0.46, 0);
        pushBloom(region, 'focal', idx === regions.length - 1 ? accentPigment : altPigment, cx + 0.04, cy - 0.04, 0.15, 0.09, liftAngle, 0.54, 0.85, 0.36, 0.48, 0.18);
        if (idx === 0) {
          // Luminous transitional rising bridge wash across mid-sheet so lift feels continuous & soaring
          pushBloom(region, 'atmosphere', altPigment, 0.48 + compRng.range(-0.04, 0.04), 0.5 + compRng.range(-0.04, 0.04), 0.22, 0.105, liftAngle, 0.34, 0.93, 0.22, 0.44, 0.22);
        }
        // Sweeping upward diagonal sable brushstroke
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            idx === 0 ? 0.46 : cx,
            idx === 0 ? 0.52 : cy,
            liftAngle,
            idx === 0 ? 0.36 : 0.26,
            -0.14,
            0.04,
            mixRgb(inkRgb, washRgb, 0.42),
            washRgb,
            0.024,
            0.34,
            0.88,
            region.startT + 0.26,
            Math.min(0.88, region.endT),
            texRng
          )
        );
        // Graceful ascending light stems lifting toward upper-right open light
        const riseCount = idx === 0 ? 3 : 2;
        for (let k = 0; k < riseCount; k++) {
          const bx = clamp(cx + (k - 1) * 0.065, 0.12, 0.86);
          const by = clamp(cy + 0.09, 0.26, 0.86);
          const hLen = compRng.range(0.24, 0.36);
          const lean = compRng.range(0.08, 0.15);
          const pts = fitCurveWithinMargin(
            Array.from({ length: 10 }, (_, s) => {
              const u = s / 9;
              return { x: bx + lean * u + Math.sin(u * Math.PI) * 0.014, y: by - hLen * u };
            }),
            0.07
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
            stemWidthNorm: 0.0023,
            haloRadiusNorm: 0.032,
            haloOpacity: 0.4,
            hasWisps: true,
            startT: clamp(region.startT + 0.36 + k * 0.05, 0.4, 0.78),
            endT: Math.min(0.94, region.endT + 0.06),
            seed: texRng.int(1, 1_000_000),
          });
        }
        pushSplatterCloud(region, cx + 0.06, cy - 0.08, 0.18, 28, liftAngle);
        break;
      }

      case 'embrace': {
        // Lush, organic, asymmetric nested watercolor forms cradling a tender glowing heart
        // (Zero literal parentheses, zero jagged angles, zero dry-brush, zero scattered splatters!)
        if (idx === 0) {
          // Outer soft enveloping blush veil
          pushBloom(region, 'atmosphere', region.pigmentId, cx - 0.03, cy + 0.02, 0.3, 0.25, -0.18, 0.36, 0.92, 0.28, 0.38, 0);
          // Warm asymmetric cradling halo hugging from upper-right
          pushBloom(region, 'atmosphere', accentPigment, cx + 0.06, cy - 0.04, 0.22, 0.19, 0.24, 0.34, 0.9, 0.32, 0.36, 0.12);
          // Tender intimate core nestled inside
          pushBloom(region, 'focal', altPigment, cx - 0.01, cy + 0.01, 0.14, 0.125, -0.1, 0.56, 0.84, 0.36, 0.4, 0.2);
          // Broad, ultra-soft painterly cradling watercolor sweep curving gently underneath the heart
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx - 0.02,
              cy + 0.13,
              -0.14,
              0.38,
              0.22,
              0.04,
              mixRgb(inkRgb, washRgb, 0.55),
              washRgb,
              0.042,
              0.28,
              0.94,
              region.startT + 0.28,
              Math.min(0.86, region.endT),
              texRng
            ),
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.05,
              cy - 0.11,
              0.2,
              0.3,
              -0.2,
              -0.03,
              mixRgb(washRgb, getPigment(accentPigment).previewRgb, 0.5),
              washRgb,
              0.034,
              0.24,
              0.94,
              region.startT + 0.34,
              Math.min(0.88, region.endT),
              texRng
            )
          );
        } else {
          // Glowing inner warmth nestled inside the outer embrace
          pushBloom(region, 'pool', region.pigmentId, cx + compRng.range(-0.02, 0.02), cy + compRng.range(-0.02, 0.02), 0.1, 0.09, compRng.range(-0.2, 0.2), 0.62, 0.84, 0.34, 0.36, 0.16);
        }
        break;
      }

      case 'collision': {
        // Two bold opposing diagonal masses surging into a sharp center seam!
        // ZERO flower/dandelion tendrils! Forceful dry-brush & splatter impact!
        const isLeftSurge = idx % 2 === 0;
        const surgeAngle = isLeftSurge ? 0.54 : -2.6;
        pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.22, 0.115, isLeftSurge ? 0.54 : -0.54, 0.62, 0.54, 0.88, 0.78, 0);
        pushBloom(region, 'pool', altPigment, isLeftSurge ? cx + 0.09 : cx - 0.09, isLeftSurge ? cy + 0.05 : cy - 0.05, 0.11, 0.08, isLeftSurge ? 0.52 : -0.52, 0.78, 0.48, 0.92, 0.82, 0.18);

        // Opposing wet ribbon driving toward center collision seam
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            isLeftSurge ? 0.36 : 0.64,
            isLeftSurge ? 0.43 : 0.57,
            isLeftSurge ? 0.52 : -0.52,
            0.3,
            isLeftSurge ? 0.14 : -0.14,
            0,
            inkRgb,
            washRgb,
            0.03,
            0.54,
            0.62,
            region.startT + 0.24,
            Math.min(0.84, region.endT),
            texRng
          )
        );

        // Forceful opposing dry-brush sweeps colliding across the center
        const dryPerSide = idx === 0 ? 3 : 2;
        for (let k = 0; k < dryPerSide; k++) {
          const ang = (isLeftSurge ? 0.5 : -0.5) + compRng.range(-0.18, 0.18);
          const len = compRng.range(0.28, 0.42);
          const scx = clamp(cx + (isLeftSurge ? 0.08 : -0.08) + compRng.range(-0.04, 0.04), 0.2, 0.8);
          const scy = clamp(cy + (k - 1) * 0.06, 0.2, 0.8);
          const dx = Math.cos(ang) * len * 0.5;
          const dy = Math.sin(ang) * len * 0.5;
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: scx - dx, y: scy - dy },
              { x: scx - dy * 0.14, y: scy + dx * 0.14 },
              { x: scx + dx, y: scy + dy },
            ],
            0.09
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
            widthNorm: compRng.range(0.04, 0.066),
            bristles: 15,
            opacity: compRng.range(0.28, 0.42),
            startT: clamp(region.startT + 0.3 + k * 0.06, 0.35, 0.72),
            endT: Math.min(0.9, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        pushSplatterCloud(region, 0.5, 0.5, 0.26, idx === 0 ? 110 : 75, surgeAngle);
        break;
      }

      case 'eruption': {
        // Explosive Sample-2 wet-on-wet watercolor surge radiating asymmetrically from a vibrant dense core!
        // Varied scales & wet clouds + energetic arcing sable strokes + outward-flung splatter jets (never a rigid flower!)
        if (idx === 0) {
          // Luminous wide golden/coral atmospheric burst glow
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.28, 0.24, compRng.range(-0.4, 0.4), 0.38, 0.88, 0.32, 0.38, 0);
          // Rich velvety core pool
          pushBloom(region, 'pool', altPigment, cx - 0.02, cy + 0.01, 0.115, 0.105, 0, 0.82, 0.76, 0.56, 0.44, 0.06);
          // Asymmetric bursting wet-on-wet blooms flinging outward at varied distances & sizes
          const burstSpecs = [
            { ang: -2.4, dist: 0.16, rx: 0.145, ry: 0.115, pig: region.pigmentId },
            { ang: -0.55, dist: 0.19, rx: 0.13, ry: 0.095, pig: accentPigment },
            { ang: 0.65, dist: 0.14, rx: 0.125, ry: 0.105, pig: region.pigmentId },
            { ang: 2.35, dist: 0.18, rx: 0.11, ry: 0.09, pig: accentPigment },
          ];
          burstSpecs.forEach((b, k) => {
            const a = b.ang + compRng.range(-0.25, 0.25);
            pushBloom(
              region,
              'focal',
              b.pig,
              cx + Math.cos(a) * b.dist,
              cy + Math.sin(a) * b.dist * 0.84,
              b.rx,
              b.ry,
              a,
              0.52,
              0.82,
              0.48,
              0.44,
              0.12 + k * 0.06
            );
          });
          // 3 outward sweeping calligraphic sable arcs
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2 - 0.5 + compRng.range(-0.2, 0.2);
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                cx + Math.cos(ang) * 0.16,
                cy + Math.sin(ang) * 0.13,
                ang,
                0.24,
                0.18 * (k % 2 === 0 ? 1 : -1),
                0.05,
                mixRgb(inkRgb, washRgb, 0.35),
                washRgb,
                0.024,
                0.44,
                0.82,
                region.startT + 0.26 + k * 0.06,
                Math.min(0.86, region.endT),
                texRng
              )
            );
          }
          // Generous multi-directional joyful watercolor spray
          pushSplatterCloud(region, cx, cy, 0.34, 240);
        } else {
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.14, 0.11, compRng.range(-0.6, 0.6), 0.54, 0.82, 0.48, 0.44, 0.1);
          pushSplatterCloud(region, cx, cy, 0.25, 110);
        }
        break;
      }

      case 'labyrinth': {
        // Tight, knotted, looping nervous center with high capillary friction & tangled circular filaments!
        // ZERO wide serene washes, ZERO dandelion halos!
        const eddyCount = idx === 0 ? 3 : 2;
        for (let k = 0; k < eddyCount; k++) {
          const ang = (k / eddyCount) * Math.PI * 2 + compRng.range(-0.4, 0.4);
          const dist = compRng.range(0.03, 0.11);
          pushBloom(
            region,
            k === 0 ? 'pool' : 'focal',
            k % 2 === 0 ? region.pigmentId : altPigment,
            cx + Math.cos(ang) * dist,
            cy + Math.sin(ang) * dist,
            0.09,
            0.082,
            compRng.range(-0.8, 0.8),
            0.54,
            0.56,
            0.88,
            0.74,
            k * 0.1
          );
        }

        // Knotted looping wet stroke curving inward
        wetStrokes.push(
          makeSmoothCurveStroke(
            wetId++,
            region.id,
            region.emotion,
            moment.position,
            cx,
            cy,
            compRng.range(-Math.PI, Math.PI),
            0.22,
            0.26 * (idx % 2 === 0 ? 1 : -1),
            0.1,
            inkRgb,
            washRgb,
            0.018,
            0.4,
            0.66,
            region.startT + 0.25,
            Math.min(0.84, region.endT),
            texRng
          )
        );

        // Tangled curving/looping nervous ink threads spiraling tightly around the anxious knot!
        const loopCount = idx === 0 ? 7 : 4;
        for (let k = 0; k < loopCount; k++) {
          const startAng = compRng.range(0, Math.PI * 2);
          const sweep = compRng.range(2.2, 4.2) * (k % 2 === 0 ? 1 : -1);
          const rStart = compRng.range(0.05, 0.14);
          const rEnd = compRng.range(0.08, 0.2);
          const lcx = cx + compRng.range(-0.07, 0.07);
          const lcy = cy + compRng.range(-0.07, 0.07);
          const steps = 18;
          const rawLoop: Point2D[] = [];
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const a = startAng + sweep * u;
            const rad = rStart + (rEnd - rStart) * u + Math.sin(u * Math.PI * 4) * 0.012;
            rawLoop.push({
              x: lcx + Math.cos(a) * rad,
              y: lcy + Math.sin(a) * rad * 0.88,
            });
          }
          tendrils.push({
            id: tendrilId++,
            regionId: region.id,
            emotion: region.emotion,
            arcPosition: moment.position,
            direction: 'trembling',
            spine: fitCurveWithinMargin(rawLoop, 0.1),
            crownIndex: rawLoop.length - 1,
            inkColor: k % 3 === 0 ? hexToRgb(pal.accents[0]) : inkRgb,
            haloColor: haloRgb,
            stemWidthNorm: 0.0021,
            haloRadiusNorm: 0.004, // ZERO dandelion halos in labyrinth!
            haloOpacity: 0,
            hasWisps: false,
            startT: clamp(region.startT + 0.28 + k * 0.035, 0.3, 0.76),
            endT: Math.min(0.94, region.endT + 0.06),
            seed: texRng.int(1, 1_000_000),
          });
        }
        break;
      }

      case 'constellation': {
        // 6..9 crisp separated floating wash-points suspended across wide untouched sky!
        // Enforce strict minimum distance between points so they read unmistakably as a constellation!
        const ptsForRegion = idx === 0 ? 4 : 3;
        const localPoints: Point2D[] = [];
        for (let k = 0; k < ptsForRegion; k++) {
          let chosen: Point2D | null = null;
          for (let attempt = 0; attempt < 28; attempt++) {
            const px = clamp(cx + compRng.range(-0.22, 0.22), 0.12, 0.88);
            const py = clamp(cy + compRng.range(-0.24, 0.24), 0.12, 0.84);
            const tooClose = constellationCenters.some((c) => Math.hypot(c.x - px, c.y - py) < 0.145);
            if (!tooClose) {
              chosen = { x: px, y: py };
              break;
            }
          }
          if (!chosen) continue;
          constellationCenters.push(chosen);
          localPoints.push(chosen);

          const ptR = compRng.range(0.038, 0.064);
          const ptPigment = k === 0 ? region.pigmentId : k === 1 ? altPigment : accentPigment;
          pushBloom(region, k === 0 ? 'pool' : 'focal', ptPigment, chosen.x, chosen.y, ptR, ptR * compRng.range(0.88, 1.12), compRng.range(-0.5, 0.5), 0.64, 0.84, 0.42, 0.72, k * 0.12, 9);

          // Delicate ethereal spore puff floating at select constellation stars
          if (k < 2) {
            const stemH = compRng.range(0.09, 0.16);
            const pts = fitCurveWithinMargin(
              Array.from({ length: 8 }, (_, s) => {
                const u = s / 7;
                return { x: chosen!.x + Math.sin(u * Math.PI) * 0.008, y: chosen!.y + stemH * u };
              }),
              0.08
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
              haloRadiusNorm: 0.028,
              haloOpacity: 0.38,
              hasWisps: true,
              startT: clamp(region.startT + 0.32 + k * 0.08, 0.35, 0.78),
              endT: Math.min(0.94, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
        }
        // Fine starry pigment dust suspended lightly around constellation nodes
        for (const p of localPoints) {
          pushSplatterCloud(region, p.x, p.y, 0.11, 16);
        }
        break;
      }

      case 'fracture': {
        // Two severed halves split sharply by an unpainted dry-paper fissure (enforced at pixel level!)
        const isLeftHalf = cx < 0.5;
        const sideOffset = isLeftHalf ? -0.05 : 0.05;
        pushBloom(region, 'focal', region.pigmentId, cx + sideOffset, cy, 0.19, 0.2, compRng.range(-0.25, 0.25), 0.64, 0.58, 0.88, 0.8, 0);
        pushBloom(region, 'pool', altPigment, isLeftHalf ? 0.4 : 0.61, cy + compRng.range(-0.08, 0.08), 0.11, 0.13, compRng.range(-0.3, 0.3), 0.76, 0.52, 0.94, 0.82, 0.2);

        // Broken dry-brush edges pulling sharply away from the dry-paper tear
        for (let k = 0; k < 2; k++) {
          const edgeX = isLeftHalf ? 0.42 : 0.58;
          const outDir = isLeftHalf ? Math.PI + compRng.range(-0.35, 0.35) : compRng.range(-0.35, 0.35);
          const len = compRng.range(0.18, 0.28);
          const sy = clamp(cy + (k === 0 ? -0.1 : 0.1), 0.2, 0.8);
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: edgeX, y: sy },
              { x: edgeX + Math.cos(outDir) * len * 0.5, y: sy + Math.sin(outDir) * len * 0.5 + 0.03 },
              { x: edgeX + Math.cos(outDir) * len, y: sy + Math.sin(outDir) * len },
            ],
            0.09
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
            widthNorm: compRng.range(0.036, 0.055),
            bristles: 14,
            opacity: 0.36,
            startT: clamp(region.startT + 0.3 + k * 0.08, 0.34, 0.74),
            endT: Math.min(0.9, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        }
        pushSplatterCloud(region, cx, cy, 0.18, 38);
        break;
      }

      case 'passage':
      default: {
        // Distinct sequential phases moving cleanly Left -> Center -> Right!
        // Respects each phase's own emotion/state character with ZERO irrelevant flower tendrils!
        const isAnxiousPhase = region.emotion === 'anxiety' || region.state === 'overwhelm';
        const isFrustratedPhase = region.emotion === 'frustration' || region.state === 'tension';
        const isCalmPhase = region.emotion === 'calm' || region.state === 'stillness' || region.state === 'relief';
        const isFatiguePhase = region.state === 'fatigue';

        if (moment.motif === 'work-rhythm') {
          // Soft warm ochre ground wash behind the rhythmic work strokes (rendered in motif block below)
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.15, 0.16, 0.05, 0.34, 0.82, 0.36, 0.52, 0);
        } else if (isCalmPhase) {
          // Broad, quiet, airy horizontal opening wash
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.21, 0.11, 0.02, 0.42, 0.94, 0.22, 0.52, 0);
          if (idx === regions.length - 1) {
            // Faint warm home/peace accent glow tucked softly at the far edge
            pushBloom(region, 'accent', accentPigment, clamp(cx + 0.07, 0.15, 0.88), cy + 0.03, 0.08, 0.07, 0, 0.38, 0.92, 0.2, 0.38, 0.26);
          }
        } else if (isFatiguePhase) {
          // Concentrated heavy-yet-soft settled deep blue pool at center
          pushBloom(region, 'pool', region.pigmentId, cx, cy, 0.125, 0.105, -0.08, 0.68, 0.84, 0.44, 0.68, 0);
          pushBloom(region, 'atmosphere', altPigment, cx + 0.02, cy - 0.02, 0.16, 0.12, 0, 0.32, 0.92, 0.24, 0.56, 0.2);
        } else if (isAnxiousPhase) {
          // Tight high-capillary stormy cluster + short nervous filaments inside this territory ONLY
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.13, 0.12, -0.22, 0.58, 0.58, 0.84, 0.72, 0);
          pushBloom(region, 'pool', altPigment, cx - 0.03, cy + 0.04, 0.085, 0.08, 0.15, 0.7, 0.54, 0.88, 0.76, 0.18);
          for (let k = 0; k < 3; k++) {
            const ang = compRng.range(-Math.PI * 0.75, -Math.PI * 0.15);
            const rawLoop = Array.from({ length: 12 }, (_, s) => {
              const u = s / 11;
              return {
                x: cx + (k - 1) * 0.045 + Math.cos(ang) * 0.14 * u + Math.sin(u * Math.PI * 3.2) * 0.014,
                y: cy + 0.05 + Math.sin(ang) * 0.14 * u + Math.cos(u * Math.PI * 2.5) * 0.01,
              };
            });
            tendrils.push({
              id: tendrilId++,
              regionId: region.id,
              emotion: region.emotion,
              arcPosition: moment.position,
              direction: 'trembling',
              spine: fitCurveWithinMargin(rawLoop, 0.08),
              crownIndex: rawLoop.length - 1,
              inkColor: inkRgb,
              haloColor: haloRgb,
              stemWidthNorm: 0.002,
              haloRadiusNorm: 0.004,
              haloOpacity: 0,
              hasWisps: false,
              startT: clamp(region.startT + 0.28 + k * 0.05, 0.3, 0.78),
              endT: Math.min(0.92, region.endT),
              seed: texRng.int(1, 1_000_000),
            });
          }
        } else if (isFrustratedPhase) {
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.15, 0.11, -0.45, 0.62, 0.52, 0.88, 0.78, 0);
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: cx - 0.11, y: cy + 0.08 },
              { x: cx + 0.01, y: cy - 0.03 },
              { x: cx + 0.12, y: cy - 0.09 },
            ],
            0.09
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
            widthNorm: 0.044,
            bristles: 14,
            opacity: 0.34,
            startT: region.startT + 0.26,
            endT: Math.min(0.88, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
        } else {
          // Luminous expressive focal wash honoring the moment's own pigment
          pushBloom(region, 'focal', region.pigmentId, cx, cy, 0.16, 0.135, compRng.range(-0.22, 0.22), 0.54, 0.84, 0.42, 0.56, 0);
          pushBloom(region, 'atmosphere', altPigment, cx + 0.03, cy - 0.02, 0.19, 0.145, compRng.range(-0.15, 0.15), 0.32, 0.9, 0.26, 0.48, 0.2);
          if (region.emotion === 'excitement' || region.emotion === 'joy') {
            pushSplatterCloud(region, cx, cy, 0.16, 48);
          }
        }
        break;
      }
    }

    // =========================================================================
    // WEAVE ABSTRACT LIFE MOTIFS (NON-LITERAL PAINTERLY MARKS) INTO THIS REGION
    // =========================================================================
    if (moment.motif && compositionId !== 'stillness') {
      switch (moment.motif) {
        case 'work-rhythm': {
          // 5 organically hand-brushed rhythmic vertical/tilted ochre brushstrokes (Cy Twombly / Agnes Martin cadence)
          const barCount = 5;
          const barSpacing = 0.034;
          const startX = clamp(cx - ((barCount - 1) * barSpacing) * 0.5, 0.11, 0.72);
          for (let b = 0; b < barCount; b++) {
            const bx = startX + b * barSpacing + compRng.range(-0.004, 0.004);
            const by = cy + compRng.range(-0.025, 0.025);
            const barH = 0.15 + compRng.range(0, 0.085);
            wetStrokes.push(
              makeSmoothCurveStroke(
                wetId++,
                region.id,
                region.emotion,
                moment.position,
                bx,
                by,
                -Math.PI * 0.47 + compRng.range(-0.06, 0.06),
                barH,
                0.05 * (b % 2 === 0 ? 1 : -1),
                0,
                concentratePigment(washRgb, 0.14),
                washRgb,
                0.019 + compRng.range(-0.003, 0.004),
                0.44 + compRng.range(-0.06, 0.06),
                0.82,
                clamp(region.startT + 0.1 + b * 0.045, 0.08, 0.72),
                Math.min(0.84, region.endT),
                texRng
              )
            );
          }
          break;
        }

        case 'family-warmth': {
          // Broad tranquil welcoming outer halo + soft nested warm washes around a glowing hearth center
          pushBloom(region, 'atmosphere', 'viridian_sage', cx - 0.02, cy + 0.02, 0.17, 0.115, 0.04, 0.24, 0.94, 0.18, 0.42, 0.06);
          pushBloom(region, 'focal', 'rose_madder', cx + 0.01, cy, 0.11, 0.095, 0.08, 0.46, 0.88, 0.3, 0.34, 0.14);
          pushBloom(region, 'pool', 'quinacridone_gold', cx + 0.02, cy - 0.01, 0.065, 0.06, 0, 0.56, 0.86, 0.26, 0.28, 0.24);
          break;
        }

        case 'reading-solitude': {
          // Softly expanding concentric translucent layers opening outward into ample quiet paper
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.165, 0.145, 0.05, 0.24, 0.94, 0.22, 0.42, 0.16);
          pushBloom(region, 'atmosphere', region.pigmentId, cx, cy, 0.215, 0.185, -0.04, 0.16, 0.96, 0.16, 0.36, 0.28);
          break;
        }

        case 'missing-someone': {
          // A poignant distant pale echo wash separated across wide untouched cotton paper
          const echoX = cx < 0.5 ? clamp(cx + 0.36, 0.62, 0.84) : clamp(cx - 0.36, 0.16, 0.38);
          const echoY = clamp(cy - 0.18, 0.18, 0.48);
          pushBloom(region, 'atmosphere', region.pigmentId, echoX, echoY, 0.095, 0.085, 0, 0.28, 0.93, 0.28, 0.64, 0.28);
          break;
        }

        case 'decision-fork': {
          // Two clean diverging curved strokes splitting apart from a shared origin
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.06,
              cy - 0.06,
              -0.65,
              0.22,
              -0.14,
              0,
              inkRgb,
              washRgb,
              0.018,
              0.42,
              0.8,
              region.startT + 0.24,
              Math.min(0.86, region.endT),
              texRng
            ),
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx + 0.06,
              cy + 0.06,
              0.65,
              0.22,
              0.14,
              0,
              mixRgb(inkRgb, washRgb, 0.45),
              washRgb,
              0.018,
              0.4,
              0.82,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng
            )
          );
          break;
        }

        case 'love-intertwine': {
          // Paired contrasting translucent pigments gently weaving around each other
          wetStrokes.push(
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy - 0.02,
              -0.18,
              0.28,
              0.12,
              0.09,
              washRgb,
              washRgb,
              0.022,
              0.4,
              0.88,
              region.startT + 0.24,
              Math.min(0.86, region.endT),
              texRng
            ),
            makeSmoothCurveStroke(
              wetId++,
              region.id,
              region.emotion,
              moment.position,
              cx,
              cy + 0.02,
              -0.18,
              0.28,
              -0.12,
              -0.09,
              getPigment(accentPigment).previewRgb,
              washRgb,
              0.022,
              0.38,
              0.88,
              region.startT + 0.3,
              Math.min(0.88, region.endT),
              texRng
            )
          );
          break;
        }

        case 'interrupted-effort': {
          // A bold sweeping stroke abruptly cut short by a clean dry break
          const [s, c, e] = fitCurveWithinMargin(
            [
              { x: cx - 0.14, y: cy + 0.06 },
              { x: cx - 0.03, y: cy },
              { x: cx + 0.04, y: cy - 0.04 },
            ],
            0.09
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
            widthNorm: 0.042,
            bristles: 14,
            opacity: 0.34,
            startT: region.startT + 0.25,
            endT: Math.min(0.86, region.endT),
            seed: texRng.int(1, 1_000_000),
          });
          break;
        }

        case 'recovery-return': {
          // Warm gentle color blooming softly back into a pale misted region
          pushBloom(region, 'atmosphere', 'quinacridone_gold', cx + 0.05, cy - 0.02, 0.13, 0.105, -0.1, 0.34, 0.92, 0.2, 0.34, 0.24);
          break;
        }

        case 'uncertainty-mist': {
          // Soft low-capillary fog dissolving gently into paper
          pushBloom(region, 'atmosphere', region.pigmentId, cx + 0.03, cy - 0.03, 0.2, 0.16, 0.1, 0.24, 0.97, 0.08, 0.44, 0.2);
          break;
        }

        case 'achievement-light': {
          // Bright concentrated luminous core radiating subtle warm clarity
          pushBloom(region, 'pool', 'nickel_azo_gold', cx, cy, 0.115, 0.095, -0.12, 0.68, 0.86, 0.32, 0.26, 0.1);
          pushBloom(region, 'atmosphere', 'starlight_gold', cx, cy, 0.21, 0.15, -0.1, 0.34, 0.95, 0.14, 0.22, 0.22);
          break;
        }
      }
    }
  });

  // Sort blooms chronologically for smooth Kubelka-Munk optical reveal
  blooms.sort((a, b) => a.startT - b.startT);

  const avgGran =
    blooms.length > 0
      ? blooms.reduce((acc, b) => acc + b.granulation, 0) / blooms.length
      : 0.45;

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
    blooms,
    wetStrokes,
    dryBrushes,
    tendrils,
    splatters,
    paperToothStrength: clamp(0.13 + avgGran * 0.1, 0.12, 0.24),
  };
}

/**
 * Hit-tests a normalized canvas coordinate `(normX, normY)` in `[0, 1]` against the painting's
 * 1..3 `PaintedRegion`s. Returns the closest matching region (preferring tighter/inner regions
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
    const rx = Math.max(0.08, r.bounds.rx * 1.15);
    const ry = Math.max(0.08, r.bounds.ry * 1.15);
    const dx = (normX - r.bounds.cx) / rx;
    const dy = (normY - r.bounds.cy) / ry;
    const ellipDist = Math.hypot(dx, dy);

    if (ellipDist <= 1.05) {
      // Slightly favor smaller/inner focal regions when concentric so inner heart is clickable!
      const areaWeight = Math.sqrt(rx * ry);
      const score = ellipDist * 0.8 + areaWeight * 0.45;
      if (score < bestScore) {
        bestScore = score;
        bestRegion = r;
      }
    }
  }

  return bestRegion;
}
