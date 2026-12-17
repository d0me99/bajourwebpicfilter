// Bold raster styles: the raster as the picture's main idea, not a texture on it. Alternatives to the
// fine Basler Rasterfilm of engine.ts for picture posts. Each style brings its own colours, so there
// is one decision, not three. Pure functions on pixels: RGBA in, RGBA out.

export const RASTER_STYLES = [
  {
    id: 'fein',
    name: 'Fein',
    hint: 'Der Basler Rasterfilm wie bisher: feines Raster, ein Fenster mit gröberem Film.'
  },
  {
    id: 'punkte',
    name: 'Grosse Punkte',
    hint: 'Das Foto aus grossen, satten Punkten in seinen eigenen Farben.'
  },
  {
    id: 'plakat',
    name: 'Plakat',
    hint: 'Zweifarbendruck: grosse Punkte in Pink und Aubergine auf Pfirsich.'
  },
  {
    id: 'stufen',
    name: 'Stufen',
    hint: 'Das Raster springt in Streifen von fein nach sehr grob, in den Farben des Fotos.'
  },
  {
    id: 'aufloesung',
    name: 'Auflösung',
    hint: 'Das Foto zerfällt zum Text hin in Punkte, bis nur noch Papier bleibt.'
  },
  {
    id: 'linien',
    name: 'Linien',
    hint: 'Nachtplakat: dicke schräge Linien in Pink und Pfirsich auf Aubergine.'
  }
] as const

export type RasterStyle = (typeof RASTER_STYLES)[number]['id']
export type BoldStyle = Exclude<RasterStyle, 'fein'>

export const RASTER_SIZES = [
  { id: 'klein', name: 'Kleiner', k: 0.7 },
  { id: 'mittel', name: 'Mittel', k: 1 },
  { id: 'gross', name: 'Grösser', k: 1.5 }
] as const

export type Rgb = [number, number, number]

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface BoldOptions {
  /** Dot pitch in pixels. */
  cell: number
  dark: Rgb
  accent: Rgb
  paper: Rgb
  /** −0.3 … 0.3 */
  bright?: number
  /** Faces, 0 … 1 of the picture: rastered at half the pitch, so a person stays recognisable. */
  faces?: Box[]
  /** «Auflösung»: the edge where the picture dissolves. */
  fade?: 'unten' | 'oben'
  /** «Stufen»: coarse on the left instead of the right. */
  flip?: boolean
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const step = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Pitch for a picture `w` pixels wide: about 64 dots across a 1080 px slide, a portrait a little finer. */
export function boldCell(w: number, size: string): number {
  const k = RASTER_SIZES.find((s) => s.id === size)?.k ?? 1
  return Math.max(6, (w >= 700 ? 17 : 9 + (w / 700) * 8) * k)
}

/** Radius of a dot that covers `area` (0 … 1) of its cell; at 1 the neighbours close up. */
export function dotRadius(area: number, cell: number): number {
  const a = clamp(area)
  if (a <= 0.785) return cell * Math.sqrt(a / Math.PI)
  return cell * (0.5 + ((a - 0.785) / 0.215) * 0.23)
}

/** Mean colour around each pixel of a coarse grid: integral images, so any radius costs the same. */
function sampler(src: ArrayLike<number>, w: number, h: number) {
  const W = w + 1,
    sum = [new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1))]
  for (let c = 0; c < 3; c++) {
    const s = sum[c]!
    for (let y = 0; y < h; y++) {
      let row = 0
      for (let x = 0; x < w; x++) {
        row += src[(y * w + x) * 4 + c]!
        s[(y + 1) * W + x + 1] = s[y * W + x + 1]! + row
      }
    }
  }
  return (cx: number, cy: number, r: number, out: Rgb): void => {
    const x0 = Math.max(0, Math.min(w - 1, Math.floor(cx - r))),
      x1 = Math.max(x0 + 1, Math.min(w, Math.ceil(cx + r))),
      y0 = Math.max(0, Math.min(h - 1, Math.floor(cy - r))),
      y1 = Math.max(y0 + 1, Math.min(h, Math.ceil(cy + r))),
      n = (x1 - x0) * (y1 - y0)
    for (let c = 0; c < 3; c++) {
      const s = sum[c]!
      out[c] = (s[y1 * W + x1]! - s[y0 * W + x1]! - s[y1 * W + x0]! + s[y0 * W + x0]!) / n
    }
  }
}

