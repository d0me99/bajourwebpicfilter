// Transitions («Blenden») and glitches in the Rasterfilm look, for Premiere. Every effect is
// a grid of cells whose dots grow and shrink; exported as transparent PNG sequences like the
// lower third. Three kinds:
// - «blende»: dots cover the picture and uncover it again; the cut sits in the middle.
// - «maske»: white dots grow on black, a luma matte for Premiere's Track Matte Key, so the
//   next clip appears through the dots.
// - «glitch»: short bursts of shifted dot and pixel bands, a new pattern every frame.

import { cellHash } from './lowerthird'

export type TrKind = 'blende' | 'maske' | 'glitch'
export type TrOrder = 'links' | 'mitte' | 'diagonal' | 'streuung'

export interface Transition {
  kind: TrKind
  order: TrOrder
  /** A palette colour, or 'mix' for a different palette colour per cell. */
  color: string
  /** Seconds. */
  dur: number
}

export const TR_KINDS: { id: TrKind; name: string; hint: string }[] = [
  {
    id: 'blende',
    name: 'Punktblende',
    hint: 'Auf eine Spur über den Schnitt legen, die Mitte der Blende genau auf den Schnitt. Die Punkte decken Clip A zu und geben Clip B frei.'
  },
  {
    id: 'maske',
    name: 'Raster-Maske',
    hint: 'Clip B auf die Spur über Clip A, die Maske noch eine Spur höher. Auf Clip B den Effekt «Spurmaske» (Track Matte Key) legen: Maske = diese Spur, Compositing = Maskenluminanz. Clip B erscheint durch die Punkte.'
  },
  {
    id: 'glitch',
    name: 'Raster-Glitch',
    hint: 'Auf eine Spur über das Video legen, wo es «stören» soll – etwa auf einen Schnitt oder einen Beat.'
  }
]

export const TR_ORDERS: { id: TrOrder; name: string }[] = [
  { id: 'links', name: 'Von links' },
  { id: 'mitte', name: 'Aus der Mitte' },
  { id: 'diagonal', name: 'Diagonal' },
  { id: 'streuung', name: 'Streuung' }
]

export const TR_COLORS: { id: string; name: string }[] = [
  { id: '#FF0D63', name: 'Pink' },
  { id: '#770A6A', name: 'Aubergine' },
  { id: '#FDDDD2', name: 'Pfirsich' },
  { id: '#1A1A1A', name: 'Schwarz' },
  { id: 'mix', name: 'Gemischt' }
]

const MIX = ['#FF0D63', '#770A6A', '#FDDDD2', '#1A1A1A']

/** Cells across the short side: coarse, like the Rasterfilm screen. */
export const TR_CELLS = 27

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

/** When a cell takes its turn (0 first … 1 last), by direction. */
export function trOrder(order: TrOrder, col: number, row: number, cols: number, rows: number): number {
  const jitter = cellHash(col + 101, row + 7) * 0.08
  if (order === 'streuung') return cellHash(col, row)
  if (order === 'mitte') {
    const dx = (col + 0.5) / cols - 0.5,
      dy = ((row + 0.5) / rows - 0.5) * (rows / cols)
    const max = Math.hypot(0.5, 0.5 * (rows / cols))
    return clamp01(Math.hypot(dx, dy) / max) * 0.92 + jitter
  }
  if (order === 'diagonal') return ((col + row) / Math.max(1, cols + rows - 2)) * 0.92 + jitter
  return (col / Math.max(1, cols - 1)) * 0.92 + jitter
}

/** Grows from 0 to 1 as `p` passes the cell's turn `o`; F is the width of the growing band. */
function grow(p: number, o: number): number {
  const F = 0.3
  return clamp01((p * (1 + F) - o) / F)
}

/**
 * Size of a cell (0 … 1) for «blende» and «maske» at progress `u` (0 … 1 over the duration).
 * «blende» covers in the first half and uncovers in the second, in the same order, so the
 * picture is fully covered exactly at the middle; «maske» only grows.
 */
