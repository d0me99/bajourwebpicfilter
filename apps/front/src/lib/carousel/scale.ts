// The raster follows the shot size. A close-up stays readable with a coarse screen; in a wide
// shot the things that matter are small, and a coarse screen swallows them. The measure needs no
// AI: the share of fine edges in the picture, scaled down to a fixed width (SCALE_WIDTH).
// Calibrated on bajour.ch photos: portraits on a calm ground 0.10–0.18, medium shots 0.25–0.35,
// streets, crowds and shelves 0.38–0.72.

/** Width the picture is scaled to before measuring, so the measure does not depend on its size. */
export const SCALE_WIDTH = 192

/** Luminance (0 … 1) of RGBA pixels. */
export function luminance(rgba: Uint8ClampedArray | number[], w: number, h: number): Float32Array {
  const L = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++)
    L[i] =
      (0.2126 * (rgba[i * 4] ?? 0) + 0.7152 * (rgba[i * 4 + 1] ?? 0) + 0.0722 * (rgba[i * 4 + 2] ?? 0)) / 255
  return L
}

/** Share of pixels on an edge: luminance changes by more than `t` across a pixel. */
export function edgeDensity(L: Float32Array, w: number, h: number, t = 0.12): number {
  if (w < 3 || h < 3) return 0
  let n = 0
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const g = Math.abs((L[i + 1] ?? 0) - (L[i - 1] ?? 0)) + Math.abs((L[i + w] ?? 0) - (L[i - w] ?? 0))
      if (g > t) n++
    }
  return n / ((w - 2) * (h - 2))
}

/** Factor on the raster cell: 1.3 (coarser) for calm close-ups down to 0.65 (finer) for wide, busy shots. */
export function shotCellFactor(density: number): number {
  const CALM = 0.15,
    BUSY = 0.55
  const u = Math.max(0, Math.min(1, (density - CALM) / (BUSY - CALM)))
  return Math.round((1.3 - u * 0.65) * 100) / 100
}
