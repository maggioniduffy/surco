/**
 * Grain field renderer. Static: no animation, no pointer interaction.
 * Draws one square per 10 m pixel, coloured by NDVI, plus context pixels and a ring.
 * Framework-agnostic. See grain-field.md for the data contract and MapLibre wiring.
 */

export interface NdviGrid {
  width: number;
  height: number;
  ndvi: Float32Array; // row-major, NaN = masked
  inside: Uint8Array; // 1 = pixel centre inside the field polygon
}

export interface GrainOptions {
  cell?: number; // px per data pixel on the canvas (before DPR)
  dpr?: number;
}

function rampStops(theme: CSSStyleDeclaration) {
  return Array.from({ length: 5 }, (_, i) => {
    const hex = theme.getPropertyValue(`--color-ndvi-${i}`).trim();
    return [1, 3, 5].map((start) =>
      Number.parseInt(hex.slice(start, start + 2), 16),
    );
  });
}
const BUCKETS = 12;

const CONTEXT_KEEP = 0.42;

/** 12 field colours, then 12 desaturated context colours at 50% alpha. */
export function makePalette(theme: CSSStyleDeclaration): string[] {
  const stops = rampStops(theme);
  const field: string[] = [];
  const context: string[] = [];
  for (let i = 0; i < BUCKETS; i++) {
    const t = (i / (BUCKETS - 1)) * (stops.length - 1);
    const a = Math.min(stops.length - 2, Math.floor(t));
    const f = t - a;
    const low = stops[a],
      high = stops[a + 1];
    if (!low || !high) continue;
    const [r = 0, g = 0, b = 0] = low.map(
      (s, k) => s + ((high[k] ?? s) - s) * f,
    );
    field.push(`rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`);
    // desaturate 60% toward luminance grey
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const d = (c: number) => Math.round(c + (l - c) * 0.6);
    context.push(`rgba(${d(r)},${d(g)},${d(b)},.5)`);
  }
  return [...field, ...context];
}

export function ndviBucket(ndvi: number): number {
  return Math.max(
    0,
    Math.min(BUCKETS - 1, Math.round(((ndvi - 0.12) / 0.74) * (BUCKETS - 1))),
  );
}

/** Deterministic hash in [0, 1) so jitter and sparsity are identical across dates. */
function hash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Draws the grain into `canvas`. Call again when the date (grid) changes.
 * Sizes the canvas to grid.width × cell by grid.height × cell (times DPR).
 */
export function drawGrain(
  canvas: HTMLCanvasElement,
  grid: NdviGrid,
  opts: GrainOptions = {},
): void {
  const cell = opts.cell ?? 6;
  const dpr = Math.min(
    2,
    opts.dpr ??
      (typeof window !== "undefined" ? window.devicePixelRatio : 1) ??
      1,
  );
  const { width: W, height: H, ndvi, inside } = grid;
  canvas.width = Math.round(W * cell * dpr);
  canvas.height = Math.round(H * cell * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W * cell, H * cell);

  const theme = getComputedStyle(canvas);
  const palette = makePalette(theme);
  // groups[0..11] field, [12..23] context, [24] ring. Each stores x,y,size triplets.
  const groups: number[][] = Array.from({ length: BUCKETS * 2 + 1 }, () => []);
  const push = (g: number, x: number, y: number, s: number) =>
    groups[g]?.push(x, y, s);
  const sField = cell * 0.48;
  const sContext = cell * 0.32;
  const sRing = cell * 0.28;

  // Centroid of the field, used to push ring grain outward.
  let cx = 0,
    cy = 0,
    n = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (inside[y * W + x]) {
        cx += x;
        cy += y;
        n++;
      }
  if (n) {
    cx /= n;
    cy /= n;
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const jx = (hash(x, y, 1) - 0.5) * 0.24 * cell;
      const jy = (hash(x, y, 2) - 0.5) * 0.24 * cell;
      const px = x * cell + (cell - sField) / 2 + jx;
      const py = y * cell + (cell - sField) / 2 + jy;
      const v = ndvi[i] ?? Number.NaN;
      const isIn = inside[i] === 1;

      if (isIn) {
        if (!Number.isNaN(v)) push(ndviBucket(v), px, py, sField);
        // Edge pixel: an inside pixel with an outside 4-neighbour gets ring grain.
        const edge =
          (x > 0 && !inside[i - 1]) ||
          (x < W - 1 && !inside[i + 1]) ||
          (y > 0 && !inside[i - W]) ||
          (y < H - 1 && !inside[i + W]);
        if (edge) {
          let dx = x - cx,
            dy = y - cy;
          const len = Math.hypot(dx, dy) || 1;
          dx /= len;
          dy /= len;
          for (let k = 0; k < 3; k++) {
            const dist = (1 + hash(x, y, 10 + k) * 2) * cell; // 1–3 cells out
            const tang = (hash(x, y, 20 + k) - 0.5) * cell;
            push(
              BUCKETS * 2,
              x * cell + cell / 2 + dx * dist - dy * tang,
              y * cell + cell / 2 + dy * dist + dx * tang,
              sRing,
            );
          }
        }
      } else if (!Number.isNaN(v) && hash(x, y, 3) < CONTEXT_KEEP) {
        push(BUCKETS + ndviBucket(v), px, py, sContext);
      }
    }
  }

  for (let g = 0; g < groups.length; g++) {
    const L = groups[g];
    if (!L?.length) continue;
    ctx.fillStyle = palette[g] ?? theme.color;
    for (let k = 0; k < L.length; k += 3)
      ctx.fillRect(L[k] ?? 0, L[k + 1] ?? 0, L[k + 2] ?? 0, L[k + 2] ?? 0);
  }
}

/** Decodes the API's base64 arrays. */
export function decodeGrid(json: {
  width: number;
  height: number;
  ndvi: string;
  inside: string;
}): NdviGrid {
  const bytes = (b64: string) =>
    Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const nd = bytes(json.ndvi);
  return {
    width: json.width,
    height: json.height,
    ndvi: new Float32Array(nd.buffer, nd.byteOffset, nd.byteLength / 4),
    inside: bytes(json.inside),
  };
}
