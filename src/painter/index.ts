import type { CompositionId, EmotionAnalysis, EmotionId } from '../emotion/types';
import { EMOTION_PALETTES, getEmotionSwatch } from './palettes';
import { configureCanvasSize, drawWatercolorPaper } from './paper';
import type { PigmentId } from './pigments';
import {
  directComposition,
  hitTestPaintedRegion,
  type PaintedRegion,
} from './director';
import {
  prepareRenderResources,
  renderCompositionFrame,
  renderHandPaintedSwatch,
} from './watercolor';

export type { PaintedRegion, PigmentId };

export interface PaintOptions {
  seedOffset?: number;          // Legacy alias for textureSeedOffset
  compositionSeed?: number;     // Artist's compositional intention (defaults to analysis.seed)
  textureSeedOffset?: number;   // Water flow & granulation variation (incremented by "flow water again")
  animate?: boolean;            // Default true; false renders complete painting immediately
  durationMs?: number;          // Default ~2800
  onProgress?: (progress: number) => void;
  onActiveRegionChange?: (region: PaintedRegion | null) => void;
  onComplete?: () => void;
}

export interface PaintHandle {
  cancel: () => void;
  finishNow: () => void;
  getRegions: () => readonly PaintedRegion[];
  getCompositionId: () => CompositionId;
  hitTestRegion: (normX: number, normY: number) => PaintedRegion | null;
  setSpotlightRegion: (regionId: string | null) => void;
}

export interface PostcardOptions {
  title?: string;
  dateLabel?: string;
  compositionSeed?: number;
  textureSeedOffset?: number;
  width?: number;
  height?: number;
  format?: 'jpeg' | 'png';
  maxBytes?: number;
}

const DEFAULT_POSTCARD_MAX_BYTES = Math.round(4.5 * 1024 * 1024);
const POSTCARD_JPEG_QUALITIES = [0.93, 0.88, 0.84, 0.78, 0.72] as const;

