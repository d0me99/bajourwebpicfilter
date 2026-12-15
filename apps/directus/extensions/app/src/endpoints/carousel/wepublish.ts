// Reading articles from the public WePublish API that serves bajour.ch.
//
// This is the second outbound dependency besides the Claude API, added on purpose:
// the carousel tool works on published Bajour articles, and their text, photos and
// photo credits live in WePublish. Only public, read-only queries are sent.

export const DEFAULT_WEPUBLISH_API = 'https://api-bajour.wepublish.cloud/v1'

/** Widths the media server accepts; others are refused with "forbidden dimension". */
const PHOTO_WIDTH = 1500
const THUMB_WIDTH = 800

export interface ArticleSummary {
  slug: string
  url: string
  pre: string
  title: string
  img: string | null
  /** Pictures in the article (lead image and image blocks). */
  photos: number
}

export interface ArticlePhoto {
  img: string
  credit: string
  caption: string
  /** Portrait from a quote block: not used as a picture slide by default. */
  portrait: boolean
}

export interface ArticleQuote {
  text: string
  author: string
  /** Index into `photos`, or -1. */
  photo: number
}

/** A titled part of the article: a sub-heading with its text and the next picture. */
export interface ArticleSection {
  title: string
  text: string
  /** Index into `photos`, or -1. */
  photo: number
}

/** One piece of the article body, in reading order: for showing the article as a web page. */
export type FlowItem =
  | { kind: 'heading' | 'text'; text: string }
  | { kind: 'photo'; photo: number; caption: string }
  | { kind: 'quote'; text: string; author: string }

export interface Article {
  slug: string
  url: string
  pre: string
  title: string
  lead: string
  author: string
  date: string
  body: string
  photos: ArticlePhoto[]
  quotes: ArticleQuote[]
  sections: ArticleSection[]
  /** Several sections with their own picture: one slide per section. */
  listicle: boolean
  /** Question/answer pairs when the article is an interview, else empty. */
  interview: InterviewAnswer[]
  /** The body in reading order: paragraphs, sub-headings, pictures and quotes (the lead image is not repeated). */
  flow: FlowItem[]
  /** WePublish id, needed to read the comments of a «Frage des Tages». */
  id: string
  /** The poll of a «Frage des Tages», or null for an ordinary article. */
  poll: ArticlePoll | null
  /** Readers' answers to the poll (top-level comments), best rated first. */
  comments: ArticleComment[]
}

export interface InterviewAnswer {
  /** The question this answers; empty for a second answer to the same question. */
  question: string
  /** Full name of who answers, as far as the article names them. */
  speaker: string
  answer: string
}

export interface PollAnswer {
  answer: string
  votes: number
}

export interface ArticlePoll {
  question: string
  /** The context text shown with the question. */
  context: string
  answers: PollAnswer[]
}

export interface ArticleComment {
  title: string
  text: string
  author: string
  /** Mean of the readers' star ratings, 0 when nobody rated it. */
  rating: number
  /** How many readers rated it (the largest count over the rating dimensions). */
  ratings: number
  /** Written by someone Bajour invited to answer (WePublish author type «team»). */
  invited: boolean
  /** The author's picture as shown next to the comment on bajour.ch, or null. */
  photo: { img: string; credit: string } | null
}

export const LIST_QUERY = `query List($take: Int) {
  articles(take: $take, sort: PublishedAt, order: Descending) {
    nodes {
      slug url
      latest {
        preTitle title
        image { transformURL(input: { width: ${THUMB_WIDTH} }) }
        blocks {
          __typename
          ... on ImageBlock { image { transformURL(input: { width: ${THUMB_WIDTH} }) } }
          ... on ImageGalleryBlock { images { image { transformURL(input: { width: ${THUMB_WIDTH} }) } } }
        }
      }
    }
  }
}`

