import type { EmotionAnalysis, EmotionId } from '../emotion/types';
import {
  concentratePigment,
  dilutePigment,
  EMOTION_PALETTES,
  getPalette,
  hexToRgb,
  mixRgb,
  rgbToCss,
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
  HISTORICAL_PIGMENTS,
  KM_LUT_MAX_X,
  PAPER_SPECTRUM,
  SPECTRAL_BANDS,
  spectralToRgb,
  type PigmentId,
  type WatercolorPigment,
} from './pigments';
import {
  clamp,
  createRng,
  directComposition,
  generateOrganicPolygon,
  type BloomRole,
  type BloomSpec,
  type CompositionPlan,
  type DirectOptions,
  type DripSpec,
  type DryBrushSpec,
  type FlatWashSpec,
  type FractureLine,
  type PaintedRegion,
  type Point2D,
  type SplatterDot,
  type TendrilSpec,
  type WetStrokeSpec,
} from './director';

export { createRng, generateOrganicPolygon, directComposition, hitTestPaintedRegion } from './director';
export type {
  BloomRole,
  BloomSpec,
  CompositionPlan,
  DirectOptions,
  DripSpec,
  DryBrushSpec,
  FlatWashSpec,
  FractureLine,
  PaintedRegion,
  Point2D,
  Rng,
  SplatterDot,
  TendrilSpec,
  WetStrokeSpec,
} from './director';

interface SpectralLayerSprite {
  readonly startT: number;
  readonly endT: number;
  readonly isFlatWash: boolean;
  readonly canvas: HTMLCanvasElement;
  readonly normLeft: number;
  readonly normTop: number;
  readonly normWidth: number;
  readonly normHeight: number;
}

export interface RenderResources {
  readonly plan: CompositionPlan;
  readonly layerSprites: readonly SpectralLayerSprite[];
  readonly finalSpectralCanvas: HTMLCanvasElement | null;
  readonly regionSpectralCanvases: ReadonlyMap<string, HTMLCanvasElement>;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly dpr: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

export function buildCompositionPlan(
  analysis: EmotionAnalysis,
  seedOffsetOrOptions: number | DirectOptions = 0
): CompositionPlan {
  if (typeof seedOffsetOrOptions === 'number') {
    return directComposition(analysis, { textureSeedOffset: seedOffsetOrOptions });
  }
  return directComposition(analysis, seedOffsetOrOptions);
}

function buildPolarContourLut(vertices: readonly Point2D[], bins = 256): Float32Array {
  const lut = new Float32Array(bins);
  const n = vertices.length;
  if (n < 3) {
    lut.fill(1);
    return lut;
  }

  const angles = new Float32Array(n);
  const radii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(vertices[i].y, vertices[i].x);
    angles[i] = a < 0 ? a + Math.PI * 2 : a;
    radii[i] = Math.max(0.35, Math.min(1.65, Math.hypot(vertices[i].x, vertices[i].y)));
  }

