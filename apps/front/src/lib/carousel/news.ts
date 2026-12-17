// «Kurz-News»: the short news of bajour.ch (WePublish tag «Kurz-News», about four a day, mostly
// without a picture) as Instagram slides: one news item as a card, or the week's news as a
// carousel with a cover and one slide each. Texts come from the article (`GET /carousel/news`);
// nothing is written by AI. Pure functions here, plus `drawNewsSlide`, which only paints.

import { drawLogo, fitText, wrapLines } from './engine'
import { flowText, MIN_TEXT, type Flow } from './flow'
import type { Inset } from './formats'
import { boxLines, creditTag, dotField, dotRows, SERIES_H, SERIES_W } from './series'

export const NEWS_W = SERIES_W
export const NEWS_H = SERIES_H
/** News items in one weekly carousel: with cover and end slide, ten slides at most. */
export const NEWS_WEEK_MAX = 8

export interface NewsPhoto {
  img: string
  credit: string
  caption: string
  /** Uploaded by hand. */
  own?: boolean
  /** Crop set by hand: centre (0 … 1) and zoom (0 = as much as fits … 1 = three times). */
  cx?: number
  cy?: number
  zoom?: number
}

export interface NewsItem {
  slug: string
  url: string
  pre: string
  title: string
  lead: string
  text: string
  publishedAt: string
  photo: NewsPhoto | null
}

export type NewsMode = 'woche' | 'einzel'

export type NewsSlide =
  | { type: 'cover'; range: string; count: number }
  | { type: 'news'; item: NewsItem; index: number; total: number }
  /** The text, or one part of it when it needs several slides (`page` from 0); `size` from the flow. */
  | { type: 'text'; item: NewsItem; text: string; page: number; pages: number; size?: number }
  | { type: 'end'; weekly: boolean }

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
]

/** Day, month (0-based) and year of a moment in Basel. */
export function zurichDate(iso: string): { d: number; m: number; y: number } | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('de-CH', {
    timeZone: 'Europe/Zurich',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric'
  }).formatToParts(date)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { d: get('day'), m: get('month') - 1, y: get('year') }
}

/** «14. Dezember» */
export function dayLabel(iso: string): string {
  const z = zurichDate(iso)
  return z ? `${z.d}. ${MONTHS[z.m]}` : ''
}

/** The span of the dates: «8.–14. Dezember 2026», «28. November – 4. Dezember 2026». */
export function weekRange(isos: string[]): string {
  const ds = isos
    .map((i) => ({ i, t: new Date(i).getTime() }))
    .filter((x) => !Number.isNaN(x.t))
    .sort((a, b) => a.t - b.t)
  const first = ds[0],
    last = ds[ds.length - 1]
  if (!first || !last) return ''
  const a = zurichDate(first.i)!,
    b = zurichDate(last.i)!
  if (a.y === b.y && a.m === b.m && a.d === b.d) return `${b.d}. ${MONTHS[b.m]} ${b.y}`
  if (a.y === b.y && a.m === b.m) return `${a.d}.–${b.d}. ${MONTHS[b.m]} ${b.y}`
  if (a.y === b.y) return `${a.d}. ${MONTHS[a.m]} – ${b.d}. ${MONTHS[b.m]} ${b.y}`
  return `${a.d}. ${MONTHS[a.m]} ${a.y} – ${b.d}. ${MONTHS[b.m]} ${b.y}`
}

/** The news of the last seven days before `now`, newest first, at most NEWS_WEEK_MAX (the default pick). */
export function lastWeek(items: NewsItem[], now: Date): string[] {
  const from = now.getTime() - 7 * 24 * 3600 * 1000
  return items
    .filter((n) => {
      const t = new Date(n.publishedAt).getTime()
      return t >= from && t <= now.getTime() + 3600 * 1000
    })
    .slice(0, NEWS_WEEK_MAX)
    .map((n) => n.slug)
}

/** The picked items in the order of the list (newest first), at most NEWS_WEEK_MAX. */
export function pickedNews(items: NewsItem[], slugs: string[]): NewsItem[] {
  return items.filter((n) => slugs.includes(n.slug)).slice(0, NEWS_WEEK_MAX)
}

