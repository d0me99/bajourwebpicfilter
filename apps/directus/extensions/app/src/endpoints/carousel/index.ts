import { createError } from '@directus/errors'
import { defineEndpoint } from '@directus/extensions-sdk'
import type { NextFunction, Response } from 'express'
import { completeJson } from '../../shared/claude'
import { optionalEnv } from '../../shared/env'
import { isAuthenticated, type ApiRequest } from '../../shared/http'
import { publicSlugAllowed, ttlCache } from './public'
import {
  buildChartPrompt,
  CHART_SYSTEM_PROMPT,
  parseChartAnswer,
  parseUploadDataUrl
} from './chart'
import {
  buildQuotesPrompt,
  buildSlidesPrompt,
  DETECT_PROMPT,
  EmptyMaterialError,
  parseImageDataUrl,
  parseQuotes,
  parseRegions,
  parseSlides,
  QUOTES_SYSTEM_PROMPT,
  SLIDES_SYSTEM_PROMPT
} from './prompts'
import {
  ARTICLE_QUERY,
  COMMENTS_QUERY,
  DEFAULT_WEPUBLISH_API,
  FDT_TAG,
  LIST_QUERY,
  NEWS_QUERY,
  NEWS_TAG,
  normalizeNews,
  normalizeArticle,
  normalizeComments,
  normalizeSummaries,
  TAG_QUERY,
  TAGGED_LIST_QUERY,
  tagIdOf,
  withPhotos,
  slugFromLink,
  wepublishClient
} from './wepublish'
import {
  DEFAULT_VOTEINFO_URL,
  loadVoteDay,
  voteDate,
  voteinfoClient,
  type VoteDay
} from './votes'
import {
  DEFAULT_BS_OPENDATA_URL,
  type Election,
  type ElectionEntry,
  electionId,
  loadElection,
  loadElectionList,
  opendataClient
} from './elections'
import { loadBaselFacts } from './baselfacts'

// /carousel/* — backend of the Social-Media carousel generator.
//
//   GET  /carousel/status          → { ai }: whether Claude is configured
//   GET  /carousel/articles        → latest bajour.ch articles that have photos
//   GET  /carousel/fdt             → latest «Frage des Tages» posts
//   GET  /carousel/news            → latest «Kurz-News» with text and picture
//   GET  /carousel/votes?date=…    → results of a voting Sunday (BFS open data, «VoteInfo»);
//   GET  /carousel/facts            → «Basel in Zahlen»: current figures from data.bs.ch;
//   GET  /carousel/elections[?id=] → majority elections of Basel-Stadt (data.bs.ch), list or one;
//                                    without a date the latest Sunday of the last 20 weeks
//   GET  /carousel/article?link=…  → one article: text, photos with credits, quotes;
//                                    for a «Frage des Tages» also poll and answers
//   POST /carousel/slides          → slide texts and caption, written by Claude
//   POST /carousel/quotes          → verbatim quotes found by Claude
//   POST /carousel/detect          → faces and details in one photo, found by Claude
//   POST /carousel/chart           → numbers of a chart/table in a picture or PDF, read by Claude
//
//   GET  /carousel/public/portfolio         → articles and short news for the public portfolio
//   GET  /carousel/public/article?link=…    → one article out of that list
//
// Every other route needs a signed-in user. Nothing is stored: the carousel is assembled
// and rendered in the browser.