export const ARTICLE_QUERY = `query Article($slug: String) {
  article(slug: $slug) {
    id slug url
    latest {
      preTitle title lead publishedAt
      authors { author { name } }
      image { id source title description transformURL(input: { width: ${PHOTO_WIDTH} }) }
      blocks {
        __typename
        ... on ImageBlock { caption image { id source title description transformURL(input: { width: ${PHOTO_WIDTH} }) } }
        ... on ImageGalleryBlock { images { caption image { id source title description transformURL(input: { width: ${PHOTO_WIDTH} }) } } }
        ... on QuoteBlock { quote author image { id source title description transformURL(input: { width: ${PHOTO_WIDTH} }) } }
        ... on ListicleBlock { items { title richText image { id source title description transformURL(input: { width: ${PHOTO_WIDTH} }) } } }
        ... on RichTextBlock { richText }
        ... on PollBlock { poll { question infoText answers { answer votes } } }
      }
    }
  }
}`

export const FDT_TAG = 'frage-des-tages'

export const TAG_QUERY = `query Tag($tag: String) {
  tags(filter: { tag: $tag, type: Article }) { nodes { id tag } }
}`

/** Latest articles with one tag, in the shape of LIST_QUERY. */
export const TAGGED_LIST_QUERY = `query Tagged($take: Int, $tags: [String!]) {
  articles(take: $take, filter: { tags: $tags }, sort: PublishedAt, order: Descending) {
    nodes {
      slug url
      latest {
        preTitle title
        image { transformURL(input: { width: ${THUMB_WIDTH} }) }
        blocks { __typename }
      }
    }
  }
}`

/** Public comments of one article: the readers' answers to a «Frage des Tages». */
export const COMMENTS_QUERY = `query Comments($id: String!) {
  commentsForItem(itemId: $id, itemType: article) {
    title text guestUsername authorType
    guestUserImage { source transformURL(input: { width: ${PHOTO_WIDTH} }) }
    user { name firstName image { source transformURL(input: { width: ${PHOTO_WIDTH} }) } }
    calculatedRatings { mean count }
  }
}`

/**
 * A photo credit as typed into the CMS, without the copyright sign (the slide adds its
 * own «Foto:») and with «Â©» — a © saved as Latin-1 somewhere upstream — repaired.
 */
export function cleanCredit(source: string): string {
  return source
    .replace(/Â©/g, '©')
    .replace(/^\s*(©|\(c\))\s*/i, '')
    .trim()
}

/** The id of a tag by its name, or null. */
export function tagIdOf(data: unknown, tag: string): string | null {
  for (const node of list(obj(obj(data)?.['tags'])?.['nodes'])) {
    const n = obj(node)
    if (n && str(n['tag']) === tag && str(n['id']) !== '') return str(n['id'])
  }
  return null
}

/**
 * The answers, best first. Invited voices come first, as Bajour chose them; then the
 * readers' answers by rating: a comment many readers rated well comes before one two
 * people loved — the mean is pulled towards a neutral 3 stars until about five people
 * have rated it. Empty comments are left out.
 */
export function normalizeComments(data: unknown): ArticleComment[] {
  const out: (ArticleComment & { score: number })[] = []
  for (const raw of list(obj(data)?.['commentsForItem'])) {
    const c = obj(raw)
    if (!c) continue
    const text = richTextToPlain(c['text'])
    const title = str(c['title'])
    if (text === '' && title === '') continue
    const user = obj(c['user'])
    const author = user
      ? [str(user['firstName']), str(user['name'])].filter(Boolean).join(' ')
      : str(c['guestUsername'])
    const ratings = list(c['calculatedRatings'])
      .map(obj)
      .filter((r): r is Json => r !== null)
    const counted = ratings.filter((r) => Number(r['count']) > 0)
    const rating = counted.length
      ? counted.reduce((sum, r) => sum + Number(r['mean']), 0) / counted.length
      : 0
    const count = ratings.reduce(
      (m, r) => Math.max(m, Number(r['count']) || 0),
      0
    )
    const score = (rating * count + 3 * 5) / (count + 5)
    const invited = str(c['authorType']) === 'team'
    const image = obj(c['guestUserImage']) ?? obj(user?.['image'])
    const img = str(image?.['transformURL'])
    const photo =
      img === '' ? null : { img, credit: cleanCredit(str(image?.['source'])) }
    out.push({
      title,
      text,
      author,
      rating: Math.round(rating * 10) / 10,
      ratings: count,
      invited,
      photo,
      score
    })
  }
  return out
    .sort((a, b) => Number(b.invited) - Number(a.invited) || b.score - a.score)
    .map(({ score: _score, ...c }) => c)
}