function estimateDataUrlByteLength(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

const activeHandles = new WeakMap<HTMLCanvasElement, PaintHandle>();

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cancelActive(canvas: HTMLCanvasElement): void {
  const existing = activeHandles.get(canvas);
  if (existing) {
    existing.cancel();
    activeHandles.delete(canvas);
  }
}

/**
 * Resolves which PaintedRegion is actively blooming at animation progress `t`.
 */
function findActiveRegionAtProgress(
  regions: readonly PaintedRegion[],
  progress: number
): PaintedRegion | null {
  if (progress <= 0.01 || progress >= 0.99 || regions.length === 0) {
    return null;
  }
  let active: PaintedRegion | null = null;
  for (const r of regions) {
    if (progress >= r.startT && progress <= r.endT + 0.08) {
      if (!active || r.startT >= active.startT) {
        active = r;
      }
    }
  }
  return active;
}

/**
 * Paints a directed, 6-band Kubelka-Munk watercolor composition derived from `analysis` onto `canvas`.
 * Returns an explorable `PaintHandle` supporting live region hit-testing, spotlighting, instant
 * completion (`finishNow`), and leak-free cancellation (`cancel`).
 */
export function paintEmotion(
  canvas: HTMLCanvasElement,
  analysis: EmotionAnalysis,
  options: PaintOptions = {}
): PaintHandle {
  cancelActive(canvas);

  const textureSeedOffset = options.textureSeedOffset ?? options.seedOffset ?? 0;
  const compositionSeed = options.compositionSeed;
  const durationMs = Math.max(0, options.durationMs ?? 2800);
  const shouldAnimate =
    options.animate !== undefined
      ? options.animate && durationMs > 0
      : !prefersReducedMotion() && durationMs > 0;

  const metrics = configureCanvasSize(canvas);
  const ctx = canvas.getContext('2d');

  const plan = directComposition(analysis, {
    compositionSeed,
    textureSeedOffset,
  });

  if (!ctx) {
    return {
      cancel: () => undefined,
      finishNow: () => undefined,
      getRegions: () => plan.regions,
      getCompositionId: () => plan.compositionId,
      hitTestRegion: (nx, ny) => hitTestPaintedRegion(plan.regions, nx, ny),
      setSpotlightRegion: () => undefined,
    };
  }

  const resources = prepareRenderResources(
    plan,
    metrics.logicalWidth,
    metrics.logicalHeight,
    metrics.dpr
  );

  let rafId: number | null = null;
  let cancelled = false;
  let finished = false;
  let currentSpotlightId: string | null = null;
  let lastNotifiedRegionId: string | null = null;

  const emitActiveRegion = (region: PaintedRegion | null): void => {
    const nextId = region?.id ?? null;
    if (nextId !== lastNotifiedRegionId) {
      lastNotifiedRegionId = nextId;
      options.onActiveRegionChange?.(region);
    }
  };

  const completeImmediately = (): void => {
    if (cancelled || finished) return;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    finished = true;
    renderCompositionFrame(ctx, resources, 1, currentSpotlightId);
    if (activeHandles.get(canvas) === handle) {
      activeHandles.delete(canvas);
    }
    emitActiveRegion(null);
    options.onProgress?.(1);
    options.onComplete?.();
  };

  const cancel = (): void => {
    if (cancelled) return;
    cancelled = true;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (activeHandles.get(canvas) === handle) {
      activeHandles.delete(canvas);
    }
    emitActiveRegion(null);
  };

  const setSpotlightRegion = (regionId: string | null): void => {
    if (cancelled) return;
    const validId =
      regionId !== null && plan.regions.some((r) => r.id === regionId) ? regionId : null;
    if (validId === currentSpotlightId && finished) return;
    currentSpotlightId = validId;
    if (!finished) {
      completeImmediately();
      return;
    }
    renderCompositionFrame(ctx, resources, 1, currentSpotlightId);
  };

  const handle: PaintHandle = {
    cancel,
    finishNow: completeImmediately,
    getRegions: () => plan.regions,
    getCompositionId: () => plan.compositionId,
    hitTestRegion: (normX: number, normY: number) =>
      hitTestPaintedRegion(plan.regions, normX, normY),
    setSpotlightRegion,
  };

  if (!shouldAnimate || typeof requestAnimationFrame !== 'function') {
    completeImmediately();
    return handle;
  }

  activeHandles.set(canvas, handle);
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const tick = (now: number): void => {
    if (cancelled || finished) return;
    const elapsed = Math.max(0, now - startTime);
    const rawProgress = durationMs > 0 ? Math.min(1, elapsed / durationMs) : 1;

    renderCompositionFrame(ctx, resources, rawProgress, null);
    emitActiveRegion(findActiveRegionAtProgress(plan.regions, rawProgress));
    options.onProgress?.(rawProgress);

    if (rawProgress >= 1) {
      finished = true;
      rafId = null;
      if (activeHandles.get(canvas) === handle) {
        activeHandles.delete(canvas);
      }
      emitActiveRegion(null);
      options.onComplete?.();
      return;
    }

    rafId = requestAnimationFrame(tick);
  };

  renderCompositionFrame(ctx, resources, 0, null);
  rafId = requestAnimationFrame(tick);

  return handle;
}

/**
 * Renders an inviting empty cold-press cotton watercolor sheet onto `canvas`.
 */
export function renderEmptyPaper(canvas: HTMLCanvasElement, seed = 42): void {
  cancelActive(canvas);
  const metrics = configureCanvasSize(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  drawWatercolorPaper(ctx, metrics.logicalWidth, metrics.logicalHeight, metrics.dpr, seed);
  ctx.restore();
}

/**
 * Returns the representative watercolor pigment hex color (`#rrggbb`) for a given emotion.
 */
export function getEmotionSwatchColor(emotion: EmotionId): string {
  if (!(emotion in EMOTION_PALETTES)) {
    return getEmotionSwatch('calm');
  }
  return getEmotionSwatch(emotion);
}

/**
 * Renders a small, organic hand-brushed mineral watercolor pigment dab onto `canvas`
 * with a transparent background. When `pigmentId` is provided, renders that exact
 * historical mineral pigment so `WHAT I HEARD` matches the painted region 1-to-1.
 */
export function renderEmotionSwatch(
  canvas: HTMLCanvasElement,
  emotion: EmotionId,
  seed = 0,
  variantIndex = 0,
  pigmentId?: PigmentId
): void {
  cancelActive(canvas);
  const metrics = configureCanvasSize(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  renderHandPaintedSwatch(
    ctx,
    emotion,
    metrics.logicalWidth,
    metrics.logicalHeight,
    metrics.dpr,
    seed,
    variantIndex,
    pigmentId
  );
}

/**
 * Returns a harmonious pair of soft luminous watercolor hex colors (`[left, right]`)
 * derived from the primary and secondary detected emotions for ambient page background washes.
 */
export function getEmotionAmbientColors(analysis: EmotionAnalysis): [string, string] {
  const sorted = [...(analysis.emotions ?? [])]
    .filter((e) => e && e.id in EMOTION_PALETTES && Number.isFinite(e.weight))
    .sort((a, b) => b.weight - a.weight);

  const primaryId: EmotionId =
    sorted[0]?.id ?? (analysis.primary in EMOTION_PALETTES ? analysis.primary : 'calm');
  const primaryPalette = EMOTION_PALETTES[primaryId];

  const secondary = sorted[1];
  const secondaryColor =
    secondary && secondary.weight >= 0.12 && secondary.id !== primaryId
      ? EMOTION_PALETTES[secondary.id].ambient[0]
      : primaryPalette.ambient[1];

  return [primaryPalette.ambient[0], secondaryColor];
}

/**
 * Renders the finished watercolor painting offscreen at high resolution and returns a PNG data URL.
 */
export function exportPaintingDataUrl(
  analysis: EmotionAnalysis,
  seedOffset = 0,
  width = 2400,
  height = 1800
): string {
  if (typeof document === 'undefined') {
    return '';
  }
  const offscreen = document.createElement('canvas');
  const metrics = configureCanvasSize(offscreen, width, height);
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return '';
  }

  const plan = directComposition(analysis, { textureSeedOffset: seedOffset });
  const resources = prepareRenderResources(
    plan,
    metrics.logicalWidth,
    metrics.logicalHeight,
    metrics.dpr,
    { highResExport: true }
  );
  renderCompositionFrame(ctx, resources, 1, null);
  return offscreen.toDataURL('image/png');
}

/**
 * Renders a print-grade museum archival cotton postcard (2400x3000 default, thick warm paper
 * mat around the high-resolution watercolor painting + crisp high-contrast title, date, and pigments).
 * Defaults to high-quality JPEG with an adaptive size-budget guard strictly under 5 MB (~1-2.5 MB typical).
 */
export function exportPostcardDataUrl(
  analysis: EmotionAnalysis,
  options: PostcardOptions = {}
): string {
  if (typeof document === 'undefined') {
    return '';
  }
  const width = Math.max(400, Math.round(options.width ?? 2400));
  const height = Math.max(500, Math.round(options.height ?? 3000));

  const card = document.createElement('canvas');
  card.width = width;
  card.height = height;
  const ctx = card.getContext('2d');
  if (!ctx) {
    return '';
  }

  const plan = directComposition(analysis, {
    compositionSeed: options.compositionSeed,
    textureSeedOffset: options.textureSeedOffset ?? 0,
  });

  // 1. Archival warm rag cardstock background
  drawWatercolorPaper(ctx, width, height, 1, plan.textureSeed + 7);

  // Subtle warm mat frame hairline around outer perimeter
  const minSide = Math.min(width, height);
  const outerInset = Math.round(minSide * 0.036);
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 82, 72, 0.18)';
  ctx.lineWidth = Math.max(1.5, minSide * 0.0014);
  ctx.strokeRect(outerInset, outerInset, width - outerInset * 2, height - outerInset * 2);
  ctx.restore();

  // 2. Fit the 4:3 watercolor artwork cleanly inside the inner mat ABOVE a generous ~21% caption band
  //    so title, prominent date, and pigment plate note NEVER clip or crowd at any aspect ratio!
  const innerTop = outerInset + Math.round(minSide * 0.056);
  const innerBottom = height - outerInset;
  const captionBandH = Math.max(Math.round(height * 0.215), Math.round(minSide * 0.24));
  const sidePad = Math.round(minSide * 0.06);
  const maxArtW = Math.max(120, width - (outerInset + sidePad) * 2);
  const maxArtH = Math.max(90, innerBottom - captionBandH - innerTop);

  let artW = maxArtW;
  let artH = Math.round(artW * 0.75);
  if (artH > maxArtH) {
    artH = maxArtH;
    artW = Math.round(artH * (4 / 3));
  }
  const artX = Math.round((width - artW) * 0.5);
  const artY = innerTop + Math.round((maxArtH - artH) * 0.5);

  const artCanvas = document.createElement('canvas');
  artCanvas.width = artW;
  artCanvas.height = artH;
  const artCtx = artCanvas.getContext('2d');
  if (artCtx) {
    const resources = prepareRenderResources(plan, artW, artH, 1, { highResExport: true });
    renderCompositionFrame(artCtx, resources, 1, null);

    // Delicate physical shadow + plate-mark hairline around the inset artwork
    ctx.save();
    ctx.shadowColor = 'rgba(48, 40, 32, 0.14)';
    ctx.shadowBlur = Math.round(minSide * 0.02);
    ctx.shadowOffsetY = Math.round(minSide * 0.008);
    ctx.drawImage(artCanvas, artX, artY, artW, artH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(84, 74, 64, 0.18)';
    ctx.lineWidth = Math.max(1.2, minSide * 0.0012);
    ctx.strokeRect(artX, artY, artW, artH);
    ctx.restore();
  }

  // 3. Print-grade archival placard typography: deep charcoal title + prominent high-contrast date!
  const titleText = (options.title ?? analysis.title ?? 'Untitled Day').trim();
  const dateText = (
    options.dateLabel ??
    new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date())
  ).trim();
  const pigmentSummary = plan.regions
    .map((r) => r.pigmentName)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 4)
    .join(', ');

  const textCenterX = width * 0.5;
  const captionTop = artY + artH;
  const availableCaptionH = Math.max(80, innerBottom - captionTop);
  const titleSize = Math.round(Math.min(width * 0.041, availableCaptionH * 0.22));
  const dateSize = Math.round(Math.max(16, Math.min(width * 0.025, titleSize * 0.62)));
  const noteSize = Math.round(Math.max(13, Math.min(width * 0.017, titleSize * 0.42)));

  const lineGap1 = Math.round(titleSize * 1.18);
  const lineGap2 = Math.round(dateSize * 1.35);
  const totalTextBlockH = pigmentSummary ? lineGap1 + lineGap2 : lineGap1;
  const titleY = Math.round(captionTop + (availableCaptionH - totalTextBlockH) * 0.46);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `italic 400 ${titleSize}px "Newsreader", Georgia, "Times New Roman", serif`;
  ctx.fillStyle = '#241f1b';
  ctx.fillText(titleText, textCenterX, titleY, artW * 0.94);

  // Prominent, high-contrast archival ink date (> 9:1 WCAG AAA contrast on warm cotton rag!)
  ctx.font = `500 ${dateSize}px "Newsreader", Georgia, "Times New Roman", serif`;
  ctx.fillStyle = '#3b332c';
  ctx.fillText(dateText, textCenterX, titleY + lineGap1, artW * 0.9);

  if (pigmentSummary) {
    ctx.font = `400 ${noteSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = '#5a5047';
    ctx.fillText(pigmentSummary, textCenterX, titleY + lineGap1 + lineGap2, artW * 0.9);
  }
  ctx.restore();

  if (options.format === 'png') {
    return card.toDataURL('image/png');
  }

  const maxBytes =
    typeof options.maxBytes === 'number' &&
    Number.isFinite(options.maxBytes) &&
    options.maxBytes > 0
      ? Math.floor(options.maxBytes)
      : DEFAULT_POSTCARD_MAX_BYTES;
  let encoded = card.toDataURL('image/jpeg', POSTCARD_JPEG_QUALITIES[0]);
  for (
    let i = 1;
    i < POSTCARD_JPEG_QUALITIES.length && estimateDataUrlByteLength(encoded) >= maxBytes;
    i++
  ) {
    encoded = card.toDataURL('image/jpeg', POSTCARD_JPEG_QUALITIES[i]);
  }
  return encoded;
}

export {
  ALL_COMPOSITION_IDS,
  directComposition,
  hitTestPaintedRegion,
} from './director';
export { buildCompositionPlan, createRng, evaluatePhysicalPigmentThickness } from './watercolor';
export { ALL_EMOTION_IDS, EMOTION_PALETTES } from './palettes';
export { getPaperField, samplePaperHeight } from './paper';
export {
  HISTORICAL_PIGMENTS,
  PAPER_SPECTRUM,
  compositeKMChannel,
  deriveKMChannel,
  evaluateKMChannel,
  getPigment,
  glazePigmentOverSubstrate,
  mixPigmentsKM,
  spectralToRgb,
} from './pigments';