const NotSignedInError = createError(
  'FORBIDDEN',
  'Anmeldung erforderlich.',
  401
)
const BadLinkError = createError(
  'INVALID_LINK',
  'Das ist kein Link auf einen bajour.ch-Artikel.',
  400
)
const NotFoundError = createError(
  'ARTICLE_NOT_FOUND',
  'Diesen Artikel gibt es nicht oder er ist nicht öffentlich.',
  404
)
const SourceError = createError(
  'SOURCE_FAILED',
  'Bajour.ch konnte gerade nicht gelesen werden. Versuche es noch einmal.',
  502
)
const EmptyError = createError(
  'MATERIAL_EMPTY',
  'Es fehlt der Artikeltext, aus dem Claude schreiben kann.',
  400
)
const BadImageError = createError(
  'INVALID_IMAGE',
  'Das Bild fehlt oder ist zu gross.',
  400
)
const BadUploadError = createError(
  'INVALID_UPLOAD',
  'Die Datei fehlt oder ist zu gross. Erlaubt sind Bilder bis 3 MB und PDFs bis 8 MB.',
  400
)
const BadDateError = createError(
  'INVALID_DATE',
  'Das Datum ist ungültig. Erwartet wird z. B. 2026-11-29.',
  400
)
const NoVotesError = createError(
  'VOTES_NOT_FOUND',
  'Für dieses Datum hat das BFS keine Abstimmungsresultate veröffentlicht.',
  404
)
const VotesSourceError = createError(
  'VOTES_SOURCE_FAILED',
  'Die Abstimmungsdaten des BFS konnten gerade nicht gelesen werden. Versuche es noch einmal.',
  502
)
const NoElectionError = createError(
  'ELECTION_NOT_FOUND',
  'Diese Wahl gibt es auf data.bs.ch nicht (oder sie ist keine Majorzwahl).',
  404
)
const ElectionSourceError = createError(
  'ELECTION_SOURCE_FAILED',
  'Die Wahldaten von data.bs.ch konnten gerade nicht gelesen werden. Versuche es noch einmal.',
  502
)
const FactsSourceError = createError(
  'FACTS_SOURCE_FAILED',
  'Die Zahlen von data.bs.ch konnten gerade nicht gelesen werden. Versuche es noch einmal.',
  502
)
const NoAiError = createError(
  'AI_UNAVAILABLE',
  'Claude ist für dieses Tool nicht eingerichtet. Nutze die Varianten ohne KI.',
  503
)
const AiFailedError = createError(
  'AI_FAILED',
  'Claude hat keine brauchbare Antwort geliefert. Versuche es noch einmal.',
  502
)

const aiConfigured = (): boolean => optionalEnv('ANTHROPIC_API_KEY', '') !== ''