  const counts = new Float32Array(bins);
  for (let i = 0; i < n; i++) {
    const idx = Math.floor((angles[i] / (Math.PI * 2)) * bins) % bins;
    lut[idx] += radii[i];
    counts[idx] += 1;
  }
  for (let i = 0; i < bins; i++) {
    if (counts[i] > 0) lut[i] /= counts[i];
  }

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

function fractureLineCenterX(f: FractureLine, ny: number): number {
  return (
    f.x0 +
    (f.x1 - f.x0) * ny +
    Math.sin(ny * Math.PI * 5 + f.jagPhase) * f.jagAmp +
    Math.cos(ny * Math.PI * 11 + f.jagPhase * 1.7) * (f.jagAmp * 0.42)
  );
}

/**
 * Pure physical watercolor pigment thickness evaluator for a single point inside a wash.
 * Incorporates:
 * - Curtis et al. (1997) capillary edge darkening & cold-press paper valley granulation
 * - Lost-and-Found directional edge sharpness (`edgeAlignment` in [-0.9, +0.9]: + = crisp found wet-on-dry edge, - = soft lost atmospheric mist!)
 * - Tarashikomi wet-on-wet intersection softening
 */
export function evaluatePhysicalPigmentThickness(params: {
  readonly role: BloomRole;
  readonly rNorm: number;
  readonly paperHeight: number;
  readonly priorWetness: number;
  readonly baseStrength: number;
  readonly wetness: number;
  readonly capillary: number;
  readonly pigment: WatercolorPigment;
  readonly granulationBias: number;
  readonly angularVar: number;
  readonly coreFactor: number;
  readonly edgeAlignment?: number; // [-1, +1]: +1 crisp "found" edge, -1 dissolving "lost" edge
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
    edgeAlignment = 0,
  } = params;

  const sharpness = clamp(edgeAlignment, -0.88, 0.88);
  const effectiveWetness = clamp(wetness + priorWetness * 0.22, 0.18, 0.99);
  const advection =
    (0.5 - paperHeight) * (0.12 + (1 - effectiveWetness) * 0.12) + priorWetness * 0.06;
  const advectedR = rNorm - advection;

  // Base feather width modulated strongly by lost-and-found directional sharpness:
  // Found edge (+): crisp organic wet-on-dry tooth; Lost edge (-): wide gossamer mist!
  const baseFeather =
    role === 'atmosphere'
      ? 0.52 + effectiveWetness * 0.36
      : role === 'pool'
        ? 0.22 + effectiveWetness * 0.3
        : 0.16 + effectiveWetness * 0.32;
  const feather = clamp(baseFeather * (1 - sharpness * 0.74), 0.04, 1.15);

  const wetMask = 1 - smoothstep(1 - feather * 0.72, 1 + feather * 0.28, advectedR);
  if (wetMask <= 0.002) {
    return { wetMask: 0, thickness: 0, capillaryBoost: 0 };
  }

  let bodyProfile: number;
  if (role === 'atmosphere') {
    bodyProfile = Math.pow(wetMask, 1.28) * (0.72 + coreFactor * 0.36);
  } else if (role === 'pool') {
    const coreGlow = Math.exp(-advectedR * advectedR * 2.2) * (0.8 + coreFactor * 0.42);
    bodyProfile = wetMask * (0.5 + coreGlow * 0.92);
  } else {
    bodyProfile = wetMask * (0.64 + coreFactor * 0.28 + advectedR * 0.12);
  }

  // Capillary backrun concentrates strongly along crisp "found" wet-on-dry edges and dissolves on "lost" sides!
  const dryBoundaryFactor = 1 - priorWetness * 0.56;
  const rimWidth = clamp(0.068 * (1 - sharpness * 0.35), 0.038, 0.11);
  const rimCenter = 0.89 + sharpness * 0.04;
  const rimDist = (advectedR - rimCenter) / rimWidth;
  const rimBand = Math.exp(-rimDist * rimDist);
  const rimAsymmetry = clamp(1 + sharpness * 1.1, 0.12, 2.05);
  const rimStrength = role === 'atmosphere' ? capillary * 0.3 : capillary;
  const capillaryBoost =
    rimStrength *
    pigment.edgeDarkening *
    rimBand *
    angularVar *
    rimAsymmetry *
    dryBoundaryFactor *
    wetMask *
    0.88;

  // Cold-press paper valley granulation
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

function setContextFilter(ctx: CanvasRenderingContext2D, filter: string): void {
  if ('filter' in ctx) {
    ctx.filter = filter;
  }
}

/**
 * Rasterizes a wide curved hake / Frankenthaler soak-stain FlatWashSpec directly into the
 * 6-band Kubelka-Munk spectral buffer coupled to PaperField (with bristle streaking,
 * lost-and-found side edges, off-edge bleeding, and raised paper-peak dry scumbling!).
 */
function depositFlatWashIntoSpectral(
  wash: FlatWashSpec,
  spectral: Float32Array,
  basePaper: Float32Array,
  wetnessMap: Float32Array,
  simW: number,
  simH: number,
  paperField: PaperField,
  grainScale: number,
  fracture: FractureLine | undefined,
  captureSprite: boolean
): SpectralLayerSprite | null {
  const pigment = getPigment(wash.pigmentId);
  const simMinDim = Math.min(simW, simH);
  const rng = createRng(wash.seed);

  const spineSamples = 48;
  const sx = new Float32Array(spineSamples + 1);
  const sy = new Float32Array(spineSamples + 1);
  const nx = new Float32Array(spineSamples + 1);
  const ny = new Float32Array(spineSamples + 1);
  const halfW = new Float32Array(spineSamples + 1);

  const p0x = wash.p0.x * simW;
  const p0y = wash.p0.y * simH;
  const p1x = wash.p1.x * simW;
  const p1y = wash.p1.y * simH;
  const p2x = wash.p2.x * simW;
  const p2y = wash.p2.y * simH;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (let i = 0; i <= spineSamples; i++) {
    const u = i / spineSamples;
    const inv = 1 - u;
    const x = inv * inv * p0x + 2 * inv * u * p1x + u * u * p2x;
    const y = inv * inv * p0y + 2 * inv * u * p1y + u * u * p2y;
    const tx = 2 * inv * (p1x - p0x) + 2 * u * (p2x - p1x);
    const ty = 2 * inv * (p1y - p0y) + 2 * u * (p2y - p1y);
    const len = Math.hypot(tx, ty) || 1;
    const wNorm = wash.widthStart + (wash.widthEnd - wash.widthStart) * u;
    const hw = Math.max(8, wNorm * simMinDim * 0.5);

    sx[i] = x;
    sy[i] = y;
    nx[i] = -ty / len;
    ny[i] = tx / len;
    halfW[i] = hw;

    const pad = hw * 1.48;
    if (x - pad < minX) minX = x - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y - pad < minY) minY = y - pad;
    if (y + pad > maxY) maxY = y + pad;
  }

  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  const x1 = Math.min(simW - 1, Math.ceil(maxX));
  const y1 = Math.min(simH - 1, Math.ceil(maxY));
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  if (bw <= 1 || bh <= 1) return null;

  let spriteCanvas: HTMLCanvasElement | null = null;
  let sCtx: CanvasRenderingContext2D | null = null;
  let spriteImg: ImageData | null = null;
  let sData: Uint8ClampedArray | null = null;

  if (captureSprite) {
    spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = bw;
    spriteCanvas.height = bh;
    sCtx = spriteCanvas.getContext('2d');
    spriteImg = sCtx ? sCtx.createImageData(bw, bh) : null;
    sData = spriteImg?.data ?? null;
  }

  const phaseA = rng.range(0, Math.PI * 2);
  const phaseB = rng.range(0, Math.PI * 2);
  const bristlePhase1 = rng.range(0, Math.PI * 2);
  const bristlePhase2 = rng.range(0, Math.PI * 2);
  const baseStrength = wash.opacity * 1.2;

  for (let py = y0; py <= y1; py++) {
    const nyNorm = py / simH;
    const ty = py * grainScale;
    const rowOff = py * simW;
    const syIdx = py - y0;
    const riftCenter = fracture ? fractureLineCenterX(fracture, nyNorm) : -10;

    for (let px = x0; px <= x1; px++) {
      let riftCapBoost = 0;
      let riftEdgeMask = 1;
      if (fracture) {
        const nxNorm = px / simW;
        const hRift = samplePaperHeight(paperField, px * grainScale, ty);
        const raggedHalfW = fracture.halfWidth + (hRift - 0.5) * 0.018;
        const distFromRift = Math.abs(nxNorm - riftCenter);
        if (distFromRift < raggedHalfW - 0.004) continue;
        riftEdgeMask = smoothstep(raggedHalfW - 0.004, raggedHalfW + 0.008, distFromRift);
        const tornMargin = distFromRift - raggedHalfW;
        if (tornMargin >= 0 && tornMargin < 0.028) {
          riftCapBoost = (1 - tornMargin / 0.028) * 0.82;
        }
      }

      // Coarse-to-fine closest spine sample with CONTINUOUS sub-segment projection (zero stair-stepping!)
      let bestIdx = 0;
      let bestDistSq = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= spineSamples; i += 6) {
        const ddx = px - sx[i];
        const ddy = py - sy[i];
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
      const lo = Math.max(0, bestIdx - 6);
      const hi = Math.min(spineSamples, bestIdx + 6);
      for (let i = lo; i <= hi; i++) {
        const ddx = px - sx[i];
        const ddy = py - sy[i];
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }

      // Continuous projection onto adjacent spine segment [segA -> segB] for buttery smooth u & v
      let segA = bestIdx;
      let segB = bestIdx;
      if (bestIdx === 0) {
        segA = 0;
        segB = 1;
      } else if (bestIdx === spineSamples) {
        segA = spineSamples - 1;
        segB = spineSamples;
      } else {
        const dPrev = (px - sx[bestIdx - 1]) ** 2 + (py - sy[bestIdx - 1]) ** 2;
        const dNext = (px - sx[bestIdx + 1]) ** 2 + (py - sy[bestIdx + 1]) ** 2;
        if (dPrev < dNext) {
          segA = bestIdx - 1;
          segB = bestIdx;
        } else {
          segA = bestIdx;
          segB = bestIdx + 1;
        }
      }

      const abx = sx[segB] - sx[segA];
      const aby = sy[segB] - sy[segA];
      const abLenSq = abx * abx + aby * aby || 1;
      const proj = clamp(((px - sx[segA]) * abx + (py - sy[segA]) * aby) / abLenSq, 0, 1);

      const projX = sx[segA] + abx * proj;
      const projY = sy[segA] + aby * proj;
      const projNx = nx[segA] + (nx[segB] - nx[segA]) * proj;
      const projNy = ny[segA] + (ny[segB] - ny[segA]) * proj;
      const hw = halfW[segA] + (halfW[segB] - halfW[segA]) * proj;

      const ddx = px - projX;
      const ddy = py - projY;
      const distSq = ddx * ddx + ddy * ddy;
      if (distSq > hw * hw * 2.15) continue;

      const u = (segA + proj) / spineSamples;
      const signedPerp = ddx * projNx + ddy * projNy;
      const v = signedPerp / hw;

      // Organic flowing soak-stain edge undulation along the sweep (Frankenthaler bay contours!)
      const edgeUndulate =
        Math.sin(u * Math.PI * 3.2 + phaseA) * 0.16 +
        Math.cos(u * Math.PI * 6.8 + phaseB) * 0.08;
      const idx = rowOff + px;
      const h = samplePaperHeight(paperField, px * grainScale, ty);
      const priorWet = wetnessMap[idx];

      // Paper valley advection makes the soak-stain edge hug microscopic cotton hollows
      const absV = Math.abs(v + edgeUndulate) - (0.5 - h) * 0.15 - priorWet * 0.05;
      if (absV > 1.42) continue;

      // Lost-and-Found side edge sharpness!
      const sideSign = v >= 0 ? 1 : -1;
      const sideAlign = wash.crispSide === 0 ? -0.35 : sideSign * wash.crispSide * 0.82;
      const sideFeather = clamp((0.18 + wash.wetness * 0.42) * (1 - sideAlign * 0.72), 0.045, 0.85);
      const lateralMask = 1 - smoothstep(1 - sideFeather * 0.72, 1 + sideFeather * 0.28, absV);

      // Organic ROUNDED soak-stain caps (NEVER straight masking-tape rectangular cutoffs!)
      // Curves smoothly inward with v^2 + paper tooth + low-frequency lobe variation!
      const capCurve =
        v * v * 0.15 +
        (0.5 - h) * 0.08 +
        Math.sin(v * Math.PI * 2.2 + phaseA) * 0.045;
      const endFadeSpan = 0.22 + wash.wetness * 0.14;
      const startCap = smoothstep(0.01 + capCurve, endFadeSpan + capCurve, u);
      const endCap = 1 - smoothstep(1 - endFadeSpan - capCurve, 0.99 - capCurve, u);
      const wetMask = lateralMask * startCap * endCap;
      if (wetMask <= 0.002) continue;

      // Japanese flat hake bristle streaking running longitudinally along the brush stroke
      const bristleStreak =
        1 -
        wash.bristleTexture *
          (0.16 * (0.5 + 0.5 * Math.sin(v * 22 + bristlePhase1 + u * 2.2)) +
            0.12 * (0.5 + 0.5 * Math.cos(v * 43 + bristlePhase2 - u * 1.5)));

      // Moisture load gradient + subtle wet pooling bead near lift-off end (u ~ 0.86)
      const liftOffPool = Math.exp(-Math.pow((u - 0.86) / 0.07, 2)) * 0.24 * wash.capillary;
      const loadProfile = (0.76 + (1 - u) * 0.28 + liftOffPool) * bristleStreak;

      // Crisp capillary backrun ONLY along the "found" wet-on-dry side
      const rimBand = Math.exp(-Math.pow((absV - 0.89) / 0.065, 2));
      const rimAsym = clamp(1 + sideAlign * 1.15, 0.08, 2.0);
      const capillaryBoost =
        wash.capillary *
        pigment.edgeDarkening *
        rimBand *
        rimAsym *
        (1 - priorWet * 0.55) *
        wetMask *
        0.72;

      // Cold-press valley granulation vs Turner/Mitchell raised paper-peak dry scumbling!
      const granCoeff = clamp(pigment.granulation * (0.55 + wash.granulation * 0.5), 0.06, 0.94);
      const granMod = clamp(
        1 + granCoeff * (0.52 - h) * 1.75,
        1 - granCoeff * 0.6,
        1 + granCoeff * 1.02
      );

      // Scumble kisses raised peaks (h > 0.44) and breaks cleanly across deep paper valleys near edges/tail!
      let scumbleMask = 1;
      if (wash.scumble > 0.02) {
        const dryZone = clamp((u * 0.65 + absV * 0.55) * wash.scumble, 0, 1);
        const peakCatch = smoothstep(0.28 + dryZone * 0.26, 0.56 + dryZone * 0.16, h);
        scumbleMask = 1 - dryZone * 0.72 * (1 - peakCatch);
      }

      const thickness = clamp(
        baseStrength * (wetMask * loadProfile + capillaryBoost + riftCapBoost * wetMask) * granMod * scumbleMask * riftEdgeMask,
        0,
        KM_LUT_MAX_X
      );
      if (thickness <= 0.001) continue;

      const specOffset = idx * SPECTRAL_BANDS;
      glazePigmentIntoBuffer(spectral, specOffset, pigment, thickness);

      const addedWet = wetMask * scumbleMask * (0.4 + wash.wetness * 0.55);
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
        const sIdx = (syIdx * bw + (px - x0)) * 4;
        sData[sIdx] = rgb.r;
        sData[sIdx + 1] = rgb.g;
        sData[sIdx + 2] = rgb.b;
        const visAlpha = smoothstep(0.003, 0.08, maxDelta) * smoothstep(0.002, 0.16, wetMask);
        sData[sIdx + 3] = Math.round(visAlpha * 255);
      }
    }
  }

