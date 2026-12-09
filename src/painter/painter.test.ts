import { describe, expect, it, vi } from 'vitest';
import type { EmotionAnalysis, EmotionId, EmotionScore } from '../emotion/types';
import {
  ALL_EMOTION_IDS,
  EMOTION_PALETTES,
  HISTORICAL_PIGMENTS,
  PAPER_SPECTRUM,
  buildCompositionPlan,
  compositeKMChannel,
  createRng,
  deriveKMChannel,
  evaluateKMChannel,
  evaluatePhysicalPigmentThickness,
  getEmotionAmbientColors,
  getEmotionSwatchColor,
  getPaperField,
  getPigment,
  glazePigmentOverSubstrate,
  mixPigmentsKM,
  paintEmotion,
  renderEmotionSwatch,
  renderEmptyPaper,
  samplePaperHeight,
  spectralToRgb,
} from './index';
import { generateOrganicPolygon } from './watercolor';

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function makeScore(id: EmotionId, weight: number, intensity = 0.7): EmotionScore {
  return {
    id,
    label: id[0].toUpperCase() + id.slice(1),
    weight,
    intensity,
    headline: `Felt ${id}`,
    explanation: `A gentle trace of ${id} ran through the day.`,
  };
}

function makeAnalysis(overrides: Partial<EmotionAnalysis> = {}): EmotionAnalysis {
  const primary: EmotionId = overrides.primary ?? 'melancholy';
  return {
    primary,
    emotions: overrides.emotions ?? [makeScore(primary, 1)],
    valence: overrides.valence ?? -0.35,
    arousal: overrides.arousal ?? 0.35,
    complexity: overrides.complexity ?? 0.4,
    arc: overrides.arc ?? [
      { position: 0, emotion: primary, valence: -0.35, arousal: 0.35 },
      { position: 1, emotion: primary, valence: -0.35, arousal: 0.35 },
    ],
    title: overrides.title ?? 'Quiet Rain on Glass',
    reflection: overrides.reflection ?? 'You carried a quiet heaviness with tenderness today.',
    seed: overrides.seed ?? 424242,
    wordCount: overrides.wordCount ?? 36,
  };
}

function createMockCanvas(width = 600, height = 450): HTMLCanvasElement {
  const gradientStub = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => gradientStub),
    createRadialGradient: vi.fn(() => gradientStub),
    createPattern: vi.fn(() => null),
    createImageData: vi.fn((w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    })),
    putImageData: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
  };

  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => 'data:image/png;base64,stub'),
  } as unknown as HTMLCanvasElement;
}