export default defineEndpoint((router, { logger }) => {
  const wepublish = wepublishClient(
    optionalEnv('WEPUBLISH_API_URL', DEFAULT_WEPUBLISH_API)
  )

  let newsTagId: string | null = null

  // Public, before the sign-in guard: read-only, cached, no AI (see public.ts).
  const portfolioData = ttlCache(async () => {
    newsTagId =
      newsTagId ??
      tagIdOf(await wepublish(TAG_QUERY, { tag: NEWS_TAG }), NEWS_TAG)
    const [list, news] = await Promise.all([
      wepublish(LIST_QUERY, { take: 80 }),
      newsTagId === null
        ? Promise.resolve(null)
        : wepublish(NEWS_QUERY, { take: 40, tags: [newsTagId] })
    ])
    return {
      articles: withPhotos(normalizeSummaries(list), 30),
      news: news === null ? [] : normalizeNews(news)
    }
  })

  router.get(
    '/public/portfolio',
    async (_req: ApiRequest, res: Response, next: NextFunction) => {
      try {
        return res.json({ data: await portfolioData() })
      } catch (error) {
        logger.error(error, 'carousel: public portfolio failed')
        return next(new SourceError())
      }
    }
  )

  router.get(
    '/public/article',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      const slug = slugFromLink(String(req.query['link'] ?? ''))
      if (slug === null) return next(new BadLinkError())
      try {
        const { articles } = await portfolioData()
        if (!publicSlugAllowed(slug, articles)) return next(new NotFoundError())
        const article = normalizeArticle(
          await wepublish(ARTICLE_QUERY, { slug })
        )
        if (article === null) return next(new NotFoundError())
        return res.json({ data: article })
      } catch (error) {
        logger.error(error, `carousel: public article ${slug} failed`)
        return next(new SourceError())
      }
    }
  )

  router.use((req: ApiRequest, _res: Response, next: NextFunction) => {
    if (!isAuthenticated(req)) return next(new NotSignedInError())
    next()
  })

  router.get('/status', (_req: ApiRequest, res: Response) => {
    res.json({ data: { ai: aiConfigured() } })
  })

  router.get(
    '/articles',
    async (_req: ApiRequest, res: Response, next: NextFunction) => {
      try {
        // Many short news items have no picture; fetch more and keep the ones with photos.
        const data = await wepublish(LIST_QUERY, { take: 80 })
        return res.json({ data: withPhotos(normalizeSummaries(data), 30) })
      } catch (error) {
        logger.error(error, 'carousel: article list failed')
        return next(new SourceError())
      }
    }
  )

  let fdtTagId: string | null = null
  router.get(
    '/fdt',
    async (_req: ApiRequest, res: Response, next: NextFunction) => {
      try {
        fdtTagId =
          fdtTagId ??
          tagIdOf(await wepublish(TAG_QUERY, { tag: FDT_TAG }), FDT_TAG)
        if (fdtTagId === null) return res.json({ data: [] })
        const data = await wepublish(TAGGED_LIST_QUERY, {
          take: 30,
          tags: [fdtTagId]
        })
        return res.json({ data: normalizeSummaries(data) })
      } catch (error) {
        logger.error(error, 'carousel: fdt list failed')
        return next(new SourceError())
      }
    }
  )

  router.get(
    '/news',
    async (_req: ApiRequest, res: Response, next: NextFunction) => {
      try {
        newsTagId =
          newsTagId ??
          tagIdOf(await wepublish(TAG_QUERY, { tag: NEWS_TAG }), NEWS_TAG)
        if (newsTagId === null) return res.json({ data: [] })
        const data = await wepublish(NEWS_QUERY, {
          take: 40,
          tags: [newsTagId]
        })
        return res.json({ data: normalizeNews(data) })
      } catch (error) {
        logger.error(error, 'carousel: news list failed')
        return next(new SourceError())
      }
    }
  )

  // Results change every few minutes while votes are counted: keep each answer one minute.
  const voteinfoUrl = optionalEnv('VOTEINFO_URL', DEFAULT_VOTEINFO_URL)
  const getVoteFile = voteinfoClient()
  const voteCache = new Map<string, { at: number; day: VoteDay | null }>()
  router.get(
    '/votes',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      const raw = String(req.query['date'] ?? '').trim()
      const date = raw === '' ? null : voteDate(raw)
      if (raw !== '' && date === null) return next(new BadDateError())
      const key = date ?? 'latest'
      let cached = voteCache.get(key)
      if (!cached || Date.now() - cached.at > 60_000) {
        try {
          cached = {
            at: Date.now(),
            day: await loadVoteDay(getVoteFile, voteinfoUrl, date)
          }
        } catch (error) {
          logger.error(error, `carousel: votes ${key} failed`)
          return next(new VotesSourceError())
        }
        if (voteCache.size > 50) voteCache.clear()
        voteCache.set(key, cached)
      }
      if (cached.day === null) return next(new NoVotesError())
      return res.json({ data: cached.day })
    }
  )

  // Basel-Stadt publishes an election on the day: keep the list and each election one minute.
  const bsUrl = optionalEnv('BS_OPENDATA_URL', DEFAULT_BS_OPENDATA_URL)
  const getOpendata = opendataClient()
  const electionCache = new Map<
    string,
    { at: number; value: ElectionEntry[] | Election | null }
  >()
  router.get(
    '/elections',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      const raw = String(req.query['id'] ?? '').trim()
      const id = raw === '' ? null : electionId(raw)
      if (raw !== '' && id === null) return next(new NoElectionError())
      const key = id ?? 'list'
      let cached = electionCache.get(key)
      if (!cached || Date.now() - cached.at > 60_000) {
        try {
          cached = {
            at: Date.now(),
            value: id
              ? await loadElection(getOpendata, bsUrl, id)
              : await loadElectionList(getOpendata, bsUrl)
          }
        } catch (error) {
          logger.error(error, `carousel: elections ${key} failed`)
          return next(new ElectionSourceError())
        }
        if (electionCache.size > 50) electionCache.clear()
        electionCache.set(key, cached)
      }
      if (cached.value === null) return next(new NoElectionError())
      return res.json({ data: cached.value })
    }
  )

  // The figures change at most every quarter of an hour: keep them ten minutes.
  const baselFacts = ttlCache(
    () => loadBaselFacts(getOpendata, bsUrl),
    10 * 60_000
  )
  router.get(
    '/facts',
    async (_req: ApiRequest, res: Response, next: NextFunction) => {
      try {
        const facts = await baselFacts()
        if (!facts.length) return next(new FactsSourceError())
        return res.json({ data: facts })
      } catch (error) {
        logger.error(error, 'carousel: facts failed')
        return next(new FactsSourceError())
      }
    }
  )

  router.get(
    '/article',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      const slug = slugFromLink(String(req.query['link'] ?? ''))
      if (slug === null) return next(new BadLinkError())
      let article
      try {
        article = normalizeArticle(await wepublish(ARTICLE_QUERY, { slug }))
      } catch (error) {
        logger.error(error, `carousel: article ${slug} failed`)
        return next(new SourceError())
      }
      if (article === null) return next(new NotFoundError())
      if (article.poll && article.id !== '') {
        try {
          article.comments = normalizeComments(
            await wepublish(COMMENTS_QUERY, { id: article.id })
          )
        } catch (error) {
          // The poll still makes a carousel without the answers.
          logger.warn(error, `carousel: comments of ${slug} failed`)
        }
      }
      return res.json({ data: article })
    }
  )

  router.post(
    '/slides',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      if (!aiConfigured()) return next(new NoAiError())
      let prompt: string
      try {
        const b = (req.body ?? {}) as Record<string, unknown>
        prompt = buildSlidesPrompt({
          pre: String(b['pre'] ?? ''),
          title: String(b['title'] ?? ''),
          lead: String(b['lead'] ?? ''),
          body: String(b['body'] ?? ''),
          sections: Array.isArray(b['sections'])
            ? (b['sections'] as unknown[]).map((x) => {
                const o = (x ?? {}) as Record<string, unknown>
                return {
                  title: String(o['title'] ?? ''),
                  text: String(o['text'] ?? '')
                }
              })
            : []
        })
      } catch (error) {
        if (error instanceof EmptyMaterialError) return next(new EmptyError())
        return next(error)
      }
      try {
        const answer = await completeJson<unknown>({
          system: SLIDES_SYSTEM_PROMPT,
          prompt,
          maxTokens: 2048
        })
        return res.json({ data: parseSlides(answer) })
      } catch (error) {
        logger.error(error, 'carousel: slides failed')
        return next(new AiFailedError())
      }
    }
  )

  router.post(
    '/quotes',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      if (!aiConfigured()) return next(new NoAiError())
      const body = String(
        ((req.body ?? {}) as Record<string, unknown>)['body'] ?? ''
      )
      let prompt: string
      try {
        prompt = buildQuotesPrompt(body)
      } catch (error) {
        if (error instanceof EmptyMaterialError) return next(new EmptyError())
        return next(error)
      }
      try {
        const answer = await completeJson<unknown>({
          system: QUOTES_SYSTEM_PROMPT,
          prompt,
          maxTokens: 2048
        })
        return res.json({ data: parseQuotes(answer, body) })
      } catch (error) {
        logger.error(error, 'carousel: quotes failed')
        return next(new AiFailedError())
      }
    }
  )

  router.post(
    '/detect',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      if (!aiConfigured()) return next(new NoAiError())
      const image = parseImageDataUrl(
        ((req.body ?? {}) as Record<string, unknown>)['image']
      )
      if (image === null) return next(new BadImageError())
      try {
        const answer = await completeJson<unknown>({
          prompt: DETECT_PROMPT,
          images: [image],
          maxTokens: 1024
        })
        return res.json({ data: { regions: parseRegions(answer) } })
      } catch (error) {
        logger.error(error, 'carousel: detect failed')
        return next(new AiFailedError())
      }
    }
  )

  router.post(
    '/chart',
    async (req: ApiRequest, res: Response, next: NextFunction) => {
      if (!aiConfigured()) return next(new NoAiError())
      const b = (req.body ?? {}) as Record<string, unknown>
      const upload = parseUploadDataUrl(b['file'])
      if (upload === null) return next(new BadUploadError())
      try {
        const answer = await completeJson<unknown>({
          system: CHART_SYSTEM_PROMPT,
          prompt: buildChartPrompt(String(b['hint'] ?? '')),
          ...(upload.kind === 'pdf'
            ? {
                documents: [{ mediaType: upload.mediaType, data: upload.data }]
              }
            : { images: [{ mediaType: upload.mediaType, data: upload.data }] }),
          maxTokens: 4096
        })
        return res.json({ data: parseChartAnswer(answer) })
      } catch (error) {
        logger.error(error, 'carousel: chart failed')
        return next(new AiFailedError())
      }
    }
  )
})