/**
 * The slug of a bajour.ch article link (`https://bajour.ch/a/<slug>`), or of a bare
 * slug. Returns null for anything that is not one.
 */
export function slugFromLink(input: string): string | null {
  const raw = String(input ?? '').trim()
  if (raw === '') return null
  if (/^[a-z0-9][a-z0-9-]{1,200}$/i.test(raw)) return raw.toLowerCase()

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!/(^|\.)bajour\.ch$/i.test(url.hostname)) return null
  const match = url.pathname.match(/^\/a\/([^/]+)\/?$/)
  if (!match?.[1]) return null
  const slug = decodeURIComponent(match[1]).toLowerCase()
  return /^[a-z0-9][a-z0-9-]{1,200}$/.test(slug) ? slug : null
}

type Json = Record<string, unknown>

function obj(value: unknown): Json | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/**
 * Plain text of a rich-text value. Handles both formats WePublish has used: the
 * ProseMirror/Tiptap document (`{ type: 'doc', content: [...] }`) and the older Slate
 * array (`[{ type: 'paragraph', children: [...] }]`). Blocks are separated by a blank
 * line, inline runs are joined as they are.
 */
export function richTextToPlain(value: unknown): string {
  const walk = (node: unknown): string => {
    if (Array.isArray(node)) return joinBlocks(node.map(walk))
    const o = obj(node)
    if (!o) return ''
    // Struck-through text is a correction left in the article, not something to quote.
    if (typeof o['text'] === 'string')
      return list(o['marks']).some((m) => obj(m)?.['type'] === 'strike')
        ? ''
        : o['text']
    if (o['type'] === 'hardBreak') return '\n'
    const children = list(o['content'] ?? o['children'])
    const inline = children.some((c) => {
      const co = obj(c)
      return (
        co !== null &&
        (typeof co['text'] === 'string' ||
          co['type'] === 'hardBreak' ||
          co['type'] === 'link')
      )
    })
    return inline ? children.map(walk).join('') : joinBlocks(children.map(walk))
  }
  const joinBlocks = (parts: string[]): string =>
    parts
      .map((p) => p.trim())
      .filter(Boolean)
      .join('\n\n')
  return walk(value).trim()
}

/**
 * Top-level parts of a rich-text value, each a heading or a text block, in order.
 * Used to split an article into its titled sections.
 */
export function richTextParts(
  value: unknown
): { kind: 'heading' | 'text'; text: string }[] {
  const o = obj(value)
  const blocks = Array.isArray(value)
    ? value
    : list(o?.['content'] ?? o?.['children'])
  const out: { kind: 'heading' | 'text'; text: string }[] = []
  for (const block of blocks) {
    const b = obj(block)
    const text = richTextToPlain(block)
    if (!b || text === '') continue
    const type = str(b['type'])
    out.push({
      kind:
        type === 'heading' || type.startsWith('heading-') ? 'heading' : 'text',
      text
    })
  }
  return out
}

const SPEAKER =
  /^([\p{Lu}][\p{L}'’.-]+(?: [\p{Lu}][\p{L}'’.-]+){0,2}):\s+(\S[\s\S]*)$/u

/**
 * Questions and answers of an interview. Bajour sets the questions in bold and starts
 * every answer with the speaker's name and a colon («Bernasconi: …»); plain text that
 * follows without a name continues the answer before it. A short name is completed
 * from a longer one used elsewhere («Bernasconi» → «Sandro Bernasconi»). Returns an
 * empty list unless at least three answers are found.
 */
