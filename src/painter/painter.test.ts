import { describe, expect, it, vi } from 'vitest';
import type {
  CompositionId,
  EmotionAnalysis,
  EmotionId,
  EmotionScore,
  ExperienceDimensions,
  ExperienceMoment,
  ExperientialState,
  LifeMotifId,
} from '../emotion/types';
import {
  ALL_COMPOSITION_IDS,
  ALL_EMOTION_IDS,
  EMOTION_PALETTES,
  HISTORICAL_PIGMENTS,
  PAPER_SPECTRUM,
  buildCompositionPlan,
  compositeKMChannel,
  createRng,
  deriveKMChannel,
  directComposition,
  evaluateKMChannel,
  evaluatePhysicalPigmentThickness,
  exportPostcardDataUrl,
  getEmotionAmbientColors,
  getEmotionSwatchColor,
  getPaperField,
  getPigment,
  glazePigmentOverSubstrate,
  hitTestPaintedRegion,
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

function makeDimensions(overrides: Partial<ExperienceDimensions> = {}): ExperienceDimensions {
  return {
    energy: overrides.energy ?? 0.45,
    intensity: overrides.intensity ?? 0.55,
    control: overrides.control ?? 0.55,
    connection: overrides.connection ?? 0.45,
    clarity: overrides.clarity ?? 0.6,
    conflict: overrides.conflict ?? 0.25,
    pace: overrides.pace ?? 0.45,
    resolution: overrides.resolution ?? 0.55,
    significance: overrides.significance ?? 0.45,
  };
}

function makeMoment(overrides: Partial<ExperienceMoment> = {}): ExperienceMoment {
  const emotion = overrides.emotion ?? 'calm';
  return {
    id: overrides.id ?? 'moment-1',
    role: overrides.role ?? 'dominant',
    position: overrides.position ?? 0.5,
    emotion,
    state: overrides.state ?? 'stillness',
    motif: overrides.motif,
    weight: overrides.weight ?? 1,
    intensity: overrides.intensity ?? 0.65,
    headline: overrides.headline ?? `Quiet ${emotion}`,
    explanation: overrides.explanation ?? `The entry lingered with ${emotion}.`,
    quote: overrides.quote ?? 'the evening grew quiet',
    source: overrides.source,
    isReflectionLayer: overrides.isReflectionLayer,
  };
}

function makeAnalysis(overrides: Partial<EmotionAnalysis> = {}): EmotionAnalysis {
  const primary: EmotionId = overrides.primary ?? 'melancholy';
  const emotions = overrides.emotions ?? [makeScore(primary, 1)];
  const defaultMoment = makeMoment({
    id: 'm-1',
    role: 'dominant',
    emotion: primary,
    state: primary === 'melancholy' ? 'loneliness' : primary === 'frustration' ? 'tension' : 'contentment',
    weight: 1,
  });

  return {
    primary,
    emotions,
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
    dimensions: overrides.dimensions ?? makeDimensions(),
    states: overrides.states ?? [defaultMoment.state],
    motifs: overrides.motifs ?? [],
    relationship: overrides.relationship ?? 'singular-focus',
    suggestedComposition: overrides.suggestedComposition ?? 'descent',
    moments: overrides.moments ?? [defaultMoment],
    reflectiveQuestion: overrides.reflectiveQuestion,
    confidence: overrides.confidence,
    primaryState: overrides.primaryState,
    sarcasmDetected: overrides.sarcasmDetected,
    emotionalCenter: overrides.emotionalCenter,
    needsClarification: overrides.needsClarification,
    clarificationPrompt: overrides.clarificationPrompt,
    interpretationSource: overrides.interpretationSource,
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
    strokeRect: vi.fn(),
    fillText: vi.fn(),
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
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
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
  it('defines complete palettes and distinct swatches for all 10 emotions', () => {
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

    // Ensure calm and hope swatches stay clearly distinct when adjacent in WHAT I HEARD
    const parseRgb = (hex: string) => [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16),
    ];
    const [cr, cg, cb] = parseRgb(getEmotionSwatchColor('calm'));
    const [hr, hg, hb] = parseRgb(getEmotionSwatchColor('hope'));
    expect(Math.hypot(cr - hr, cg - hg, cb - hb)).toBeGreaterThan(80);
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
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.2);

    const ptsRepeat = generateOrganicPolygon(createRng(777), 10, 4, 0.3);
    expect(ptsRepeat).toEqual(pts);
  });
});

