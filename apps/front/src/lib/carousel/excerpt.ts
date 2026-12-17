// Shortening a reader's answer on purpose: the editor picks the sentences that stay, what is left out
// is marked «[…]», and the wording is never touched. Pure functions, no AI.

import { bareQuote, sentences } from './text'

export const GAP = '[…]'

/** The sentences at `keep` in their order, every gap (at the start and end too) marked «[…]». */
export function excerpt(full: string, keep: number[]): string {
  const all = sentences(full),
    on = new Set(keep)
  const out: string[] = []
  all.forEach((s, i) => {
    if (on.has(i)) out.push(s)
    else if (out[out.length - 1] !== GAP) out.push(GAP)
  })
  return out.join(' ')
}

/** The pick an excerpt starts with: the first sentences up to `max` characters, at least one. */
export function firstSentences(full: string, max = 240): number[] {
  const out: number[] = []
  let n = 0
  for (const [i, s] of sentences(full).entries()) {
    n += s.length + 1
    if (i > 0 && n > max) break
    out.push(i)
  }
  return out
}

/** Switches one sentence on or off; the last one stays. */
export function toggleSentence(keep: number[], i: number): number[] {
  if (!keep.includes(i)) return [...keep, i].sort((a, b) => a - b)
  return keep.length > 1 ? keep.filter((k) => k !== i) : keep
}

export type QuoteState = 'ganz' | 'gekuerzt' | 'geaendert'

const flat = (t: string): string =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * How a quote on a slide relates to what was written: whole, shortened (every part between the gaps
 * stands in the original, in this order), or changed, so the wording no longer matches.
 */
export function quoteState(text: string, full: string): QuoteState {
  // Only the slide's own «» come off; the answer may start with a quotation itself.
  const t = flat(bareQuote(text)),
    f = flat(full)
  if (t === f || flat(text) === f) return 'ganz'
  let at = 0
  const parts = t
    .split(GAP)
    .map((p) => p.trim())
    .filter(Boolean)
  if (!parts.length) return 'geaendert'
  for (const p of parts) {
    const i = f.indexOf(p, at)
    if (i < 0) return 'geaendert'
    at = i + p.length
  }
  return 'gekuerzt'
}
