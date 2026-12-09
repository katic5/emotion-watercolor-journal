export const PAPER_BASE_HEX = '#f4f0e8';

export interface CanvasMetrics {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly dpr: number;
}

/**
 * Continuous physical cold-press cotton paper heightfield (Curtis et al., SIGGRAPH 1997).
 * - heights: H(x, y) in [0, 1] where 0 = deep cotton valley, 1 = raised cold-press peak.
 * - fluidCap: c(x, y) local paper absorption capacity (higher in valleys).
 * - grainGradX / grainGradY: surface slope for studio raking-light paper shading.
 */
export interface PaperField {
  readonly size: number;
  readonly seed: number;
  readonly heights: Float32Array;
  readonly fluidCap: Float32Array;
  readonly grainGradX: Float32Array;
  readonly grainGradY: Float32Array;
}

const TILE_SIZE = 256;
const MAX_FIELD_CACHE = 8;
const MAX_PAPER_CACHE = 6;
const MAX_TILE_CACHE = 8;

const fieldCache = new Map<number, PaperField>();
const tileCache = new Map<number, HTMLCanvasElement>();
const paperCache = new Map<string, HTMLCanvasElement>();

function hash2D(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicSmoothNoise(x: number, y: number, period: number, seed: number): number {
  const gx = (x / TILE_SIZE) * period;
  const gy = (y / TILE_SIZE) * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

/**
 * Generates (and caches) a seamless 256x256 physical cold-press cotton paper heightfield.
 * Combines coarse rag undulation, Arches-style cold-press dimples, fine tooth, and interwoven fibers.
 */
export function getPaperField(seed = 42): PaperField {
  const bucket = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 42)) % 17;
  const cached = fieldCache.get(bucket);
  if (cached) {
    return cached;
  }

  const count = TILE_SIZE * TILE_SIZE;
  const raw = new Float32Array(count);
  const s1 = bucket * 131 + 17;
  const s2 = bucket * 257 + 53;
  const s3 = bucket * 509 + 97;
  const s4 = bucket * 769 + 149;

  // 1. Multi-octave isotropic cold-press cotton dimples + fine tooth
  let minVal = Number.POSITIVE_INFINITY;
  let maxVal = Number.NEGATIVE_INFINITY;

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const undulation = periodicSmoothNoise(x, y, 8, s1);
      const dimples = periodicSmoothNoise(x, y, 24, s2);
      const tooth = periodicSmoothNoise(x, y, 56, s3);
      const micro = periodicSmoothNoise(x, y, 112, s4);
      const grit = hash2D(x, y, s4 + 19);

      // Subtle ridge-shaped dimple accent (characteristic cold-press felt press marks)
      const pressDimple = 1 - Math.abs(dimples * 2 - 1);
      const h =
        undulation * 0.16 +
        dimples * 0.28 +
        pressDimple * 0.16 +
        tooth * 0.24 +
        micro * 0.11 +
        grit * 0.05;

      const idx = y * TILE_SIZE + x;
      raw[idx] = h;
      if (h < minVal) minVal = h;
      if (h > maxVal) maxVal = h;
    }
  }

  // Normalize base relief smoothly into [0.06, 0.94]
  const invSpan = maxVal > minVal ? 1 / (maxVal - minVal) : 1;
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    heights[i] = 0.06 + (raw[i] - minVal) * invSpan * 0.88;
  }

  // 2. Embed subtle interwoven cotton rag fiber ridges directly into the heightfield
  const fiberCount = 64;
  for (let f = 0; f < fiberCount; f++) {
    const fx = hash2D(f, 1, s1 + 7) * TILE_SIZE;
    const fy = hash2D(f, 2, s1 + 7) * TILE_SIZE;
    const angle = hash2D(f, 3, s2 + 11) * Math.PI * 2;
    const len = 8 + hash2D(f, 4, s2 + 11) * 18;
    const raised = hash2D(f, 5, s3 + 13) > 0.35 ? 0.09 : -0.07;
    const steps = Math.ceil(len);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const curve = (hash2D(f, 6, s4) - 0.5) * 0.18;

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const envelope = Math.sin(u * Math.PI);
      const bend = Math.sin(u * Math.PI) * curve * len;
      const px = Math.round(fx + dx * s - dy * bend);
      const py = Math.round(fy + dy * s + dx * bend);
      const wx = ((px % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const wy = ((py % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const idx = wy * TILE_SIZE + wx;
      heights[idx] = Math.max(0, Math.min(1, heights[idx] + raised * envelope));
    }
  }

  // 3. Derive fluid capacity c(x,y) and directional surface gradients (for raking-light paper shading)
  const fluidCap = new Float32Array(count);
  const grainGradX = new Float32Array(count);
  const grainGradY = new Float32Array(count);

  for (let y = 0; y < TILE_SIZE; y++) {
    const ym = (y - 1 + TILE_SIZE) % TILE_SIZE;
    const yp = (y + 1) % TILE_SIZE;
    for (let x = 0; x < TILE_SIZE; x++) {
      const xm = (x - 1 + TILE_SIZE) % TILE_SIZE;
      const xp = (x + 1) % TILE_SIZE;
      const idx = y * TILE_SIZE + x;
      const h = heights[idx];
      // Curtis et al. (1997): deep valleys hold more water/pigment than peaks
      fluidCap[idx] = 0.28 + (1 - h) * 0.72;
      grainGradX[idx] = (heights[y * TILE_SIZE + xp] - heights[y * TILE_SIZE + xm]) * 0.5;
      grainGradY[idx] = (heights[yp * TILE_SIZE + x] - heights[ym * TILE_SIZE + x]) * 0.5;
    }
  }

  const field: PaperField = {
    size: TILE_SIZE,
    seed: bucket,
    heights,
    fluidCap,
    grainGradX,
    grainGradY,
  };

  if (fieldCache.size >= MAX_FIELD_CACHE) {
    const firstKey = fieldCache.keys().next().value;
    if (firstKey !== undefined) {
      fieldCache.delete(firstKey);
    }
  }
  fieldCache.set(bucket, field);
  return field;
}

/**
 * Samples the continuous cold-press paper height H(x, y) in [0, 1] at tile coordinates (tx, ty)
 * using bilinear interpolation for smooth organic granulation at any resolution.
 */
export function samplePaperHeight(field: PaperField, tx: number, ty: number): number {
  const n = field.size;
  const x0 = ((Math.floor(tx) % n) + n) % n;
  const y0 = ((Math.floor(ty) % n) + n) % n;
  const x1 = (x0 + 1) % n;
  const y1 = (y0 + 1) % n;
  const fx = tx - Math.floor(tx);
  const fy = ty - Math.floor(ty);

  const h = field.heights;
  const h00 = h[y0 * n + x0];
  const h10 = h[y0 * n + x1];
  const h01 = h[y1 * n + x0];
  const h11 = h[y1 * n + x1];

  const hx0 = h00 + (h10 - h00) * fx;
  const hx1 = h01 + (h11 - h01) * fx;
  return hx0 + (hx1 - hx0) * fy;
}

/**
 * Renders the seamless 256x256 cold-press cotton tooth tile from PaperField using
 * directional northwest studio raking light + subtle cotton valley occlusion.
 */
function getColdPressToothTile(seed: number): HTMLCanvasElement | null {
  const bucket = Math.abs(Math.floor(seed)) % 17;
  const existing = tileCache.get(bucket);
  if (existing) {
    return existing;
  }

  const tile = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
  if (!tile) {
    return null;
  }
  const ctx = tile.getContext('2d');
  if (!ctx) {
    return null;
  }

  const field = getPaperField(bucket);
  const img = ctx.createImageData(TILE_SIZE, TILE_SIZE);
  const data = img.data;

  for (let i = 0; i < TILE_SIZE * TILE_SIZE; i++) {
    const h = field.heights[i];
    const gx = field.grainGradX[i];
    const gy = field.grainGradY[i];

    // Gentle northwest studio raking light across cold-press dimples + soft valley ambient shadow
    const raking = (-gx * 0.72 - gy * 0.69) * 34;
    const valleyAO = (h - 0.5) * 14;
    const delta = raking + valleyAO;

    const r = Math.max(220, Math.min(255, Math.round(248 + delta * 0.92)));
    const g = Math.max(216, Math.min(255, Math.round(245 + delta * 0.96)));
    const b = Math.max(208, Math.min(255, Math.round(239 + delta * 1.04)));

    const idx = i * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);

  if (tileCache.size >= MAX_TILE_CACHE) {
    const firstKey = tileCache.keys().next().value;
    if (firstKey !== undefined) {
      tileCache.delete(firstKey);
    }
  }
  tileCache.set(bucket, tile);
  return tile;
}

/**
 * Returns a cached offscreen canvas containing warm archival 300gsm cold-press cotton rag paper.
 */
export function getPaperCanvas(width: number, height: number, seed = 42): HTMLCanvasElement | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const bucket = Math.abs(Math.floor(seed)) % 17;
  const key = `${w}x${h}:${bucket}`;

  const cached = paperCache.get(key);
  if (cached) {
    return cached;
  }

  const canvas = createOffscreenCanvas(w, h);
  if (!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  // 1. Warm archival rag cotton paper base gradient (luminous gallery off-white)
  const baseGrad = ctx.createLinearGradient(0, 0, w * 0.9, h);
  baseGrad.addColorStop(0, '#f5f2eb');
  baseGrad.addColorStop(0.52, '#f3efe8');
  baseGrad.addColorStop(1, '#efebe3');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Cold-press cotton tooth texture driven directly by PaperField
  const tile = getColdPressToothTile(bucket);
  if (tile) {
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.56;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // 3. Whisper-soft studio-lit paper luminosity
  const cx = w * (0.48 + (hash2D(1, 2, bucket) - 0.5) * 0.06);
  const cy = h * (0.46 + (hash2D(3, 4, bucket) - 0.5) * 0.06);
  const maxR = Math.hypot(w, h) * 0.68;
  const vignette = ctx.createRadialGradient(cx, cy, maxR * 0.25, cx, cy, maxR);
  vignette.addColorStop(0, 'rgba(255, 254, 251, 0.2)');
  vignette.addColorStop(0.75, 'rgba(243, 239, 231, 0.0)');
  vignette.addColorStop(1, 'rgba(206, 196, 182, 0.06)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // 4. Subtle non-repeating warm rag sheet tonal clouds
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const px = hash2D(i, 11, bucket + 3) * w;
    const py = hash2D(i, 12, bucket + 3) * h;
    const pr = Math.min(w, h) * (0.35 + hash2D(i, 13, bucket + 3) * 0.35);
    const cloud = ctx.createRadialGradient(px, py, 0, px, py, pr);
    const warm = i % 2 === 0;
    cloud.addColorStop(0, warm ? 'rgba(224, 213, 195, 0.06)' : 'rgba(255, 252, 247, 0.07)');
    cloud.addColorStop(1, 'rgba(243, 239, 231, 0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  if (paperCache.size >= MAX_PAPER_CACHE) {
    const firstKey = paperCache.keys().next().value;
    if (firstKey !== undefined) {
      paperCache.delete(firstKey);
    }
  }
  paperCache.set(key, canvas);
  return canvas;
}

/**
 * Draws the cold-press cotton watercolor paper onto the destination context (in logical coordinates).
 */
export function drawWatercolorPaper(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  dpr: number,
  seed = 42
): void {
  const pw = Math.max(1, Math.round(logicalWidth * dpr));
  const ph = Math.max(1, Math.round(logicalHeight * dpr));
  const paper = getPaperCanvas(pw, ph, seed);
  if (paper) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(paper, 0, 0, logicalWidth, logicalHeight);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = PAPER_BASE_HEX;
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);
    ctx.restore();
  }
}

/**
 * Composites subtle cold-press paper tooth relief over painted washes.
 */
export function applyPaperToothOverlay(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  seed = 42,
  strength = 0.2
): void {
  const tile = getColdPressToothTile(seed);
  if (!tile) {
    return;
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) {
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = Math.max(0, Math.min(0.42, strength));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);
  ctx.restore();
}

/**
 * Configures a canvas backing buffer cleanly for crisp DPI-aware rendering
 * while gracefully supporting offscreen/export canvases without layout size.
 */
export function configureCanvasSize(
  canvas: HTMLCanvasElement,
  explicitWidth?: number,
  explicitHeight?: number
): CanvasMetrics {
  const rawDpr =
    typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number'
      ? window.devicePixelRatio
      : 1;
  const dpr = explicitWidth && explicitHeight ? 1 : Math.min(2, Math.max(1, rawDpr));

  const cssW =
    explicitWidth ??
    (canvas.clientWidth > 0 ? canvas.clientWidth : canvas.width > 0 ? canvas.width : 800);
  const cssH =
    explicitHeight ??
    (canvas.clientHeight > 0 ? canvas.clientHeight : canvas.height > 0 ? canvas.height : 600);

  const logicalWidth = Math.max(1, Math.round(cssW));
  const logicalHeight = Math.max(1, Math.round(cssH));
  const pixelWidth = Math.max(1, Math.round(logicalWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(logicalHeight * dpr));

  if (canvas.width !== pixelWidth) {
    canvas.width = pixelWidth;
  }
  if (canvas.height !== pixelHeight) {
    canvas.height = pixelHeight;
  }

  return {
    logicalWidth,
    logicalHeight,
    pixelWidth,
    pixelHeight,
    dpr,
  };
}
