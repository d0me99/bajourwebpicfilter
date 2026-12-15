// «Story-Overlay»: a transparent 9:16 PNG (1080 × 1920) laid over the photos and clips of a story
// reportage, for the newsroom and for sales. It says where the story comes from: a roof line
// («Live», «Wahlsonntag»), a place or theme, an uploaded emblem (BS or BL coat of arms, a client's
// or an event's logo) and, for sales, «präsentiert von …». Everything stays inside the part of a
// story that Instagram leaves free (`storySafe`). Pure except `drawOverlay`, which only paints.

import { drawLogo } from './engine'
import { boxLines, dotRows, SALES_COLORS } from './series'

export const OV_W = 1080
export const OV_H = 1920

export type OverlayStyle = 'kopf' | 'rahmen' | 'ecke'
export const OV_STYLES: { id: OverlayStyle; name: string; hint: string }[] = [
  { id: 'kopf', name: 'Kopfzeile', hint: 'Dachzeile, Ort und Wappen oder Logo oben' },
  { id: 'rahmen', name: 'Rahmen', hint: 'Kopfzeile oben, Fusszeile unten, Rasterkante an den Seiten' },
  { id: 'ecke', name: 'Ecke', hint: 'Nur Wappen oder Logo und Dachzeile, klein in der Ecke' }
]

export type OverlaySender = 'redaktion' | 'sales'
export type OverlaySide = 'links' | 'rechts'
export type OverlayPlace = 'oben' | 'unten'

export interface OverlaySpec {
  style: OverlayStyle
  sender: OverlaySender
  /** Small line above: «Live», «Story-Reportage», «Wahlsonntag». */
  roof: string
  /** Place or theme: «Rathaus Basel», «Liestal». */
  title: string
  /** Bottom line (style «rahmen»): «Mehr auf bajour.ch»; sales adds «präsentiert von …». */
  foot: string
  partner: string
  side: OverlaySide
  /** Text block under the profile line («oben») or in the lower third («unten»). */
  place: OverlayPlace
  logo: boolean
}

export function newOverlay(): OverlaySpec {
  return {
    style: 'kopf',
    sender: 'redaktion',
    roof: 'Live',
    title: 'Wahlsonntag in Basel',
    foot: 'Mehr auf bajour.ch',
    partner: '',
    side: 'links',
    place: 'oben',
    logo: true
  }
}

/**
 * The part of a 9:16 story Instagram leaves free: the top 250 px carry the progress bar and the
 * profile, the bottom 340 px the reply field. Scaled to any height.
 */
export function storySafe(W: number, H: number): { x: number; y: number; w: number; h: number } {
  const top = Math.round((250 / 1920) * H),
    bottom = Math.round((340 / 1920) * H),
    side = Math.round((64 / 1080) * W)
  return { x: side, y: top, w: W - side * 2, h: H - top - bottom }
}

export interface OverlayColors {
  /** Box behind the place or theme. */
  main: string
  onMain: string
  /** Box behind the roof line, the raster motif. */
  accent: string
  onAccent: string
  /** Box behind the foot line, the emblem's badge. */
  light: string
  onLight: string
}

/** Colours of the sender: the look's ink and paper for the newsroom, the partner green for sales. */
export function overlayColors(
  sender: OverlaySender,
  ink1: string,
  ink2: string,
  paper: string
): OverlayColors {
  if (sender === 'sales')
    return {
      main: SALES_COLORS.dark,
      onMain: '#FFFFFF',
      accent: SALES_COLORS.accent,
      onAccent: SALES_COLORS.dark,
      light: SALES_COLORS.bg,
      onLight: SALES_COLORS.dark
    }
  return { main: ink1, onMain: '#FFFFFF', accent: ink2, onAccent: '#FFFFFF', light: paper, onLight: ink1 }
}

/** The bottom line as drawn: sales always names the partner. */
export function overlayFoot(o: Pick<OverlaySpec, 'sender' | 'foot' | 'partner'>): string {
  const partner = o.partner.trim()
  if (o.sender === 'sales' && partner) return 'präsentiert von ' + partner
  return o.foot.trim()
}

/** «story-overlay-wahlsonntag-in-basel.png». */
export function overlayFileName(o: Pick<OverlaySpec, 'title' | 'roof'>): string {
  const slug =
    (o.title.trim() || o.roof.trim() || 'story')
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'story'
  return 'story-overlay-' + slug + '.png'
}

type Ctx = CanvasRenderingContext2D

export interface OverlayDraw {
  colors: OverlayColors
  /** The uploaded emblem or logo, drawn whole inside its badge; null for none. */
  emblem: CanvasImageSource | null
  emblemW: number
  emblemH: number
}

/** Wraps text into lines no wider than maxW at the current font. */
function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > maxW) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}

/** The emblem in a light rounded badge of side `s`, contained, with a margin. */
function badge(ctx: Ctx, d: OverlayDraw, x: number, y: number, s: number) {
  const r = s * 0.18
  ctx.fillStyle = d.colors.light
  ctx.beginPath()
  ctx.roundRect(x, y, s, s, r)
  ctx.fill()
  if (!d.emblem || !d.emblemW || !d.emblemH) return
  const m = s * 0.12,
    k = Math.min((s - m * 2) / d.emblemW, (s - m * 2) / d.emblemH)
  const w = d.emblemW * k,
    h = d.emblemH * k
  ctx.drawImage(d.emblem, x + (s - w) / 2, y + (s - h) / 2, w, h)
}