describe('Artistic Director (v3): 12 distinct structural compositions & permission to leave out', () => {
  function planForComposition(comp: CompositionId, seed = 7777) {
    const emoMap: Record<CompositionId, EmotionId> = {
      stillness: 'calm',
      solitude: 'nostalgia',
      horizon: 'calm',
      descent: 'melancholy',
      ascent: 'hope',
      embrace: 'gratitude',
      collision: 'frustration',
      eruption: 'excitement',
      labyrinth: 'anxiety',
      passage: 'calm',
      constellation: 'wonder',
      fracture: 'frustration',
    };
    const primary = emoMap[comp];
    const moments =
      comp === 'stillness' || comp === 'solitude'
        ? [makeMoment({ id: 'm1', role: 'dominant', emotion: primary, position: 0.5, weight: 1 })]
        : [
            makeMoment({ id: 'm1', role: 'dominant', emotion: primary, position: 0.2, weight: 0.6 }),
            makeMoment({ id: 'm2', role: 'supporting', emotion: primary, position: 0.8, weight: 0.4 }),
          ];
    return directComposition(
      makeAnalysis({
        primary,
        emotions: [makeScore(primary, 1)],
        suggestedComposition: comp,
        relationship: comp === 'passage' ? 'chronological-shift' : 'singular-focus',
        moments,
        seed,
      })
    );
  }

  function estimatePaintedArea(plan: ReturnType<typeof directComposition>): number {
    const bloomArea = plan.blooms.reduce((sum, b) => sum + Math.PI * b.radiusX * b.radiusY, 0);
    const washArea = plan.flatWashes.reduce((sum, w) => {
      const len = Math.hypot(w.p2.x - w.p0.x, w.p2.y - w.p0.y);
      const avgW = (w.widthStart + w.widthEnd) * 0.5;
      return sum + len * avgW * w.opacity * 1.4;
    }, 0);
    return bloomArea + washArea;
  }

  it('produces monumental, structurally distinct fine-art silhouettes across all 12 compositions', () => {
    expect(ALL_COMPOSITION_IDS).toHaveLength(12);
    const plans = Object.fromEntries(
      ALL_COMPOSITION_IDS.map((c) => [c, planForComposition(c)])
    ) as Record<CompositionId, ReturnType<typeof directComposition>>;

    // 1. Stillness: Agnes Martin/Turner luminous minimalist horizontal veils, zero tendrils/splatters/strokes
    expect(plans.stillness.flatWashes.length).toBeGreaterThanOrEqual(2);
    expect(plans.stillness.tendrils.length).toBe(0);
    expect(plans.stillness.splatters.length).toBe(0);
    expect(plans.stillness.wetStrokes.length).toBe(0);
    expect(plans.stillness.dryBrushes.length).toBe(0);
    expect(plans.stillness.drips.length).toBe(0);
    expect(estimatePaintedArea(plans.stillness)).toBeLessThan(estimatePaintedArea(plans.eruption) * 0.35);

    // 2. Horizon: monumental edge-to-edge horizontal hake flat washes bleeding off left & right edges!
    expect(plans.horizon.flatWashes.length).toBeGreaterThanOrEqual(4);
    expect(plans.horizon.flatWashes.some((w) => w.p0.x < 0 && w.p2.x > 1)).toBe(true);
    expect(plans.horizon.tendrils.length).toBe(0);
    expect(plans.horizon.splatters.length).toBe(0);
    expect(plans.horizon.drips.length).toBe(0);

    // 3. Descent vs Ascent: descent anchors heavy mineral pools & drips low; ascent surges upward off upper-right
    const meanWeightY = (p: ReturnType<typeof directComposition>) => {
      const ys = [
        ...p.blooms.map((b) => b.cy),
        ...p.flatWashes.map((w) => (w.p0.y + w.p1.y + w.p2.y) / 3),
      ];
      return ys.reduce((a, y) => a + y, 0) / Math.max(1, ys.length);
    };
    expect(meanWeightY(plans.descent)).toBeGreaterThan(0.65);
    expect(meanWeightY(plans.descent)).toBeGreaterThan(meanWeightY(plans.ascent) + 0.14);
    expect(plans.descent.drips.length).toBeGreaterThanOrEqual(2);
    expect(plans.descent.splatters.length).toBe(0);
    expect(plans.ascent.flatWashes.some((w) => w.p2.x > 1 && w.p2.y < 0.2)).toBe(true);

    // 4. Collision: opposing edge-to-edge diagonal sweeps, dry-brush & splatters, ZERO flower tendrils
    expect(plans.collision.flatWashes.length).toBeGreaterThanOrEqual(3);
    expect(plans.collision.dryBrushes.length).toBeGreaterThanOrEqual(4);
    expect(plans.collision.splatters.length).toBeGreaterThan(100);
    expect(plans.collision.tendrils.length).toBe(0);

    // 5. Embrace: lush sweeping soak-stain folds & cradling wet ribbons, zero jagged dry-brush/splatters/tendrils
    expect(plans.embrace.flatWashes.length).toBeGreaterThanOrEqual(2);
    expect(plans.embrace.tendrils.length).toBe(0);
    expect(plans.embrace.splatters.length).toBe(0);
    expect(plans.embrace.dryBrushes.length).toBe(0);
    expect(plans.embrace.drips.length).toBe(0);

    // 6. Eruption: edge-bleeding radiating flat washes + generous joyful spray, zero weeping tendrils
    expect(plans.eruption.flatWashes.length).toBeGreaterThanOrEqual(3);
    expect(plans.eruption.splatters.length).toBeGreaterThan(200);
    expect(plans.eruption.tendrils.length).toBe(0);

    // 7. Labyrinth: stormy washes + dense looping calligraphic/nervous filaments with zero dandelion halos
    expect(plans.labyrinth.flatWashes.length).toBeGreaterThanOrEqual(2);
    expect(plans.labyrinth.tendrils.length).toBeGreaterThanOrEqual(10);
    expect(plans.labyrinth.tendrils.every((t) => t.haloOpacity === 0)).toBe(true);

    // 8. Constellation: twilight nebula flat wash + separated luminous orbs
    expect(plans.constellation.flatWashes.length).toBeGreaterThanOrEqual(2);
    expect(plans.constellation.blooms.length).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < plans.constellation.blooms.length; i++) {
      for (let j = i + 1; j < plans.constellation.blooms.length; j++) {
        const a = plans.constellation.blooms[i];
        const b = plans.constellation.blooms[j];
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(0.13);
      }
    }

    // 9. Fracture: bold edge-bleeding left/right fields split cleanly by unpainted dry-paper fissure + drips
    expect(plans.fracture.fracture).toBeDefined();
    expect(plans.fracture.flatWashes.length).toBeGreaterThanOrEqual(4);
    expect(plans.fracture.tendrils.length).toBe(0);
    expect(plans.fracture.dryBrushes.length).toBeGreaterThanOrEqual(2);
    expect(plans.fracture.drips.length).toBeGreaterThanOrEqual(1);

    // 10. Passage: overarching panoramic ground + edge-bleeding washes (NEVER just 3 floating dabs!)
    expect(plans.passage.flatWashes.length).toBeGreaterThanOrEqual(3);
    expect(plans.passage.flatWashes.some((w) => w.p0.x < 0 && w.p2.x > 1)).toBe(true);
  });

  it('separates compositionSeed (intention) from textureSeedOffset (water flow)', () => {
    const analysis = makeAnalysis({
      primary: 'hope',
      suggestedComposition: 'ascent',
      moments: [
        makeMoment({ id: 'm1', role: 'dominant', emotion: 'hope', position: 0.25, weight: 0.6 }),
        makeMoment({ id: 'm2', role: 'supporting', emotion: 'joy', position: 0.8, weight: 0.4 }),
      ],
      seed: 55123,
    });

    const flow0 = directComposition(analysis, { compositionSeed: 55123, textureSeedOffset: 0 });
    const flow1 = directComposition(analysis, { compositionSeed: 55123, textureSeedOffset: 1 });
    const flow0Repeat = directComposition(analysis, { compositionSeed: 55123, textureSeedOffset: 0 });

    // Deterministic repeat
    expect(flow0).toEqual(flow0Repeat);

    // Flowing water again preserves the artist's composition intention identically!
    expect(flow1.compositionId).toBe(flow0.compositionId);
    expect(flow1.regions).toEqual(flow0.regions);
    expect(flow1.blooms.length).toBe(flow0.blooms.length);
    for (let i = 0; i < flow0.blooms.length; i++) {
      expect(flow1.blooms[i].cx).toBe(flow0.blooms[i].cx);
      expect(flow1.blooms[i].cy).toBe(flow0.blooms[i].cy);
      expect(flow1.blooms[i].pigmentId).toBe(flow0.blooms[i].pigmentId);
      // Organic polygon edge vertices & texture seed vary freshly!
      expect(flow1.blooms[i].seed).not.toBe(flow0.blooms[i].seed);
      expect(flow1.blooms[i].vertices).not.toEqual(flow0.blooms[i].vertices);
    }
    expect(flow1.textureSeed).not.toBe(flow0.textureSeed);
  });

  it('preserves simultaneous conflicting emotions in distinct spatial territories (coexisting-tension)', () => {
    const graduationAndGrief = makeAnalysis({
      primary: 'joy',
      emotions: [makeScore('joy', 0.52), makeScore('melancholy', 0.48)],
      relationship: 'coexisting-tension',
      suggestedComposition: 'descent',
      moments: [
        makeMoment({
          id: 'grad',
          role: 'dominant',
          emotion: 'joy',
          state: 'pride',
          motif: 'achievement-light',
          position: 0.2,
          weight: 0.52,
          quote: 'Today I graduated',
        }),
        makeMoment({
          id: 'father',
          role: 'supporting',
          emotion: 'melancholy',
          state: 'grief',
          motif: 'missing-someone',
          position: 0.8,
          weight: 0.48,
          quote: 'I wish my father had been alive to see it',
        }),
      ],
      seed: 9090,
    });

    const plan = directComposition(graduationAndGrief);
    expect(plan.regions).toHaveLength(2);
    const [rGrad, rGrief] = plan.regions;
    // Vertically separated distinct territories: radiant upper gold vs grounded lower indigo!
    expect(rGrad.bounds.cy).toBeLessThan(0.4);
    expect(rGrief.bounds.cy).toBeGreaterThan(0.62);
    expect(Math.abs(rGrief.bounds.cy - rGrad.bounds.cy)).toBeGreaterThan(0.28);
    expect(rGrad.pigmentId).not.toBe(rGrief.pigmentId);
  });

  it('strictly reverses left-to-right spatial order when chronological arc reverses', () => {
    const anxiousToCalm = makeAnalysis({
      primary: 'calm',
      emotions: [makeScore('calm', 0.52), makeScore('anxiety', 0.48)],
      relationship: 'chronological-shift',
      suggestedComposition: 'passage',
      moments: [
        makeMoment({ id: 'm1', role: 'supporting', emotion: 'anxiety', state: 'overwhelm', position: 0.1, weight: 0.48 }),
        makeMoment({ id: 'm2', role: 'dominant', emotion: 'calm', state: 'relief', position: 0.9, weight: 0.52 }),
      ],
      seed: 4444,
    });
    const calmToAnxious = makeAnalysis({
      primary: 'anxiety',
      emotions: [makeScore('anxiety', 0.52), makeScore('calm', 0.48)],
      relationship: 'chronological-shift',
      suggestedComposition: 'passage',
      moments: [
        makeMoment({ id: 'm1', role: 'supporting', emotion: 'calm', state: 'stillness', position: 0.1, weight: 0.48 }),
        makeMoment({ id: 'm2', role: 'dominant', emotion: 'anxiety', state: 'overwhelm', position: 0.9, weight: 0.52 }),
      ],
      seed: 4444,
    });

    const p1 = directComposition(anxiousToCalm);
    const p2 = directComposition(calmToAnxious);

    const p1Anx = p1.regions.find((r) => r.emotion === 'anxiety')!;
    const p1Calm = p1.regions.find((r) => r.emotion === 'calm')!;
    const p2Anx = p2.regions.find((r) => r.emotion === 'anxiety')!;
    const p2Calm = p2.regions.find((r) => r.emotion === 'calm')!;

    expect(p1Anx.bounds.cx).toBeLessThan(0.4);
    expect(p1Calm.bounds.cx).toBeGreaterThan(0.6);
    expect(p2Calm.bounds.cx).toBeLessThan(0.4);
    expect(p2Anx.bounds.cx).toBeGreaterThan(0.6);
  });

  it('supports all 10 abstract life motifs cleanly with zero em-dashes in visualRationale', () => {
    const allMotifs: readonly LifeMotifId[] = [
      'work-rhythm',
      'family-warmth',
      'reading-solitude',
      'missing-someone',
      'decision-fork',
      'love-intertwine',
      'interrupted-effort',
      'recovery-return',
      'uncertainty-mist',
      'achievement-light',
    ];

    for (const motif of allMotifs) {
      const plan = directComposition(
        makeAnalysis({
          primary: 'calm',
          suggestedComposition: 'passage',
          moments: [makeMoment({ id: 'm1', emotion: 'calm', motif, weight: 1 })],
          seed: 3131,
        })
      );
      expect(plan.regions).toHaveLength(1);
      expect(plan.regions[0].visualRationale.length).toBeGreaterThan(20);
      expect(plan.regions[0].visualRationale).not.toContain('—');
      expect(plan.regions[0].visualRationale).not.toContain(' – ');
      if (motif === 'work-rhythm') {
        expect(plan.wetStrokes.length).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('hit-tests painted regions accurately and returns null on empty paper', () => {
    const plan = directComposition(
      makeAnalysis({
        primary: 'calm',
        relationship: 'chronological-shift',
        suggestedComposition: 'passage',
        moments: [
          makeMoment({ id: 'work', role: 'supporting', emotion: 'joy', state: 'focus', motif: 'work-rhythm', position: 0.1, weight: 0.35 }),
          makeMoment({ id: 'rest', role: 'dominant', emotion: 'calm', state: 'fatigue', position: 0.5, weight: 0.4 }),
          makeMoment({ id: 'home', role: 'accent', emotion: 'gratitude', state: 'intimacy', motif: 'family-warmth', position: 0.9, weight: 0.25 }),
        ],
        seed: 2026,
      })
    );

    expect(plan.regions).toHaveLength(3);
    for (const r of plan.regions) {
      const hit = hitTestPaintedRegion(plan.regions, r.bounds.cx, r.bounds.cy);
      expect(hit?.id).toBe(r.id);
    }
    // Far upper corner empty paper returns null
    expect(hitTestPaintedRegion(plan.regions, 0.04, 0.04)).toBeNull();
  });

  it('keeps all wet brushstrokes smoothly curved with zero hard L-corners across compositions', () => {
    for (const comp of ALL_COMPOSITION_IDS) {
      for (let s = 0; s < 5; s++) {
        const plan = directComposition(
          makeAnalysis({
            primary: 'excitement',
            suggestedComposition: comp,
            moments: [
              makeMoment({ id: 'm1', role: 'dominant', emotion: 'excitement', position: 0.25, weight: 0.6 }),
              makeMoment({ id: 'm2', role: 'supporting', emotion: 'hope', position: 0.75, weight: 0.4 }),
            ],
            seed: 1000 + s * 313,
          }),
          { textureSeedOffset: s }
        );
        for (const stroke of plan.wetStrokes) {
          const pts = stroke.points;
          for (const p of pts) {
            expect(p.x).toBeGreaterThanOrEqual(0.05);
            expect(p.x).toBeLessThanOrEqual(0.95);
            expect(p.y).toBeGreaterThanOrEqual(0.05);
            expect(p.y).toBeLessThanOrEqual(0.95);
          }
          for (let i = 1; i < pts.length - 1; i++) {
            const v1x = pts[i].x - pts[i - 1].x;
            const v1y = pts[i].y - pts[i - 1].y;
            const v2x = pts[i + 1].x - pts[i].x;
            const v2y = pts[i + 1].y - pts[i].y;
            const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
            if (mag > 1e-6) {
              expect((v1x * v2x + v1y * v2y) / mag).toBeGreaterThan(0.65);
            }
          }
        }
      }
    }
  });

  it('handles empty or legacy v1/v2 analyses gracefully without NaN coordinates', () => {
    const legacy = {
      primary: 'calm',
      emotions: [],
      valence: Number.NaN,
      arousal: Number.NaN,
      complexity: Number.NaN,
      arc: [],
      title: 'Legacy',
      reflection: 'Quiet.',
      seed: Number.NaN,
      wordCount: 0,
    } as unknown as EmotionAnalysis;

    const plan = buildCompositionPlan(legacy);
    expect(plan.regions.length).toBeGreaterThanOrEqual(1);
    expect(plan.blooms.length + plan.flatWashes.length).toBeGreaterThan(0);
    for (const b of plan.blooms) {
      expect(Number.isFinite(b.cx)).toBe(true);
      expect(Number.isFinite(b.cy)).toBe(true);
      expect(Number.isFinite(b.radiusX)).toBe(true);
      expect(Number.isFinite(b.radiusY)).toBe(true);
    }
    for (const w of plan.flatWashes) {
      expect(Number.isFinite(w.p0.x)).toBe(true);
      expect(Number.isFinite(w.p2.y)).toBe(true);
    }
  });
});

describe('Public canvas painting APIs & explorable PaintHandle', () => {
  it('exposes regions, compositionId, hitTestRegion, and spotlight toggle cleanly', () => {
    const canvas = createMockCanvas(800, 600);
    const analysis = makeAnalysis({
      primary: 'joy',
      suggestedComposition: 'passage',
      relationship: 'chronological-shift',
      moments: [
        makeMoment({ id: 'm1', role: 'dominant', emotion: 'joy', position: 0.2, weight: 0.6 }),
        makeMoment({ id: 'm2', role: 'supporting', emotion: 'calm', position: 0.8, weight: 0.4 }),
      ],
    });
    const onProgress = vi.fn();
    const onComplete = vi.fn();

    const handle = paintEmotion(canvas, analysis, {
      animate: false,
      onProgress,
      onComplete,
    });

    expect(onProgress).toHaveBeenCalledWith(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(handle.getCompositionId()).toBe('passage');
    const regions = handle.getRegions();
    expect(regions).toHaveLength(2);

    const hit = handle.hitTestRegion(regions[0].bounds.cx, regions[0].bounds.cy);
    expect(hit?.id).toBe(regions[0].id);

    expect(() => handle.setSpotlightRegion(regions[0].id)).not.toThrow();
    expect(() => handle.setSpotlightRegion(null)).not.toThrow();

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

    // Explicit pigmentId renders that exact mineral pigment (e.g., Yellow Ochre vs Natural Indigo)
    const sampleCenterRgb = (pigmentId: 'yellow_ochre' | 'natural_indigo') => {
      let captured: ImageData | null = null;
      const c = createMockCanvas(48, 48);
      const mockCtx = c.getContext('2d') as unknown as { putImageData: ReturnType<typeof vi.fn> };
      mockCtx.putImageData.mockImplementation((img: ImageData) => {
        captured = img;
      });
      renderEmotionSwatch(c, 'hope', 11, 0, pigmentId);
      expect(captured).not.toBeNull();
      const img = captured as unknown as ImageData;
      const idx = (24 * 48 + 24) * 4;
      return { r: img.data[idx], g: img.data[idx + 1], b: img.data[idx + 2], a: img.data[idx + 3] };
    };

    const ochre = sampleCenterRgb('yellow_ochre');
    const indigo = sampleCenterRgb('natural_indigo');
    expect(ochre.a).toBeGreaterThan(200);
    expect(indigo.a).toBeGreaterThan(200);
    expect(ochre.r).toBeGreaterThan(ochre.b + 40);
    expect(indigo.b).toBeGreaterThan(indigo.r + 15);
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

    const mixedOchreCerulean = mixPigmentsKM(ochre, 0.5, cerulean, 0.5, 1.2);
    expect(mixedOchreCerulean.rgb.g).toBeGreaterThan(mixedOchreCerulean.rgb.r + 12);
    expect(mixedOchreCerulean.rgb.g).toBeGreaterThan(mixedOchreCerulean.rgb.b + 12);

    const bluePass = glazePigmentOverSubstrate(cerulean, 0.9, PAPER_SPECTRUM);
    const glazedGreen = spectralToRgb(glazePigmentOverSubstrate(honey, 0.9, bluePass));
    expect(glazedGreen.g).toBeGreaterThan(glazedGreen.r + 20);
    expect(glazedGreen.g).toBeGreaterThan(glazedGreen.b + 20);

    const mixedHoneyUltra = mixPigmentsKM(honey, 0.55, ultramarine, 0.45, 1.1);
    expect(mixedHoneyUltra.rgb.g).toBeGreaterThan(mixedHoneyUltra.rgb.r + 8);
    expect(mixedHoneyUltra.rgb.g).toBeGreaterThan(mixedHoneyUltra.rgb.b + 8);

    const mixedCoral = mixPigmentsKM(rose, 0.5, ochre, 0.5, 1.1);
    expect(mixedCoral.rgb.r).toBeGreaterThan(mixedCoral.rgb.g + 30);
    expect(mixedCoral.rgb.g).toBeGreaterThan(mixedCoral.rgb.b + 15);

    const mixedViolet = mixPigmentsKM(rose, 0.5, ultramarine, 0.5, 1.1);
    expect(mixedViolet.rgb.b).toBeGreaterThan(mixedViolet.rgb.g + 25);
    expect(mixedViolet.rgb.r).toBeGreaterThan(mixedViolet.rgb.g + 15);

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
    expect(valleyCapSum / valleyCount).toBeGreaterThan(peakCapSum / peakCount + 0.3);

    const sampled = samplePaperHeight(fieldA, 12.4, 37.8);
    expect(sampled).toBeGreaterThanOrEqual(0);
    expect(sampled).toBeLessThanOrEqual(1);
  });

  it('granulates mineral pigments into paper valleys and concentrates capillary backrun rims', () => {
    const ultra = getPigment('french_ultramarine');
    const rose = getPigment('quinacridone_rose');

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

    // Lost-and-Found directional edge physics: crisp "found" side concentrates capillary rim far more than "lost" mist side
    const foundEdge = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.9,
      paperHeight: 0.5,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.72,
      capillary: 0.75,
      pigment: ultra,
      granulationBias: 0.5,
      angularVar: 1.0,
      coreFactor: 0.2,
      edgeAlignment: 0.8,
    });
    const lostEdge = evaluatePhysicalPigmentThickness({
      role: 'focal',
      rNorm: 0.9,
      paperHeight: 0.5,
      priorWetness: 0,
      baseStrength: 0.9,
      wetness: 0.72,
      capillary: 0.75,
      pigment: ultra,
      granulationBias: 0.5,
      angularVar: 1.0,
      coreFactor: 0.2,
      edgeAlignment: -0.8,
    });
    expect(foundEdge.capillaryBoost).toBeGreaterThan(lostEdge.capillaryBoost * 3.5);
  });
});

describe('Cowen & Keltner (v5) state-specific mineral pigments & brush choreography', () => {
  it('visibly differentiates hot anger from dry grinding exasperation on the same frustration emotion', () => {
    const angerPlan = directComposition(
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'anger',
        emotions: [makeScore('frustration', 1)],
        suggestedComposition: 'collision',
        moments: [
          makeMoment({ id: 'a1', role: 'dominant', emotion: 'frustration', state: 'anger', position: 0.25, weight: 0.55 }),
          makeMoment({ id: 'a2', role: 'supporting', emotion: 'frustration', state: 'anger', position: 0.75, weight: 0.45 }),
        ],
        seed: 5150,
      })
    );
    const exasperationPlan = directComposition(
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'exasperation',
        emotions: [makeScore('frustration', 1)],
        suggestedComposition: 'collision',
        moments: [
          makeMoment({ id: 'e1', role: 'dominant', emotion: 'frustration', state: 'exasperation', position: 0.25, weight: 0.55 }),
          makeMoment({ id: 'e2', role: 'supporting', emotion: 'frustration', state: 'exasperation', position: 0.75, weight: 0.45 }),
        ],
        seed: 5150,
      })
    );

    // Distinct historical pigment sets: Oxblood/Ruby/Slate vs Burnt Sienna/Sepia Umber/Slate
    expect(angerPlan.regions[0].pigmentId).toBe('oxblood_crimson');
    expect(angerPlan.regions[1].pigmentId).toBe('ruby_alizarin');
    expect(exasperationPlan.regions[0].pigmentId).toBe('burnt_sienna');
    expect(exasperationPlan.regions[1].pigmentId).toBe('sepia_umber');

    // Exasperation must never use hot crimson pigments
    const exPigments = new Set([
      ...exasperationPlan.regions.map((r) => r.pigmentId),
      ...exasperationPlan.flatWashes.map((w) => w.pigmentId),
      ...exasperationPlan.blooms.map((b) => b.pigmentId),
    ]);
    expect(exPigments.has('oxblood_crimson')).toBe(false);
    expect(exPigments.has('ruby_alizarin')).toBe(false);

    // Exasperation is drier / more scumbled with grinding dry-brush drags and sparse flecks, not rage spray
    const avgScumble = (p: ReturnType<typeof directComposition>) =>
      p.flatWashes.reduce((acc, w) => acc + w.scumble, 0) / Math.max(1, p.flatWashes.length);
    expect(avgScumble(exasperationPlan)).toBeGreaterThan(avgScumble(angerPlan) + 0.15);
    expect(exasperationPlan.dryBrushes.length).toBeGreaterThan(angerPlan.dryBrushes.length);
    expect(angerPlan.splatters.length).toBeGreaterThan(exasperationPlan.splatters.length * 4);

    // Multi-moment passage exasperation (e.g. deadpan sarcastic meeting day) assigns 3 distinct mineral pigments
    const sarcasmPassage = directComposition(
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'exasperation',
        sarcasmDetected: true,
        emotions: [makeScore('frustration', 1)],
        relationship: 'chronological-shift',
        suggestedComposition: 'passage',
        moments: [
          makeMoment({ id: 's1', role: 'dominant', emotion: 'frustration', state: 'exasperation', position: 0.15, weight: 0.4 }),
          makeMoment({ id: 's2', role: 'supporting', emotion: 'frustration', state: 'exasperation', position: 0.5, weight: 0.35 }),
          makeMoment({ id: 's3', role: 'accent', emotion: 'frustration', state: 'exasperation', position: 0.85, weight: 0.25 }),
        ],
        seed: 8080,
      })
    );
    expect(sarcasmPassage.regions.map((r) => r.pigmentId)).toEqual([
      'burnt_sienna',
      'sepia_umber',
      'paynes_slate',
    ]);
    expect(sarcasmPassage.dryBrushes.length).toBeGreaterThanOrEqual(4);
  });

  it('renders boredom as a flat pale sand/slate veil distinct from serene emerald/cerulean calm', () => {
    const boredomPlan = directComposition(
      makeAnalysis({
        primary: 'calm',
        primaryState: 'boredom',
        emotions: [makeScore('calm', 1)],
        suggestedComposition: 'horizon',
        moments: [makeMoment({ id: 'b1', emotion: 'calm', state: 'boredom', weight: 1 })],
        seed: 2222,
      })
    );
    const calmPlan = directComposition(
      makeAnalysis({
        primary: 'calm',
        primaryState: 'stillness',
        emotions: [makeScore('calm', 1)],
        suggestedComposition: 'horizon',
        moments: [makeMoment({ id: 'c1', emotion: 'calm', state: 'stillness', weight: 1 })],
        seed: 2222,
      })
    );

    expect(boredomPlan.regions[0].pigmentId).toBe('warm_sand_sienna');
    expect(calmPlan.regions[0].pigmentId).toBe('viridian_sage');

    const boredomPigments = new Set(boredomPlan.flatWashes.map((w) => w.pigmentId));
    expect(boredomPigments.has('warm_sand_sienna')).toBe(true);
    expect(boredomPigments.has('paynes_slate')).toBe(true);
    expect(boredomPigments.has('viridian_sage')).toBe(false);
    expect(boredomPigments.has('cerulean_blue')).toBe(false);

    const avgOpacity = (p: ReturnType<typeof directComposition>) =>
      p.flatWashes.reduce((acc, w) => acc + w.opacity, 0) / Math.max(1, p.flatWashes.length);
    expect(avgOpacity(boredomPlan)).toBeLessThan(avgOpacity(calmPlan) * 0.72);
    expect(boredomPlan.splatters.length).toBe(0);
    expect(boredomPlan.tendrils.length).toBe(0);
    expect(boredomPlan.drips.length).toBe(0);
  });

  it('differentiates shame, guilt, disappointment, tenderness, envy, pride, and relief cleanly', () => {
    const shamePlan = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'shame',
        suggestedComposition: 'solitude',
        moments: [makeMoment({ id: 'sh', emotion: 'melancholy', state: 'shame', weight: 1 })],
        seed: 6101,
      })
    );
    const guiltPlan = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'guilt',
        suggestedComposition: 'solitude',
        moments: [makeMoment({ id: 'gu', emotion: 'melancholy', state: 'guilt', weight: 1 })],
        seed: 6101,
      })
    );
    const solitudeNostalgia = directComposition(
      makeAnalysis({
        primary: 'nostalgia',
        primaryState: 'ambivalence',
        suggestedComposition: 'solitude',
        moments: [makeMoment({ id: 'no', emotion: 'nostalgia', state: 'ambivalence', weight: 1 })],
        seed: 6101,
      })
    );

    // Shame & guilt contract inward tightly in dark sepia/indigo with quiet gravity drips
    expect(shamePlan.regions[0].pigmentId).toBe('sepia_umber');
    expect(guiltPlan.regions[0].pigmentId).toBe('natural_indigo');
    expect(shamePlan.regions[0].bounds.rx).toBeLessThan(solitudeNostalgia.regions[0].bounds.rx);
    expect(guiltPlan.regions[0].bounds.rx).toBeLessThan(solitudeNostalgia.regions[0].bounds.rx);
    expect(shamePlan.drips.length).toBeGreaterThanOrEqual(1);
    expect(guiltPlan.drips.length).toBeGreaterThanOrEqual(1);

    // Disappointment: deflated downward-tapering slump in muted Prussian Steel / Sepia Umber
    const disappointmentPlan = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'disappointment',
        suggestedComposition: 'descent',
        moments: [makeMoment({ id: 'di', emotion: 'melancholy', state: 'disappointment', weight: 1 })],
        seed: 6102,
      })
    );
    expect(disappointmentPlan.regions[0].pigmentId).toBe('prussian_steel');
    expect(
      disappointmentPlan.flatWashes.some(
        (w) => w.pigmentId === 'prussian_steel' && w.p2.y > w.p0.y && w.widthEnd < w.widthStart
      )
    ).toBe(true);

    // Tenderness: ultra-translucent staining Rose Madder + pale Yellow Ochre with whisper-soft edges
    const tendernessPlan = directComposition(
      makeAnalysis({
        primary: 'gratitude',
        primaryState: 'tenderness',
        suggestedComposition: 'embrace',
        moments: [makeMoment({ id: 'te', emotion: 'gratitude', state: 'tenderness', weight: 1 })],
        seed: 6103,
      })
    );
    expect(tendernessPlan.regions[0].pigmentId).toBe('rose_madder');
    expect(tendernessPlan.blooms.some((b) => b.pigmentId === 'yellow_ochre')).toBe(true);
    expect(tendernessPlan.dryBrushes.length).toBe(0);
    expect(tendernessPlan.splatters.length).toBe(0);
    const avgTendernessCapillary =
      tendernessPlan.blooms.reduce((acc, b) => acc + b.capillary, 0) /
      Math.max(1, tendernessPlan.blooms.length);
    expect(avgTendernessCapillary).toBeLessThan(0.32);

    // Envy: taut asymmetric Viridian Sage + Payne's Slate sharp-edged wash
    const envyPlan = directComposition(
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'envy',
        suggestedComposition: 'fracture',
        moments: [makeMoment({ id: 'en', emotion: 'frustration', state: 'envy', weight: 1 })],
        seed: 6104,
      })
    );
    expect(envyPlan.regions[0].pigmentId).toBe('viridian_sage');
    expect(
      envyPlan.flatWashes.some(
        (w) => w.pigmentId === 'viridian_sage' && w.capillary > 0.85 && w.wetness < 0.5
      )
    ).toBe(true);
    expect(envyPlan.blooms.some((b) => b.pigmentId === 'paynes_slate')).toBe(true);

    // Pride vs Relief: grounded Yellow Ochre/Quinacridone Gold lift vs wide Cerulean/Viridian exhale out of dark mist
    const pridePlan = directComposition(
      makeAnalysis({
        primary: 'joy',
        primaryState: 'pride',
        suggestedComposition: 'ascent',
        moments: [makeMoment({ id: 'pr', emotion: 'joy', state: 'pride', weight: 1 })],
        seed: 6105,
      })
    );
    const reliefPlan = directComposition(
      makeAnalysis({
        primary: 'hope',
        primaryState: 'relief',
        suggestedComposition: 'horizon',
        moments: [makeMoment({ id: 're', emotion: 'hope', state: 'relief', weight: 1 })],
        seed: 6105,
      })
    );
    expect(pridePlan.regions[0].pigmentId).toBe('yellow_ochre');
    expect(
      pridePlan.flatWashes.some(
        (w) => w.pigmentId === 'quinacridone_gold' && w.p2.y < w.p0.y && w.widthEnd > w.widthStart
      )
    ).toBe(true);
    expect(reliefPlan.regions[0].pigmentId).toBe('cerulean_blue');
    expect(reliefPlan.blooms.some((b) => b.pigmentId === 'prussian_steel')).toBe(true);
    expect(
      reliefPlan.flatWashes.some(
        (w) => w.pigmentId === 'cerulean_blue' && w.widthEnd > w.widthStart
      )
    ).toBe(true);
  });

  it('produces grounded, em-dash-free visual rationales for all 22 Cowen & Keltner states', () => {
    const allStates: readonly ExperientialState[] = [
      'anger',
      'shame',
      'guilt',
      'pride',
      'loneliness',
      'boredom',
      'relief',
      'tenderness',
      'disappointment',
      'envy',
      'exasperation',
      'contentment',
      'fatigue',
      'ambivalence',
      'grief',
      'anticipation',
      'intimacy',
      'focus',
      'overwhelm',
      'awe',
      'tension',
      'stillness',
    ];

    for (const state of allStates) {
      const plan = directComposition(
        makeAnalysis({
          primary: 'calm',
          primaryState: state,
          suggestedComposition: undefined,
          moments: [makeMoment({ id: `m-${state}`, emotion: 'calm', state, weight: 1 })],
          seed: 7070,
        })
      );
      expect(plan.regions).toHaveLength(1);
      expect(plan.regions[0].visualRationale.length).toBeGreaterThan(24);
      expect(plan.regions[0].visualRationale).not.toContain('—');
      expect(plan.regions[0].visualRationale).not.toContain(' – ');
    }
  });
});