/** The items with the photos chosen by hand: an upload, or null for none; others keep their own. */
export function withNewsPhotos(items: NewsItem[], photos: Record<string, NewsPhoto | null>): NewsItem[] {
  return items.map((n) => {
    const p = photos[n.slug]
    return p === undefined ? n : { ...n, photo: p }
  })
}

/**
 * Slides of a post. «woche»: cover with the dates, one slide per item (oldest first, as the week
 * went), end slide. «einzel»: the card, then the text (when `withText` and there is one), on as many
 * slides as `flow` needs (`newsTextFlow`; one without it).
 */
export function newsSlides(
  mode: NewsMode,
  items: NewsItem[],
  withText = true,
  flow?: (item: NewsItem) => Flow
): NewsSlide[] {
  if (mode === 'einzel') {
    const it = items[0]
    if (!it) return []
    const out: NewsSlide[] = [{ type: 'news', item: it, index: 0, total: 1 }]
    if (withText && it.text.trim()) {
      const f = flow ? flow(it) : { pages: [it.text], size: undefined }
      f.pages.forEach((text, page) =>
        out.push({ type: 'text', item: it, text, page, pages: f.pages.length, size: f.size })
      )
    }
    return out
  }
  if (!items.length) return []
  const week = items.slice().reverse()
  return [
    { type: 'cover', range: weekRange(items.map((n) => n.publishedAt)), count: week.length },
    ...week.map((item, index): NewsSlide => ({ type: 'news', item, index, total: week.length })),
    { type: 'end', weekly: true }
  ]
}

export function newsCaption(mode: NewsMode, items: NewsItem[]): string {
  if (mode === 'einzel') {
    const it = items[0]
    if (!it) return ''
    return [it.title, it.lead, 'Mehr dazu auf bajour.ch (Link in Bio).', '#basel #bajour #kurznews']
      .filter(Boolean)
      .join('\n\n')
  }
  if (!items.length) return ''
  const week = items.slice().reverse()
  return [
    `Die Woche in Kurz-News, ${weekRange(items.map((n) => n.publishedAt))}:`,
    week.map((n) => '• ' + n.title).join('\n'),
    'Alle Kurz-News auf bajour.ch (Link in Bio).',
    '#basel #bajour #kurznews'
  ].join('\n\n')
}

/** Alt text of one slide: every word on it. */
export function newsAlt(s: NewsSlide): string {
  if (s.type === 'cover') return `Kurz-News. Die Woche in Basel, ${s.range}. ${s.count} Meldungen.`
  if (s.type === 'end') return 'Alle Kurz-News auf bajour.ch. Link in Bio.'
  const it = s.item
  if (s.type === 'text')
    return [it.title + '.', s.pages > 1 ? `Teil ${s.page + 1} von ${s.pages}.` : '', s.text]
      .filter(Boolean)
      .join(' ')
  const pic = it.photo ? 'Gerastertes Foto' + (it.photo.caption ? ': ' + it.photo.caption : '') + '. ' : ''
  return (pic + ['Kurz-News', it.pre, it.title, it.lead].filter(Boolean).join('. ') + '.').replace(
    /\.\./g,
    '.'
  )
}

export function newsFileName(mode: NewsMode, index: number): string {
  return `kurz-news-${mode}-${String(index + 1).padStart(2, '0')}.png`
}

// ---------------------------------------------------------------- drawing

export interface NewsPalette {
  bg: string
  dark: string
  accent: string
}

export interface NewsDraw {
  pal: NewsPalette
  /** A bold raster style is chosen: the dots on slides without a photo are large too. */
  bold?: boolean
  /** Paints the item's photo rastered into the rectangle; false when there is none or not loaded. */
  photo: (item: NewsItem, x: number, y: number, w: number, h: number) => boolean
  /** Story: room kept free at the top and bottom (formats.ts `formatInset`). */
  inset?: Inset
}

type Ctx = CanvasRenderingContext2D

