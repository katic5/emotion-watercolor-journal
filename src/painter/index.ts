import type { EmotionAnalysis, EmotionId } from '../emotion/types';
import { EMOTION_PALETTES, getEmotionSwatch } from './palettes';
import { configureCanvasSize, drawWatercolorPaper } from './paper';
import {
  buildCompositionPlan,
  prepareRenderResources,
  renderCompositionFrame,
  renderHandPaintedSwatch,
} from './watercolor';

export interface PaintOptions {
  seedOffset?: number;       // Default 0; incremented on "Repaint"
  animate?: boolean;         // Default true; false renders complete painting immediately
  durationMs?: number;       // Default ~2800
  onProgress?: (progress: number) => void;
  onComplete?: () => void;
}

export interface PaintHandle {
  cancel: () => void;
  finishNow: () => void;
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
 * Paints a wet-on-wet watercolor composition derived from an EmotionAnalysis onto `canvas`.
 * Supports smooth progressive animation via requestAnimationFrame, instant completion (`finishNow`),
 * and leak-free cancellation (`cancel`).
 */
export function paintEmotion(
  canvas: HTMLCanvasElement,
  analysis: EmotionAnalysis,
  options: PaintOptions = {}
): PaintHandle {
  cancelActive(canvas);

  const seedOffset = options.seedOffset ?? 0;
  const durationMs = Math.max(0, options.durationMs ?? 2800);
  const shouldAnimate =
    options.animate !== undefined
      ? options.animate && durationMs > 0
      : !prefersReducedMotion() && durationMs > 0;

  const metrics = configureCanvasSize(canvas);
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    const noop: PaintHandle = {
      cancel: () => undefined,
      finishNow: () => undefined,
    };
    return noop;
  }

  const plan = buildCompositionPlan(analysis, seedOffset);
  const resources = prepareRenderResources(
    plan,
    metrics.logicalWidth,
    metrics.logicalHeight,
    metrics.dpr
  );

  let rafId: number | null = null;
  let cancelled = false;
  let finished = false;

  const completeImmediately = (): void => {
    if (cancelled || finished) return;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    finished = true;
    renderCompositionFrame(ctx, resources, 1);
    if (activeHandles.get(canvas) === handle) {
      activeHandles.delete(canvas);
    }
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
  };

  const handle: PaintHandle = {
    cancel,
    finishNow: completeImmediately,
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

    renderCompositionFrame(ctx, resources, rawProgress);
    options.onProgress?.(rawProgress);

    if (rawProgress >= 1) {
      finished = true;
      rafId = null;
      if (activeHandles.get(canvas) === handle) {
        activeHandles.delete(canvas);
      }
      options.onComplete?.();
      return;
    }

    rafId = requestAnimationFrame(tick);
  };

  // Paint initial clean cold-press sheet immediately so the canvas is never blank for a frame
  renderCompositionFrame(ctx, resources, 0);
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
 * Renders a small, organic hand-brushed watercolor pigment dab onto `canvas` with a transparent background.
 */
export function renderEmotionSwatch(
  canvas: HTMLCanvasElement,
  emotion: EmotionId,
  seed = 0,
  variantIndex = 0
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
    variantIndex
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
  width = 1600,
  height = 1200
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

  const plan = buildCompositionPlan(analysis, seedOffset);
  const resources = prepareRenderResources(
    plan,
    metrics.logicalWidth,
    metrics.logicalHeight,
    metrics.dpr
  );
  renderCompositionFrame(ctx, resources, 1);
  return offscreen.toDataURL('image/png');
}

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