describe('v5.1 / v5.2 Pigment & rationale deduplication, muted/distress registers, and tone controls', () => {
  const stripPigment = (rationale: string, pigmentName: string): string =>
    rationale.split(pigmentName).join('{PIGMENT}').toLowerCase().trim();

  it('deduplicates pigments and visualRationale templates across all multi-region entries', () => {
    const scenarios: EmotionAnalysis[] = [
      // 2-moment library stall sharing state + motif
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'exasperation',
        suggestedComposition: 'passage',
        relationship: 'chronological-shift',
        moments: [
          makeMoment({ id: 'lib-1', role: 'dominant', emotion: 'frustration', state: 'exasperation', motif: 'interrupted-effort', position: 0.25, weight: 0.55 }),
          makeMoment({ id: 'lib-2', role: 'supporting', emotion: 'frustration', state: 'exasperation', motif: 'interrupted-effort', position: 0.75, weight: 0.45 }),
        ],
        seed: 9101,
      }),
      // 2-moment deadpan sarcasm sharing exasperation
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'exasperation',
        sarcasmDetected: true,
        suggestedComposition: 'passage',
        moments: [
          makeMoment({ id: 'sar-1', role: 'dominant', emotion: 'frustration', state: 'exasperation', position: 0.2, weight: 0.55 }),
          makeMoment({ id: 'sar-2', role: 'supporting', emotion: 'frustration', state: 'exasperation', position: 0.8, weight: 0.45 }),
        ],
        seed: 9102,
      }),
      // 3-moment angry bad day sharing anger
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'anger',
        suggestedComposition: 'collision',
        moments: [
          makeMoment({ id: 'ang-1', role: 'dominant', emotion: 'frustration', state: 'anger', position: 0.15, weight: 0.45 }),
          makeMoment({ id: 'ang-2', role: 'supporting', emotion: 'frustration', state: 'anger', position: 0.5, weight: 0.35 }),
          makeMoment({ id: 'ang-3', role: 'accent', emotion: 'frustration', state: 'anger', position: 0.85, weight: 0.2 }),
        ],
        seed: 9103,
      }),
      // 3-moment boredom sharing boredom
      makeAnalysis({
        primary: 'calm',
        primaryState: 'boredom',
        suggestedComposition: 'horizon',
        moments: [
          makeMoment({ id: 'bor-1', role: 'dominant', emotion: 'calm', state: 'boredom', position: 0.15, weight: 0.45 }),
          makeMoment({ id: 'bor-2', role: 'supporting', emotion: 'calm', state: 'boredom', position: 0.5, weight: 0.35 }),
          makeMoment({ id: 'bor-3', role: 'accent', emotion: 'calm', state: 'boredom', position: 0.85, weight: 0.2 }),
        ],
        seed: 9104,
      }),
      // 3-moment 6-sentence full-arc entry
      makeAnalysis({
        primary: 'hope',
        primaryState: 'relief',
        relationship: 'chronological-shift',
        suggestedComposition: 'passage',
        moments: [
          makeMoment({ id: 'arc-1', role: 'supporting', emotion: 'anxiety', state: 'overwhelm', position: 0.12, weight: 0.33 }),
          makeMoment({ id: 'arc-2', role: 'accent', emotion: 'frustration', state: 'tension', position: 0.48, weight: 0.32 }),
          makeMoment({ id: 'arc-3', role: 'dominant', emotion: 'hope', state: 'relief', position: 0.88, weight: 0.35 }),
        ],
        seed: 9105,
      }),
    ];

    for (const analysis of scenarios) {
      const plan = directComposition(analysis);
      const pigmentIds = plan.regions.map((r) => r.pigmentId);
      const skeletons = plan.regions.map((r) => stripPigment(r.visualRationale, r.pigmentName));
      expect(new Set(pigmentIds).size).toBe(plan.regions.length);
      expect(new Set(skeletons).size).toBe(plan.regions.length);
      for (const r of plan.regions) {
        expect(r.visualRationale).not.toContain('—');
        expect(r.visualRationale).not.toContain(' – ');
      }
    }
  });

  it('renders low-confidence ambivalence, short distress ("fix me"), and bleak days in muted registers with zero serenity phrasing', () => {
    const MUTED_PIGMENTS = new Set([
      'paynes_slate',
      'warm_sand_sienna',
      'sepia_umber',
      'natural_indigo',
      'prussian_steel',
      'burnt_sienna',
      'oxblood_crimson',
    ]);
    const FORBIDDEN_SERENITY_RE = /\b(calm|quiet|quietly|serene|unhurried|peaceful)\b|luminous rest|breathing room/i;

    const lowConfAmbivalence = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'ambivalence',
        confidence: 0.22,
        valence: -0.04,
        wordCount: 1,
        suggestedComposition: 'solitude',
        moments: [makeMoment({ id: 'amb', emotion: 'melancholy', state: 'ambivalence', weight: 1, quote: 'hmm' })],
        seed: 9201,
      })
    );
    const shortDistress = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'overwhelm',
        confidence: 0.65,
        valence: -0.62,
        wordCount: 2,
        suggestedComposition: 'stillness',
        moments: [makeMoment({ id: 'fix', emotion: 'melancholy', state: 'overwhelm', weight: 1, quote: 'fix me' })],
        seed: 9202,
      })
    );
    const bleakWaste = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'disappointment',
        confidence: 0.72,
        valence: -0.58,
        wordCount: 10,
        suggestedComposition: 'descent',
        moments: [
          makeMoment({ id: 'bl1', role: 'dominant', emotion: 'melancholy', state: 'disappointment', position: 0.25, weight: 0.55 }),
          makeMoment({ id: 'bl2', role: 'supporting', emotion: 'melancholy', state: 'disappointment', position: 0.75, weight: 0.45 }),
        ],
        seed: 9203,
      })
    );

    // Short distress must never fall back to airy stillness!
    expect(shortDistress.compositionId).not.toBe('stillness');
    expect(shortDistress.drips.length).toBeGreaterThanOrEqual(1);

    for (const plan of [lowConfAmbivalence, shortDistress, bleakWaste]) {
      for (const r of plan.regions) {
        expect(MUTED_PIGMENTS.has(r.pigmentId)).toBe(true);
        expect(r.visualRationale).not.toMatch(FORBIDDEN_SERENITY_RE);
      }
    }
  });

  it('visibly shifts the composition plan across tone controls on ALL emotions including calm and gratitude', () => {
    const cases: Array<{ primary: EmotionId; comp: CompositionId; state: ExperientialState }> = [
      { primary: 'calm', comp: 'horizon', state: 'stillness' },
      { primary: 'gratitude', comp: 'embrace', state: 'intimacy' },
      { primary: 'joy', comp: 'ascent', state: 'contentment' },
      { primary: 'melancholy', comp: 'descent', state: 'loneliness' },
      { primary: 'anxiety', comp: 'labyrinth', state: 'overwhelm' },
    ];

    const avgWashOpacity = (p: ReturnType<typeof directComposition>) => {
      const vals = [...p.flatWashes.map((w) => w.opacity), ...p.blooms.map((b) => b.opacity)];
      return vals.reduce((a, v) => a + v, 0) / Math.max(1, vals.length);
    };
    const avgCapillary = (p: ReturnType<typeof directComposition>) => {
      const vals = [...p.flatWashes.map((w) => w.capillary), ...p.blooms.map((b) => b.capillary)];
      return vals.reduce((a, v) => a + v, 0) / Math.max(1, vals.length);
    };

    for (const c of cases) {
      const base = directComposition(
        makeAnalysis({
          primary: c.primary,
          primaryState: c.state,
          suggestedComposition: c.comp,
          dimensions: makeDimensions({ intensity: 0.48, conflict: 0.26, energy: 0.44 }),
          moments: [makeMoment({ id: 't1', emotion: c.primary, state: c.state, weight: 1 })],
          seed: 9300,
        })
      );
      const intense = directComposition(
        makeAnalysis({
          primary: c.primary,
          primaryState: c.state,
          suggestedComposition: c.comp,
          dimensions: makeDimensions({ intensity: 0.84, conflict: 0.32, energy: 0.72 }),
          moments: [makeMoment({ id: 't1', emotion: c.primary, state: c.state, weight: 1 })],
          seed: 9300,
        })
      );
      const peaceful = directComposition(
        makeAnalysis({
          primary: c.primary,
          primaryState: c.state,
          suggestedComposition: c.comp,
          dimensions: makeDimensions({ intensity: 0.22, conflict: 0.1, energy: 0.24 }),
          moments: [makeMoment({ id: 't1', emotion: c.primary, state: c.state, weight: 1 })],
          seed: 9300,
        })
      );
      const complicated = directComposition(
        makeAnalysis({
          primary: c.primary,
          primaryState: c.state,
          suggestedComposition: c.comp,
          dimensions: makeDimensions({ intensity: 0.56, conflict: 0.74, energy: 0.52 }),
          moments: [makeMoment({ id: 't1', emotion: c.primary, state: c.state, weight: 1 })],
          seed: 9300,
        })
      );

      expect(avgWashOpacity(intense)).toBeGreaterThan(avgWashOpacity(base) + 0.08);
      expect(intense.wetStrokes.length).toBeGreaterThan(base.wetStrokes.length);
      expect(avgWashOpacity(peaceful)).toBeLessThan(avgWashOpacity(base) - 0.05);
      expect(avgCapillary(complicated)).toBeGreaterThan(avgCapillary(base) + 0.05);
      expect(complicated.flatWashes.length).toBeGreaterThan(base.flatWashes.length);
    }
  });

  it('directs and prepares a 30,000-character entry analysis well under 250ms', () => {
    const start = performance.now();
    const hugeEntryAnalysis = makeAnalysis({
      primary: 'frustration',
      primaryState: 'exasperation',
      wordCount: 5500,
      relationship: 'chronological-shift',
      suggestedComposition: 'passage',
      moments: [
        makeMoment({ id: 'h1', role: 'supporting', emotion: 'anxiety', state: 'overwhelm', position: 0.1, weight: 0.34 }),
        makeMoment({ id: 'h2', role: 'dominant', emotion: 'frustration', state: 'exasperation', position: 0.5, weight: 0.38 }),
        makeMoment({ id: 'h3', role: 'accent', emotion: 'hope', state: 'relief', position: 0.9, weight: 0.28 }),
      ],
      seed: 9400,
    });
    const canvas = createMockCanvas(800, 600);
    const handle = paintEmotion(canvas, hugeEntryAnalysis, { animate: false });
    const elapsedMs = performance.now() - start;

    expect(handle.getRegions()).toHaveLength(3);
    expect(elapsedMs).toBeLessThan(250);
  });
});