export function trCover(kind: TrKind, o: number, u: number): number {
  if (kind === 'maske') return grow(u, o)
  if (u <= 0.5) return grow(u / 0.5, o)
  return 1 - grow((u - 0.5) / 0.5, o)
}

/** Grid for a frame of `W` × `H`: square cells, at least TR_CELLS across the short side. */
export function trGrid(W: number, H: number): { cell: number; cols: number; rows: number } {
  const cell = Math.min(W, H) / TR_CELLS
  return { cell, cols: Math.ceil(W / cell), rows: Math.ceil(H / cell) }
}

/** A glitch band of frame `f`: which rows, how far shifted, how dense, which look. */
export function glitchBands(
  f: number,
  rows: number,
  strength: number
): { row: number; h: number; shift: number; density: number; pixel: boolean }[] {
  const n = Math.round(strength * (2 + cellHash(f, 999) * 4))
  const out = []
  for (let i = 0; i < n; i++) {
    out.push({
      row: Math.floor(cellHash(f, i * 3) * rows),
      h: 1 + Math.floor(cellHash(f, i * 3 + 1) * 4),
      shift: Math.round((cellHash(f, i * 3 + 2) - 0.5) * 10),
      density: 0.35 + cellHash(i, f + 17) * 0.55,
      pixel: cellHash(i + 50, f) > 0.55
    })
  }
  return out
}

/** How strong the glitch is at progress `u`: quiet at both ends, a few flickers between. */
export function glitchStrength(u: number, f: number): number {
  if (u <= 0 || u >= 1) return 0
  const env = Math.sin(Math.PI * u)
  return cellHash(f, 4242) < 0.18 ? 0 : env // some frames stay empty: flicker
}

/** Draws the transition at time `t` on a cleared, transparent canvas of `W` × `H`. */
export function drawTransition(
  ctx: CanvasRenderingContext2D,
  t: number,
  tr: Transition,
  W: number,
  H: number,
  fps = 25,
  opts: { alphaMatte?: boolean } = {}
): void {
  const u = clamp01(t / tr.dur)
  const { cell, cols, rows } = trGrid(W, H)
  const colorOf = (c: number, r: number): string =>
    tr.color === 'mix' ? MIX[Math.floor(cellHash(c + 3, r + 11) * MIX.length)]! : tr.color
  if (tr.kind === 'glitch') {
    const f = Math.floor(t * fps) // a new pattern per frame, not per screen refresh
    const bands = glitchBands(f, rows, glitchStrength(u, f))
    for (const b of bands) {
      for (let r = b.row; r < Math.min(rows, b.row + b.h); r++) {
        for (let c = 0; c < cols; c++) {
          const h = cellHash(c + f * 31, r)
          if (h > b.density) continue
          const sz = 0.35 + cellHash(c, r + f * 13) * 0.65
          const x = (c + b.shift) * cell,
            y = r * cell
          ctx.fillStyle = colorOf(c + f, r)
          if (b.pixel) {
            const w = cell * (1 + Math.floor(cellHash(c, f + r) * 3)) // smeared blocks
            ctx.fillRect(x, y, w, cell * sz)
          } else {
            ctx.beginPath()
            ctx.arc(x + cell / 2, y + cell / 2, cell * 0.72 * sz, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
    }
    return
  }
  const matte = tr.kind === 'maske'
  if (matte && !opts.alphaMatte) {
    // The preview uses the dots alone as an alpha mask.
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, W, H)
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sz = trCover(tr.kind, trOrder(tr.order, c, r, cols, rows), u)
      if (sz <= 0.02) continue
      ctx.fillStyle = matte ? '#FFFFFF' : colorOf(c, r)
      const x = c * cell,
        y = r * cell
      if (sz >= 1) ctx.fillRect(x - 0.5, y - 0.5, cell + 1, cell + 1)
      else {
        ctx.beginPath()
        ctx.arc(x + cell / 2, y + cell / 2, cell * 0.72 * sz, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}