export function interviewOf(blocks: unknown[]): InterviewAnswer[] {
  type Seg = { bold: boolean; text: string }
  const segs: Seg[] = []
  const walk = (node: unknown): void => {
    const o = obj(node)
    if (!o) return
    if (typeof o['text'] === 'string') {
      const marks = list(o['marks']).map((m) => str(obj(m)?.['type']))
      if (marks.includes('strike')) return
      const bold = marks.includes('bold')
      const last = segs[segs.length - 1]
      if (last && last.bold === bold) last.text += o['text']
      else segs.push({ bold, text: o['text'] })
      return
    }
    if (
      o['type'] === 'hardBreak' ||
      o['type'] === 'paragraph' ||
      o['type'] === 'heading'
    )
      segs.push({ bold: false, text: '' })
    for (const c of list(o['content'] ?? o['children'])) walk(c)
    if (o['type'] === 'paragraph' || o['type'] === 'heading')
      segs.push({ bold: false, text: '' })
  }
  for (const raw of blocks) {
    const b = obj(raw)
    if (b?.['__typename'] === 'RichTextBlock') walk(b['richText'])
  }

  const out: InterviewAnswer[] = []
  let question = ''
  let open: InterviewAnswer | null = null
  for (const seg of segs) {
    const text = seg.text.replace(/\s+/g, ' ').trim()
    if (text === '') continue
    const m = text.match(SPEAKER)
    if (seg.bold && !m) {
      question = text
      open = null
    } else if (m) {
      open = { question, speaker: m[1] ?? '', answer: (m[2] ?? '').trim() }
      out.push(open)
      question = ''
    } else if (open) {
      open.answer += ' ' + text
    }
  }
  if (out.length < 3) return []
  const full = Array.from(
    new Set(out.map((a) => a.speaker).filter((n) => n.includes(' ')))
  )
  return out.map((a) => ({
    ...a,
    speaker: a.speaker.includes(' ')
      ? a.speaker
      : (full.find((n) => n.split(' ').pop() === a.speaker) ?? a.speaker)
  }))
}

const DATE_FORMAT = new Intl.DateTimeFormat('de-CH', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Zurich'
})

export function formatDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : DATE_FORMAT.format(date)
}

function photoOf(
  image: unknown,
  caption: string,
  portrait: boolean
): ArticlePhoto | null {
  const im = obj(image)
  const img = im ? str(im['transformURL']) : ''
  if (!im || img === '') return null
  return {
    img,
    credit: str(im['source']),
    caption: caption || str(im['description']) || str(im['title']),
    portrait
  }
}

export function normalizeSummaries(data: unknown): ArticleSummary[] {
  const nodes = list(obj(obj(obj(data)?.['articles']))?.['nodes'])
  const out: ArticleSummary[] = []
  for (const node of nodes) {
    const n = obj(node)
    const latest = obj(n?.['latest'])
    const slug = str(n?.['slug'])
    if (!n || !latest || slug === '') continue
    const urls: string[] = []
    const add = (image: unknown): void => {
      const u = str(obj(image)?.['transformURL'])
      if (u !== '' && !urls.includes(u)) urls.push(u)
    }
    add(latest['image'])
    for (const raw of list(latest['blocks'])) {
      const b = obj(raw)
      if (b?.['__typename'] === 'ImageBlock') add(b['image'])
      if (b?.['__typename'] === 'ImageGalleryBlock')
        for (const e of list(b['images'])) add(obj(e)?.['image'])
    }
    const img = urls[0] ?? ''
    out.push({
      slug,
      url: str(n['url']) || `https://bajour.ch/a/${slug}`,
      pre: str(latest['preTitle']),
      title: str(latest['title']),
      img: img === '' ? null : img,
      photos: urls.length
    })
  }
  return out
}

/** Only articles with at least one picture, newest first, at most `limit`. */
export function withPhotos(
  list: ArticleSummary[],
  limit: number
): ArticleSummary[] {
  return list.filter((a) => a.photos > 0).slice(0, limit)
}

/**
 * The article as the carousel needs it: text, every photo with its credit (the
 * lead image first, each picture once), and the quotes marked as quote blocks.
 */
