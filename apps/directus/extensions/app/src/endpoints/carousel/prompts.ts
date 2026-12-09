// Prompts and answer validation for the carousel tool. Pure functions, so they can
// be tested without a network call.

export class EmptyMaterialError extends Error {
  constructor() {
    super('No article text to work from')
    this.name = 'EmptyMaterialError'
  }
}

export class InvalidAnswerError extends Error {
  constructor(what: string) {
    super(`Claude answer has no usable ${what}`)
    this.name = 'InvalidAnswerError'
  }
}

const MAX_BODY = 12000

export interface SlideMaterial {
  pre?: string
  title?: string
  lead?: string
  body?: string
  /** Titled sections of a listicle: one slide each. */
  sections?: SlideSection[]
}

export const SLIDES_SYSTEM_PROMPT =
  'Du schreibst Slides für ein Instagram-Carousel von Bajour, einem Basler Online-Magazin. ' +
  'Nutze nur Fakten aus dem Material und erfinde nichts dazu. Schweizer Rechtschreibung: immer ss, nie ß. ' +
  'Titel und Lead stehen schon auf der Titelslide: Wiederhole sie nicht. Die Slides erzählen den Inhalt des ' +
  'Artikeltexts nach, Schritt für Schritt: konkrete Fakten, Zahlen, Orte, Beispiele und Aussagen aus dem Text. ' +
  'Schreibe 4 bis 7 Slides. Jede Slide ist ein eigenständiger, kurzer Satz oder zwei, höchstens 160 Zeichen. ' +
  'Wenn das Material Abschnitte nennt, schreibe genau eine Slide pro Abschnitt, in derselben Reihenfolge, und ' +
  'gib bei heads den Abschnittstitel kurz wieder (höchstens 40 Zeichen); sonst lass heads leer. ' +
  'Keine Hashtags und keine Emojis in den Slides. Schreibe zusätzlich eine Caption für den Post, höchstens ' +
  '600 Zeichen, mit dem Hinweis «Link in Bio» und 3 bis 5 passenden Hashtags am Schluss. ' +
  'Antworte nur mit JSON in dieser Form: {"slides":["…","…"],"heads":["…","…"],"caption":"…"}'

export interface SlideSection {
  title?: string
  text?: string
}

export function buildSlidesPrompt(m: SlideMaterial): string {
  const lead = (m.lead ?? '').trim()
  const body = (m.body ?? '').trim()
  const sections = (m.sections ?? [])
    .filter((x) => (x.title ?? '').trim() !== '')
    .slice(0, 12)
  if (lead === '' && body === '' && sections.length === 0)
    throw new EmptyMaterialError()
  const parts = [
    `Rubrik: ${(m.pre ?? '').trim()}`,
    `Titel: ${(m.title ?? '').trim()}`,
    lead ? `Lead: ${lead}` : ''
  ]
  if (sections.length) {
    parts.push(
      `\nAbschnitte (${sections.length}, je eine Slide):\n` +
        sections
          .map(
            (x, i) =>
              `${i + 1}. ${(x.title ?? '').trim()}\n${(x.text ?? '').trim().slice(0, 1200)}`
          )
          .join('\n\n')
    )
  } else if (body) {
    parts.push(`\nArtikeltext:\n${body.slice(0, MAX_BODY)}`)
  }
  return parts.filter(Boolean).join('\n')
}

export interface SlidesAnswer {
  slides: string[]
  /** Short heading per slide (listicles), '' where there is none. */
  heads: string[]
  caption: string
}

export function parseSlides(answer: unknown): SlidesAnswer {
  const o = answer as {
    slides?: unknown
    heads?: unknown
    caption?: unknown
  } | null
  const rawSlides = Array.isArray(o?.slides) ? o.slides : []
  const rawHeads = Array.isArray(o?.heads) ? o.heads : []
  const slides: string[] = []
  const heads: string[] = []
  rawSlides.forEach((x, i) => {
    const text = String(x ?? '')
      .trim()
      .slice(0, 240)
    if (!text || slides.length === 12) return
    slides.push(text)
    heads.push(
      String(rawHeads[i] ?? '')
        .trim()
        .slice(0, 60)
    )
  })
  if (slides.length === 0) throw new InvalidAnswerError('slides')
  return {
    slides,
    heads,
    caption:
      typeof o?.caption === 'string' ? o.caption.trim().slice(0, 2200) : ''
  }
}