  if (spriteCanvas && sCtx && spriteImg) {
    sCtx.putImageData(spriteImg, 0, 0);
    return {
      startT: wash.startT,
      endT: wash.endT,
      isFlatWash: true,
      canvas: spriteCanvas,
      normLeft: x0 / simW,
      normTop: y0 / simH,
      normWidth: bw / simW,
      normHeight: bh / simH,
    };
  }
  return null;
}

/**
 * Runs the 6-band Spectral Kubelka-Munk optical simulation for all FlatWashes + Blooms
 * in chronological order so wet-on-wet optical glazes interact physically!
 */
function simulateSpectralLayer(
  flatWashes: readonly FlatWashSpec[],
  blooms: readonly BloomSpec[],
  simW: number,
  simH: number,
  paperField: PaperField,
  grainScale: number,
  fracture: FractureLine | undefined,
  captureSprites: boolean
): {
  canvas: HTMLCanvasElement;
  sprites: SpectralLayerSprite[];
} {
  const simMinDim = Math.min(simW, simH);
  const pixelCount = simW * simH;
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

  // Merge flatWashes & blooms in chronological order so glazing order matches live reveal!
  type SimStep =
    | { readonly kind: 'wash'; readonly startT: number; readonly wash: FlatWashSpec }
    | { readonly kind: 'bloom'; readonly startT: number; readonly bloom: BloomSpec };

  const queue: SimStep[] = [
    ...flatWashes.map((w): SimStep => ({ kind: 'wash', startT: w.startT, wash: w })),
    ...blooms.map((b): SimStep => ({ kind: 'bloom', startT: b.startT, bloom: b })),
  ];
  queue.sort((a, b) => a.startT - b.startT);

  const sprites: SpectralLayerSprite[] = [];

  for (const item of queue) {
    if (item.kind === 'wash') {
      const sp = depositFlatWashIntoSpectral(
        item.wash,
        spectral,
        basePaper,
        wetnessMap,
        simW,
        simH,
        paperField,
        grainScale,
        fracture,
        captureSprites
      );
      if (sp) sprites.push(sp);
      continue;
    }

    const bloom = item.bloom;
    const pigment = getPigment(bloom.pigmentId);
    const contourLut = buildPolarContourLut(bloom.vertices, 256);
    const rng = createRng(bloom.seed);

    const cxPx = bloom.cx * simW;
    const cyPx = bloom.cy * simH;
    const rxPx = Math.max(8, bloom.radiusX * simMinDim);
    const ryPx = Math.max(8, bloom.radiusY * simMinDim);
    const cosR = Math.cos(-bloom.rotation);
    const sinR = Math.sin(-bloom.rotation);

    const coreOffX = rng.range(-0.26, 0.26);
    const coreOffY = rng.range(-0.26, 0.26);
    const rimPhase1 = rng.range(0, Math.PI * 2);
    const rimPhase2 = rng.range(0, Math.PI * 2);
    const rimPhase3 = rng.range(0, Math.PI * 2);

    const maxBound = Math.max(rxPx, ryPx) * (bloom.role === 'atmosphere' ? 1.85 : 1.55);
    const x0 = Math.max(0, Math.floor(cxPx - maxBound));
    const y0 = Math.max(0, Math.floor(cyPx - maxBound));
    const x1 = Math.min(simW - 1, Math.ceil(cxPx + maxBound));
    const y1 = Math.min(simH - 1, Math.ceil(cyPx + maxBound));
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (bw <= 1 || bh <= 1) continue;

    let spriteCanvas: HTMLCanvasElement | null = null;
    let sCtx: CanvasRenderingContext2D | null = null;
    let spriteImg: ImageData | null = null;
    let sData: Uint8ClampedArray | null = null;

    if (captureSprites) {
      spriteCanvas = document.createElement('canvas');
      spriteCanvas.width = bw;
      spriteCanvas.height = bh;
      sCtx = spriteCanvas.getContext('2d');
      spriteImg = sCtx ? sCtx.createImageData(bw, bh) : null;
      sData = spriteImg?.data ?? null;
    }

    const baseStrength =
      bloom.role === 'atmosphere'
        ? bloom.opacity * 1.15
        : bloom.role === 'pool'
          ? bloom.opacity * 1.55
          : bloom.opacity * 1.25;

    for (let py = y0; py <= y1; py++) {
      const dy = py - cyPx;
      const ny = py / simH;
      const ty = py * grainScale;
      const rowOff = py * simW;
      const sy = py - y0;
      const riftCenter = fracture ? fractureLineCenterX(fracture, ny) : -10;

      for (let px = x0; px <= x1; px++) {
        let riftCapillaryBoost = 0;
        let riftEdgeMask = 1;
        if (fracture) {
          const nx = px / simW;
          const hRift = samplePaperHeight(paperField, px * grainScale, ty);
          const raggedHalfW = fracture.halfWidth + (hRift - 0.5) * 0.018;
          const distFromRift = Math.abs(nx - riftCenter);
          if (distFromRift < raggedHalfW - 0.004) continue;
          riftEdgeMask = smoothstep(raggedHalfW - 0.004, raggedHalfW + 0.008, distFromRift);
          const tornMargin = distFromRift - raggedHalfW;
          if (tornMargin >= 0 && tornMargin < 0.028) {
            riftCapillaryBoost = (1 - tornMargin / 0.028) * 0.82;
          }
        }

        const dx = px - cxPx;
        const lx = dx * cosR - dy * sinR;
        const ly = dx * sinR + dy * cosR;
        const ux = lx / rxPx;
        const uy = ly / ryPx;
        const radialRaw = Math.hypot(ux, uy);
        if (radialRaw > 1.75) continue;

        let ang = Math.atan2(uy, ux);
        const worldAng = Math.atan2(dy, dx);
        if (ang < 0) ang += Math.PI * 2;
        const binFloat = (ang / (Math.PI * 2)) * 256;
        const b0 = Math.floor(binFloat) & 255;
        const b1 = (b0 + 1) & 255;
        const bFrac = binFloat - Math.floor(binFloat);
        const contourR = contourLut[b0] + (contourLut[b1] - contourLut[b0]) * bFrac;

        const rNorm = radialRaw / Math.max(0.35, contourR);
        if (rNorm > 1.52) continue;

        const idx = rowOff + px;
        const h = samplePaperHeight(paperField, px * grainScale, ty);
        const priorWet = wetnessMap[idx];

        const angularVar = clamp(
          0.76 +
            Math.sin(ang * 2 + rimPhase1) * 0.32 +
            Math.cos(ang * 4 + rimPhase2) * 0.2 +
            Math.sin(ang * 7 + rimPhase3) * 0.14,
          0.18,
          1.38
        );

        // Lost-and-Found directional alignment!
        const edgeAlignment = Math.cos(worldAng - bloom.crispEdgeAngle) * bloom.edgeAsymmetry;

        const coreDist = Math.hypot(ux - coreOffX, uy - coreOffY);
        const coreFactor = Math.exp(-coreDist * coreDist * 1.35);

        const evaluated = evaluatePhysicalPigmentThickness({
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
          edgeAlignment,
        });

        const wetMask = evaluated.wetMask * riftEdgeMask;
        const thickness = clamp(
          (evaluated.thickness + riftCapillaryBoost * wetMask * baseStrength) * riftEdgeMask,
          0,
          KM_LUT_MAX_X
        );

        if (wetMask <= 0.002 || thickness <= 0.001) continue;

        const specOffset = idx * SPECTRAL_BANDS;

        if (priorWet > 0.22 && pigment.staining < 0.55 && rNorm > 0.72 && rNorm < 1.02) {
          const lift = (1 - pigment.staining) * priorWet * 0.06 * wetMask;
          for (let b = 0; b < SPECTRAL_BANDS; b++) {
            spectral[specOffset + b] += (PAPER_SPECTRUM[b] - spectral[specOffset + b]) * lift;
          }
        }

        glazePigmentIntoBuffer(spectral, specOffset, pigment, thickness);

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
          const visAlpha = smoothstep(0.004, 0.09, maxDelta) * smoothstep(0.002, 0.16, wetMask);
          sData[sIdx + 3] = Math.round(visAlpha * 255);
        }
      }
    }

    if (spriteCanvas && sCtx && spriteImg) {
      sCtx.putImageData(spriteImg, 0, 0);
      sprites.push({
        startT: bloom.startT,
        endT: bloom.endT,
        isFlatWash: false,
        canvas: spriteCanvas,
        normLeft: x0 / simW,
        normTop: y0 / simH,
        normWidth: bw / simW,
        normHeight: bh / simH,
      });
    }
  }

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
      out[o + 3] = Math.round(smoothstep(0.003, 0.065, maxDelta) * 255);
    }
    fCtx.putImageData(img, 0, 0);
  }

  return { canvas: finalCanvas, sprites };
}

