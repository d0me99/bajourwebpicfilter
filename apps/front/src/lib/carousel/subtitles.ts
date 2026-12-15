// Subtitles in the Rasterfilm look. The transcript comes from Premiere («Speech to Text»), Canva or
// any other tool as an SRT or WebVTT file; this module reads it, lets the editor fix the text and
// draws each cue on a transparent frame, which the generator writes as a .mov (PNG frames, alpha)
// to lay over the video, or back out as a clean SRT. No speech recognition happens here.

export interface Cue {
  /** Seconds. */
  start: number
  end: number
  text: string
}

export const SUB_FPS = 25

/** «00:01:02,345», «00:01:02.345», «01:02.345» → seconds; null when it is no time. */
export function parseTime(raw: string): number | null {
  const m = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?\s*$/.exec(raw)
  if (!m) return null
  const h = Number(m[1] ?? 0),
    min = Number(m[2]),
    s = Number(m[3]),
    ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0
  if (min > 59 || s > 59) return null
  return h * 3600 + min * 60 + s + ms / 1000
}

const TIMING = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/

/** Removes markup: <i>, <c.x>, <00:00:01.000> karaoke stamps, {\an8} positions. */
function clean(line: string): string {
  return line
    .replace(/<[^>]*>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

/**
 * The cues of an SRT or WebVTT text, sorted by start. Index lines, the WEBVTT header, NOTE and
 * STYLE blocks and cue settings («align:start») are ignored; empty cues are left out.
 */
export function parseSubtitles(text: string): Cue[] {
  const lines = String(text || '')
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  const out: Cue[] = []
  let cur: Cue | null = null
  let body: string[] = []
  const flush = () => {
    if (cur) {
      const t = body.map(clean).filter(Boolean).join('\n')
      if (t && cur.end > cur.start) out.push({ ...cur, text: t })
    }
    cur = null
    body = []
  }
  for (const line of lines) {
    const m = TIMING.exec(line)
    if (m) {
      flush()
      const a = parseTime(m[1] ?? ''),
        b = parseTime(m[2] ?? '')
      if (a !== null && b !== null) cur = { start: a, end: b, text: '' }
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    if (cur) body.push(line)
  }
  flush()
  return out.sort((x, y) => x.start - y.start)
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** Seconds → «00:01:02,345». */
export function srtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000))
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

/** «1:02,3» for the editor's list. */
export function shortTime(sec: number): string {
  const s = Math.max(0, sec)
  const m = Math.floor(s / 60)
  return `${m}:${pad(Math.floor(s % 60))},${Math.floor((s * 10) % 10)}`
}

/** The cues as an SRT file, each text broken into at most two lines of `maxChars`. */
export function toSrt(cues: Cue[], maxChars = 42): string {
  return cues
    .filter((c) => c.text.trim())
    .map(
      (c, i) =>
        `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${splitLines(c.text, maxChars).join('\n')}\n`
    )
    .join('\n')
}

/**
 * Breaks a cue into lines of at most `maxChars` characters, two lines balanced around the middle
 * («Das ist ein | langer Satz»); a text too long for two lines gets more lines.
 */
export function splitLines(text: string, maxChars: number): string[] {
  const words = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  const flat = words.join(' ')
  if (!flat) return []
  if (flat.length <= maxChars) return [flat]
  if (flat.length <= maxChars * 2 + 1) {
    // The split nearest the middle where both halves fit.
    let best = -1,
      bestD = Infinity
    let at = 0
    for (let i = 0; i < words.length - 1; i++) {
      at += (words[i] ?? '').length + (i ? 1 : 0)
      const left = at,
        right = flat.length - at - 1
      if (left <= maxChars && right <= maxChars && Math.abs(left - right) < bestD) {
        best = i
        bestD = Math.abs(left - right)
      }
    }
    if (best >= 0) return [words.slice(0, best + 1).join(' '), words.slice(best + 1).join(' ')]
  }
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    if (line && line.length + 1 + w.length > maxChars) {
      lines.push(line)
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  if (line) lines.push(line)
  return lines
}

/** The cue shown at `t`, or -1. */
export function cueAt(cues: Cue[], t: number): number {
  return cues.findIndex((c) => t >= c.start && t < c.end)
}

/** Length of the clip: the end of the last cue. */
export function subtitleDuration(cues: Cue[]): number {
  return cues.reduce((m, c) => Math.max(m, c.end), 0)
}

/** For every frame the index of its cue (-1: empty), so equal frames are drawn and encoded once. */
export function subtitleFrames(cues: Cue[], fps = SUB_FPS, from = 0, to = subtitleDuration(cues)): number[] {
  const n = Math.max(0, Math.round((to - from) * fps))
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(cueAt(cues, from + (i + 0.5) / fps))
  return out
}

/** Cues the editor should look at: too long to read, or too short on screen. */
export function cueWarnings(cues: Cue[], maxChars: number): string[] {
  const out: string[] = []
  cues.forEach((c, i) => {
    const n = splitLines(c.text, maxChars).length
    if (n > 2) out.push(`Untertitel ${i + 1} hat ${n} Zeilen: besser in zwei teilen.`)
    const cps = c.text.length / Math.max(0.1, c.end - c.start)
    if (cps > 25) out.push(`Untertitel ${i + 1} ist sehr schnell (${Math.round(cps)} Zeichen pro Sekunde).`)
  })
  cues.forEach((c, i) => {
    const next = cues[i + 1]
    if (next && next.start < c.end - 0.01) out.push(`Untertitel ${i + 1} und ${i + 2} überlappen sich.`)
  })
  return out
}

export type SubStyle = 'balken' | 'raster'
export const SUB_STYLES: { id: SubStyle; name: string; hint: string }[] = [
  {
    id: 'balken',
    name: 'Balken',
    hint: 'Jede Zeile auf ihrem eigenen Farbbalken, wie die Titel im Carousel.'
  },
  { id: 'raster', name: 'Punktkante', hint: 'Balken, der links und rechts in Rasterpunkte ausläuft.' }
]
export type SubPlace = 'unten' | 'mitte'

/** Frame sizes: reels 9:16, landscape video 16:9. */
export const SUB_FORMATS = [
  { id: '916', label: 'Reel 9:16', w: 1080, h: 1920 },
  { id: '169', label: 'Video 16:9', w: 1920, h: 1080 }
]

/** Characters per line that fit the frame at the subtitle size. */
export function subMaxChars(W: number, H: number): number {
  return W > H ? 42 : 30
}

export interface SubSpec {
  style: SubStyle
  place: SubPlace
  bg: string
  fg: string
}

/**
 * Draws one cue on a cleared, transparent W × H canvas. 9:16 keeps above the reel's caption and
 * buttons (bottom 25 %, right 15 %); 16:9 stays inside the title-safe area (10 % from the bottom).
 */
export function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  spec: SubSpec,
  W: number,
  H: number
) {
  ctx.clearRect(0, 0, W, H)
  const wide = W > H
  const s = Math.min(W, H) / 1080
  const size = Math.round((wide ? 50 : 56) * s)
  const maxW = wide ? W * 0.8 : W * 0.78
  const cx = wide ? W / 2 : W * 0.46
  let fs = size
  const lines = splitLines(text, subMaxChars(W, H))
  if (!lines.length) return
  ctx.font = `700 ${fs}px Roboto, sans-serif`
  while (fs > size * 0.7 && lines.some((l) => ctx.measureText(l).width > maxW)) {
    fs -= 2
    ctx.font = `700 ${fs}px Roboto, sans-serif`
  }
  const lh = Math.round(fs * 1.42),
    padX = Math.round(fs * 0.4)
  const block = lines.length * lh
  const bottom = spec.place === 'mitte' ? H / 2 + block / 2 : wide ? H * 0.9 : H * 0.72
  const top = bottom - block
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  lines.forEach((l, i) => {
    const w = Math.min(maxW, ctx.measureText(l).width) + padX * 2
    const y = top + i * lh
    const x = cx - w / 2
    ctx.fillStyle = spec.bg
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), lh)
    if (spec.style === 'raster') {
      // Dots growing towards the bar on both sides, in the bar's colour.
      const cell = Math.max(6, Math.round(lh / 6))
      const cols = 6
      for (let k = 0; k < cols; k++) {
        const r = (cell / 2) * ((k + 1) / (cols + 1)) * 1.15
        for (let row = 0; row < Math.round(lh / cell); row++) {
          const yy = y + row * cell + cell / 2
          for (const xx of [x - (cols - k) * cell + cell / 2, x + w + (cols - k - 1) * cell + cell / 2]) {
            ctx.beginPath()
            ctx.arc(xx, yy, r, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
    }
    ctx.fillStyle = spec.fg
    ctx.fillText(l, cx, y + lh / 2 + fs * 0.04, maxW)
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}
