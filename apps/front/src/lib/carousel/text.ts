// Text helpers of the carousel generator that need no AI. Pure functions.

/** The sentences of a text, in order. */
export function sentences(text: string): string[] {
  return (
    String(text ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      // A sentence ends at . ! ? or », but not after a number ("23. Februar") or a
      // common abbreviation ("St. Alban", "Dr. Muster").
      .split(
        /(?<=[.!?»])(?<!\b\d{1,4}\.)(?<!\b(?:St|Dr|Prof|Nr|ca|bzw|vgl|Hr|Fr|Mio|Mia|Mrd)\.)\s+(?=[A-ZÄÖÜ«])/
      )
      .map((p) => p.trim())
      .filter(Boolean)
  )
}

/** Splits a lead into slide-sized chunks: sentences grouped up to ~140 characters, at most four. */
export function splitLead(text: string): string[] {
  const parts = sentences(text)
  const out: string[] = []
  let cur = ''
  for (const raw of parts) {
    const p = raw.trim()
    if (!p) continue
    if (cur && `${cur} ${p}`.length > 140) {
      out.push(cur)
      cur = p
    } else {
      cur = cur ? `${cur} ${p}` : p
    }
  }
  if (cur) out.push(cur)
  return out.slice(0, 4)
}

export function fallbackCaption(article: { title: string; lead: string; pre: string }): string {
  const tag = String(article.pre || 'News').replace(/[^A-Za-zÄÖÜäöü0-9]/g, '')
  const lead = article.lead ? `${article.lead}\n\n` : ''
  return `${article.title}\n\n${lead}Den ganzen Artikel findest du auf bajour.ch, Link in Bio.\n\n#Basel #Bajour${tag ? ` #${tag}` : ''}`
}

export function creditText(credit: string): string {
  const c = String(credit ?? '').trim()
  if (!c) return 'Foto: Credit fehlt'
  return (/collage/i.test(c) ? 'Bild: ' : 'Foto: ') + c
}

/** Quote text without its outer quotation marks (the slide draws its own). */
export function bareQuote(text: string): string {
  return String(text ?? '')
    .trim()
    .replace(/^[«"„“]\s*/, '')
    .replace(/\s*[»"“”]$/, '')
}

export function normText(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[«»‹›"„“”'’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Direct quotes without AI: anything in guillemets long enough to be a statement. */
export function findQuotes(body: string): { text: string; author: string }[] {
  const out: { text: string; author: string }[] = []
  const re = /«([^«»]{35,280})»/g
  let m: RegExpExecArray | null
  while ((m = re.exec(String(body ?? ''))) && out.length < 6) {
    out.push({ text: `«${(m[1] ?? '').trim()}»`, author: '' })
  }
  return out
}

/** Credit line for the caption: every credit once, and a note when one is missing. */
export function creditLine(credits: (string | null | undefined)[]): string {
  const seen: string[] = []
  let missing = false
  for (const raw of credits) {
    const c = String(raw ?? '').trim()
    if (!c) missing = true
    else if (!seen.includes(c)) seen.push(c)
  }
  if (!seen.length && !missing) return ''
  return (
    (seen.length > 1 ? 'Fotos: ' : 'Foto: ') +
    seen.join(', ') +
    (missing ? (seen.length ? ', ' : '') + '(Credit fehlt)' : '')
  )
}

/** File name of a saved slide, e.g. `bajour-carousel-bankverein-1.png`. */
export function slideFileName(pre: string, index: number): string {
  const base = String(pre || 'artikel')
    .toLowerCase()
    .replace(/[^a-z0-9äöü]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `bajour-carousel-${base || 'artikel'}-${index + 1}.png`
}

/** Paragraphs of an article body; short lines (sub-headings) are left out. */
export function paragraphs(body: string): string[] {
  return String(body ?? '')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 60)
}

/** Whole sentences up to `max` characters; one over-long sentence is cut at a word. */
export function shortenTo(text: string, max: number): string {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= max) return clean
  const sentences = clean.split(
    /(?<=[.!?»])(?<!\b\d{1,4}\.)(?<!\b(?:St|Dr|Prof|Nr|ca|bzw|vgl|Hr|Fr|Mio|Mia|Mrd)\.)\s+(?=[A-ZÄÖÜ«])/
  )
  let out = ''
  for (const s of sentences) {
    if (`${out} ${s}`.trim().length > max) break
    out = `${out} ${s}`.trim()
  }
  if (out) return out
  const cut = clean.slice(0, max - 2)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[,;:–-]+$/, '') + ' …'
}

export interface SectionInput {
  title: string
  text: string
  photo: number
}

export interface SlideTexts {
  texts: string[]
  heads: string[]
  /** Photo per slide index (listicles), else empty. */
  pick: Record<number, number>
}

/**
 * Slide texts without AI. A listicle gets one slide per section with its title and
 * picture; any other article gets the lead plus the opening of its first paragraphs,
 * so the slides carry content from the article text, not only title and lead.
 */
export function slidesFromArticle(a: {
  lead: string
  body: string
  sections?: SectionInput[]
  listicle?: boolean
}): SlideTexts {
  if (a.listicle && a.sections?.length) {
    const items = a.sections.filter((s) => s.photo >= 0).slice(0, 10)
    const pick: Record<number, number> = {}
    items.forEach((s, i) => (pick[i] = s.photo))
    return {
      texts: items.map((s) => shortenTo(paragraphs(s.text)[0] ?? s.text, 170) || s.title),
      heads: items.map((s) => s.title),
      pick
    }
  }
  const texts: string[] = []
  if (a.lead) texts.push(shortenTo(a.lead, 170))
  for (const p of paragraphs(a.body)) {
    if (texts.length >= 5) break
    const t = shortenTo(p, 170)
    if (t && !texts.includes(t)) texts.push(t)
  }
  if (!texts.length) texts.push('Text der ersten Slide hier eingeben.')
  return { texts, heads: texts.map(() => ''), pick: {} }
}

/** WCAG relative luminance of an sRGB colour (0–255 channels). */
export function luminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio between two luminances, 1–21. */
export function contrastRatio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h
  const n = parseInt(full.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * The candidate colour that reads best on the given RGBA pixels (row width `width`).
 * A raster is read the way the eye sees it: its dots blend, so the pixels are first
 * averaged into blocks about the size of a letter stroke (in linear light, which is
 * how halftone dots mix). A colour is then scored by the contrast it keeps on its
 * weakest tenth of those blocks; the average contrast only breaks ties.
 */
export function bestTextColor(
  pixels: ArrayLike<number>,
  width: number,
  candidates: string[],
  block = 24
): string {
  const first = candidates[0]
  if (first === undefined) throw new Error('no candidates')
  const height = Math.floor(pixels.length / 4 / Math.max(1, width))
  const lums: number[] = []
  for (let by = 0; by < height; by += block) {
    for (let bx = 0; bx < width; bx += block) {
      let sum = 0
      let n = 0
      for (let y = by; y < Math.min(by + block, height); y++) {
        for (let x = bx; x < Math.min(bx + block, width); x++) {
          const i = (y * width + x) * 4
          sum += luminance(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0)
          n++
        }
      }
      if (n) lums.push(sum / n)
    }
  }
  if (!lums.length) return first
  let best = first
  let bestScore = -1
  let bestMean = -1
  for (const c of candidates) {
    const [r, g, b] = hexToRgb(c)
    const lc = luminance(r, g, b)
    const ratios = lums.map((l) => contrastRatio(lc, l)).sort((x, y) => x - y)
    const score = ratios[Math.floor(ratios.length * 0.1)] ?? 1
    const mean = ratios.reduce((s, x) => s + x, 0) / ratios.length
    if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && mean > bestMean)) {
      best = c
      bestScore = score
      bestMean = mean
    }
  }
  return best
}

// --- Frage des Tages ------------------------------------------------------------

export interface PollAnswer {
  answer: string
  votes: number
}

/**
 * Whole percentages of the votes that add up to exactly 100 (largest remainder), so a
 * slide never shows 81 % and 20 %. All zero when nobody has voted.
 */
export function pollShares(answers: PollAnswer[]): number[] {
  const total = answers.reduce((s, a) => s + Math.max(0, a.votes), 0)
  if (total === 0) return answers.map(() => 0)
  const exact = answers.map((a) => (Math.max(0, a.votes) * 100) / total)
  const shares = exact.map(Math.floor)
  let left = 100 - shares.reduce((s, x) => s + x, 0)
  const order = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest)
  for (const { i } of order) {
    if (left <= 0) break
    shares[i] = (shares[i] ?? 0) + 1
    left--
  }
  return shares
}

/**
 * The context of the question as at most `slides` slide texts of whole sentences; a sentence longer
 * than `max` stays whole (the slide makes the type smaller).
 */
export function contextSlides(context: string, slides = 2, max = 240): string[] {
  const out: string[] = []
  let cur = ''
  for (const s of sentences(context)) {
    if (cur && (cur + ' ' + s).length > max) {
      out.push(cur)
      cur = ''
      if (out.length === slides) break
    }
    cur = cur ? cur + ' ' + s : s
  }
  if (cur && out.length < slides) out.push(cur)
  return out
}

/** Caption for a «Frage des Tages» carousel: question, current result, call to join. */
export function pollCaption(question: string, answers: PollAnswer[]): string {
  const shares = pollShares(answers)
  const total = answers.reduce((s, a) => s + Math.max(0, a.votes), 0)
  const result = total
    ? 'Bisher: ' + answers.map((a, i) => `${shares[i]} % ${a.answer}`).join(', ') + ` (${total} Stimmen).`
    : ''
  return [
    question,
    result,
    'Stimm ab und diskutiere mit auf bajour.ch – Link in der Bio.',
    '#FrageDesTages #Basel #Bajour'
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Up to two initials of a name for a monogram: «Herbert Blaser» → «HB». */
export function initials(name: string): string {
  const words = String(name ?? '')
    .split(/[\s\-_.]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
  const letters = words.length >= 2 ? [words[0], words[words.length - 1]] : words.length ? [words[0]] : []
  return letters
    .map((w) => (w ?? '').charAt(0).toUpperCase())
    .join('')
    .slice(0, 2)
}

const MONTHS = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember'

/**
 * One striking figure from a text for a big number on a slide: a date («28. Februar»),
 * else a share («30 %»), with the sentence it comes from. Null when there is none.
 */
export function keyFact(text: string): { big: string; sentence: string } | null {
  const all = sentences(text)
  const patterns: [RegExp, (m: RegExpMatchArray) => string][] = [
    [new RegExp(`\\b(\\d{1,2})\\.\\s?(${MONTHS})\\b`), (m) => `${m[1]}. ${m[2]}`],
    [/\b(\d{1,3}(?:[.,]\d)?)\s?(?:Prozent|%)/, (m) => `${m[1]} %`]
  ]
  for (const [re, fmt] of patterns) {
    for (const s of all) {
      const m = s.match(re)
      if (m) return { big: fmt(m), sentence: s }
    }
  }
  return null
}

/**
 * How many of `cells` dots each answer gets in a dot grid of the vote: the shares,
 * so the grid and the printed percentages always agree.
 */
export function dotGrid(answers: PollAnswer[], cells = 100): number[] {
  const shares = pollShares(answers)
  if (cells === 100) return shares
  return shares.map((s) => Math.round((s * cells) / 100))
}

// --- Alt text --------------------------------------------------------------------

export interface AltInput {
  kind: string
  text: string
  head?: string
  author?: string
  /** Dachzeile of the post. */
  pre?: string
  /** The photo on the slide, if any. */
  photo?: { caption?: string; portrait?: boolean } | null
  /** Cover of a «Frage des Tages»: the question mark filled with the photo. */
  frage?: boolean
  fact?: string
  /** The sentence printed under the big fact. */
  factSentence?: string
  /** Reader rating of an answer: mean stars and how many rated. */
  rating?: number
  ratings?: number
  /** Poll answers (result and end slide of a «Frage des Tages»). */
  answers?: PollAnswer[]
  /** The stance word on an answer slide. */
  stance?: string
  /** A quote that goes on over several slides: which part this is, from 1. */
  part?: number
  parts?: number
  /** An answer shortened by the editor; the slide says where to find the whole one. */
  cut?: boolean
}

const tidy = (t: string | undefined): string =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()
const sentence = (t: string): string => (t === '' || /[.!?»…]$/.test(t) ? t : `${t}.`)

/**
 * A description of one slide for people who cannot see it (alt text on Instagram,
 * LinkedIn, …): what the picture shows, then every word on the slide.
 */
export function altText(s: AltInput): string {
  const text = tidy(s.text)
  const head = tidy(s.head)
  // A caption that only repeats the slide's own text says nothing new.
  const rawCaption = tidy(s.photo?.caption)
  const caption =
    rawCaption && !normText(text).includes(normText(rawCaption)) ? shortenTo(rawCaption, 120) : ''
  const photoPart = (what: string): string =>
    s.photo ? sentence(caption ? `${what}: ${caption}` : what) : ''
  const results = (answers: PollAnswer[]): string => {
    const shares = pollShares(answers)
    return answers.map((a, i) => `${shares[i]} % ${a.answer}`).join(', ')
  }
  const parts: string[] = []
  switch (s.kind) {
    case 'cover':
      parts.push(
        s.frage
          ? photoPart('Grosses Fragezeichen, gefüllt mit einem gerasterten Foto') || 'Grosses Fragezeichen.'
          : photoPart('Gerastertes Foto')
      )
      parts.push(sentence([tidy(s.pre), text].filter(Boolean).join(': ')))
      break
    case 'foto':
    case 'detail':
      parts.push(photoPart(s.kind === 'detail' ? 'Gerasterter Bildausschnitt' : 'Gerastertes Foto'))
      parts.push(sentence([head, text].filter(Boolean).join(': ')))
      break
    case 'text':
      if (s.fact) parts.push(sentence(`Gross: ${tidy(s.fact)}`), sentence(tidy(s.factSentence)))
      else parts.push(photoPart('Bildstreifen'))
      parts.push(sentence([head, text].filter(Boolean).join(': ')))
      break
    case 'zitat': {
      if (s.photo) parts.push(s.photo.portrait ? 'Gerastertes Porträt.' : photoPart('Gerastertes Foto'))
      if (s.stance) parts.push(sentence(`Position: ${tidy(s.stance)}`))
      if (head) parts.push(`Frage: ${head}`)
      const quote = text.replace(/^[«"„“]+|[»"“”]+$/g, '')
      if ((s.parts ?? 1) > 1) parts.push(`Teil ${s.part} von ${s.parts}.`)
      parts.push(`${s.author ? `Zitat von ${tidy(s.author)}` : 'Zitat'}: «${quote}»`)
      if (s.cut) parts.push('Ganze Antwort auf bajour.ch.')
      if (s.ratings) {
        const n = s.ratings === 1 ? '1 Leser*in' : `${s.ratings} Leser*innen`
        parts.push(`Bewertet von ${n}, ${Math.round(s.rating ?? 0)} von 5 Punkten.`)
      }
      break
    }
    case 'umfrage': {
      const total = (s.answers ?? []).reduce((sum, a) => sum + a.votes, 0)
      parts.push(sentence(text))
      if (s.answers?.length)
        parts.push(`Grafik aus 100 Punkten, einer pro Prozent: ${results(s.answers)}. ${total} Stimmen.`)
      break
    }
    case 'end':
      if (s.answers?.length)
        parts.push(`Kleine Punktegrafik mit dem Resultat: ${results(s.answers)}. Und du?`)
      else parts.push(photoPart('Gerastertes Foto'))
      parts.push(sentence(text), 'Link in Bio.')
      break
    default:
      parts.push(sentence(text))
  }
  return parts.filter(Boolean).join(' ')
}

// --- Interviews ------------------------------------------------------------------

export interface InterviewAnswer {
  question: string
  speaker: string
  answer: string
}

export interface InterviewQuote {
  text: string
  author: string
  /** The question it answers, shown small above the quote. */
  head: string
  on: boolean
}

/**
 * The answers of an interview as quote slides: each answer shortened to whole
 * sentences, with the question it answers (a second answer to the same question
 * repeats it) minus a leading address («Jo Vergeat, Sandro Bernasconi: Wie …»).
 * The first `on` answers are switched on.
 */
export function interviewQuotes(answers: InterviewAnswer[], on = 5, max = 200): InterviewQuote[] {
  let question = ''
  return answers.map((a, k) => {
    if (a.question) question = a.question
    const head = shortenTo(
      question.replace(/^(?:\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*)*(?:, | und )?)+:\s+/u, ''),
      110
    )
    // Editorial notes in brackets belong to the article, not to what was said.
    const said = a.answer.replace(/\s*\([^()]*(?:Anmerkung der Redaktion|Anm\. d\. Red\.?)[^()]*\)/g, '')
    return { text: `«${shortenTo(said, max)}»`, author: a.speaker, head, on: k < on }
  })
}

/**
 * For each speaker, the index of the photo whose caption names them (last name as a
 * word), or -1. A caption that names only this speaker beats a group picture that
 * names several. Used to give an interview answer its portrait.
 */
export function speakerPhotos(speakers: string[], captions: string[]): Record<string, number> {
  const unique = Array.from(new Set(speakers))
  const names = (c: string): string[] =>
    unique.filter((sp) => {
      const last = (sp.split(' ').pop() ?? sp).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(^|[^\\p{L}])${last}($|[^\\p{L}])`, 'u').test(c)
    })
  const out: Record<string, number> = {}
  for (const sp of unique) {
    const solo = captions.findIndex((c) => {
      const n = names(c)
      return n.length === 1 && n[0] === sp
    })
    out[sp] = solo >= 0 ? solo : captions.findIndex((c) => names(c).includes(sp))
  }
  return out
}

/** Identity of a reader's answer that survives editing its text on a slide. */
export function answerKey(author: string, text: string): string {
  return normText(author) + '|' + normText(text).slice(0, 60)
}

export interface MergeableAnswer {
  src: string
  rating?: number
  ratings?: number
  meta?: string
}

/**
 * Answers fetched again: those already in the deck keep everything the editor set (on/off,
 * stance, edited text) and only take the fresh rating; answers that are new are appended,
 * switched off. Returns the merged list and how many are new.
 */
export function mergeAnswers<T extends MergeableAnswer>(
  current: T[],
  fresh: T[]
): { list: T[]; added: number } {
  const byKey = new Map(fresh.map((f) => [f.src, f]))
  const known = new Set(current.map((c) => c.src))
  const list = current.map((c) => {
    const f = byKey.get(c.src)
    return f ? { ...c, rating: f.rating, ratings: f.ratings, meta: f.meta } : c
  })
  const added = fresh.filter((f) => !known.has(f.src))
  return { list: list.concat(added), added: added.length }
}

/** Layouts of a text slide with a picture: strip on top, strip below, column beside, type only. */
export const TEXT_LAYOUTS = ['oben', 'seite', 'unten', 'farbe'] as const
export type TextLayout = (typeof TEXT_LAYOUTS)[number]

/** The layout the n-th text slide of a carousel gets when the editor did not choose one: they take turns. */
export function textLayout(n: number): TextLayout {
  const i = Math.max(0, Math.floor(n)) % TEXT_LAYOUTS.length
  return TEXT_LAYOUTS[i] ?? 'oben'
}

/** File name of a photo exported for the website. */
export function webFileName(slugOrPre: string, index: number): string {
  const base = String(slugOrPre || 'bajour')
    .toLowerCase()
    .replace(/[^a-z0-9äöü]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${base || 'bajour'}-bild-${index + 1}.jpg`
}

/** One piece of an article shown as a web page (as the backend sends it in `flow`). */
export type WebItem =
  | { kind: 'heading' | 'text'; text: string }
  | { kind: 'photo'; photo: number; caption: string }
  | { kind: 'quote'; text: string; author: string }

/**
 * The body of the web preview. Takes the article's reading order when there is one, else the
 * paragraphs of the body text (a hand-made post, an article loaded before the order existed).
 * Every picture that is not the opening picture or a portrait shows up once: those the order
 * does not place come at the end.
 */
export function webItems(
  flow: WebItem[] | undefined,
  body: string,
  photos: { portrait?: boolean }[],
  hero: number
): WebItem[] {
  const items: WebItem[] =
    flow && flow.length
      ? flow.filter(
          (x) => x.kind !== 'photo' || (x.photo !== hero && x.photo >= 0 && x.photo < photos.length)
        )
      : String(body || '')
          .split(/\n\s*\n/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text) => ({ kind: 'text' as const, text }))
  const placed = new Set(items.flatMap((x) => (x.kind === 'photo' ? [x.photo] : [])))
  photos.forEach((p, j) => {
    if (j !== hero && !p.portrait && !placed.has(j)) items.push({ kind: 'photo', photo: j, caption: '' })
  })
  return items
}

/**
 * The picture a «Frage des Tages» title image starts from: the one the editor chose, else
 * the last photo uploaded by hand (`own`). The article's own title image is not taken by
 * default: it is a finished graphic with the question already written on it. -1 when there
 * is none (the image is then type on colour).
 */
export function fdtPhotoIndex(
  photos: { portrait?: boolean; own?: boolean }[],
  chosen: number | undefined
): number {
  if (chosen !== undefined && (chosen === -1 || photos[chosen])) return chosen
  for (let k = photos.length - 1; k >= 0; k--) if (photos[k]?.own && !photos[k]?.portrait) return k
  return -1
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Zones of a 9:16 reel cover (1080 × 1920). What counts is the 3:4 crop the profile grid
 * shows: everything above and below it is the «Redzone». Title and roof line stay in the
 * safe area, the crop less a margin.
 */
export function reelZones(W = 1080, H = 1920): { red: Rect[]; grid: Rect; safe: Rect } {
  const m = Math.round((60 * W) / 1080)
  const gridH = Math.round((W * 4) / 3),
    grid = { x: 0, y: Math.round((H - gridH) / 2), w: W, h: gridH }
  const red = [
    { x: 0, y: 0, w: W, h: grid.y },
    { x: 0, y: grid.y + grid.h, w: W, h: H - grid.y - grid.h }
  ]
  return { red, grid, safe: { x: m, y: grid.y + m, w: W - 2 * m, h: grid.h - 2 * m } }
}

/**
 * Baukasten simulation: the address an image server with a «look» setting would serve a
 * picture under — the original's address with the look and the display width. Only shown,
 * never requested.
 */
export function lookImageUrl(src: string, look: string, width: number): string {
  const base = String(src || '').split('?')[0] || 'bild'
  const clean = /^blob:/.test(base) ? 'https://is-bajour.wepublish.cloud/images/eigenes-foto' : base
  return `${clean}?width=${Math.round(width)}&look=${look || 'original'}`
}

/**
 * Raster width for a picture shown `cssWidth` pixels wide, so the dots keep the same size on
 * screen as on the desktop article (760 px wide) — on a phone the image server renders the
 * smaller picture with fewer, not tinier, dots.
 */
export function lookCell(cell: number, cssWidth: number, reference = 760): number {
  return Math.round(((cell * reference) / Math.max(1, cssWidth)) * 10) / 10
}

/**
 * Whether an uploaded file is a picture. Some browsers leave the type empty (iPhone HEIC
 * photos on a Mac, for one), so the file name counts too.
 */
export function isImageFile(file: { name?: string; type?: string }): boolean {
  return (
    /^image\//.test(String(file.type || '')) ||
    /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(String(file.name || ''))
  )
}

/** HEIC/HEIF (iPhone): most browsers other than Safari cannot draw it. */
export function isHeic(file: { name?: string; type?: string }): boolean {
  return /hei[cf]/i.test(String(file.type || '')) || /\.hei[cf]$/i.test(String(file.name || ''))
}

/** A rectangle in units of the photo frame (0 … 1). */
export interface FrameRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Where an unrastered area goes (the slide's window set to «Ungerastert»): the part of the region
 * that lies inside the slide's crop, as source pixels of the photo and destination pixels of
 * the slide picture (w × h). `fr` is the photo frame in pixels; null when nothing is visible.
 */
export function clearPatch(
  r: FrameRect,
  crop: FrameRect,
  fr: { ox: number; oy: number; sw: number; sh: number },
  w: number,
  h: number
): { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number } | null {
  const x0 = Math.max(r.x, crop.x),
    y0 = Math.max(r.y, crop.y),
    x1 = Math.min(r.x + r.w, crop.x + crop.w),
    y1 = Math.min(r.y + r.h, crop.y + crop.h)
  if (x1 <= x0 || y1 <= y0 || crop.w <= 0 || crop.h <= 0) return null
  return {
    sx: fr.ox + x0 * fr.sw,
    sy: fr.oy + y0 * fr.sh,
    sw: (x1 - x0) * fr.sw,
    sh: (y1 - y0) * fr.sh,
    dx: ((x0 - crop.x) / crop.w) * w,
    dy: ((y0 - crop.y) / crop.h) * h,
    dw: ((x1 - x0) / crop.w) * w,
    dh: ((y1 - y0) / crop.h) * h
  }
}

/** A window given in 0 … 1 of the slide picture, in frame units of the photo (for clearPatch). */
export function windowToFrame(q: FrameRect, crop: FrameRect): FrameRect {
  return { x: crop.x + q.x * crop.w, y: crop.y + q.y * crop.h, w: q.w * crop.w, h: q.h * crop.h }
}

/**
 * The window after a drag in the slide editor's preview: `move` shifts it, `resize` pulls its
 * lower right corner. dx, dy in 0 … 1 of the picture; the window stays inside and at least `min`.
 */
export function dragWindow(
  q: FrameRect,
  how: 'move' | 'resize',
  dx: number,
  dy: number,
  min = 0.06
): FrameRect {
  if (how === 'move') {
    const w = Math.min(1, q.w),
      h = Math.min(1, q.h)
    return {
      x: Math.max(0, Math.min(1 - w, q.x + dx)),
      y: Math.max(0, Math.min(1 - h, q.y + dy)),
      w,
      h
    }
  }
  return {
    x: q.x,
    y: q.y,
    w: Math.max(min, Math.min(1 - q.x, q.w + dx)),
    h: Math.max(min, Math.min(1 - q.y, q.h + dy))
  }
}

/** Which part of the window a pointer at p grabs: the corner handle, the inside, or nothing. */
export function windowGrip(
  q: FrameRect,
  p: { x: number; y: number },
  handle = 0.05
): 'resize' | 'move' | null {
  const cx = q.x + q.w,
    cy = q.y + q.h
  if (Math.abs(p.x - cx) <= handle && Math.abs(p.y - cy) <= handle) return 'resize'
  if (p.x >= q.x && p.x <= cx && p.y >= q.y && p.y <= cy) return 'move'
  return null
}