export interface PrepareRenderOptions {
  readonly highResExport?: boolean;
}

export function prepareRenderResources(
  plan: CompositionPlan,
  logicalWidth: number,
  logicalHeight: number,
  dpr: number,
  options?: PrepareRenderOptions
): RenderResources {
  const regionMap = new Map<string, HTMLCanvasElement>();
  if (typeof document === 'undefined') {
    return {
      plan,
      layerSprites: [],
      finalSpectralCanvas: null,
      regionSpectralCanvases: regionMap,
      logicalWidth,
      logicalHeight,
      dpr,
    };
  }

  // Real-time interactive painting uses a fast 460px optical simulation buffer (~35ms);
  // print-grade PNG & dated postcard exports raise the Kubelka-Munk simulation cap to 1120px!
  const highRes = Boolean(options?.highResExport);
  const simCap = highRes ? 1120 : 460;
  const aspect = logicalWidth / Math.max(1, logicalHeight);
  const maxSimSide = Math.min(simCap, Math.max(220, Math.round(Math.max(logicalWidth, logicalHeight))));
  const simW = aspect >= 1 ? maxSimSide : Math.max(120, Math.round(maxSimSide * aspect));
  const simH = aspect >= 1 ? Math.max(120, Math.round(maxSimSide / aspect)) : maxSimSide;
  const simMinDim = Math.min(simW, simH);

  const paperField: PaperField = getPaperField(plan.textureSeed);
  const grainScale = (paperField.size * 1.75) / Math.max(1, simMinDim);

  const full = simulateSpectralLayer(
    plan.flatWashes,
    plan.blooms,
    simW,
    simH,
    paperField,
    grainScale,
    plan.fracture,
    !highRes
  );

  // Per-region isolated optical canvases for instant explorable spotlighting (skipped on static exports)
  if (!highRes && plan.regions.length > 1) {
    for (const region of plan.regions) {
      const rWashes = plan.flatWashes.filter((w) => w.regionId === region.id);
      const rBlooms = plan.blooms.filter((b) => b.regionId === region.id);
      if (rWashes.length === 0 && rBlooms.length === 0) continue;
      const isolated = simulateSpectralLayer(
        rWashes,
        rBlooms,
        simW,
        simH,
        paperField,
        grainScale,
        plan.fracture,
        false
      );
      regionMap.set(region.id, isolated.canvas);
    }
  } else if (plan.regions.length === 1) {
    regionMap.set(plan.regions[0].id, full.canvas);
  }

  return {
    plan,
    layerSprites: full.sprites,
    finalSpectralCanvas: full.canvas,
    regionSpectralCanvases: regionMap,
    logicalWidth,
    logicalHeight,
    dpr,
  };
}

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

function traceTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  curve: readonly Point2D[],
  baseWidth: number,
  totalFraction: number,
  wobbleSeed: number,
  calligraphic = false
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
    let pressure: number;
    if (calligraphic) {
      // Loaded calligraphic press-down at u ~ 0.16 -> expressive lean mid-turn -> swift hairline flick exit!
      const entry = smoothstep(0, 0.12, u);
      const decay = Math.pow(clamp(1 - u, 0.02, 1), 0.72);
      const pulse = 0.84 + Math.sin(u * Math.PI * 3.5 + wobbleSeed) * 0.22;
      pressure = (0.14 + entry * decay * 1.05) * pulse;
    } else {
      const belly = Math.sin(clamp(u, 0.02, 0.98) * Math.PI);
      const organic = 0.88 + Math.sin(u * Math.PI * 5.3 + wobbleSeed) * 0.14;
      pressure = (0.28 + Math.pow(belly, 0.65) * 0.82) * organic;
    }
    const halfW = Math.max(0.7, baseWidth * 0.5 * pressure);

    leftEdge.push({ x: curve[i].x + nx * halfW, y: curve[i].y + ny * halfW });
    rightEdge.push({ x: curve[i].x - nx * halfW, y: curve[i].y - ny * halfW });
  }

  ctx.beginPath();
  ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
  for (let i = 1; i < leftEdge.length; i++) ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
  for (let i = rightEdge.length - 1; i >= 0; i--) ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
  ctx.closePath();
}