const lumOf = (r: number, g: number, b: number): number => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255

/**
 * Darkest and brightest tone that matter (2 % cut off at each end), at least a little apart, and the
 * gamma that brings the middle of the picture to middle grey: a night photo would be one black patch.
 */
export function levels(src: ArrayLike<number>): { lo: number; hi: number; gamma: number } {
  const hist = new Uint32Array(256)
  let n = 0
  for (let i = 0; i + 2 < src.length; i += 28) {
    const k = Math.round(lumOf(src[i]!, src[i + 1]!, src[i + 2]!) * 255)
    hist[k] = hist[k]! + 1
    n++
  }
  let lo = 0,
    hi = 255
  for (let acc = 0; lo < 255; lo++) if ((acc += hist[lo]!) >= n * 0.02) break
  for (let acc = 0; hi > 0; hi--) if ((acc += hist[hi]!) >= n * 0.02) break
  if (hi - lo < 50) {
    lo = Math.max(0, lo - 25)
    hi = Math.min(255, hi + 25)
  }
  let sum = 0
  for (let k = 0; k < 256; k++) sum += hist[k]! * clamp((k - lo) / (hi - lo))
  const mid = Math.min(0.95, Math.max(0.05, sum / Math.max(1, n)))
  const gamma = Math.min(1.35, Math.max(0.5, Math.log(0.5) / Math.log(mid)))
  return { lo: lo / 255, hi: hi / 255, gamma }
}

