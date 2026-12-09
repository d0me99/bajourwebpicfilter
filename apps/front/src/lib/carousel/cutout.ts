// Cutting people out («Personen freistellen»): a person mask from the segmentation model
// (segment.ts) decides per pixel whether the person's raster or the background's applies.

export interface Mask {
  /** Size of the grid, the model's output (about 256 px). */
  w: number
  h: number
  /** Person probability 0 … 1 per cell, row by row. */
  data: Float32Array
  /** The same, blurred: how close a cell is to a person, for halos around the outline. */
  near: Float32Array
}

/** How the raster treats a person and the background. */
export type CutStyle = 'aus' | 'fein' | 'echt' | 'flaeche' | 'original'

export const CUT_STYLES: { id: CutStyle; name: string; hint: string }[] = [
  { id: 'aus', name: 'Aus', hint: 'Das ganze Bild im gewählten Look.' },
  {
    id: 'fein',
    name: 'Person fein',
    hint: 'Die Person entlang ihres Umrisses fein gerastert, der Hintergrund gröber.'
  },
  {
    id: 'echt',
    name: 'Person in Farbe',
    hint: 'Die Person im Farbraster, der Hintergrund im Rasterfilm der Palette.'
  },
  {
    id: 'flaeche',
    name: 'Auf Farbfläche',
    hint: 'Die Person gerastert auf einer Farbfläche, mit einem Punktsaum um den Umriss.'
  },
  {
    id: 'original',
    name: 'Person bleibt Foto',
    hint: 'Die Person bleibt unverändert, nur der Hintergrund wird zu Punkten.'
  }
]

/** Opacity of the person layer for a probability: a short, soft ramp, so edges stay clean. */
export function edgeAlpha(p: number): number {
  return Math.max(0, Math.min(1, (p - 0.35) / 0.3))
}

/** Box blur of a grid, separable, radius `r` cells. */
export function blurGrid(data: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h),
    out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0,
        n = 0
      for (let k = -r; k <= r; k++) {
        const xx = x + k
        if (xx < 0 || xx >= w) continue
        s += data[y * w + xx] ?? 0
        n++
      }
      tmp[y * w + x] = s / n
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0,
        n = 0
      for (let k = -r; k <= r; k++) {
        const yy = y + k
        if (yy < 0 || yy >= h) continue
        s += tmp[yy * w + x] ?? 0
        n++
      }
      out[y * w + x] = s / n
    }
  return out
}

/** A person found by the object detector, in 0 … 1 of the picture. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Keeps the mask only inside the people the detector found (each box padded by `pad` of its
 * size), so a still life or a poster never counts as a person.
 */
export function gateByBoxes(
  data: Float32Array,
  w: number,
  h: number,
  boxes: Box[],
  pad = 0.08
): Float32Array {
  const out = new Float32Array(w * h)
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor((b.x - b.w * pad) * w)),
      x1 = Math.min(w, Math.ceil((b.x + b.w * (1 + pad)) * w))
    const y0 = Math.max(0, Math.floor((b.y - b.h * pad) * h)),
      y1 = Math.min(h, Math.ceil((b.y + b.h * (1 + pad)) * h))
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[y * w + x] = data[y * w + x] ?? 0
  }
  return out
}

/** A mask with its halo field; `null` when no person is in the picture (less than 1 % of it). */
export function makeMask(data: Float32Array, w: number, h: number): Mask | null {
  let on = 0
  for (let i = 0; i < data.length; i++) if ((data[i] ?? 0) > 0.5) on++
  if (on < data.length * 0.01) return null
  const near = blurGrid(data, w, h, Math.max(2, Math.round(Math.min(w, h) / 24)))
  return { w, h, data, near }
}

/**
 * Size of a halo dot (0 … 1) around a person for «flaeche»: largest right at the outline,
 * fading outwards, none on the person itself.
 */
export function haloDot(p: number, near: number): number {
  if (p > 0.5) return 0
  return Math.max(0, Math.min(1, near * 2.4))
}
