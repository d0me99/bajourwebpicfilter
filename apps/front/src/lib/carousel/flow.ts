// Long texts on slides. The rule for every text an editor did not shorten on purpose: first the type
// gets smaller, down to a size still readable on a phone, then the text goes on on another slide,
// broken at the end of a sentence. It is never cut off. Pure functions; the caller measures.

/** Smallest running text on a 1080 px slide (about 11 px on a phone). */
export const MIN_TEXT = 32

export interface FlowBox {
  w: number
  h: number
}

export interface Flow {
  /** Type size, the same on every page. */
  size: number
  /** The text of each page; joined with a space they are the whole text. */
  pages: string[]
}

export interface FlowOptions {
  max: number
  min?: number
  /** Line height as a factor of the size. */
  lh: number
}

/** Width of a text at a size, in the weight it is drawn in. */
export type Measure = (text: string, size: number) => number

const ABBREVIATION = /^[(«"]*(?:St|Dr|Prof|Nr|ca|bzw|vgl|Hr|Fr|Mio|Mia|Mrd|z\.B|d\.h|u\.a)\.$/

function endsSentence(word: string, next: string | undefined): boolean {
  if (!/[.!?…][»"“”)]*$/.test(word)) return false
  if (/^\d{1,4}\.$/.test(word) || ABBREVIATION.test(word)) return false
  return next === undefined || /^[«"„(–-]*[\p{Lu}\d]/u.test(next) || next.startsWith('–')
}

/** Where to turn the page when `n` words fit: after a sentence, else after a clause, else after a word. */
export function breakAt(words: string[], n: number): number {
  for (let i = n; i >= Math.max(1, Math.ceil(n * 0.5)); i--)
    if (endsSentence(words[i - 1] ?? '', words[i])) return i
  for (let i = n; i >= Math.max(1, Math.ceil(n * 0.7)); i--) if (/[,;:–]$/.test(words[i - 1] ?? '')) return i
  return n
}

/** The pages at one size; null when a word is wider than its box or a box holds no line. */
function fill(
  measure: Measure,
  words: string[],
  box: (page: number) => FlowBox,
  size: number,
  lh: number
): string[] | null {
  const pages: string[] = []
  let rest = words
  while (rest.length) {
    const b = box(pages.length)
    const maxLines = Math.floor(b.h / (size * lh) + 1e-6)
    if (maxLines < 1) return null
    let lines = 1,
      cur = '',
      n = 0
    for (const w of rest) {
      const t = cur ? cur + ' ' + w : w
      if (measure(t, size) <= b.w) cur = t
      else {
        if (measure(w, size) > b.w) return null
        if (lines === maxLines) break
        lines++
        cur = w
      }
      n++
    }
    const take = n === rest.length ? n : breakAt(rest, n)
    pages.push(rest.slice(0, take).join(' '))
    rest = rest.slice(take)
  }
  return pages
}

/** Cuts a word wider than the slide (a link) into parts that fit a line, after a sign where possible. */
function splitWide(measure: Measure, word: string, w: number, size: number): string[] {
  const out: string[] = []
  let rest = word
  while (rest && measure(rest, size) > w) {
    let n = rest.length
    while (n > 1 && measure(rest.slice(0, n), size) > w) n--
    const sign = rest.slice(0, n).search(/[/\-_.?&=][^/\-_.?&=]*$/)
    const at = sign > n * 0.4 ? sign + 1 : n
    out.push(rest.slice(0, at))
    rest = rest.slice(at)
  }
  if (rest) out.push(rest)
  return out
}

/**
 * Sets a text into as few pages as it needs at `min`, then as large as it gets on that many pages.
 * `box` gives the room on each page (the first one often carries a picture or a title).
 */
export function flowText(
  measure: Measure,
  text: string,
  box: (page: number) => FlowBox,
  { max, min = MIN_TEXT, lh }: FlowOptions
): Flow {
  const low = Math.min(min, max),
    narrow = Math.min(box(0).w, box(1).w)
  const words = String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => splitWide(measure, w, narrow, low))
  if (!words.length) return { size: max, pages: [''] }
  const least = fill(measure, words, box, low, lh)
  if (!least) return { size: low, pages: [words.join(' ')] }
  for (let size = max; size > low; size -= 2) {
    const pages = fill(measure, words, box, size, lh)
    if (pages && pages.length <= least.length) return { size, pages }
  }
  return { size: low, pages: least }
}

/** Instagram takes at most this many pictures in one carousel; several planning tools stop at ten. */
export const CAROUSEL_MAX = 20
export const PLANNER_MAX = 10

export interface DeckCheck {
  count: number
  /** Slides (from 1) where a typed text does not fit and ends in «…». */
  cut?: number[]
  /** Quotes shortened on purpose, and quotes whose wording no longer matches the original. */
  shortened?: number[]
  changed?: number[]
}

export interface DeckNote {
  /** Something is wrong or missing, not just good to know. */
  warn: boolean
  text: string
}

const slideList = (n: number[]): string =>
  (n.length === 1 ? 'Slide ' : 'Slides ') +
  (n.length > 1 ? n.slice(0, -1).join(', ') + ' und ' + n[n.length - 1] : String(n[0] ?? ''))

/** What an editor should know before exporting a carousel. */
export function deckNotes({ count, cut = [], shortened = [], changed = [] }: DeckCheck): DeckNote[] {
  const out: DeckNote[] = []
  if (count > CAROUSEL_MAX)
    out.push({ warn: true, text: `${count} Slides: Instagram erlaubt höchstens ${CAROUSEL_MAX}.` })
  else if (count > PLANNER_MAX)
    out.push({
      warn: false,
      text: `${count} Slides: Auf Instagram geht das (höchstens ${CAROUSEL_MAX}), manche Planungstools nehmen nur ${PLANNER_MAX}.`
    })
  if (cut.length)
    out.push({
      warn: true,
      text: `${slideList(cut)}: Der Text passt nicht ganz und endet mit «…». Bitte kürzen oder aufteilen.`
    })
  if (changed.length)
    out.push({
      warn: true,
      text: `${slideList(changed)}: Zitat von Hand geändert, der Wortlaut stimmt nicht mehr.`
    })
  if (shortened.length)
    out.push({ warn: false, text: `${slideList(shortened)}: Antwort gekürzt, mit «[…]».` })
  return out
}
