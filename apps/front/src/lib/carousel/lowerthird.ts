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

/**
 * One box, revealed up to `p` (0 … 1): solid colour behind the wipe front, a band of dots
 * growing towards it in front, and a tail of shrinking dots to the right of the box.
 */
function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  p: number,
  cell: number
): number {
  const tail = cell * 4,
    fringe = cell * 5,
    total = w + tail
  const front = p * (total + fringe) - fringe // x offset up to which the box is solid
  if (p <= 0) return front
  ctx.fillStyle = color
  if (front > 0) ctx.fillRect(x, y, Math.min(front, w), h)
  const rows = Math.max(1, Math.round(h / cell)),
    ch = h / rows
  for (let cx = Math.max(0, Math.floor(front / cell) * cell); cx < total; cx += cell) {
    const reveal = clamp01((front + fringe - cx) / fringe) // 1 behind the front, 0 ahead of the band
    if (reveal <= 0) break
    const inBox = cx + cell <= w
    const size = inBox ? reveal : reveal * (1 - (cx - w) / tail) * 0.8
    if (size <= 0.02) continue
    if (inBox && cx + cell <= front) continue
    const r = cell * 0.72 * size
    for (let k = 0; k < rows; k++) {
      ctx.beginPath()
      ctx.arc(x + cx + cell / 2, y + k * ch + ch / 2, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return front
}

/** Draws the lower third at time `t` (seconds) on a cleared, transparent canvas. */
export function drawLowerThird(
  ctx: CanvasRenderingContext2D,
  t: number,
  lt: LowerThird,
  W = LT_W,
  H = LT_H
): void {
  const s = W / 1080,
    x = 60 * s,
    cell = 14 * s,
    pad = 26 * s
  const rv = ltReveal(t, lt.dur)
  const name = String(lt.name || '').trim(),
    role = String(lt.role || '').trim()
  ctx.font = `900 ${Math.round(64 * s)}px Roboto, sans-serif`
  const nw = Math.min(W - x - 60 * s - cell * 4, ctx.measureText(name).width + pad * 2)
  const nh = Math.round(cell * 7)
  ctx.font = `500 ${Math.round(36 * s)}px Roboto, sans-serif`
  const rw = Math.min(W - x - 60 * s - cell * 4, ctx.measureText(role).width + pad * 2)
  const rh = Math.round(cell * 4)
  // Above the bottom of the 3:4 crop and clear of the captions at the bottom of a reel.
  const yRole = H - 560 * s - rh,
    yName = yRole - nh
  const text = (
    str: string,
    bx: number,
    by: number,
    bh: number,
    front: number,
    font: string,
    color: string,
    maxW: number
  ) => {
    if (front <= 0 || !str) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(bx, by, Math.max(0, front), bh)
    ctx.clip()
    ctx.font = font
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    let out = str
    while (out.length > 3 && ctx.measureText(out).width > maxW) out = out.slice(0, -2) + '…'
    ctx.fillText(out, bx + pad, by + bh / 2 + 2 * s)
    ctx.restore()
  }
  if (name) {
    const f = box(ctx, x, yName, nw, nh, lt.nameBg, rv.name, cell)
    text(name, x, yName, nh, f, `900 ${Math.round(64 * s)}px Roboto, sans-serif`, lt.nameFg, nw - pad * 2)
  }
  if (role) {
    const f = box(ctx, x, yRole, rw, rh, lt.roleBg, rv.role, cell)
    text(role, x, yRole, rh, f, `500 ${Math.round(36 * s)}px Roboto, sans-serif`, lt.roleFg, rw - pad * 2)
  }
}