/**
 * The largest size between `max` and `min` at which the whole text fits the box, height and width
 * (the longest word too: «Nationalratskandidat*innen»). A text too long even for `min` gets smaller
 * still, down to 20 px, before a word is lost.
 */
export function fit(
  ctx: Ctx,
  text: string,
  weight: string,
  w: number,
  h: number,
  max: number,
  min: number,
  lh: number
): { size: number; lines: string[] } {
  for (let size = max; size >= Math.min(min, 20); size -= 2) {
    ctx.font = `${weight} ${size}px Roboto, sans-serif`
    const l = wrapLines(ctx, text, w) as string[]
    if (l.length * size * lh <= h && l.every((x) => ctx.measureText(x).width <= w)) return { size, lines: l }
  }
  return fitText(ctx, text, weight, w, h, min, min, lh) as { size: number; lines: string[] }
}

function lines(ctx: Ctx, f: { size: number; lines: string[] }, x: number, y: number, lh: number) {
  f.lines.forEach((l, i) => ctx.fillText(l, x, y + f.size * (0.86 + i * lh)))
  return f.lines.length * f.size * lh
}

const TEXT_MAX = 44
const TEXT_LH = 1.42

/** Where the text of a text slide stands: below the title on its first page, at the top on the next ones. */
function textGeometry(ctx: Ctx, it: NewsItem, page: number, W: number, H: number, inset?: Inset) {
  const pad = 72,
    T = inset?.top ?? 0,
    B = H - (inset?.bottom ?? 0)
  const titleY = T + pad + 100
  const title = page === 0 ? fit(ctx, it.title, '900', W - pad * 2 - 120, 220, 64, 40, 1.1) : null
  const y = title ? titleY + title.lines.length * title.size * 1.1 + 90 : T + pad + 170
  return { title, titleY, y, h: B - y - pad - 90 }
}

/** The text of an item set into as many slides as it needs in this format. */
export function newsTextFlow(ctx: Ctx, it: NewsItem, W = NEWS_W, H = NEWS_H, inset?: Inset): Flow {
  const first = textGeometry(ctx, it, 0, W, H, inset),
    next = textGeometry(ctx, it, 1, W, H, inset)
  return flowText(
    (t, size) => {
      ctx.font = `500 ${size}px Roboto, sans-serif`
      return ctx.measureText(t).width
    },
    it.text,
    (page) => ({ w: W - 144, h: page === 0 ? first.h : next.h }),
    { max: TEXT_MAX, lh: TEXT_LH }
  )
}