function drawWetStroke(
  ctx: CanvasRenderingContext2D,
  stroke: WetStrokeSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number,
  alphaScale = 1
): void {
  const localT = segmentProgress(progress, stroke.startT, stroke.endT);
  if (localT <= 0.001) return;

  const eased = easeOutCubic(localT);
  const fullCurve = sampleSmoothCurve(
    stroke.points.map((p) => ({ x: p.x * w, y: p.y * h })),
    40
  );
  const activeCount = Math.max(2, Math.round(fullCurve.length * eased));
  const active = fullCurve.slice(0, activeCount);
  if (active.length < 2) return;

  const baseWidth = Math.max(3.5, stroke.widthNorm * minDim);
  const bleedBlur = Math.max(2.5, baseWidth * (0.24 + stroke.wetness * 0.22));
  const op = stroke.opacity * alphaScale;
  const isCallig = Boolean(stroke.calligraphic);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  // Pass 1: Soft wet ink-bleed aura diffusing gently into damp paper
  ctx.save();
  setContextFilter(ctx, `blur(${bleedBlur.toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 1.75, eased, stroke.seed, isCallig);
  ctx.fillStyle = rgbToCss(stroke.bleedColor, op * 0.32 * Math.min(1, eased * 1.3));
  ctx.fill();
  ctx.restore();

  // Pass 2: Main calligraphic sable belly
  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.1, bleedBlur * 0.34).toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 0.92, eased, stroke.seed + 1.7, isCallig);
  ctx.fillStyle = rgbToCss(stroke.color, op * 0.64);
  ctx.fill();
  ctx.restore();

  // Pass 3: Deep concentrated mineral ink spine
  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(0.8, bleedBlur * 0.22).toFixed(1)}px)`);
  traceTaperedRibbon(ctx, active, baseWidth * 0.4, eased, stroke.seed + 3.1, isCallig);
  ctx.fillStyle = rgbToCss(concentratePigment(stroke.color, 0.24), op * 0.46);
  ctx.fill();
  ctx.restore();

  // Pass 4 (Calligraphic feibai "flying white" exit hairs!): crisp split bristle whispers on swift tail
  if (isCallig && active.length >= 10) {
    const tailStart = Math.floor(active.length * 0.55);
    const rng = createRng(stroke.seed + 91);
    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(0.5, minDim * 0.0014).toFixed(1)}px)`);
    ctx.lineCap = 'round';
    for (let f = 0; f < 3; f++) {
      const offsetSign = (f - 1) * baseWidth * 0.22;
      ctx.beginPath();
      for (let i = tailStart; i < active.length; i++) {
        const prev = active[Math.max(0, i - 1)];
        const cur = active[i];
        const tx = cur.x - prev.x;
        const ty = cur.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        const px = cur.x + (-ty / len) * offsetSign;
        const py = cur.y + (tx / len) * offsetSign;
        if (i === tailStart) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgbToCss(stroke.color, op * rng.range(0.18, 0.34));
      ctx.lineWidth = Math.max(0.65, baseWidth * rng.range(0.06, 0.12));
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders translucent gravity-pulled watercolor drips ending in a characteristic darker tear-drop bead.
 */
function drawDrip(
  ctx: CanvasRenderingContext2D,
  drip: DripSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number,
  alphaScale = 1
): void {
  const localT = segmentProgress(progress, drip.startT, drip.endT);
  if (localT <= 0.01) return;

  const eased = easeInOutQuad(localT);
  const rng = createRng(drip.seed);
  const steps = 14;
  const curLen = drip.length * eased;
  const pts: Point2D[] = [];
  const phase = rng.range(0, Math.PI * 2);

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const meander = Math.sin(u * Math.PI * 2.2 + phase) * 0.0045 * u;
    pts.push({
      x: (drip.startX + drip.drift * u + meander) * w,
      y: (drip.startY + curLen * u) * h,
    });
  }

  const baseW = Math.max(1.5, drip.widthNorm * minDim);
  const op = drip.opacity * alphaScale;

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = 'round';

  // Soft translucent gravity trail
  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.0, baseW * 0.48).toFixed(1)}px)`);
  traceSmoothPolyline(ctx, pts);
  ctx.strokeStyle = rgbToCss(drip.color, op * 0.42);
  ctx.lineWidth = baseW * 1.1;
  ctx.stroke();
  ctx.restore();

  // Darker hanging capillary tear-drop bead at bottom tip!
  const tip = pts[pts.length - 1];
  const beadR = Math.max(1.8, baseW * 0.92);
  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(0.9, beadR * 0.4).toFixed(1)}px)`);
  const beadGrad = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, beadR * 1.45);
  beadGrad.addColorStop(0, rgbToCss(concentratePigment(drip.color, 0.25), op * 0.78));
  beadGrad.addColorStop(0.65, rgbToCss(drip.color, op * 0.45));
  beadGrad.addColorStop(1, rgbToCss(drip.color, 0));
  ctx.fillStyle = beadGrad;
  ctx.beginPath();
  ctx.ellipse(tip.x, tip.y, beadR * 1.15, beadR * 1.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawDryBrush(
  ctx: CanvasRenderingContext2D,
  brush: DryBrushSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number,
  alphaScale = 1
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
  const op = brush.opacity * alphaScale;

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
    washGrad.addColorStop(0, rgbToCss(dilutePigment(brush.color, 0.12), op * 0.44));
    washGrad.addColorStop(0.45, rgbToCss(brush.color, op * 0.24));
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
        op * rng.range(0.45, 0.92) * tailFade * edgeFade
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

  const granuleCount = Math.round(24 * eased);
  for (let g = 0; g < granuleCount; g++) {
    const u = rng.range(0.2, eased);
    const pt = evalPoint(u);
    const norm = evalNormal(u);
    const offset = clamp(rng.gaussian() * 0.52, -1.1, 1.1) * halfWidth * (1.05 - u * 0.35);
    const gr = Math.max(0.7, minDim * rng.range(0.0014, 0.0038));
    ctx.fillStyle = rgbToCss(brush.color, op * rng.range(0.25, 0.65) * (1 - u * 0.4));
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

function drawTendril(
  ctx: CanvasRenderingContext2D,
  tendril: TendrilSpec,
  progress: number,
  w: number,
  h: number,
  minDim: number,
  alphaScale = 1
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

  if (haloProgress > 0.01 && tendril.haloRadiusNorm > 0.008 && tendril.haloOpacity > 0.01) {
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
      grad.addColorStop(
        0,
        rgbToCss(tendril.haloColor, tendril.haloOpacity * 0.65 * haloProgress * alphaScale)
      );
      grad.addColorStop(
        0.55,
        rgbToCss(tendril.haloColor, tendril.haloOpacity * 0.28 * haloProgress * alphaScale)
      );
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
        ctx.strokeStyle = rgbToCss(tendril.inkColor, 0.16 * haloProgress * alphaScale);
        ctx.lineWidth = Math.max(0.45, baseW * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(0.9, baseW * 0.7).toFixed(1)}px)`);
    const nodeR = Math.max(1.3, baseW * 1.35);
    ctx.fillStyle = rgbToCss(tendril.inkColor, 0.56 * haloProgress * alphaScale);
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

  if (active.length >= 2) {
    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(1.2, baseW * 1.15).toFixed(1)}px)`);
    traceSmoothPolyline(ctx, active);
    ctx.strokeStyle = rgbToCss(tendril.haloColor, 0.22 * alphaScale);
    ctx.lineWidth = baseW * 2.4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    setContextFilter(ctx, `blur(${Math.max(0.4, baseW * 0.28).toFixed(1)}px)`);
    const segCount = active.length - 1;
    for (let i = 0; i < segCount; i++) {
      const u = i / Math.max(1, spine.length - 1);
      const distFromCrown = crownAtStart ? u : 1 - u;
      const taper = 1 - distFromCrown * 0.6;
      const breathe = 0.8 + Math.sin(u * Math.PI * 3.2 + tendril.id) * 0.22;
      const segWidth = Math.max(0.55, baseW * taper * breathe);
      const segAlpha = clamp(0.64 * (1 - distFromCrown * 0.52), 0.16, 0.72) * alphaScale;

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

function drawSplatters(
  ctx: CanvasRenderingContext2D,
  splatters: readonly SplatterDot[],
  progress: number,
  w: number,
  h: number,
  minDim: number,
  regionFilter: string | null = null,
  alphaScale = 1
): void {
  if (splatters.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  for (let i = 0; i < splatters.length; i++) {
    const d = splatters[i];
    if (d.softBleed) continue;
    if (regionFilter !== null && d.regionId !== regionFilter) continue;
    const localT = segmentProgress(progress, d.startT, Math.min(1, d.startT + 0.14));
    if (localT <= 0.01) continue;

    const r = Math.max(0.55, d.radiusNorm * minDim) * (0.45 + easeOutCubic(localT) * 0.55);
    ctx.fillStyle = rgbToCss(d.color, d.opacity * localT * alphaScale);
    ctx.beginPath();
    ctx.ellipse(d.x * w, d.y * h, r * d.elongation, r, d.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.2, minDim * 0.004).toFixed(1)}px)`);
  for (let i = 0; i < splatters.length; i++) {
    const d = splatters[i];
    if (!d.softBleed) continue;
    if (regionFilter !== null && d.regionId !== regionFilter) continue;
    const localT = segmentProgress(progress, d.startT, Math.min(1, d.startT + 0.18));
    if (localT <= 0.01) continue;

    const r = Math.max(1.4, d.radiusNorm * minDim) * (0.4 + easeOutCubic(localT) * 0.6);
    ctx.fillStyle = rgbToCss(d.color, d.opacity * localT * alphaScale);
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

function paintFractureDryFissure(
  ctx: CanvasRenderingContext2D,
  fracture: FractureLine,
  w: number,
  h: number,
  dpr: number,
  seed: number
): void {
  // Keep ONLY the inner narrow core of the rift dry (the ragged paper-tooth edges were already
  // physically carved inside the Kubelka-Munk buffer above so they look like real torn rag paper!)
  const steps = 48;
  const leftEdge: Point2D[] = [];
  const rightEdge: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const ny = i / steps;
    const cx = fractureLineCenterX(fracture, ny);
    const hw = fracture.halfWidth * 0.68 * (0.9 + Math.sin(ny * Math.PI * 13 + fracture.jagPhase) * 0.14);
    leftEdge.push({ x: (cx - hw) * w, y: ny * h });
    rightEdge.push({ x: (cx + hw) * w, y: ny * h });
  }

  ctx.save();
  setContextFilter(ctx, `blur(${Math.max(1.2, Math.min(w, h) * 0.004).toFixed(1)}px)`);
  ctx.beginPath();
  ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
  for (let i = 1; i < leftEdge.length; i++) ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
  for (let i = rightEdge.length - 1; i >= 0; i--) ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
  ctx.closePath();
  ctx.clip();
  drawWatercolorPaper(ctx, w, h, dpr, seed);
  ctx.restore();
}