/** The picture in one of the bold styles. */
export function renderBold(
  style: BoldStyle,
  src: ArrayLike<number>,
  w: number,
  h: number,
  o: BoldOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4),
    mean = sampler(src, w, h),
    { lo, hi, gamma } = levels(src),
    bright = o.bright ?? 0,
    ground = style === 'linien' ? o.dark : o.paper,
    faces = (o.faces ?? []).map((f) => ({
      x0: (f.x - f.w * 0.1) * w,
      y0: (f.y - f.h * 0.1) * h,
      x1: (f.x + f.w * 1.1) * w,
      y1: (f.y + f.h * 1.1) * h
    }))
  // Tone by brightness in 1/1023 steps: a power per pixel would be slow.
  const lut = new Float32Array(1024)
  for (let k = 0; k < 1024; k++) lut[k] = clamp(Math.pow(clamp((k / 1023 - lo) / (hi - lo)), gamma) + bright)
  const tone = (v: number): number => lut[Math.round(clamp(v) * 1023)]!
  // The pixel's own tone pulls at the dot's edge: contours stay sharp although the dots are large.
  const DETAIL = style === 'linien' ? 0.24 : 0.3

  // One screen: the dot a pixel belongs to, with the photo's tone and colour at its centre. Both are
  // looked up once per dot, not per pixel.
  const screen = (angle: number, reach: number) => {
    const cn = Math.cos(angle),
      sn = Math.sin(angle)
    let pu = NaN,
      pv = NaN,
      pc = 0
    const m: Rgb = [0, 0, 0]
    const at = {
      cy: 0,
      d: 0,
      t: 0,
      col: [0, 0, 0] as Rgb,
      seek(x: number, y: number, cell: number, line = false) {
        const u = x * cn + y * sn,
          v = -x * sn + y * cn,
          cu = line ? u : (Math.floor(u / cell) + 0.5) * cell,
          cv = (Math.floor(v / cell) + 0.5) * cell
        const cx = cu * cn - cv * sn
        at.cy = cu * sn + cv * cn
        at.d = line ? Math.abs(v - cv) : Math.sqrt((x - cx) * (x - cx) + (y - at.cy) * (y - at.cy))
        if (cu === pu && cv === pv && cell === pc) return
        pu = cu
        pv = cv
        pc = cell
        mean(cx, at.cy, cell * reach, m)
        const g = lumOf(m[0], m[1], m[2]) * 255
        at.t = tone(g / 255)
        // The dot stands on paper, so it carries more colour than the photo; in a dark photo it is
        // lifted as far as the tone was.
        const up = 0.95 * Math.min(1.7, Math.max(1, (at.t * 235) / Math.max(12, g)))
        for (let c = 0; c < 3; c++) at.col[c] = (g + (m[c]! - g) * 1.5) * up + bright * 90
      }
    }
    return at
  }
  const A = screen(Math.PI / 4, 0.35),
    P = screen(1.309, 0.35),
    L = screen(-0.5236, 0.28)
  const STEPS = [0.35, 0.7, 1.4, 2.6],
    edges = [0.34, 0.58, 0.79, 1]

  let r = 0,
    g = 0,
    b = 0
  const lay = (c: Rgb, a: number) => {
    r += (c[0] - r) * a
    g += (c[1] - g) * a
    b += (c[2] - b) * a
  }
  const mix: Rgb = [0, 0, 0]
  // «Auflösung» starts later in a low strip, where a face fills the height.
  const from = h < w * 0.7 ? 0.6 : 0.42
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      let face = false
      for (const f of faces) if (x >= f.x0 && x < f.x1 && y >= f.y0 && y < f.y1) face = true
      let cell = face ? o.cell * 0.5 : o.cell
      r = ground[0]
      g = ground[1]
      b = ground[2]
      const own = tone(lumOf(src[i]!, src[i + 1]!, src[i + 2]!)) * DETAIL
      if (style === 'punkte' || style === 'stufen') {
        if (style === 'stufen') {
          const px = o.flip ? 1 - (x + 0.5) / w : (x + 0.5) / w
          let k = 0
          while (k < 3 && px > edges[k]!) k++
          cell = Math.max(5, o.cell * STEPS[k]!)
          if (face) cell = Math.min(cell, o.cell * 0.5)
        }
        A.seek(x, y, cell)
        const t = A.t * (1 - DETAIL) + own
        lay(A.col, clamp(dotRadius(0.3 + 0.8 * (1 - t), cell) - A.d + 0.5))
      } else if (style === 'plakat') {
        P.seek(x, y, cell)
        let t = P.t * (1 - DETAIL) + own
        lay(o.accent, clamp(dotRadius(step(0.95, 0.25, t) * 0.95, cell) - P.d + 0.5))
        A.seek(x, y, cell)
        t = A.t * (1 - DETAIL) + own
        lay(o.dark, clamp(dotRadius(step(0.62, 0.08, t) * 1.02, cell) - A.d + 0.5))
      } else if (style === 'aufloesung') {
        // On one side the photo itself; then its dots no longer close up and shrink to nothing, and
        // the photo inside them turns into flat colour.
        A.seek(x, y, cell)
        const py = o.fade === 'oben' ? 1 - A.cy / h : A.cy / h,
          left = 1 - step(from, 1.02, py),
          area = left * 1.25 - (1 - left) * A.t * 0.45,
          flat = step(from + 0.08, from + 0.36, py)
        for (let k = 0; k < 3; k++)
          mix[k] = src[i + k]! * (1 - flat) + A.col[k]! * flat + bright * 60 * (1 - flat)
        lay(mix, clamp(dotRadius(area, cell) * (area > 1 ? 1.1 : 1) - A.d + 0.5))
      } else {
        // The width of a line is the light of the photo; light parts in paper, the middle in pink.
        L.seek(x, y, cell, true)
        const t = L.t * (1 - DETAIL) + own,
          half = cell * 0.5 * Math.min(0.94, 0.05 + 1.02 * t),
          light = step(0.46, 0.6, L.t)
        for (let k = 0; k < 3; k++) mix[k] = o.accent[k]! * (1 - light) + o.paper[k]! * light
        lay(mix, clamp(half - L.d + 0.5))
      }
      out[i] = r
      out[i + 1] = g
      out[i + 2] = b
      out[i + 3] = 255
    }
  return out
}
