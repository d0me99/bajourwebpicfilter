// Animated lower third («Bauchbinde») for reels and TikToks in the Rasterfilm look:
// a name box and a function box below it, wiped in as a dot screen whose dots grow into
// solid colour, with a dotted tail to the right that stays. Drawn on a transparent 9:16
// frame (1080 × 1920) so it can sit on top of the video in Premiere.

export const LT_FPS = 25
export const LT_W = 1080
export const LT_H = 1920

export interface LowerThird {
  name: string
  role: string
  /** Seconds, in and out included. */
  dur: number
  /** Box colours and their text colours. */
  nameBg: string
  nameFg: string
  roleBg: string
  roleFg: string
  /** Animation variant, «wachsen» when left out. */
  style?: LtStyle
}

/** Colour pairs from the bajour palette: name box, then function box. */
export const LT_PRESETS: {
  id: string
  name: string
  nameBg: string
  nameFg: string
  roleBg: string
  roleFg: string
}[] = [
  {
    id: 'aubergine',
    name: 'Aubergine / Pfirsich',
    nameBg: '#770A6A',
    nameFg: '#FFFFFF',
    roleBg: '#FDDDD2',
    roleFg: '#770A6A'
  },
  {
    id: 'pink',
    name: 'Pink / Weiss',
    nameBg: '#FF0D63',
    nameFg: '#FFFFFF',
    roleBg: '#FFFFFF',
    roleFg: '#1A1A1A'
  },
  {
    id: 'pfirsich',
    name: 'Pfirsich / Aubergine',
    nameBg: '#FDDDD2',
    nameFg: '#770A6A',
    roleBg: '#770A6A',
    roleFg: '#FFFFFF'
  },
  {
    id: 'schwarz',
    name: 'Schwarz / Pink',
    nameBg: '#1A1A1A',
    nameFg: '#FFFFFF',
    roleBg: '#FF0D63',
    roleFg: '#FFFFFF'
  }
]

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const ease = (v: number): number => {
  const x = clamp01(v)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

/** How far the name and the function box are shown at time `t`: 0 hidden, 1 complete. */
export function ltReveal(t: number, dur: number): { name: number; role: number } {
  const IN = 0.7,
    OUT = 0.5,
    DELAY = 0.15
  // Out in reverse order: the function first, then the name; both gone at `dur`.
  const half = OUT * 0.7
  return {
    name: Math.min(ease(t / IN), 1 - ease((t - (dur - half)) / half)),
    role: Math.min(ease((t - DELAY) / IN), 1 - ease((t - (dur - OUT)) / half))
  }
}

/** Number of frames of an animation of `dur` seconds. */
export function ltFrames(dur: number): number {
  return Math.max(1, Math.round(dur * LT_FPS))
}

/** File name of frame `i`, numbered so Premiere reads the files as one image sequence. */
export function ltFrameName(base: string, i: number): string {
  const b =
    String(base || 'bauchbinde')
      .toLowerCase()
      .replace(/[^a-z0-9äöü]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bauchbinde'
  return `${b}_${String(i).padStart(5, '0')}.png`
}

/** The animation variants. All build the boxes out of one grid of cells. */
export type LtStyle = 'wachsen' | 'streuung' | 'welle' | 'verlauf' | 'pixel'
export const LT_STYLES: { id: LtStyle; name: string; hint: string }[] = [
  { id: 'wachsen', name: 'Punkte wachsen', hint: 'Von links wachsen Rasterpunkte zur Fläche zusammen.' },
  {
    id: 'streuung',
    name: 'Streuung',
    hint: 'Die Punkte tauchen verstreut auf, bis die Fläche geschlossen ist.'
  },
  {
    id: 'welle',
    name: 'Rasterwelle',
    hint: 'Schräge Welle; die Punktfahne pulsiert, solange die Bauchbinde steht.'
  },
  { id: 'verlauf', name: 'Rasterverlauf', hint: 'Die Fläche läuft rechts in einem langen Punktverlauf aus.' },
  { id: 'pixel', name: 'Pixel', hint: 'Quadrate statt Punkte, Zeile für Zeile versetzt.' }
]

/** Cells of the dotted tail to the right of a box. */
export function ltTail(style: LtStyle): number {
  return style === 'verlauf' ? 12 : 4
}

/** A fixed pseudo-random value in [0, 1) per cell, the same in every frame. */
export function cellHash(col: number, row: number): number {
  let h = (col * 374761393 + row * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Size of one cell (0 nothing … 1 the full cell) of a box with `cols` × `rows` cells plus
 * the tail, at reveal `p` (0 … 1) and time `t` (seconds). Columns from `cols` on are the
 * tail; their size tapers and never reaches 1.
 */
export function cellSize(
  style: LtStyle,
  col: number,
  row: number,
  cols: number,
  rows: number,
  p: number,
  t: number
): number {
  if (p <= 0) return 0
  const tail = ltTail(style),
    F = 5 // width of the band of growing dots, in cells
  let s: number
  if (style === 'streuung') {
    // Scattered: each cell starts at its own moment; the tail follows the box.
    const start = col >= cols ? 0.5 + ((col - cols) / tail) * 0.3 : cellHash(col, row) * 0.6
    s = clamp01((p - start) / 0.25)
  } else if (style === 'welle') {
    s = clamp01((p * (cols + tail + rows + F) - (col + (rows - 1 - row))) / F)
  } else if (style === 'pixel') {
    s = clamp01((p * (cols + tail + rows * 2 + F) - (col + row * 2)) / F)
  } else {
    s = clamp01((p * (cols + tail + F) - col) / F)
  }
  if (col >= cols) {
    const k = col - cols + 1 // 1 … tail
    let max = style === 'verlauf' ? Math.pow(1 - k / (tail + 1), 1.3) : (1 - k / (tail + 1)) * 0.8
    if (style === 'welle') max *= 0.65 + 0.35 * Math.sin(t * 5 - k * 0.9 - row * 0.4)
    s = Math.min(s, max)
  }
  return s
}

/**
 * One box drawn as cells: a full cell is a square, a growing one a dot (or a smaller
 * square for «pixel»). Returns the path of the full cells, so the text shows only there.
 */
function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cols: number,
  rows: number,
  cell: number,
  color: string,
  p: number,
  t: number,
  style: LtStyle
): Path2D | null {
  if (p <= 0) return null
  const solid = typeof Path2D !== 'undefined' ? new Path2D() : null
  ctx.fillStyle = color
  const total = cols + ltTail(style)
  for (let c = 0; c < total; c++) {
    for (let r = 0; r < rows; r++) {
      const sz = cellSize(style, c, r, cols, rows, p, t)
      if (sz <= 0.03) continue
      const cx = x + c * cell,
        cy = y + r * cell
      if (sz >= 1) {
        ctx.fillRect(cx - 0.3, cy - 0.3, cell + 0.6, cell + 0.6) // overlap: no seams between cells
        if (solid) solid.rect(cx, cy, cell, cell)
      } else if (style === 'pixel') {
        const d = cell * sz
        ctx.fillRect(cx + (cell - d) / 2, cy + (cell - d) / 2, d, d)
      } else {
        ctx.beginPath()
        ctx.arc(cx + cell / 2, cy + cell / 2, cell * 0.72 * sz, 0, Math.PI * 2) // 0.72 > √2/2: a full dot covers the cell
        ctx.fill()
      }
    }
  }
  return solid
}

/** Frame sizes: reels 9:16, landscape video 16:9. */
export const LT_FORMATS = [
  { id: '916', label: 'Reel 9:16', w: 1080, h: 1920 },
  { id: '169', label: 'Video 16:9', w: 1920, h: 1080 }
]

/** Draws the lower third at time `t` (seconds) on a cleared, transparent canvas. */
export function drawLowerThird(
  ctx: CanvasRenderingContext2D,
  t: number,
  lt: LowerThird,
  W = LT_W,
  H = LT_H
): void {
  // 9:16 for reels; 16:9 for landscape video, inside the title-safe area (7.5 % from the edge).
  const wide = W > H
  const s = Math.min(W, H) / 1080,
    x = wide ? Math.round(W * 0.075) : 60 * s,
    cell = 14 * s,
    pad = 26 * s,
    style: LtStyle = lt.style || 'wachsen'
  const rv = ltReveal(t, lt.dur)
  const name = String(lt.name || '').trim(),
    role = String(lt.role || '').trim()
  const maxCols = Math.floor((W * (wide ? 0.6 : 1) - x - 60 * s) / cell) - ltTail(style)
  const nameFont = `900 ${Math.round(64 * s)}px Roboto, sans-serif`,
    roleFont = `500 ${Math.round(36 * s)}px Roboto, sans-serif`
  ctx.font = nameFont
  const nc = Math.min(maxCols, Math.ceil((ctx.measureText(name).width + pad * 2) / cell))
  ctx.font = roleFont
  const rc = Math.min(maxCols, Math.ceil((ctx.measureText(role).width + pad * 2) / cell))
  const NR = 7,
    RR = 4
  // Above the bottom of the 3:4 crop and clear of the captions at the bottom of a reel.
  const yRole = Math.round(wide ? H * 0.86 - RR * cell : H - 560 * s - RR * cell),
    yName = yRole - NR * cell
  const text = (
    str: string,
    by: number,
    rows: number,
    solid: Path2D | null,
    font: string,
    color: string,
    maxW: number
  ) => {
    if (!solid || !str) return
    ctx.save()
    ctx.clip(solid)
    ctx.font = font
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    let out = str
    while (out.length > 3 && ctx.measureText(out).width > maxW) out = out.slice(0, -2) + '…'
    ctx.fillText(out, x + pad, by + (rows * cell) / 2 + 2 * s)
    ctx.restore()
  }
  if (name) {
    const solid = box(ctx, x, yName, nc, NR, cell, lt.nameBg, rv.name, t, style)
    text(name, yName, NR, solid, nameFont, lt.nameFg, nc * cell - pad * 2)
  }
  if (role) {
    const solid = box(ctx, x, yRole, rc, RR, cell, lt.roleBg, rv.role, t, style)
    text(role, yRole, RR, solid, roleFont, lt.roleFg, rc * cell - pad * 2)
  }
}
