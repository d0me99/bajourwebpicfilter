// «Porträts»: uniform portraits for the team page, bylines and answers. Every picture gets the
// same head-and-shoulders crop, found from the person mask (cutout.ts), the same shape and look.

import type { CutStyle, Mask } from './cutout'

export const PORTRAIT_SHAPES = [
  { id: 'rund', name: 'Rund', hint: 'Kreis mit transparentem Rand, für Autorenzeilen und Antworten.' },
  { id: 'quadrat', name: 'Quadrat', hint: 'Für die Teamseite und Profilbilder.' },
  { id: 'hoch', name: 'Hoch 4:5', hint: 'Für Porträts im Text und auf Instagram.' }
] as const
export type PortraitShape = (typeof PORTRAIT_SHAPES)[number]['id']

export const PORTRAIT_LOOKS: { id: CutStyle; name: string; hint: string }[] = [
  {
    id: 'flaeche',
    name: 'Auf Farbfläche',
    hint: 'Die Person gerastert auf ruhiger Fläche: alle Porträts sehen gleich aus, egal wo sie entstanden sind.'
  },
  {
    id: 'fein',
    name: 'Ganzes Foto',
    hint: 'Das ganze Foto im Raster, die Person feiner als der Hintergrund.'
  },
  { id: 'echt', name: 'Person in Farbe', hint: 'Die Person im Farbraster, der Hintergrund im Rasterfilm.' }
]

export const PORTRAIT_SIZES = [400, 800, 1200] as const

/** Width and height of an exported portrait. */
export function portraitSize(shape: PortraitShape, size: number): { w: number; h: number } {
  return shape === 'hoch' ? { w: size, h: Math.round(size * 1.25) } : { w: size, h: size }
}

/**
 * The crop for `cropRect`: centre (0 … 1 of the picture) and height (0 … 1 of its height).
 * With a mask: the head's centre from the top rows of the person, the crop about three head
 * widths tall with a little room above the head. Without one: the upper middle of the picture.
 * `zoom` > 1 comes closer, < 1 shows more.
 */
export function headCrop(
  mask: Pick<Mask, 'w' | 'h' | 'data'> | null,
  aspect: number,
  zoom = 1
): { cx: number; cy: number; hN: number } {
  const z = Math.max(0.5, Math.min(2, zoom))
  const fallback = { cx: 0.5, cy: 0.42, hN: Math.min(1, 0.85 / z) }
  if (!mask || !mask.w || !mask.h) return fallback
  const { w, h, data } = mask
  const on = (x: number, y: number) => (data[y * w + x] ?? 0) > 0.5
  let top = -1,
    x0 = 0
  for (let y = 0; y < h && top < 0; y++)
    for (let x = 0; x < w; x++)
      if (on(x, y)) {
        top = y
        x0 = x
        break
      }
  if (top < 0) return fallback
  // Follow the topmost person down through the first 8 % of the picture height: per row the run
  // of person cells that holds (or lies nearest to) the head's centre so far. Others beside the
  // head belong to other people in a group picture.
  const band = Math.max(2, Math.round(h * 0.08))
  let at = x0,
    sumX = 0,
    n = 0,
    widths = 0,
    rows = 0
  for (let y = top; y < Math.min(h, top + band); y++) {
    let best: [number, number] | null = null
    let a = -1
    for (let x = 0; x <= w; x++) {
      if (x < w && on(x, y)) {
        if (a < 0) a = x
      } else if (a >= 0) {
        const run: [number, number] = [a, x - 1]
        const dist = at < a ? a - at : at > x - 1 ? at - (x - 1) : 0
        const bestDist = best ? (at < best[0] ? best[0] - at : at > best[1] ? at - best[1] : 0) : Infinity
        if (dist < bestDist) best = run
        a = -1
      }
    }
    if (!best) continue
    const [ra, rb] = best
    widths += rb - ra + 1
    rows++
    for (let x = ra; x <= rb; x++) {
      sumX += x
      n++
    }
    at = (ra + rb) / 2
  }
  if (!n || !rows) return fallback
  // Widths in units of the picture height (a cell is 1/w of the width, the width is `aspect` heights).
  const headW = (widths / rows / w) * aspect
  const hN = Math.max(0.2, Math.min(1, (headW * 3.2) / z))
  const cx = (sumX / n + 0.5) / w
  const topN = top / h
  const cy = Math.min(1, topN - hN * 0.12 + hN / 2)
  return { cx, cy: Math.max(0, cy), hN }
}

/** «Anna Muster.jpg» → «anna-muster.png»; numbered when a name is used twice. */
export function portraitFileNames(captions: string[]): string[] {
  const seen = new Map<string, number>()
  return captions.map((c, i) => {
    const base =
      String(c || '')
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || `portraet-${i + 1}`
    const k = (seen.get(base) || 0) + 1
    seen.set(base, k)
    return (k > 1 ? `${base}-${k}` : base) + '.png'
  })
}