export function normalizeArticle(data: unknown): Article | null {
  const article = obj(obj(data)?.['article'])
  const latest = obj(article?.['latest'])
  if (!article || !latest) return null

  const photos: ArticlePhoto[] = []
  const seen = new Map<string, number>()
  const addPhoto = (
    image: unknown,
    caption: string,
    portrait: boolean
  ): number => {
    const id = str(obj(image)?.['id'])
    if (id !== '' && seen.has(id)) return seen.get(id) as number
    const photo = photoOf(image, caption, portrait)
    if (!photo) return -1
    photos.push(photo)
    if (id !== '') seen.set(id, photos.length - 1)
    return photos.length - 1
  }

  const texts: string[] = []
  const quotes: ArticleQuote[] = []
  const sections: ArticleSection[] = []
  let current: ArticleSection | null = null
  const attachPhoto = (index: number): void => {
    if (current && current.photo < 0 && index >= 0) current.photo = index
  }
  const blocks = list(latest['blocks'])
  let poll: ArticlePoll | null = null
  const flow: FlowItem[] = []
  const flowPhoto = (index: number, caption: string): void => {
    if (index >= 0 && !(index === 0 && leadShown))
      flow.push({ kind: 'photo', photo: index, caption })
  }

  // The lead image comes first, with the caption of the image block that shows it.
  const leadId = str(obj(latest['image'])?.['id'])
  const leadBlock = blocks
    .map(obj)
    .find(
      (b) =>
        b?.['__typename'] === 'ImageBlock' &&
        str(obj(b['image'])?.['id']) === leadId
    )
  if (latest['image'])
    addPhoto(latest['image'], str(leadBlock?.['caption']), false)
  // The lead image opens the page, so the image block that repeats it is left out of the flow.
  const leadShown = photos.length > 0

  for (const raw of blocks) {
    const block = obj(raw)
    if (!block) continue
    switch (block['__typename']) {
      case 'ImageBlock': {
        const index = addPhoto(block['image'], str(block['caption']), false)
        attachPhoto(index)
        flowPhoto(index, str(block['caption']))
        break
      }
      case 'ListicleBlock':
        for (const entry of list(block['items'])) {
          const e = obj(entry)
          if (!e) continue
          const text = richTextToPlain(e['richText'])
          current = { title: str(e['title']), text, photo: -1 }
          sections.push(current)
          const index = e['image']
            ? addPhoto(e['image'], str(e['title']), false)
            : -1
          attachPhoto(index)
          if (current.title) flow.push({ kind: 'heading', text: current.title })
          flowPhoto(index, '')
          if (text) flow.push({ kind: 'text', text })
          texts.push([current.title, text].filter(Boolean).join('\n\n'))
        }
        break
      case 'ImageGalleryBlock':
        for (const entry of list(block['images'])) {
          const e = obj(entry)
          if (e)
            flowPhoto(
              addPhoto(e['image'], str(e['caption']), false),
              str(e['caption'])
            )
        }
        break
      case 'PollBlock': {
        const p = obj(block['poll'])
        if (!p || poll) break
        poll = {
          question: str(p['question']),
          context: richTextToPlain(p['infoText']),
          answers: list(p['answers'])
            .map(obj)
            .filter((a): a is Json => a !== null)
            .map((a) => ({
              answer: str(a['answer']),
              votes: Math.max(0, Number(a['votes']) || 0)
            }))
            .filter((a) => a.answer !== '')
        }
        break
      }
      case 'QuoteBlock': {
        const text = str(block['quote'])
        if (text === '') break
        const photo = block['image']
          ? addPhoto(block['image'], str(block['author']), true)
          : -1
        quotes.push({
          text: /^[«"„“]/.test(text) ? text : `«${text}»`,
          author: str(block['author']),
          photo
        })
        flow.push({ kind: 'quote', text, author: str(block['author']) })
        break
      }
      case 'RichTextBlock': {
        const text = richTextToPlain(block['richText'])
        if (text !== '') texts.push(text)
        for (const part of richTextParts(block['richText'])) {
          flow.push(part)
          if (part.kind === 'heading') {
            current = { title: part.text, text: '', photo: -1 }
            sections.push(current)
          } else if (current) {
            current.text = current.text
              ? `${current.text}\n\n${part.text}`
              : part.text
          }
        }
        break
      }
    }
  }

  const slug = str(article['slug'])
  return {
    slug,
    url: str(article['url']) || `https://bajour.ch/a/${slug}`,
    pre: str(latest['preTitle']),
    title: str(latest['title']),
    lead: str(latest['lead']),
    author: list(latest['authors'])
      .map((a) => str(obj(obj(a)?.['author'])?.['name']))
      .filter(Boolean)
      .join(', '),
    date: formatDate(str(latest['publishedAt'])),
    body: texts.join('\n\n'),
    photos,
    quotes,
    sections,
    listicle: sections.filter((x) => x.photo >= 0).length >= 3,
    interview: interviewOf(blocks),
    flow,
    id: str(article['id']),
    poll,
    comments: []
  }
}

export type GraphQLFetch = (
  query: string,
  variables: Record<string, unknown>
) => Promise<unknown>

export function wepublishClient(
  endpoint: string,
  fetchImpl: typeof fetch = fetch
): GraphQLFetch {
  return async (query, variables) => {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15000)
    })
    if (!response.ok) throw new Error(`WePublish answered ${response.status}`)
    const payload = obj(await response.json())
    // Partial errors (one picture with a refused size) still come with usable data.
    if (!payload?.['data'])
      throw new Error(
        `WePublish returned no data: ${JSON.stringify(payload?.['errors'])}`
      )
    return payload['data']
  }
}