function drawMarkLayers(
  ctx: CanvasRenderingContext2D,
  plan: CompositionPlan,
  progress: number,
  w: number,
  h: number,
  minDim: number,
  regionFilter: string | null,
  alphaScale: number
): void {
  for (const wetStroke of plan.wetStrokes) {
    if (regionFilter !== null && wetStroke.regionId !== regionFilter) continue;
    drawWetStroke(ctx, wetStroke, progress, w, h, minDim, alphaScale);
  }
  for (const dryBrush of plan.dryBrushes) {
    if (regionFilter !== null && dryBrush.regionId !== regionFilter) continue;
    drawDryBrush(ctx, dryBrush, progress, w, h, minDim, alphaScale);
  }
  for (const drip of plan.drips) {
    if (regionFilter !== null && drip.regionId !== regionFilter) continue;
    drawDrip(ctx, drip, progress, w, h, minDim, alphaScale);
  }
  for (const tendril of plan.tendrils) {
    if (regionFilter !== null && tendril.regionId !== regionFilter) continue;
    drawTendril(ctx, tendril, progress, w, h, minDim, alphaScale);
  }
  drawSplatters(ctx, plan.splatters, progress, w, h, minDim, regionFilter, alphaScale);
}

export function renderCompositionFrame(
  ctx: CanvasRenderingContext2D,
  resources: RenderResources,
  progress: number,
  spotlightRegionId: string | null = null
): void {
  const t = clamp(progress, 0, 1);
  const {
    plan,
    layerSprites,
    finalSpectralCanvas,
    regionSpectralCanvases,
    logicalWidth: w,
    logicalHeight: h,
    dpr,
  } = resources;
  const minDim = Math.min(w, h);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Archival 300gsm cold-press cotton watercolor paper base
  drawWatercolorPaper(ctx, w, h, dpr, plan.textureSeed);

  const spotlightRegion: PaintedRegion | null =
    spotlightRegionId !== null
      ? plan.regions.find((r) => r.id === spotlightRegionId) ?? null
      : null;

  ctx.save();
  if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

  if (spotlightRegion && t >= 0.999) {
    if (finalSpectralCanvas) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.2;
      ctx.drawImage(finalSpectralCanvas, 0, 0, w, h);
    }
    ctx.restore();

    drawMarkLayers(ctx, plan, 1, w, h, minDim, null, 0.2);

    const glowX = spotlightRegion.bounds.cx * w;
    const glowY = spotlightRegion.bounds.cy * h;
    const glowR = Math.max(spotlightRegion.bounds.rx * w, spotlightRegion.bounds.ry * h) * 1.35;
    const aura = ctx.createRadialGradient(glowX, glowY, glowR * 0.2, glowX, glowY, glowR);
    aura.addColorStop(0, 'rgba(255, 253, 248, 0.34)');
    aura.addColorStop(0.7, 'rgba(255, 252, 245, 0.12)');
    aura.addColorStop(1, 'rgba(244, 240, 232, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    const isolatedCanvas = regionSpectralCanvases.get(spotlightRegion.id);
    if (isolatedCanvas) {
      ctx.save();
      if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(isolatedCanvas, 0, 0, w, h);
      ctx.restore();
    }
    drawMarkLayers(ctx, plan, 1, w, h, minDim, spotlightRegion.id, 1);
  } else {
    if (t >= 0.999 && finalSpectralCanvas) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(finalSpectralCanvas, 0, 0, w, h);
    } else {
      ctx.globalCompositeOperation = 'source-over';
      for (const sprite of layerSprites) {
        const localT = segmentProgress(t, sprite.startT, sprite.endT);
        if (localT <= 0.001) continue;

        const eased = easeOutCubic(localT);
        const fullW = sprite.normWidth * w;
        const fullH = sprite.normHeight * h;

        if (sprite.isFlatWash) {
          // Flat hake sweeps unfurl cleanly in place with smooth wet opacity soak!
          ctx.globalAlpha = clamp(Math.pow(localT, 0.72), 0, 1);
          ctx.drawImage(sprite.canvas, sprite.normLeft * w, sprite.normTop * h, fullW, fullH);
        } else {
          const scale = 0.62 + eased * 0.38;
          const cx = (sprite.normLeft + sprite.normWidth * 0.5) * w;
          const cy = (sprite.normTop + sprite.normHeight * 0.5) * h;
          const drawW = fullW * scale;
          const drawH = fullH * scale;
          ctx.globalAlpha = clamp(Math.pow(localT, 0.72), 0, 1);
          ctx.drawImage(sprite.canvas, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
        }
      }
    }
    ctx.restore();

    drawMarkLayers(ctx, plan, t, w, h, minDim, null, 1);
  }

  if (plan.fracture && t > 0.05) {
    paintFractureDryFissure(ctx, plan.fracture, w, h, dpr, plan.textureSeed);
  }

  if (t > 0.15) {
    applyPaperToothOverlay(
      ctx,
      w,
      h,
      plan.textureSeed,
      plan.paperToothStrength * 0.58 * Math.min(1, t)
    );
  }

  ctx.restore();
}