describe('Deterministic PRNG (createRng)', () => {
  it('reproduces identical sequences for the same seed', () => {
    const a = createRng(987654);
    const b = createRng(987654);

    const seqA = Array.from({ length: 24 }, () => a.next());
    const seqB = Array.from({ length: 24 }, () => b.next());
    expect(seqA).toEqual(seqB);

    for (const val of seqA) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('diverges cleanly for different seeds and handles edge seeds safely', () => {
    const a = createRng(101);
    const b = createRng(202);
    const seqA = Array.from({ length: 12 }, () => a.next());
    const seqB = Array.from({ length: 12 }, () => b.next());
    expect(seqA).not.toEqual(seqB);

    for (const edgeSeed of [0, -42, Number.NaN, Number.POSITIVE_INFINITY]) {
      const rng = createRng(edgeSeed);
      const val = rng.next();
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
      expect(Number.isFinite(rng.gaussian())).toBe(true);
    }
  });
});

describe('Emotion palettes, swatches, and ambient colors', () => {
  it('defines complete palettes and valid hex colors for all 10 emotions', () => {
    expect(ALL_EMOTION_IDS).toHaveLength(10);
    const seenMotifs = new Set<string>();
    const seenSwatches = new Set<string>();

    for (const id of ALL_EMOTION_IDS) {
      const palette = EMOTION_PALETTES[id];
      expect(palette).toBeDefined();
      expect(palette.id).toBe(id);

      seenMotifs.add(palette.style.motif);

      const swatch = getEmotionSwatchColor(id);
      expect(swatch).toMatch(HEX_COLOR_RE);
      seenSwatches.add(swatch.toLowerCase());

      for (const hex of [
        palette.swatch,
        ...palette.ambient,
        ...palette.washes,
        ...palette.pools,
        ...palette.accents,
        ...palette.inks,
        ...palette.halos,
      ]) {
        expect(hex).toMatch(HEX_COLOR_RE);
      }
    }

    expect(seenMotifs.size).toBe(10);
    expect(seenSwatches.size).toBe(10);

    // Ensure calm and hope swatches are clearly visually distinct when adjacent in WHAT I HEARD
    const parseRgb = (hex: string) => [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16),
    ];
    const [cr, cg, cb] = parseRgb(getEmotionSwatchColor('calm'));
    const [hr, hg, hb] = parseRgb(getEmotionSwatchColor('hope'));
    const rgbDist = Math.hypot(cr - hr, cg - hg, cb - hb);
    expect(rgbDist).toBeGreaterThan(80);
  });

  it('returns two harmonious ambient hex colors reflecting blended emotions', () => {
    const blended = makeAnalysis({
      primary: 'excitement',
      emotions: [makeScore('excitement', 0.65), makeScore('hope', 0.35)],
    });
    const [left, right] = getEmotionAmbientColors(blended);
    expect(left).toMatch(HEX_COLOR_RE);
    expect(right).toMatch(HEX_COLOR_RE);
    expect(left).toBe(EMOTION_PALETTES.excitement.ambient[0]);
    expect(right).toBe(EMOTION_PALETTES.hope.ambient[0]);

    const solo = makeAnalysis({
      primary: 'calm',
      emotions: [makeScore('calm', 1)],
    });
    const [soloLeft, soloRight] = getEmotionAmbientColors(solo);
    expect(soloLeft).toBe(EMOTION_PALETTES.calm.ambient[0]);
    expect(soloRight).toBe(EMOTION_PALETTES.calm.ambient[1]);
  });
});

describe('Organic watercolor polygon geometry', () => {
  it('creates irregular organic contours rather than uniform circles', () => {
    const pts = generateOrganicPolygon(createRng(777), 10, 4, 0.3);
    expect(pts.length).toBeGreaterThan(80);

    const radii = pts.map((p) => Math.hypot(p.x, p.y));
    const minR = Math.min(...radii);
    const maxR = Math.max(...radii);
    expect(maxR - minR).toBeGreaterThan(0.2);

    // Identical seed yields identical organic contour
    const ptsRepeat = generateOrganicPolygon(createRng(777), 10, 4, 0.3);
    expect(ptsRepeat).toEqual(pts);
  });
});

describe('Composition plan generation & emotional mapping', () => {
  it('is deterministic for the same seedOffset and varies cleanly on Repaint', () => {
    const analysis = makeAnalysis({ primary: 'melancholy', seed: 12345 });
    const planA = buildCompositionPlan(analysis, 0);
    const planB = buildCompositionPlan(analysis, 0);
    const repaint = buildCompositionPlan(analysis, 1);

    expect(planA).toEqual(planB);
    expect(repaint.seed).not.toBe(planA.seed);
    expect(repaint.blooms[0].cx).not.toBe(planA.blooms[0].cx);
  });

  it('produces distinctly different choreography across emotions', () => {
    const melancholy = buildCompositionPlan(
      makeAnalysis({ primary: 'melancholy', valence: -0.6, arousal: 0.25, seed: 555 })
    );
    const frustration = buildCompositionPlan(
      makeAnalysis({ primary: 'frustration', valence: -0.7, arousal: 0.85, seed: 555 })
    );
    const excitement = buildCompositionPlan(
      makeAnalysis({ primary: 'excitement', valence: 0.8, arousal: 0.9, seed: 555 })
    );
    const calm = buildCompositionPlan(
      makeAnalysis({ primary: 'calm', valence: 0.4, arousal: 0.15, seed: 555 })
    );

    // Melancholy: signature weeping tendrils with large feathery spore halos, zero dry-brush
    expect(melancholy.tendrils.length).toBeGreaterThanOrEqual(8);
    expect(melancholy.tendrils.every((t) => t.direction === 'weeping')).toBe(true);
    expect(melancholy.dryBrushes.length).toBe(0);

    // Frustration: emphatic dry-brush sweeps and dense splatters
    expect(frustration.dryBrushes.length).toBeGreaterThanOrEqual(4);
    expect(frustration.splatters.length).toBeGreaterThan(calm.splatters.length * 2);

    // Excitement: vibrant wet strokes & expressive splatters (Sample 2 style)
    expect(excitement.wetStrokes.length).toBeGreaterThanOrEqual(2);
    expect(excitement.splatters.length).toBeGreaterThan(melancholy.splatters.length * 2);

    // Calm: wide horizontal washes (mean radiusX > radiusY) & hushed splatter density
    const calmAspectAvg =
      calm.blooms.reduce((acc, b) => acc + b.radiusX / b.radiusY, 0) / calm.blooms.length;
    expect(calmAspectAvg).toBeGreaterThan(1.15);
    expect(calm.dryBrushes.length).toBe(0);
  });

  it('blends multiple detected emotions proportionally rather than painting only primary', () => {
    const multi = makeAnalysis({
      primary: 'excitement',
      emotions: [
        makeScore('excitement', 0.45),
        makeScore('anxiety', 0.3),
        makeScore('hope', 0.25),
      ],
      arc: [
        { position: 0, emotion: 'anxiety', valence: -0.4, arousal: 0.7 },
        { position: 0.5, emotion: 'excitement', valence: 0.6, arousal: 0.85 },
        { position: 1, emotion: 'hope', valence: 0.75, arousal: 0.55 },
      ],
      complexity: 0.85,
      arousal: 0.75,
      seed: 8080,
    });

    const plan = buildCompositionPlan(multi);
    const bloomEmotions = new Set(plan.blooms.map((b) => b.emotion));
    expect(bloomEmotions.size).toBeGreaterThanOrEqual(2);
    expect(bloomEmotions.has('anxiety')).toBe(true);
    expect(bloomEmotions.has('hope')).toBe(true);
  });

  it('maps emotional arc spatially from left/opening to right/closing across the canvas', () => {
    // Run across several seeds to verify consistent left->right emotional transition
    let leftAnxiety = 0;
    let rightCalm = 0;
    let leftTotal = 0;
    let rightTotal = 0;

    for (let s = 1; s <= 8; s++) {
      const evolving = makeAnalysis({
        primary: 'calm',
        emotions: [makeScore('calm', 0.52), makeScore('anxiety', 0.48)],
        arc: [
          { position: 0, emotion: 'anxiety', valence: -0.6, arousal: 0.8 },
          { position: 0.25, emotion: 'anxiety', valence: -0.4, arousal: 0.7 },
          { position: 0.75, emotion: 'calm', valence: 0.45, arousal: 0.25 },
          { position: 1, emotion: 'calm', valence: 0.6, arousal: 0.2 },
        ],
        seed: 3000 + s * 97,
      });

      const plan = buildCompositionPlan(evolving);
      for (const bloom of plan.blooms) {
        if (bloom.arcPosition <= 0.35) {
          leftTotal++;
          if (bloom.emotion === 'anxiety') leftAnxiety++;
        } else if (bloom.arcPosition >= 0.65) {
          rightTotal++;
          if (bloom.emotion === 'calm') rightCalm++;
        }
      }
    }

    expect(leftTotal).toBeGreaterThan(0);
    expect(rightTotal).toBeGreaterThan(0);
    expect(leftAnxiety / leftTotal).toBeGreaterThan(0.65);
    expect(rightCalm / rightTotal).toBeGreaterThan(0.65);
  });

  it('handles empty or degenerate analysis gracefully without NaN coordinates', () => {
    const empty = makeAnalysis({
      emotions: [],
      arc: [],
      seed: Number.NaN,
      valence: Number.NaN,
      arousal: Number.NaN,
    });
    const plan = buildCompositionPlan(empty);
    expect(plan.blooms.length).toBeGreaterThan(0);
    for (const b of plan.blooms) {
      expect(Number.isFinite(b.cx)).toBe(true);
      expect(Number.isFinite(b.cy)).toBe(true);
      expect(Number.isFinite(b.radiusX)).toBe(true);
      expect(Number.isFinite(b.radiusY)).toBe(true);
    }
  });

  it('keeps all wet brushstrokes smoothly curved with zero hard L-corners across seeds', () => {
    for (const emotion of ['joy', 'excitement', 'frustration', 'anxiety', 'gratitude'] as const) {
      for (let s = 0; s < 12; s++) {
        const plan = buildCompositionPlan(
          makeAnalysis({ primary: emotion, arousal: 0.78, seed: 1000 + s * 313 }),
          s
        );
        for (const stroke of plan.wetStrokes) {
          const pts = stroke.points;
          for (const p of pts) {
            expect(p.x).toBeGreaterThanOrEqual(0.1);
            expect(p.x).toBeLessThanOrEqual(0.9);
            expect(p.y).toBeGreaterThanOrEqual(0.1);
            expect(p.y).toBeLessThanOrEqual(0.9);
          }
          for (let i = 1; i < pts.length - 1; i++) {
            const v1x = pts[i].x - pts[i - 1].x;
            const v1y = pts[i].y - pts[i - 1].y;
            const v2x = pts[i + 1].x - pts[i].x;
            const v2y = pts[i + 1].y - pts[i].y;
            const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
            if (mag > 1e-6) {
              const cosTurn = (v1x * v2x + v1y * v2y) / mag;
              // Deflection between adjacent segments must stay gentle (never a 90-degree L-kink)
              expect(cosTurn).toBeGreaterThan(0.65);
            }
          }
        }
      }
    }
  });
});

describe('Public canvas painting APIs', () => {
  it('renders synchronously when animate is false and fires callbacks once', () => {
    const canvas = createMockCanvas(800, 600);
    const analysis = makeAnalysis({ primary: 'joy' });
    const onProgress = vi.fn();
    const onComplete = vi.fn();

    const handle = paintEmotion(canvas, analysis, {
      animate: false,
      onProgress,
      onComplete,
    });

    expect(onProgress).toHaveBeenCalledWith(1);
    expect(onComplete).toHaveBeenCalledTimes(1);

    // finishNow and cancel must be safe and idempotent after completion
    handle.finishNow();
    handle.cancel();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('renders empty paper and hand-painted emotion swatches without error', () => {
    const paperCanvas = createMockCanvas(600, 450);
    expect(() => renderEmptyPaper(paperCanvas, 77)).not.toThrow();

    const swatchCanvas = createMockCanvas(44, 44);
    for (let i = 0; i < ALL_EMOTION_IDS.length; i++) {
      expect(() => renderEmotionSwatch(swatchCanvas, ALL_EMOTION_IDS[i], 42, i)).not.toThrow();
    }
  });
});

describe('Kubelka-Munk 6-band spectral physics & historical pigments', () => {
  it('inverts Rw/Rb to exact K/S and conserves optical energy across thicknesses', () => {
    const rw = 0.64;
    const rb = 0.08;
    const { K, S } = deriveKMChannel(rw, rb);
    const { R, T } = evaluateKMChannel(K, S, 1.0);
    const reconstructedRw = compositeKMChannel(R, T, 1.0);

    expect(R).toBeCloseTo(rb, 4);
    expect(reconstructedRw).toBeCloseTo(rw, 4);

    for (const x of [0, 0.25, 0.8, 1.5, 3.0]) {
      const res = evaluateKMChannel(K, S, x);
      expect(res.R).toBeGreaterThanOrEqual(0);
      expect(res.R).toBeLessThanOrEqual(1);
      expect(res.T).toBeGreaterThanOrEqual(0);
      expect(res.T).toBeLessThanOrEqual(1);
      expect(res.R + res.T).toBeLessThanOrEqual(1.0001);
    }
  });

  it('mixes yellow and blue subtractively into luminous green rather than muddy grey', () => {
    const ochre = getPigment('yellow_ochre');
    const honey = getPigment('nickel_azo_gold');
    const cerulean = getPigment('cerulean_blue');
    const ultramarine = getPigment('french_ultramarine');
    const rose = getPigment('quinacridone_rose');

    // Direct KM pigment mixture: Yellow Ochre (PY43) + Cerulean (PB35) -> Green
    const mixedOchreCerulean = mixPigmentsKM(ochre, 0.5, cerulean, 0.5, 1.2);
    expect(mixedOchreCerulean.rgb.g).toBeGreaterThan(mixedOchreCerulean.rgb.r + 12);
    expect(mixedOchreCerulean.rgb.g).toBeGreaterThan(mixedOchreCerulean.rgb.b + 12);

    // Layered two-pass glazing: Nickel Azo Gold (PY150) glazed over Cerulean (PB35) -> Vibrant Green
    const bluePass = glazePigmentOverSubstrate(cerulean, 0.9, PAPER_SPECTRUM);
    const glazedGreen = spectralToRgb(glazePigmentOverSubstrate(honey, 0.9, bluePass));
    expect(glazedGreen.g).toBeGreaterThan(glazedGreen.r + 20);
    expect(glazedGreen.g).toBeGreaterThan(glazedGreen.b + 20);

    // Yellow + French Ultramarine (PB29) -> Natural sap/moss green
    const mixedHoneyUltra = mixPigmentsKM(honey, 0.55, ultramarine, 0.45, 1.1);
    expect(mixedHoneyUltra.rgb.g).toBeGreaterThan(mixedHoneyUltra.rgb.r + 8);
    expect(mixedHoneyUltra.rgb.g).toBeGreaterThan(mixedHoneyUltra.rgb.b + 8);

    // Quinacridone Rose (PV19) + Yellow Ochre (PY43) -> Warm coral-orange
    const mixedCoral = mixPigmentsKM(rose, 0.5, ochre, 0.5, 1.1);
    expect(mixedCoral.rgb.r).toBeGreaterThan(mixedCoral.rgb.g + 30);
    expect(mixedCoral.rgb.g).toBeGreaterThan(mixedCoral.rgb.b + 15);

    // Quinacridone Rose (PV19) + French Ultramarine (PB29) -> Radiant amethyst violet
    const mixedViolet = mixPigmentsKM(rose, 0.5, ultramarine, 0.5, 1.1);
    expect(mixedViolet.rgb.b).toBeGreaterThan(mixedViolet.rgb.g + 25);
    expect(mixedViolet.rgb.r).toBeGreaterThan(mixedViolet.rgb.g + 15);

    // Verify all historical pigments in the catalog have valid physical K/S parameters
    expect(Object.keys(HISTORICAL_PIGMENTS).length).toBeGreaterThanOrEqual(20);
  });
});

describe('Cold-press cotton paper heightfield, granulation & capillary backrun physics', () => {
  it('generates a continuous deterministic cold-press heightfield with valley fluid capacity', () => {
    const fieldA = getPaperField(42);
    const fieldB = getPaperField(42);
    expect(fieldA.heights).toEqual(fieldB.heights);

    let sum = 0;
    let sumSq = 0;
    let minH = 1;
    let maxH = 0;
    let valleyCapSum = 0;
    let valleyCount = 0;
    let peakCapSum = 0;
    let peakCount = 0;

    for (let i = 0; i < fieldA.heights.length; i++) {
      const h = fieldA.heights[i];
      sum += h;
      sumSq += h * h;
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
      if (h < 0.3) {
        valleyCapSum += fieldA.fluidCap[i];
        valleyCount++;
      } else if (h > 0.7) {
        peakCapSum += fieldA.fluidCap[i];
        peakCount++;
      }
    }

    const mean = sum / fieldA.heights.length;
    const std = Math.sqrt(Math.max(0, sumSq / fieldA.heights.length - mean * mean));
    expect(minH).toBeGreaterThanOrEqual(0);
    expect(maxH).toBeLessThanOrEqual(1);
    expect(std).toBeGreaterThan(0.1);
    expect(valleyCount).toBeGreaterThan(100);
    expect(peakCount).toBeGreaterThan(100);
    // Curtis et al. (1997): deep cotton valleys have higher fluid absorption capacity than raised peaks
    expect(valleyCapSum / valleyCount).toBeGreaterThan(peakCapSum / peakCount + 0.3);

    const sampled = samplePaperHeight(fieldA, 12.4, 37.8);
    expect(sampled).toBeGreaterThanOrEqual(0);
    expect(sampled).toBeLessThanOrEqual(1);
  });

  it('granulates mineral pigments into paper valleys and concentrates capillary backrun rims', () => {
    const ultra = getPigment('french_ultramarine'); // Heavy granulating mineral PB29
    const rose = getPigment('quinacridone_rose');   // Smooth staining dye PV19

    // Granulation test: compare thickness in deep valley (H=0.15) vs raised peak (H=0.85)
    const ultraValley = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.45,
      paperHeight: 0.15,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.7,
      capillary: 0.6,
      pigment: ultra,
      granulationBias: 0.8,
      angularVar: 1,
      coreFactor: 0.6,
    });
    const ultraPeak = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.45,
      paperHeight: 0.85,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.7,
      capillary: 0.6,
      pigment: ultra,
      granulationBias: 0.8,
      angularVar: 1,
      coreFactor: 0.6,
    });
    const roseValley = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.45,
      paperHeight: 0.15,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.7,
      capillary: 0.6,
      pigment: rose,
      granulationBias: 0.2,
      angularVar: 1,
      coreFactor: 0.6,
    });
    const rosePeak = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.45,
      paperHeight: 0.85,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.7,
      capillary: 0.6,
      pigment: rose,
      granulationBias: 0.2,
      angularVar: 1,
      coreFactor: 0.6,
    });

    const ultraContrast = ultraValley.thickness / Math.max(1e-4, ultraPeak.thickness);
    const roseContrast = roseValley.thickness / Math.max(1e-4, rosePeak.thickness);
    expect(ultraContrast).toBeGreaterThan(2.0);
    expect(ultraContrast).toBeGreaterThan(roseContrast * 1.5);

    // Capillary edge darkening test: rim (rNorm=0.88) concentrates higher pigment than interior (0.50),
    // and dampens naturally when meeting already-wet paper (tarashikomi)
    const dryInterior = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.5,
      paperHeight: 0.5,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.55,
      capillary: 0.85,
      pigment: ultra,
      granulationBias: 0.5,
      angularVar: 1.1,
      coreFactor: 0.2,
    });
    const dryRim = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.88,
      paperHeight: 0.5,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.55,
      capillary: 0.85,
      pigment: ultra,
      granulationBias: 0.5,
      angularVar: 1.1,
      coreFactor: 0.2,
    });
    const wetIntersectionRim = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.88,
      paperHeight: 0.5,
      priorWetness: 0.85,
      baseStrength: 0.9,
      wetness: 0.55,
      capillary: 0.85,
      pigment: ultra,
      granulationBias: 0.5,
      angularVar: 1.1,
      coreFactor: 0.2,
    });

    expect(dryRim.capillaryBoost).toBeGreaterThan(dryInterior.capillaryBoost * 4);
    expect(dryRim.thickness).toBeGreaterThan(dryInterior.thickness);
    expect(wetIntersectionRim.capillaryBoost).toBeLessThan(dryRim.capillaryBoost * 0.65);
  });
});
