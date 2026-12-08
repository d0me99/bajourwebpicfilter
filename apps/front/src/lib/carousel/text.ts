// Text helpers of the carousel generator that need no AI. Pure functions.

/** Splits a lead into slide-sized chunks: sentences grouped up to ~140 characters, at most four. */
export function splitLead(text: string): string[] {
  const parts = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    // A sentence ends at . ! ? or », but not after a number ("23. Februar") or a
    // common abbreviation ("St. Alban", "Dr. Muster").
    .split(/(?<=[.!?»])(?<!\b\d{1,4}\.)(?<!\b(?:St|Dr|Prof|Nr|ca|bzw|vgl|Hr|Fr|Mio|Mia|Mrd)\.)\s+(?=[A-ZÄÖÜ«])/)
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