export const NEWS_TAG = 'Kurz-News'

/** Latest short news («Kurz-News»): text, lead and the first picture, if any. */
export const NEWS_QUERY = `query News($take: Int, $tags: [String!]) {
  articles(take: $take, filter: { tags: $tags }, sort: PublishedAt, order: Descending) {
    nodes {
      slug url
      latest {
        preTitle title lead publishedAt
        image { source title description transformURL(input: { width: ${PHOTO_WIDTH} }) }
        blocks {
          __typename
          ... on RichTextBlock { richText }
          ... on ImageBlock { caption image { source title description transformURL(input: { width: ${PHOTO_WIDTH} }) } }
        }
      }
    }
  }
}`

export interface NewsItem {
  slug: string
  url: string
  pre: string
  title: string
  lead: string
  /** The text, plain, shortened at a sentence end (at most `NEWS_TEXT_MAX` characters). */
  text: string
  publishedAt: string
  photo: ArticlePhoto | null
}

export const NEWS_TEXT_MAX = 700

/** Text up to `max` characters, cut after the last full sentence that fits. */
export function shortenAtSentence(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const end = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('! '),
    cut.lastIndexOf('? ')
  )
  return end > max * 0.4
    ? cut.slice(0, end + 1)
    : cut.replace(/\s+\S*$/, '') + ' …'
}

export function normalizeNews(data: unknown): NewsItem[] {
  const nodes = list(obj(obj(obj(data)?.['articles']))?.['nodes'])
  const out: NewsItem[] = []
  for (const node of nodes) {
    const n = obj(node)
    const latest = obj(n?.['latest'])
    const slug = str(n?.['slug'])
    if (!n || !latest || slug === '') continue
    const parts: string[] = []
    let photo = photoOf(latest['image'], '', false)
    for (const raw of list(latest['blocks'])) {
      const b = obj(raw)
      if (b?.['__typename'] === 'RichTextBlock')
        parts.push(richTextToPlain(b['richText']))
      if (b?.['__typename'] === 'ImageBlock' && photo === null)
        photo = photoOf(b['image'], str(b['caption']), false)
    }
    if (photo) photo = { ...photo, credit: cleanCredit(photo.credit) }
    out.push({
      slug,
      url: str(n['url']) || `https://bajour.ch/a/${slug}`,
      pre: str(latest['preTitle']),
      title: str(latest['title']),
      lead: str(latest['lead']),
      text: shortenAtSentence(parts.filter(Boolean).join(' '), NEWS_TEXT_MAX),
      publishedAt: str(latest['publishedAt']),
      photo
    })
  }
  return out
}