describe('v6 Emotional geometry (grief absence, interpenetrating tension, culmination, interrupted, suppressed anger) & evolving reflection glaze', () => {
  it('renders grief absence, piano culmination, and ordinary errands as three unmistakable visual worlds', () => {
    const griefPlan = directComposition(
      makeAnalysis({
        primary: 'melancholy',
        primaryState: 'grief',
        valence: -0.68,
        suggestedComposition: 'solitude',
        emotionalCenter: 'I put one back in the cupboard',
        moments: [
          makeMoment({
            id: 'g1',
            role: 'dominant',
            emotion: 'melancholy',
            state: 'grief',
            motif: 'missing-someone',
            position: 0.5,
            weight: 0.65,
            quote: 'It has been six months since Dad died.',
          }),
          makeMoment({
            id: 'g2',
            role: 'supporting',
            emotion: 'melancholy',
            state: 'loneliness',
            motif: 'missing-someone',
            position: 0.9,
            weight: 0.35,
            quote: 'I put one back in the cupboard.',
          }),
        ],
        seed: 6001,
      })
    );

    const pianoPlan = directComposition(
      makeAnalysis({
        primary: 'joy',
        primaryState: 'pride',
        valence: 0.72,
        relationship: 'culmination',
        suggestedComposition: 'ascent',
        emotionalCenter: 'She clapped',
        moments: [
          makeMoment({
            id: 'p1',
            role: 'dominant',
            emotion: 'joy',
            state: 'pride',
            motif: 'achievement-light',
            position: 0.3,
            weight: 0.55,
            quote: 'I finally played the whole piece on the piano without stopping.',
          }),
          makeMoment({
            id: 'p2',
            role: 'supporting',
            emotion: 'gratitude',
            state: 'tenderness',
            motif: 'family-warmth',
            position: 0.9,
            weight: 0.45,
            quote: 'She clapped.',
          }),
        ],
        seed: 6002,
      })
    );

    const errandsPlan = directComposition(
      makeAnalysis({
        primary: 'calm',
        primaryState: 'ambivalence',
        confidence: 0.24,
        needsClarification: true,
        valence: 0,
        suggestedComposition: 'solitude',
        moments: [
          makeMoment({
            id: 'er1',
            role: 'dominant',
            emotion: 'calm',
            state: 'ambivalence',
            position: 0.5,
            weight: 1,
            quote: 'Bought milk. Did laundry. Took the bus home.',
          }),
        ],
        seed: 6003,
      })
    );

    // 1. Grief: conspicuous raw-paper void between heavy left indigo/umber presence & pale distant right echo
    expect(griefPlan.regions[0].bounds.cx).toBeLessThan(0.36);
    expect(griefPlan.regions[1].bounds.cx).toBeGreaterThan(0.72);
    expect(griefPlan.drips.length).toBeGreaterThanOrEqual(2);
    expect(griefPlan.tendrils.length).toBeGreaterThanOrEqual(2);
    expect(griefPlan.blooms.some((b) => b.pigmentId === 'natural_indigo')).toBe(true);

    // 2. Piano culmination: grounded warm earth rising into concentrated golden light + rose_madder witness
    expect(pianoPlan.blooms.some((b) => b.pigmentId === 'nickel_azo_gold')).toBe(true);
    expect(pianoPlan.flatWashes.some((w) => w.pigmentId === 'rose_madder')).toBe(true);
    expect(pianoPlan.drips.length).toBe(0);

    // 3. Errands: light neutral slate/sand wash with zero drips, tendrils, or sunlit gold
    expect(errandsPlan.regions[0].pigmentId).toBe('paynes_slate');
    expect(errandsPlan.drips.length).toBe(0);
    expect(errandsPlan.tendrils.length).toBe(0);
    expect(errandsPlan.blooms.some((b) => b.pigmentId === 'nickel_azo_gold')).toBe(false);
    expect(errandsPlan.regions[0].pigmentId).not.toBe(griefPlan.regions[0].pigmentId);
    expect(errandsPlan.regions[0].pigmentId).not.toBe(pianoPlan.regions[0].pigmentId);
  });

  it('paints simultaneous joy & heartbreak as interpenetrating vibrant identities, not sequential passage', () => {
    const sisterPlan = directComposition(
      makeAnalysis({
        primary: 'excitement',
        primaryState: 'anticipation',
        relationship: 'coexisting-tension',
        suggestedComposition: 'passage',
        moments: [
          makeMoment({
            id: 'sis-joy',
            role: 'dominant',
            emotion: 'excitement',
            state: 'anticipation',
            position: 0.25,
            weight: 0.52,
            quote: 'I am thrilled my sister got the job abroad.',
          }),
          makeMoment({
            id: 'sis-grief',
            role: 'supporting',
            emotion: 'melancholy',
            state: 'grief',
            motif: 'family-warmth',
            position: 0.65,
            weight: 0.48,
            quote: 'I am heartbroken that she is leaving.',
          }),
        ],
        seed: 6010,
      })
    );

    // Never collapses coexisting-tension into left-to-right sequential passage
    expect(sisterPlan.compositionId).not.toBe('passage');
    const [rJoy, rGrief] = sisterPlan.regions;
    // Radiant gold + deep indigo held together (family-warmth NEVER overrides grief into Rose Madder or domestic hearth copy!)
    expect(['quinacridone_gold', 'nickel_azo_gold', 'yellow_ochre']).toContain(rJoy.pigmentId);
    expect(rGrief.pigmentId).toBe('natural_indigo');
    expect(rGrief.visualRationale.toLowerCase()).not.toContain('closeness of home and family');
    expect(rJoy.pigmentId).not.toBe(rGrief.pigmentId);
    // Both sweeping washes cross the center seam (0.5) from opposite corners to interpenetrate!
    const joyWash = sisterPlan.flatWashes.find((w) => w.regionId === rJoy.id);
    const griefWash = sisterPlan.flatWashes.find((w) => w.regionId === rGrief.id);
    expect(joyWash).toBeDefined();
    expect(griefWash).toBeDefined();
    expect(joyWash!.p0.x).toBeGreaterThan(0.9);
    expect(joyWash!.p2.x).toBeLessThan(0.45);
    expect(griefWash!.p0.x).toBeLessThan(0.1);
    expect(griefWash!.p2.x).toBeGreaterThan(0.55);
  });

  it('paints interrupted happiness as a broad warm wash cut abruptly by a sharp dark intrusion, and suppressed anger under a pale veil', () => {
    const interruptedPlan = directComposition(
      makeAnalysis({
        primary: 'joy',
        relationship: 'interrupted',
        suggestedComposition: 'collision',
        moments: [
          makeMoment({ id: 'warm', role: 'supporting', emotion: 'joy', state: 'contentment', position: 0.25, weight: 0.48 }),
          makeMoment({ id: 'shock', role: 'dominant', emotion: 'anxiety', state: 'overwhelm', position: 0.85, weight: 0.52 }),
        ],
        seed: 6020,
      })
    );

    const warmWash = interruptedPlan.flatWashes.find((w) => w.regionId === 'region-1');
    const darkIntrusion = interruptedPlan.flatWashes.find((w) => w.regionId === 'region-2');
    expect(warmWash).toBeDefined();
    expect(darkIntrusion).toBeDefined();
    expect(warmWash!.wetness).toBeGreaterThan(0.8);
    expect(darkIntrusion!.capillary).toBeGreaterThan(0.85);
    expect(darkIntrusion!.wetness).toBeLessThan(0.55);
    expect(interruptedPlan.dryBrushes.length).toBeGreaterThanOrEqual(1);
    expect(interruptedPlan.splatters.length).toBeGreaterThan(30);

    const suppressedAnger = directComposition(
      makeAnalysis({
        primary: 'frustration',
        primaryState: 'anger',
        dimensions: makeDimensions({ energy: 0.32, control: 0.78, pace: 0.34, intensity: 0.62 }),
        suggestedComposition: 'collision',
        moments: [makeMoment({ id: 'sup', emotion: 'frustration', state: 'anger', weight: 1 })],
        seed: 6021,
      })
    );
    expect(suppressedAnger.blooms.some((b) => b.pigmentId === 'oxblood_crimson')).toBe(true);
    expect(suppressedAnger.flatWashes.some((w) => w.pigmentId === 'warm_sand_sienna')).toBe(true);
    expect(suppressedAnger.splatters.length).toBe(0);
  });

  it('evolves an existing painting with an added isReflectionLayer glaze without reshuffling earlier regions', () => {
    const baseAnalysis = makeAnalysis({
      primary: 'calm',
      relationship: 'chronological-shift',
      suggestedComposition: 'passage',
      moments: [
        makeMoment({ id: 'm1', role: 'supporting', emotion: 'anxiety', state: 'overwhelm', position: 0.15, weight: 0.34 }),
        makeMoment({ id: 'm2', role: 'dominant', emotion: 'calm', state: 'relief', position: 0.55, weight: 0.38 }),
        makeMoment({ id: 'm3', role: 'accent', emotion: 'gratitude', state: 'tenderness', position: 0.88, weight: 0.28 }),
      ],
      seed: 6030,
    });

    const evolvedAnalysis: EmotionAnalysis = {
      ...baseAnalysis,
      moments: [
        ...baseAnalysis.moments,
        makeMoment({
          id: 'moment-reflection',
          role: 'accent',
          emotion: 'hope',
          state: 'pride',
          position: 1,
          weight: 0.22,
          headline: 'Quiet steadiness looking back',
          explanation: 'Stepping back showed how much steadier you stayed than you realized.',
          quote: 'I handled the afternoon better than I gave myself credit for.',
          isReflectionLayer: true,
        }),
      ],
    };

    const basePlan = directComposition(baseAnalysis);
    const evolvedPlan = directComposition(evolvedAnalysis);

    expect(basePlan.regions).toHaveLength(3);
    expect(evolvedPlan.regions).toHaveLength(4);

    // Every original region's spatial anchor, pigment, and timing stay intact (zero reshuffling!)
    for (let i = 0; i < 3; i++) {
      expect(evolvedPlan.regions[i].bounds).toEqual(basePlan.regions[i].bounds);
      expect(evolvedPlan.regions[i].pigmentId).toBe(basePlan.regions[i].pigmentId);
      expect(evolvedPlan.regions[i].startT).toBe(basePlan.regions[i].startT);
    }

    // The 4th region is the luminous over-glaze with a unique deduplicated pigment & late reveal
    const reflRegion = evolvedPlan.regions[3];
    expect(reflRegion.isReflectionLayer).toBe(true);
    expect(reflRegion.startT).toBeGreaterThanOrEqual(0.65);
    expect(new Set(evolvedPlan.regions.map((r) => r.pigmentId)).size).toBe(4);
    expect(reflRegion.visualRationale.toLowerCase()).toContain('reflection');
    expect(reflRegion.visualRationale).not.toContain('—');
    expect(reflRegion.visualRationale).not.toContain(' – ');
    expect(evolvedPlan.flatWashes.some((w) => w.regionId === reflRegion.id)).toBe(true);
    expect(hitTestPaintedRegion(evolvedPlan.regions, reflRegion.bounds.cx, reflRegion.bounds.cy)).not.toBeNull();
  });
});