/** Draws one slide, 1080 × 1350 by default (any social format; see formats.ts). */
export function drawNewsSlide(ctx: Ctx, s: NewsSlide, d: NewsDraw, W = NEWS_W, H = NEWS_H) {
  const P = d.pal,
    pad = 72
  // Story: text and logo keep out of Instagram's bars; backgrounds still fill the frame.
  const T = d.inset?.top ?? 0,
    B = H - (d.inset?.bottom ?? 0)
  ctx.clearRect(0, 0, W, H)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  if (s.type === 'cover' || s.type === 'end') {
    ctx.fillStyle = P.dark
    ctx.fillRect(0, 0, W, H)
    dotField(ctx, 0, B - (B - T) * 0.36, W, H - B + (B - T) * 0.36, P.accent, d.bold ? 90 : 40, 0.1, 1.05)
    drawLogo(ctx, pad, T + pad, 120, '#000000', '#FFFFFF')
    let y = T + Math.min(330, Math.round((B - T) * 0.25))
    y += boxLines(ctx, ['Kurz-News'], pad - 14, y, 64, '900', P.accent, '#FFFFFF') + 40
    ctx.fillStyle = P.bg
    if (s.type === 'cover') {
      const f = fit(ctx, 'Die Woche in Basel', '900', W - pad * 2, 260, 120, 72, 1.04)
      y += lines(ctx, f, pad, y, 1.04) + 30
      boxLines(ctx, [s.range], pad - 14, y, 40, '700', P.bg, P.dark)
      ctx.font = '700 36px Roboto, sans-serif'
      ctx.fillStyle = P.bg
      ctx.fillText(`${s.count} Meldungen zum Durchwischen →`, pad, y + 120)
    } else {
      const f = fit(ctx, 'Alle Kurz-News auf bajour.ch', '900', W - pad * 2, 300, 104, 64, 1.06)
      y += lines(ctx, f, pad, y, 1.06) + 40
      boxLines(ctx, ['Link in Bio'], pad - 14, y, 44, '700', P.bg, P.dark)
    }
    return
  }
  const it = s.item
  ctx.fillStyle = P.bg
  ctx.fillRect(0, 0, W, H)
  if (s.type === 'text') {
    const g = textGeometry(ctx, it, s.page, W, H, d.inset)
    drawLogo(ctx, W - pad - 96, T + pad, 96, '#000000', '#FFFFFF')
    ctx.fillStyle = P.dark
    ctx.font = '700 30px Roboto, sans-serif'
    ctx.fillText(it.pre.toUpperCase(), pad, T + pad + 60)
    if (g.title) {
      ctx.fillStyle = '#1A1A1A'
      ctx.font = `900 ${g.title.size}px Roboto, sans-serif`
      lines(ctx, g.title, pad, g.titleY, 1.1)
    }
    ctx.fillStyle = P.accent
    ctx.fillRect(pad, g.y - 50, 120, 10)
    const size = s.size ?? TEXT_MAX
    const body = fit(ctx, s.text, '500', W - pad * 2, g.h, size, Math.min(size, MIN_TEXT), TEXT_LH)
    ctx.fillStyle = '#1A1A1A'
    lines(ctx, body, pad, g.y, TEXT_LH)
    ctx.font = '700 30px Roboto, sans-serif'
    ctx.fillStyle = P.dark
    const last = s.page === s.pages - 1
    ctx.fillText(last ? 'Mehr auf bajour.ch' : 'Weiter auf der nächsten Slide →', pad, B - pad)
    if (s.pages > 1) {
      ctx.textAlign = 'right'
      ctx.fillText(`${s.page + 1}/${s.pages}`, W - pad, B - pad)
      ctx.textAlign = 'left'
    }
    return
  }
  // A news item: picture strip on top when there is a photo, else the raster motif.
  // On a story the picture also fills the strip behind the top bar.
  const photoH = T + Math.min(560, Math.round((B - T) * 0.42))
  const has = !!it.photo && d.photo(it, 0, 0, W, photoH)
  let y: number
  if (has) {
    creditTag(
      ctx,
      it.photo?.credit ? 'Foto: ' + it.photo.credit : it.photo?.own ? 'Foto: Credit fehlt' : '',
      0,
      photoH
    )
    drawLogo(ctx, W - pad - 96, T + pad - 20, 96, '#000000', '#FFFFFF')
    y = photoH + 60
  } else {
    drawLogo(ctx, W - pad - 96, T + pad, 96, '#000000', '#FFFFFF')
    if (d.bold) dotRows(ctx, 0, B - 300, W, H - B + 300, P.accent, 60)
    else dotRows(ctx, 0, B - 300, W, H - B + 300, P.accent, 30)
    y = T + pad + 150
  }
  const label = s.total > 1 ? `Kurz-News ${s.index + 1}/${s.total}` : 'Kurz-News'
  boxLines(ctx, [label], pad - 14, T + pad - 20, 40, '900', P.accent, '#FFFFFF')
  if (it.pre) {
    ctx.fillStyle = P.dark
    ctx.font = '700 32px Roboto, sans-serif'
    ctx.fillText(it.pre.toUpperCase(), pad, y)
    y += 30
  }
  const bottom = has ? B - pad : B - 330
  const tf = fit(ctx, it.title, '900', W - pad * 2, (bottom - y) * 0.55, has ? 80 : 104, 46, 1.08)
  ctx.fillStyle = '#1A1A1A'
  y += lines(ctx, tf, pad, y, 1.08) + 34
  if (it.lead) {
    const lf = fit(ctx, it.lead, '500', W - pad * 2, bottom - y, 44, 28, 1.32)
    ctx.fillStyle = '#1A1A1A'
    lines(ctx, lf, pad, y, 1.32)
  }
}