export const QUOTES_SYSTEM_PROMPT =
  'Du bekommst einen Artikel von Bajour, einem Basler Online-Magazin. Finde bis zu 4 direkte Zitate von Personen, ' +
  'die für ein Instagram-Carousel taugen: aussagekräftig, höchstens 250 Zeichen. Übernimm jedes Zitat wortwörtlich ' +
  'aus dem Text, ohne etwas zu ändern oder zu kürzen, und setze es in «». Gib bei author an, wer spricht, mit Name ' +
  'und Funktion so, wie es im Text steht. Wenn der Text die Person nicht nennt, lass author leer. Erfinde nichts. ' +
  'Antworte nur mit JSON in dieser Form: {"quotes":[{"text":"«…»","author":"…"}]}'

export function buildQuotesPrompt(body: string): string {
  const text = (body ?? '').trim()
  if (text === '') throw new EmptyMaterialError()
  return text.slice(0, MAX_BODY)
}

/** Quote text without its outer quotation marks. */
export function bareQuote(text: string): string {
  return String(text ?? '')
    .trim()
    .replace(/^[«"„“]\s*/, '')
    .replace(/\s*[»"“”]$/, '')
}

/** Comparable form: lower case, no quotation marks, single spaces. */
export function normText(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[«»‹›"„“”'’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface Quote {
  text: string
  author: string
}

/**
 * Keeps only quotes that stand word for word in the article. A model can paraphrase
 * while claiming to quote; a quote that is not in the text must never reach a slide.
 */
export function parseQuotes(
  answer: unknown,
  body: string
): { quotes: Quote[]; dropped: number } {
  const raw = (answer as { quotes?: unknown } | null)?.quotes
  const items = Array.isArray(raw) ? raw : []
  const haystack = normText(body)
  const seen = new Set<string>()
  const quotes: Quote[] = []
  for (const item of items) {
    const q = item as { text?: unknown; author?: unknown } | null
    const bare = bareQuote(String(q?.text ?? ''))
    const key = normText(bare)
    if (key.length <= 15 || !haystack.includes(key) || seen.has(key)) continue
    seen.add(key)
    quotes.push({
      text: `«${bare}»`,
      author: String(q?.author ?? '')
        .trim()
        .slice(0, 120)
    })
    if (quotes.length === 4) break
  }
  return { quotes, dropped: items.length - quotes.length }
}

export const DETECT_PROMPT =
  'You are given one press photo from a Swiss local news site. Find (a) every clearly visible human face, at most 4, ' +
  'largest first, and (b) up to 2 visually striking details that are not faces and help tell the story (for example ' +
  'a sign, hands, an object, a lettering). Do not identify people. Reply with only JSON in this shape: ' +
  '{"regions":[{"kind":"gesicht","label":"Gesicht links","x":0.21,"y":0.40,"w":0.15,"h":0.28}]}. kind is "gesicht" ' +
  'for faces and "motiv" for details. label is 1 to 3 German words describing position or object, never a name. ' +
  'x and y are the top-left corner, w and h the size, all as fractions from 0 to 1 of the image width and height. ' +
  'Face boxes go tightly from forehead to chin. If there is nothing, reply {"regions":[]}.'

export interface Region {
  kind: 'gesicht' | 'motiv'
  label: string
  x: number
  y: number
  w: number
  h: number
}

const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0

/** Regions as fractions 0..1 inside the picture, faces first, at most six. */
export function parseRegions(answer: unknown): Region[] {
  const o = answer as { regions?: unknown } | unknown[] | null
  const items = Array.isArray(o)
    ? o
    : Array.isArray((o as { regions?: unknown })?.regions)
      ? (o as { regions: unknown[] }).regions
      : []
  const out: Region[] = []
  for (const item of items) {
    if (out.length === 6) break
    const r = (item ?? {}) as Record<string, unknown>
    const x = clamp01(Number(r['x']))
    const y = clamp01(Number(r['y']))
    const w = Math.min(1 - x, clamp01(Number(r['w'])))
    const h = Math.min(1 - y, clamp01(Number(r['h'])))
    if (!(w > 0.01 && h > 0.01)) continue
    out.push({
      kind: r['kind'] === 'gesicht' ? 'gesicht' : 'motiv',
      label: String(r['label'] ?? '').slice(0, 40),
      x,
      y,
      w,
      h
    })
  }
  return out.sort(
    (a, b) => (a.kind === 'gesicht' ? 0 : 1) - (b.kind === 'gesicht' ? 0 : 1)
  )
}

const IMAGE_DATA_URL =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/

/** Splits a data: URL from the browser; null if it is not a small base64 picture. */
export function parseImageDataUrl(
  value: unknown,
  maxBytes = 1_500_000
): {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp'
  data: string
} | null {
  if (typeof value !== 'string') return null
  const m = value.match(IMAGE_DATA_URL)
  if (!m?.[1] || !m[2]) return null
  if ((m[2].length * 3) / 4 > maxBytes) return null
  return {
    mediaType: m[1] as 'image/jpeg' | 'image/png' | 'image/webp',
    data: m[2]
  }
}