describe('Dated postcard print-grade export & <5 MB adaptive JPEG size budget', () => {
  it('exports 2400x3000 JPEG by default, steps down quality if oversized, and respects explicit png option', () => {
    const createdCanvases: Array<{
      width: number;
      height: number;
      toDataURL: ReturnType<typeof vi.fn>;
      fillTextCalls: Array<{ text: string; font: string; fillStyle: string }>;
    }> = [];
    const origDocument = globalThis.document;

    try {
      (globalThis as unknown as { document: { createElement: (tag: string) => HTMLCanvasElement } }).document = {
        createElement: (tag: string) => {
          expect(tag).toBe('canvas');
          const c = createMockCanvas(2400, 3000);
          const fillTextCalls: Array<{ text: string; font: string; fillStyle: string }> = [];
          const mockCtx = c.getContext('2d') as unknown as {
            fillText: ReturnType<typeof vi.fn>;
            font: string;
            fillStyle: string;
          };
          mockCtx.fillText.mockImplementation((text: string) => {
            fillTextCalls.push({ text, font: mockCtx.font, fillStyle: mockCtx.fillStyle });
          });
          const mockToDataUrl = vi.fn((mime?: string, quality?: number) => {
            if (mime === 'image/png') {
              return 'data:image/png;base64,AAAA';
            }
            // Simulate an oversized >4.5 MB payload at quality >= 0.90 to verify adaptive step-down!
            if (typeof quality === 'number' && quality >= 0.9) {
              return `data:image/jpeg;base64,${'A'.repeat(6_400_000)}`;
            }
            return `data:image/jpeg;base64,${'B'.repeat(1_800_000)}`;
          });
          (c as unknown as { toDataURL: typeof mockToDataUrl }).toDataURL = mockToDataUrl;
          createdCanvases.push({
            get width() {
              return c.width;
            },
            get height() {
              return c.height;
            },
            toDataURL: mockToDataUrl,
            fillTextCalls,
          });
          return c;
        },
      };

      const analysis = makeAnalysis({
        primary: 'frustration',
        primaryState: 'anger',
        suggestedComposition: 'collision',
        title: 'Crimson Heat Against Stone',
        seed: 7171,
      });

      const jpegUrl = exportPostcardDataUrl(analysis, { dateLabel: 'December 11, 2026' });
      expect(jpegUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
      const cardCanvas = createdCanvases[0];
      expect(cardCanvas.width).toBe(2400);
      expect(cardCanvas.height).toBe(3000);
      // Verify crisp 60px #3b332c date typography is preserved untouched
      const dateCall = cardCanvas.fillTextCalls.find((call) => call.text === 'December 11, 2026');
      expect(dateCall).toBeDefined();
      expect(dateCall!.font).toContain('60px');
      expect(dateCall!.fillStyle).toBe('#3b332c');
      // Verify adaptive step-down kicked in (0.93 -> 0.88) and stopped once strictly < 4.5 MB!
      expect(cardCanvas.toDataURL).toHaveBeenCalledTimes(2);
      expect(cardCanvas.toDataURL).toHaveBeenNthCalledWith(1, 'image/jpeg', 0.93);
      expect(cardCanvas.toDataURL).toHaveBeenNthCalledWith(2, 'image/jpeg', 0.88);
      const base64Body = jpegUrl.slice(jpegUrl.indexOf(',') + 1);
      const decodedBytes = Math.floor((base64Body.length * 3) / 4);
      expect(decodedBytes).toBeLessThan(5 * 1024 * 1024);

      const pngUrl = exportPostcardDataUrl(analysis, { format: 'png' });
      expect(pngUrl.startsWith('data:image/png;base64,')).toBe(true);
    } finally {
      (globalThis as unknown as { document: typeof origDocument }).document = origDocument;
    }
  });

  it('keeps quality at 0.93 when already under budget and steps down through the full ladder for strict maxBytes', () => {
    const origDocument = globalThis.document;
    const toDataUrlSpies: Array<ReturnType<typeof vi.fn>> = [];

    try {
      let mode: 'compact' | 'strict-ladder' = 'compact';
      (globalThis as unknown as { document: { createElement: (tag: string) => HTMLCanvasElement } }).document = {
        createElement: () => {
          const c = createMockCanvas(2400, 3000);
          const mockToDataUrl = vi.fn((_mime?: string, quality?: number) => {
            if (mode === 'compact') {
              return `data:image/jpeg;base64,${'C'.repeat(2_000_000)}`; // 1.5 MB binary
            }
            // Exact boundary at 0.93..0.78 (>= 1,200,000 bytes), strictly below only at 0.72
            const base64Len =
              typeof quality === 'number' && quality <= 0.72 ? 1_200_000 : 1_600_000;
            return `data:image/jpeg;base64,${'D'.repeat(base64Len)}`;
          });
          (c as unknown as { toDataURL: typeof mockToDataUrl }).toDataURL = mockToDataUrl;
          toDataUrlSpies.push(mockToDataUrl);
          return c;
        },
      };

      const analysis = makeAnalysis({ title: 'Evening After Effort', seed: 7272 });

      const compactUrl = exportPostcardDataUrl(analysis);
      expect(compactUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(toDataUrlSpies[0]).toHaveBeenCalledTimes(1);
      expect(toDataUrlSpies[0]).toHaveBeenCalledWith('image/jpeg', 0.93);

      mode = 'strict-ladder';
      toDataUrlSpies.length = 0;
      const budgetBytes = 1_200_000;
      const steppedUrl = exportPostcardDataUrl(analysis, { maxBytes: budgetBytes });
      expect(steppedUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(toDataUrlSpies[0].mock.calls).toEqual([
        ['image/jpeg', 0.93],
        ['image/jpeg', 0.88],
        ['image/jpeg', 0.84],
        ['image/jpeg', 0.78],
        ['image/jpeg', 0.72],
      ]);
      const base64 = steppedUrl.slice(steppedUrl.indexOf(',') + 1);
      expect(Math.floor((base64.length * 3) / 4)).toBeLessThan(budgetBytes);
    } finally {
      (globalThis as unknown as { document: typeof origDocument }).document = origDocument;
    }
  });
});