export function renderHandPaintedSwatch(
  ctx: CanvasRenderingContext2D,
  emotion: EmotionId,
  logicalWidth: number,
  logicalHeight: number,
  dpr: number,
  seed = 0,
  variantIndex = 0,
  pigmentId?: PigmentId
): void {
  const palette = getPalette(emotion in EMOTION_PALETTES ? emotion : 'calm');
  const resolvedPigmentId: PigmentId =
    pigmentId && pigmentId in HISTORICAL_PIGMENTS ? pigmentId : palette.pigments.swatch;
  const usesExplicitPigment = Boolean(pigmentId && pigmentId in HISTORICAL_PIGMENTS);
  const swatchSeed =
    (Math.imul(variantIndex + 1, 73856093) ^
      Math.imul(Math.floor(seed) + 17, 19349663) ^
      resolvedPigmentId.charCodeAt(0) * 83492791) >>>
    0;
  const rng = createRng(swatchSeed);
  const pigment = getPigment(resolvedPigmentId);
  const paperField = getPaperField(swatchSeed);

  const pw = Math.max(16, Math.round(logicalWidth * dpr));
  const ph = Math.max(16, Math.round(logicalHeight * dpr));

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);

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

  const contourLut = buildPolarContourLut(generateOrganicPolygon(rng, 7, 2, 0.22), 256);
  const glazeContourLut = buildPolarContourLut(generateOrganicPolygon(rng, 7, 2, 0.2), 256);
  const glazeOffX = rng.range(-0.14, 0.14);
  const glazeOffY = rng.range(-0.1, 0.14);
  const rimPhase = rng.range(0, Math.PI * 2);
  const grainScale = (paperField.size * 0.82) / Math.max(1, minDim);
  const spec = new Float32Array(SPECTRAL_BANDS);
  const targetSwatchRgb = usesExplicitPigment ? pigment.previewRgb : hexToRgb(palette.swatch);
  const harmonizeBlend = usesExplicitPigment ? 0.08 : 0.35;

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

      const advectedR = rad / Math.max(0.4, cR) - (0.5 - h) * 0.09;
      const mask1 = 1 - smoothstep(0.84, 1.07, advectedR);

      const gRad = Math.hypot((ux - glazeOffX) / 0.85, (uy - glazeOffY) / 0.8);
      const advectedG = gRad / Math.max(0.4, glazeContourLut[bin]) - (0.5 - h) * 0.08;
      const mask2 = 1 - smoothstep(0.82, 1.08, advectedG);

      const haloRad = Math.hypot((ux - 0.1) / 1.08, (uy - 0.11) / 1.08);
      const haloMask = (1 - smoothstep(0.76, 1.15, haloRad / Math.max(0.4, cR))) * 0.34;

      const combinedMask = Math.max(mask1, mask2 * 0.85, haloMask);
      if (combinedMask <= 0.01) continue;

      for (let b = 0; b < SPECTRAL_BANDS; b++) {
        spec[b] = PAPER_SPECTRUM[b];
      }

      const rimBand = Math.exp(-Math.pow((advectedR - 0.87) / 0.08, 2));
      const rimArc = 0.55 + 0.45 * Math.sin(ang + rimPhase);
      const granMod = clamp(1 + pigment.granulation * 0.65 * (0.52 - h) * 1.4, 0.65, 1.45);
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
      const kmLuma = (kmRgb.r * 0.299 + kmRgb.g * 0.587 + kmRgb.b * 0.114) / 255;
      const baseLuma =
        (pigment.previewRgb.r * 0.299 + pigment.previewRgb.g * 0.587 + pigment.previewRgb.b * 0.114) /
        255;
      const shadeRatio = clamp(kmLuma / Math.max(0.15, baseLuma), 0.68, 1.22);
      const harmonized = mixRgb(
        kmRgb,
        {
          r: clamp(targetSwatchRgb.r * shadeRatio, 0, 255),
          g: clamp(targetSwatchRgb.g * shadeRatio, 0, 255),
          b: clamp(targetSwatchRgb.b * shadeRatio, 0, 255),
        },
        harmonizeBlend
      );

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