/** Draws the overlay on a transparent canvas of W × H (1080 × 1920). */
export function drawOverlay(ctx: Ctx, o: OverlaySpec, d: OverlayDraw, W = OV_W, H = OV_H) {
  const k = W / OV_W
  const safe = storySafe(W, H)
  const C = d.colors
  const hasEmblem = !!d.emblem
  const badgeS = Math.round((o.style === 'ecke' ? 150 : 176) * k)
  const gap = Math.round(22 * k)
  const left = o.side === 'links'
  const roof = o.roof.trim(),
    title = o.title.trim()

  // Side edges of the frame: a column of dots growing towards the outside, between the safe lines.
  if (o.style === 'rahmen') {
    const cell = Math.round(16 * k),
      cw = cell * 3
    ctx.save()
    ctx.translate(0, safe.y)
    for (const [x, flip] of [
      [0, true],
      [W - cw, false]
    ] as [number, boolean][]) {
      ctx.save()
      ctx.translate(x + cw / 2, safe.h / 2)
      ctx.rotate(flip ? Math.PI / 2 : -Math.PI / 2)
      dotRows(ctx, -safe.h / 2, -cw / 2, safe.h, cw, C.accent, cell)
      ctx.restore()
    }
    ctx.restore()
  }

  // Top block: emblem badge, then roof line and place stacked beside it.
  const y0 = safe.y + Math.round(12 * k)
  const low = o.place === 'unten'
  const showLogo = o.logo && o.sender === 'redaktion' && o.style !== 'ecke'
  const logoS = Math.round(108 * k)
  const emblemSpace = hasEmblem ? badgeS + gap : 0,
    logoSpace = showLogo ? logoS + gap : 0
  // At the bottom the text block has the whole width; emblem and logo stay up top.
  const textX0 = low ? safe.x : left ? safe.x + emblemSpace : safe.x + logoSpace
  const textW = low ? safe.w : safe.w - emblemSpace - logoSpace
  const flush = left || (!low && !hasEmblem)
  if (hasEmblem) badge(ctx, d, left ? safe.x : safe.x + safe.w - badgeS, y0, badgeS)
  if (showLogo) drawLogo(ctx, left ? safe.x + safe.w - logoS : safe.x, y0, logoS, '#000000', '#FFFFFF')

  // Measure first, so a block in the lower third can end just above the reply field.
  const roofSize = Math.round((o.style === 'ecke' ? 34 : 38) * k)
  const roofH = roof ? Math.round(roofSize * 1.5) : 0
  let size = Math.round(66 * k)
  let lines: string[] = []
  if (title && o.style !== 'ecke') {
    ctx.font = `900 ${size}px Roboto, sans-serif`
    lines = wrap(ctx, title, textW - size * 1.4)
    while (lines.length > 2 && size > 40 * k) {
      size -= 4
      ctx.font = `900 ${size}px Roboto, sans-serif`
      lines = wrap(ctx, title, textW - size * 1.4)
    }
    lines = lines.slice(0, 2)
  }
  const titleH = lines.length * Math.round(size * 1.22)
  const foot = overlayFoot(o)
  const footSize = Math.round(36 * k),
    footLines = o.style === 'rahmen' && foot ? 1 : 0
  ctx.font = `700 ${footSize}px Roboto, sans-serif`
  const footRows = footLines ? wrap(ctx, foot, safe.w - footSize).slice(0, 2) : []
  const footH = footRows.length * Math.round(footSize * 1.4)
  const bottom = safe.y + safe.h - Math.round(12 * k)

  let y = low ? bottom - (footH ? footH + gap : 0) - titleH - roofH : y0
  if (roof) {
    ctx.font = `800 ${roofSize}px Roboto, sans-serif`
    const t = roof.toUpperCase()
    const w = ctx.measureText(t).width + roofSize * 0.56
    const x = flush ? textX0 : textX0 + textW - w
    y += boxLines(ctx, [t], x, y, roofSize, '800', C.accent, C.onAccent, 1.5)
  }
  if (lines.length) {
    ctx.font = `900 ${size}px Roboto, sans-serif`
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 0.56
    const x = flush ? textX0 : textX0 + textW - widest
    const h = boxLines(ctx, lines, x, y, size, '900', C.main, C.onMain, 1.22)
    // The raster tail on the open side of the title box.
    const tail = Math.round(18 * k)
    ctx.save()
    ctx.translate(flush ? x + widest : x, y)
    if (!flush) ctx.scale(-1, 1)
    for (let i = 0; i < 4; i++) {
      const r = (tail / 2) * (0.9 - i * 0.22)
      ctx.fillStyle = C.main
      for (let j = 0; j < Math.floor(h / tail); j++) {
        ctx.beginPath()
        ctx.arc(i * tail + tail / 2, j * tail + tail / 2, Math.max(0.6, r), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
    y += h
  }

  if (footRows.length) {
    ctx.font = `700 ${footSize}px Roboto, sans-serif`
    const widest = Math.max(...footRows.map((l) => ctx.measureText(l).width)) + footSize * 0.56
    boxLines(
      ctx,
      footRows,
      (W - widest) / 2,
      bottom - footH,
      footSize,
      '700',
      o.sender === 'sales' ? C.accent : C.light,
      o.sender === 'sales' ? C.onAccent : C.onLight,
      1.4
    )
  } else if (o.sender === 'sales' && foot) {
    // «präsentiert von …» under the profile line, beside the emblem when the text sits below.
    const fs = Math.round(30 * k)
    ctx.font = `700 ${fs}px Roboto, sans-serif`
    const w = ctx.measureText(foot).width + fs * 0.56
    const fx = low
      ? left
        ? safe.x + emblemSpace
        : safe.x + safe.w - emblemSpace - w
      : left
        ? safe.x
        : safe.x + safe.w - w
    const fy = low ? y0 : Math.max(y, y0 + (hasEmblem ? badgeS : 0)) + Math.round(16 * k)
    boxLines(ctx, [foot], fx, fy, fs, '700', C.accent, C.onAccent, 1.4)
  }
}
