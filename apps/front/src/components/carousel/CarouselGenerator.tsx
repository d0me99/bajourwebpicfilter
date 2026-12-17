// @ts-nocheck
'use client'

// The Social-Media carousel generator, ported from the design prototype
// («Bajour Bild-Looks – Spielwiese», Social.dc.html). Everything visual happens here
// in the browser — canvas rendering, the slide editor, PNG export. Everything else
// goes through /api/carousel/* to the Directus extension: reading bajour.ch articles,
// prompts and Claude calls, validation of Claude's answers.
//
// The state model and the drawing code are the prototype's, kept as one class so
// they stay comparable with it; type checking is off for this file for that reason.
// Pure helpers with rules live typed and tested in src/lib/carousel/text.ts.

import { Component, Fragment, type ReactNode } from 'react'
import {
  BLANK,
  COMBOS,
  FORMATS,
  LOGO_COLORS,
  LOGO_POS,
  LOGO_WHERE,
  TEXT_COLORS,
  clamp01,
  drawLines,
  drawLogo,
  findSalient,
  fitText,
  hexRgb,
  renderColorLook,
  renderLook,
  renderLookReal,
  wrapLines
} from '@/lib/carousel/engine'
import {
  altText,
  answerKey,
  mergeAnswers,
  bareQuote,
  bestTextColor,
  interviewQuotes,
  speakerPhotos,
  splitLead,
  contextSlides,
  creditLine,
  dotGrid,
  initials,
  keyFact,
  creditText,
  clearPatch,
  dragWindow,
  windowGrip,
  windowToFrame,
  fallbackCaption,
  findQuotes,
  normText,
  paragraphs,
  pollCaption,
  pollShares,
  sentences,
  shortenTo,
  slideFileName,
  slidesFromArticle,
  textLayout,
  TEXT_LAYOUTS,
  webFileName,
  webItems,
  fdtPhotoIndex,
  reelZones,
  lookImageUrl,
  lookCell,
  isImageFile,
  isHeic
} from '@/lib/carousel/text'
import {
  LT_FPS,
  LT_H,
  LT_PRESETS,
  LT_STYLES,
  LT_W,
  LT_FORMATS,
  drawLowerThird,
  ltFrameName,
  ltFrames
} from '@/lib/carousel/lowerthird'
import { zipStore } from '@/lib/carousel/zip'
import {
  MOTION_FORMATS,
  MOTION_FPS,
  MOTION_SECONDS,
  MOTION_STYLES,
  motionFileName,
  motionFormat,
  motionFrames,
  revealRadius,
  windowAt,
  zoomRect
} from '@/lib/carousel/motion'
import {
  PORTRAIT_LOOKS,
  PORTRAIT_SHAPES,
  PORTRAIT_SIZES,
  headCrop,
  portraitFileNames,
  portraitSize
} from '@/lib/carousel/portrait'
import { movH264, movPng } from '@/lib/carousel/mov'
import {
  SUB_FORMATS,
  SUB_FPS,
  SUB_STYLES,
  cueAt,
  cueWarnings,
  drawSubtitle,
  parseSubtitles,
  shortTime,
  subMaxChars,
  subtitleDuration,
  subtitleFrames,
  toSrt
} from '@/lib/carousel/subtitles'
import {
  OV_H,
  OV_STYLES,
  OV_W,
  drawOverlay,
  newOverlay,
  overlayColors,
  overlayFileName,
  storySafe
} from '@/lib/carousel/overlay'
import { SCALE_WIDTH, edgeDensity, luminance, shotCellFactor } from '@/lib/carousel/scale'
import { boldCell, RASTER_SIZES, RASTER_STYLES, renderBold } from '@/lib/carousel/bold'
import { CUT_STYLES, edgeAlpha, haloDot } from '@/lib/carousel/cutout'
import { CUT_CASES, LOOK_CASES } from '@/lib/carousel/cutcases'
import {
  SENDERS,
  SERIES,
  SERIES_H,
  SERIES_W,
  drawSeriesSlide,
  newSeriesPost,
  campaignProgress,
  factFromData,
  factValue,
  seriesCaption,
  seriesFileName,
  seriesPalette,
  seriesSlides,
  formatShare,
  parseVotes,
  votePair,
  voteDayHeadline,
  voteState,
  VOTE_STATE_LABEL,
  defaultVoteKeys,
  voteDayGroups,
  voteDayLabel,
  raceFromElection
} from '@/lib/carousel/series'
import {
  NEWS_H,
  NEWS_W,
  NEWS_WEEK_MAX,
  dayLabel,
  drawNewsSlide,
  lastWeek,
  newsAlt,
  newsCaption,
  newsFileName,
  newsSlides,
  newsTextFlow,
  withNewsPhotos,
  pickedNews
} from '@/lib/carousel/news'
import { excerpt, firstSentences, quoteState, toggleSentence } from '@/lib/carousel/excerpt'
import { deckNotes, flowText } from '@/lib/carousel/flow'
import {
  CHART_BGS,
  CHART_EXAMPLES,
  CHART_FORMATS,
  parseNumber,
  CHART_TYPES,
  chartAlt,
  chartFileName,
  chartPalette,
  chartWarnings,
  drawChart,
  newChart,
  addRow,
  addSeries,
  cycleMark,
  drawnMarks,
  followMarks,
  markOf,
  MARK_COLORS,
  isTablePaste,
  notNumbers,
  parseTable,
  rawFromTable,
  removeRow,
  removeSeries,
  setCell,
  setLabel,
  setName,
  moveMarks,
  moveRowTo,
  tableFromRaw,
  MAX_EDIT_SERIES
} from '@/lib/carousel/chart'
import { importKind, readChartFile } from '@/lib/carousel/chartimport'
import { TR_COLORS, TR_KINDS, TR_ORDERS, drawTransition } from '@/lib/carousel/transitions'
import { SOCIAL_FORMATS, formatInset, formatSuffix, socialFormat } from '@/lib/carousel/formats'

// ---------------------------------------------------------------------------------
// Small helpers

/** Inline style from a CSS string, so the prototype's styles carry over verbatim. */
const cssCache = new Map()
function css(text) {
  let hit = cssCache.get(text)
  if (hit) return hit
  hit = {}
  for (const decl of text.split(';')) {
    const i = decl.indexOf(':')
    if (i < 0) continue
    const prop = decl.slice(0, i).trim()
    const value = decl.slice(i + 1).trim()
    if (!prop) continue
    hit[prop.startsWith('--') ? prop : prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value
  }
  if (cssCache.size > 3000) cssCache.clear()
  cssCache.set(text, hit)
  return hit
}

async function api(action, { query, body } = {}) {
  const res = await fetch(`/api/carousel/${action}${query ? `?${new URLSearchParams(query)}` : ''}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store'
  })
  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }
  if (!res.ok) {
    const err = new Error(payload?.errors?.[0]?.message || 'Das hat nicht geklappt. Versuche es noch einmal.')
    err.status = res.status
    throw err
  }
  return payload?.data
}

// The public portfolio (/portfolio, no sign-in): the article list and the short news come in one
// cached answer, one article out of that list on its own. Everything else is not offered there.
let publicData = null
function publicApi(action, { query } = {}) {
  if (action === 'status') return Promise.resolve({ ai: false })
  if (action === 'articles' || action === 'news') {
    publicData =
      publicData ||
      fetch('/api/public/portfolio', { cache: 'no-store' })
        .then((r) =>
          r.ok ? r.json() : Promise.reject(new Error('Bajour.ch konnte gerade nicht gelesen werden.'))
        )
        .then((p) => p.data)
        .catch((e) => {
          publicData = null
          throw e
        })
    return publicData.then((d) => d[action])
  }
  if (action === 'article')
    return fetch('/api/public/article?' + new URLSearchParams(query), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Dieser Artikel ist hier nicht verfügbar.'))))
      .then((p) => p.data)
  return Promise.reject(new Error('Im öffentlichen Portfolio nicht verfügbar.'))
}

/** CSS width of a main preview: at most `max` px and never taller than the window (w × h is its format). */
function previewWidth(max, w, h) {
  return `min(100%, ${max}px, calc((100vh - 150px) * ${w} / ${h}))`
}

const GLOBAL_CSS = `
@font-face { font-family: 'Roboto'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('/fonts/roboto-latin.woff2') format('woff2'); }
.bjc { font-family: 'Roboto', sans-serif; color: #1a1a1a; }
.bjc a { color: #770A6A } .bjc a:hover { color: #4a0642 }
.bjc input[type=range] { accent-color: #FF0D63; width: 100% }
.bjc .btn:focus-visible, .bjc .btn:focus-within, .bjc textarea:focus-visible, .bjc input:focus-visible { outline: 3px solid #FF0D63; outline-offset: 2px }
.bjc .btn:disabled { opacity: 0.6; cursor: progress }
.bjc .clamp2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
.bjc .clamp4 { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden }
.bjc .igtrack::-webkit-scrollbar { display: none }
/* Phones: inline styles carry the desktop layout, these rules (with !important) fold it up. */
@media (max-width: 700px) {
  .bjc-channels .bjc-tabsub { display: none !important; }
  .bjc-channels button { padding: 10px 4px !important; font-size: 16px !important; align-items: center !important; }
  .bjc.bjc-root { padding: 12px 14px 0 !important; gap: 16px !important }
  .bjc .bjc-h1 { font-size: 26px !important }
  .bjc .bjc-steps ol { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 4px !important }
  .bjc .bjc-steps button { flex-direction: column; justify-content: center; gap: 3px !important; min-height: 58px !important; padding: 4px 2px !important; text-align: center !important; font-size: 11px !important; line-height: 1.15 !important; border-radius: 8px !important }
  .bjc .bjc-steps button > span { flex: 0 0 22px !important; width: 22px !important; height: 22px !important; font-size: 12px !important }
  .bjc .bjc-panel { padding: 14px !important; max-width: none !important }
  .bjc .bjc-navbar { position: sticky; bottom: 0; z-index: 6; background: #ffffff; margin: 0 -14px; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)) !important; flex-wrap: nowrap !important; gap: 8px !important; box-shadow: 0 -2px 10px rgba(0,0,0,0.08) }
  .bjc .bjc-navbar > * { flex: 1 1 0; min-width: 0; padding: 0 8px !important; font-size: 14px !important }
  .bjc .bjc-navbar > span { display: none }
  .bjc .bjc-editor { padding: 12px !important; border-width: 2px !important }
  .bjc .bjc-eprev { position: sticky; top: 0 !important; z-index: 5; flex: 1 1 100% !important; align-items: center; background: #ffffff; padding: 6px 0 8px; box-shadow: 0 6px 8px -6px rgba(0,0,0,0.15) }
  .bjc .bjc-eprev canvas { width: auto !important; height: 32vh; max-width: 100% }
  .bjc .bjc-eprev .bjc-ehint { display: none }
  .bjc .bjc-stick { position: static !important; max-height: none !important; overflow: visible !important }
}
`

const SECTION_HEAD =
  'font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #770A6A'
const BTN_MAIN =
  "min-height: 44px; border-radius: 8px; border: 2px solid #770A6A; background: #770A6A; color: #ffffff; font: 700 15px 'Roboto', sans-serif; cursor: pointer"
const BTN_MAIN_SM =
  "min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: #770A6A; color: #ffffff; font: 700 14px 'Roboto', sans-serif; cursor: pointer"
const BTN_OUTLINE =
  "min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: transparent; color: #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer"
// Picture colour: the palette film (Basler Rasterfilm) or a screen that keeps the photo's own colours.
// «film»: the Basler Rasterfilm (fine screen plus coarse film window) in the photo's real colours.
const COLOR_MODES = [
  { id: 'farbraster', name: 'Farbraster' },
  { id: 'film', name: 'Rasterfilm (echte Farben)' },
  { id: 'palette', name: 'Rasterfilm (Palette)' },
  { id: 'overlay', name: 'Foto + Overlay' }
]
const OVERLAYS = [
  { name: 'Pink', c: '#FF0D63' },
  { name: 'Aubergine', c: '#770A6A' },
  { name: 'Schwarz', c: '#1A1A1A' },
  { name: 'Weiss', c: '#FFFFFF' },
  { name: 'Pfirsich', c: '#FDDDD2' }
]
const WEB_LOOKS = [
  {
    id: 'fenster',
    name: 'Mit Fenster',
    hint: 'Gerastert. Gesichter fein, damit man die Person erkennt; andere Motive in einem gröberen Fenster.'
  },
  { id: 'voll', name: 'Ganz gerastert', hint: 'Das ganze Bild gleichmässig gerastert, ohne Fenster.' },
  { id: 'original', name: 'Original', hint: 'Zum Vergleich: das Foto, wie es heute im Artikel steht.' }
]
/** Title image of a «Frage des Tages» on the website: 3:2, as the ones made by hand before. */
const FDT_W = 1800,
  FDT_H = 1200
const FDT_LAYOUTS = [
  { id: 'bild', name: 'Frage aufs Bild' },
  { id: 'fuellen', name: '? aus dem Foto' },
  { id: 'raster', name: '?-Raster über Foto' }
]
/** Width of a photo for the website, in pixels. */
const WEB_WIDTH = 1440
const STEPS = [
  [1, 'Artikel'],
  [2, 'Inhalt'],
  [3, 'Gestaltung'],
  [4, 'Vorschau & Export']
]
const HINT = 'font-size: 12px; line-height: 1.4; color: #3d3d3d'
// Coats of arms built in (public domain, public/wappen): offered for vote and election slides and
// the story overlay, so nobody has to look for the files.
const WAPPEN = [
  { key: 'bs', name: 'Basel-Stadt', src: '/wappen/bs-stab.svg' },
  { key: 'bl', name: 'Basel-Landschaft', src: '/wappen/bl-stab.svg' },
  { key: 'ch', name: 'Schweiz', src: '/wappen/ch.svg' }
]
const STATUS = 'font-size: 13px; line-height: 1.4; color: #3d3d3d'

function makeDeck(art) {
  if (art.poll) return makePollDeck(art)
  if ((art.interview || []).length >= 3) return makeInterviewDeck(art)
  const auto = slidesFromArticle(art)
  return {
    texts: auto.texts,
    heads: auto.heads,
    cover: art.title,
    end: 'Den ganzen Artikel liest du auf bajour.ch',
    caption: art.title ? fallbackCaption(art) : '',
    body: art.body || '',
    source: art.listicle ? 'liste' : 'artikel',
    photos: (art.photos || []).map((p) => ({ ...p, full: true, use: !p.portrait, regions: [] })),
    coverPhoto: 0,
    editPhoto: 0,
    pick: auto.pick,
    cfg: {},
    // The title sits directly on the full picture; «Mit Balken» in the slide editor brings the box back.
    tstyle: { cover: { mode: 'frei' } },
    quotes: (art.quotes || []).map((q) => ({ on: true, ...q }))
  }
}

/**
 * Interview: the answers are the substance, not the questions. The lead opens, then
 * each answer becomes a quote slide with its speaker and, small above it, its question.
 */
/** The first answer of each speaker gets the photo whose caption names them. */
function withPortraits(quotes, photos) {
  const map = speakerPhotos(
    quotes.map((q) => q.author),
    photos.map((p) => p.caption || '')
  )
  const seen = new Set()
  return quotes.map((q) => {
    const j = map[q.author]
    const photo = j >= 0 && !seen.has(q.author) ? j : -1
    seen.add(q.author)
    return { ...q, photo }
  })
}

function makeInterviewDeck(art) {
  const base = makeDeck({ ...art, interview: [] })
  const lead = splitLead(art.lead || '').slice(0, 2)
  return {
    ...base,
    texts: lead.length ? lead : ['Worum es im Interview geht: hier eintippen.'],
    heads: lead.map(() => ''),
    pick: {},
    source: 'interview',
    quotes: withPortraits(interviewQuotes(art.interview), base.photos).concat(
      base.quotes.map((q) => ({ ...q, on: false }))
    )
  }
}

/**
 * «Frage des Tages»: question on the cover, its context, the result of the vote, then
 * the answers as quote slides. Invited voices and the best rated answers come first;
 * the first four are switched on, the rest can be switched on under «4 · Antworten».
 */
function makePollDeck(art) {
  const poll = art.poll,
    context = contextSlides(poll.context, 1, 200)
  const base = makeDeck({ ...art, poll: null, quotes: [] })
  // Portraits shown next to an answer on bajour.ch (mostly the invited voices).
  const photos = base.photos.slice()
  const photoOf = (c) => {
    if (!c.photo) return -1
    photos.push({
      img: c.photo.img,
      credit: c.photo.credit,
      caption: c.author,
      full: true,
      use: false,
      portrait: true,
      regions: []
    })
    return photos.length - 1
  }
  const quotes = (art.comments || []).map((c, k) => ({
    on: k < 4,
    src: answerKey(c.author, c.text || c.title),
    text: '«' + (c.text || c.title) + '»',
    // The answer as written; `keep` = the sentences of an excerpt, null = the whole answer.
    full: c.text || c.title,
    keep: null,
    author: c.author,
    photo: photoOf(c),
    rating: c.rating,
    ratings: c.ratings,
    mono: initials(c.author),
    stance: -1,
    meta:
      (c.invited ? 'Eingeladen · ' : '') +
      (c.title ? '«' + c.title + '»' : '') +
      (c.ratings
        ? ' · ' + String(c.rating).replace('.', ',') + ' Sterne von ' + c.ratings
        : ' · noch nicht bewertet')
  }))
  return {
    ...base,
    photos,
    fact: keyFact(poll.context),
    texts: context.length ? context : ['Worum es geht: hier eintippen.'],
    heads: context.map((_, i) => (i === 0 ? 'Darum geht es' : '')),
    pick: {},
    cover: poll.question || art.title,
    end: 'Stimm ab und diskutiere mit auf bajour.ch',
    caption: pollCaption(poll.question || art.title, poll.answers),
    body: poll.context,
    source: 'frage',
    poll: { answers: poll.answers, head: 'Zwischenstand der Abstimmung' },
    quotes
  }
}

// ---------------------------------------------------------------------------------

/** `fitText` under another name, for `drawSlide`, which wraps it to notice lost words. */
const fitToBox = fitText

/** Example question for the «Frage des Tages» title image in the portfolio. */
const PF_QUESTION = 'Braucht Basel mehr Grün in der Innenstadt?'
const PF_COLORS = [
  { name: 'Pink', c: '#FF0D63', role: 'Akzent, Punkte, Hervorhebung' },
  { name: 'Aubergine', c: '#770A6A', role: 'Hauptfarbe, Flächen, Schrift' },
  { name: 'Pfirsich', c: '#FDDDD2', role: 'Papier, ruhige Flächen' },
  { name: 'Schwarz', c: '#1A1A1A', role: 'Schrift, Kontrast' },
  { name: 'Weiss', c: '#FFFFFF', role: 'Schrift auf Farbe' }
]

export class CarouselGenerator extends Component<{ portfolio?: boolean; publicView?: boolean }, any> {
  /** The backend: signed in through /api/carousel/*, the public portfolio through /api/public/*. */
  api(action, opts) {
    return this.props.publicView ? publicApi(action, opts) : api(action, opts)
  }
  constructor(props) {
    super(props)
    this.state = {
      sel: -1,
      arts: [],
      decks: [],
      listStatus: 'Artikel werden geladen …',
      loadingArt: -1,
      listMode: 'artikel',
      fdtStatus: '',
      fdtLoaded: false,
      format: '45',
      single: false,
      cell: 6,
      bright: 0,
      seed: 1,
      ink1: '#770A6A',
      ink2: '#FF0D63',
      paper: '#FDDDD2',
      colorMode: 'farbraster',
      ocol: '#FF0D63',
      oalpha: 70,
      winColor: 'same',
      canSample: false,
      canImages: false,
      generating: false,
      detecting: false,
      quoting: false,
      quoteStatus: '',
      link: '',
      linkStatus: '',
      editKey: null,
      // Slides (from 1) where a text ends in «…», found while drawing.
      cutSlides: [],
      logoOn: true,
      logoPos: 'tr',
      logoColor: 'schwarz',
      logoWhere: 'alle',
      genStatus: '',
      detectStatus: '',
      saveStatus: '',
      copied: false,
      step: 1,
      ctab: 'text',
      igIdx: 0,
      refreshing: false,
      refreshStatus: '',
      channel: 'social',
      webLook: 'fenster',
      webStatus: '',
      webTool: 'artikel',
      socialTool: 'carousel',
      videoTool: 'bauchbinde',
      // «Serien-Posts»: one post per series, kept while switching; sender and partner apply to all.
      seriesKind: 'waslauft',
      seriesPosts: {
        abstimmung: newSeriesPost('abstimmung'),
        kulturtipp: newSeriesPost('kulturtipp'),
        waslauft: newSeriesPost('waslauft'),
        wahl: newSeriesPost('wahl'),
        zitat: newSeriesPost('zitat'),
        zahlen: newSeriesPost('zahlen'),
        kampagne: newSeriesPost('kampagne')
      },
      seriesSender: 'redaktion',
      seriesPartner: '',
      seriesFormat: '45',
      newsFormat: '45',
      // «Abstimmungssonntag» filled from the BFS open data (GET /carousel/votes)
      voteDate: '',
      voteLatest: true,
      voteAuto: false,
      elList: null,
      elId: '',
      elLoading: false,
      elStatus: '',
      voteChecked: '',
      voteDay: null,
      voteKeys: [],
      voteNotes: [],
      voteStatus: '',
      voteLoading: false,
      seriesPhotos: [],
      seriesStatus: '',
      // «Grafik & Statistik»: the form, the data as text, the uploaded picture or PDF.
      chart: newChart(),
      chartRaw: rawFromTable(newChart()),
      // «Kurz-News»: the list from bajour.ch, the week's pick, the single item.
      newsList: [],
      newsLoaded: false,
      newsLoading: false,
      newsStatus: '',
      newsMode: 'woche',
      newsPick: [],
      newsOne: '',
      // Photos chosen by hand per news item (slug): an upload, or null for «ohne Foto».
      newsPhotos: {},
      newsWithText: true,
      chartFormat: 'web',
      chartBg: 'papier',
      chartLogo: true,
      chartUpload: null,
      chartHint: '',
      chartReaderPick: 'claude',
      chartDrag: null,
      ov: newOverlay(),
      ovBg: 'karo',
      ovSafe: true,
      ovEmblemName: '',
      ovStatus: '',
      chartBusy: false,
      chartStatus: '',
      chartEstimated: false,
      reelRed: true,
      ltName: '',
      ltRole: '',
      ltPreset: 'aubergine',
      ltStyle: 'wachsen',
      autoCell: true,
      cutout: 'aus',
      // Raster of the picture posts: «fein» = the Basler Rasterfilm, else a bold style (bold.ts).
      rasterStyle: 'fein',
      rasterSize: 'mittel',
      maskVer: 0,
      cutStatus: '',
      trKind: 'blende',
      trOrder: 'mitte',
      trColor: '#FF0D63',
      trDur: 1,
      trFormat: '9:16',
      ltFormat: '916',
      trMatte: false,
      trPlay: true,
      trBusy: false,
      trStatus: '',
      ltDur: 5,
      ltBg: 'karo',
      ltPlay: true,
      ltStatus: '',
      ltBusy: false,
      subCues: [],
      subStyle: 'raster',
      subPlace: 'unten',
      subPreset: 'aubergine',
      subFormat: '916',
      subStatus: '',
      subBusy: false,
      subName: 'untertitel',
      subVideo: '',
      subCur: -1,
      bkLook: 'farbraster',
      bkView: 'desktop',
      bkSel: -1,
      uploadStatus: ''
    }
    this.imgs = {}
    this.slideEls = {}
    this.webEls = {}
    this.webRefs = {}
    this.simEls = {}
    this.simRefs = {}
    this.simSpecs = {}
    this.layerCache = {}
    this.raf = 0
  }

  componentDidMount() {
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('900 60px Roboto'),
        document.fonts.load('700 30px Roboto'),
        document.fonts.load('500 30px Roboto')
      ])
        .then(() => {
          this.fontKey = 'ready'
          // The number of slides of a long text depends on the font.
          this.flowCache = {}
          this.forceUpdate()
          this.forceAll()
        })
        .catch(() => {})
    }
    this.api('status')
      .then((s) => this.setState({ canSample: !!s?.ai, canImages: !!s?.ai }))
      .catch(() => {})
    this.loadList()
  }
  componentDidUpdate() {
    this.schedule()
    this.portfolioMasks()
  }
  /** The portfolio looks for people in every photo of its example, for the cut-out examples. */
  portfolioMasks() {
    if (!this.props.portfolio) return
    const pd = this.deck()
    const all = [...(pd ? pd.photos : []), ...this.cutCases().map((c) => this.casePhoto(c))]
    for (const c of this.lookCases()) this.loadImg(c.img)
    for (const ph of all) if (this.ready(this.imgs[ph.img])) this.ensureMask(ph)
  }
  /** The portfolio's look test cases; `pfLookCases` on the instance replaces them (for curating). */
  lookCases() {
    return this.pfLookCases || LOOK_CASES
  }
  /** The portfolio's cut-out test cases; `pfCases` on the instance replaces them (for curating). */
  cutCases() {
    return this.pfCases || CUT_CASES
  }
  /** A test case as a photo object the drawing code understands; one object per URL. */
  casePhoto(c) {
    this.casePhotos = this.casePhotos || {}
    return (this.casePhotos[c.img] = this.casePhotos[c.img] || { img: c.img, regions: [] })
  }
  componentWillUnmount() {
    if (this.raf) cancelAnimationFrame(this.raf)
    if (this.motionRaf) cancelAnimationFrame(this.motionRaf)
    if (this.ltRaf) cancelAnimationFrame(this.ltRaf)
    if (this.subRaf) cancelAnimationFrame(this.subRaf)
    if (this.state.subVideo) URL.revokeObjectURL(this.state.subVideo)
    if (this.trRaf) cancelAnimationFrame(this.trRaf)
    if (this.loopRaf) cancelAnimationFrame(this.loopRaf)
    if (this.voteTimer) clearInterval(this.voteTimer)
  }

  // --- Articles -------------------------------------------------------------------

  loadList() {
    this.setState({ listStatus: 'Artikel werden geladen …' })
    this.api('articles')
      .then((list) => {
        const known = new Set(this.state.arts.map((a) => a.slug))
        const add = (list || []).filter((a) => !known.has(a.slug)).map((a) => ({ ...a, loaded: false }))
        this.setState(
          {
            arts: this.state.arts.concat(add),
            decks: this.state.decks.concat(add.map(() => null)),
            listStatus: ''
          },
          () => {
            if (this.props.portfolio && this.state.sel < 0) this.portfolioPick(0)
            if (this.props.portfolio && !this.state.newsLoaded) this.loadNews()
          }
        )
      })
      .catch((e) => this.setState({ listStatus: e.message }))
  }

  /** The latest «Frage des Tages» posts, loaded when that list is opened the first time. */
  loadFdt() {
    this.setState({ listMode: 'fdt' })
    if (this.state.fdtLoaded) return
    this.setState({ fdtStatus: 'Fragen des Tages werden geladen …' })
    this.api('fdt')
      .then((list) => {
        const known = new Set(this.state.arts.map((a) => a.slug))
        const arts = this.state.arts.map((a) =>
          (list || []).some((f) => f.slug === a.slug) ? { ...a, fdt: true } : a
        )
        const add = (list || [])
          .filter((a) => !known.has(a.slug))
          .map((a) => ({ ...a, loaded: false, fdt: true }))
        this.setState({
          arts: arts.concat(add),
          decks: this.state.decks.concat(add.map(() => null)),
          fdtStatus: '',
          fdtLoaded: true
        })
      })
      .catch((e) => this.setState({ fdtStatus: e.message }))
  }

  /** Opens article n; loads its text, photos and quotes from bajour.ch the first time. */
  pickArticle(n) {
    const st = this.state
    if (st.decks[n]) {
      this.setState({ sel: n, saveStatus: '', editKey: null, step: 2, ctab: 'text', igIdx: 0 })
      return
    }
    const a = st.arts[n]
    this.setState({ loadingArt: n, linkStatus: '' })
    this.api('article', { query: { link: a.slug } })
      .then((full) => this.installArticle(n, full))
      .catch((e) => this.setState({ loadingArt: -1, linkStatus: e.message }))
  }

  installArticle(n, full) {
    const arts = this.state.arts.slice(),
      decks = this.state.decks.slice()
    const art = { ...arts[n], ...full, loaded: true }
    arts[n] = art
    decks[n] = makeDeck(art)
    decks[n].photos.forEach((p) => this.loadImg(p.img))
    const noPhoto = !art.photos.length
    this.setState({
      arts,
      decks,
      sel: n,
      loadingArt: -1,
      editKey: null,
      saveStatus: '',
      quoteStatus: '',
      step: 2,
      ctab: 'text',
      igIdx: 0,
      refreshStatus: '',
      genStatus: art.poll
        ? 'Frage des Tages: Frage, Kontext, Resultat und ' +
          Math.min(4, (art.comments || []).length) +
          ' Antworten. Weitere wählst du unter «Antworten» aus.'
        : (art.listicle
            ? 'Listicle erkannt: eine Slide pro Abschnitt mit seinem Foto. '
            : 'Die Slides nehmen Lead und Absätze aus dem Artikel. ') +
          (this.state.canSample
            ? 'Mit Claude werden die Texte runder.'
            : 'Passe die Texte rechts bei den Slides an.'),
      detectStatus: noPhoto ? 'Dieser Artikel hat keine Fotos. Lade Fotos hoch, jeweils mit Credit.' : ''
    })
  }

  /** A post built by hand: no article behind it, photos are uploaded and texts typed in. */
  newPost(extra) {
    const st = this.state,
      n = st.arts.length,
      x = extra || {}
    const art = {
      slug: 'eigen-' + Date.now(),
      url: '',
      pre: '',
      title: 'Eigener Post',
      lead: '',
      body: '',
      photos: [],
      quotes: [],
      sections: [],
      listicle: false,
      loaded: true,
      manual: true,
      ...(x.art || {})
    }
    const deck = {
      ...makeDeck(art),
      cover: 'Titel hier eingeben',
      texts: ['Text für die zweite Slide hier eingeben.'],
      heads: [''],
      pick: {},
      caption: '',
      end: 'Mehr dazu auf bajour.ch',
      source: 'eigen',
      ...(x.deck || {})
    }
    this.setState({
      arts: st.arts.concat([art]),
      decks: st.decks.concat([deck]),
      sel: n,
      editKey: null,
      saveStatus: '',
      quoteStatus: '',
      linkStatus: '',
      step: 2,
      ctab: 'text',
      igIdx: 0,
      genStatus:
        'Leerer Post: Texte rechts bei den Slides eintippen, mit «Textslide hinzufügen» weitere Slides anlegen.',
      detectStatus: 'Lade unter «Fotos» Bilder hoch, jeweils mit Credit.'
    })
  }
  /** Fetches the article again and adds answers written since it was opened. */
  refreshAnswers() {
    const st = this.state,
      n = st.sel,
      d = this.deck(),
      a = st.arts[n]
    if (!d || !a || !d.poll || st.refreshing) return
    this.setState({ refreshing: true, refreshStatus: 'Antworten werden neu geladen …' })
    this.api('article', { query: { link: a.url || a.slug } })
      .then((full) => {
        const dd = this.state.decks[n]
        if (!dd || !full.poll) {
          this.setState({ refreshing: false, refreshStatus: 'Keine Umfrage mehr im Artikel gefunden.' })
          return
        }
        const fresh = makePollDeck({ ...a, ...full })
        // New portraits go to the end of the deck's photos; their indices move with them.
        const photos = dd.photos.slice()
        const freshQuotes = fresh.quotes.map((q) => {
          if (q.photo < 0) return q
          const ph = fresh.photos[q.photo],
            at = photos.findIndex((x) => x.img === ph.img)
          if (at >= 0) return { ...q, photo: at }
          photos.push(ph)
          this.loadImg(ph.img)
          return { ...q, photo: photos.length - 1 }
        })
        const merged = mergeAnswers(dd.quotes, freshQuotes)
        const decks = this.state.decks.slice()
        decks[n] = { ...dd, photos, quotes: merged.list, poll: { ...dd.poll, answers: fresh.poll.answers } }
        const arts = this.state.arts.slice()
        arts[n] = { ...arts[n], ...full, loaded: true }
        const when = new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })
        this.setState({
          decks,
          arts,
          refreshing: false,
          refreshStatus:
            (merged.added
              ? merged.added +
                (merged.added === 1 ? ' neue Antwort' : ' neue Antworten') +
                ' unten angefügt, noch ausgeschaltet.'
              : 'Keine neuen Antworten.') +
            ' Abstimmung und Bewertungen sind aktualisiert (' +
            when +
            ').'
        })
      })
      .catch((e) => this.setState({ refreshing: false, refreshStatus: e.message }))
  }

  setPre(pre) {
    const arts = this.state.arts.slice(),
      n = this.state.sel
    if (!arts[n]) return
    arts[n] = { ...arts[n], pre }
    this.setState({ arts })
  }

  loadLink() {
    const st = this.state,
      raw = String(st.link || '').trim()
    if (!raw) {
      this.setState({ linkStatus: 'Füge zuerst einen Link auf einen bajour.ch-Artikel ein.' })
      return
    }
    this.setState({ linkStatus: 'Artikel wird geladen …' })
    this.api('article', { query: { link: raw } })
      .then((full) => {
        const n = this.state.arts.findIndex((a) => a.slug === full.slug)
        if (n >= 0 && this.state.decks[n]) {
          this.setState({
            sel: n,
            link: '',
            editKey: null,
            step: 2,
            linkStatus: 'Diesen Artikel hast du schon geöffnet. Er ist ausgewählt.'
          })
          return
        }
        if (n >= 0) {
          this.installArticle(n, full)
          this.setState({ link: '', linkStatus: 'Text, Fotos und Credits sind geladen.' })
          return
        }
        const arts = this.state.arts.concat([
          {
            slug: full.slug,
            url: full.url,
            pre: full.pre,
            title: full.title,
            img: full.photos[0]?.img || null,
            photos: full.photos.length
          }
        ])
        this.setState({ arts, decks: this.state.decks.concat([null]), link: '' }, () => {
          this.installArticle(arts.length - 1, full)
          this.setState({ linkStatus: 'Text, Fotos und Credits sind geladen.' })
        })
      })
      .catch((e) => this.setState({ linkStatus: e.message }))
  }

  // --- Images and drawing -----------------------------------------------------------

  loadImg(url, onFail) {
    if (!url || this.imgs[url] !== undefined) return
    this.imgs[url] = null
    const im = new Image()
    // The media server sends CORS headers; without this the canvas would be tainted
    // and neither the raster nor the PNG export would work.
    if (!url.startsWith('blob:') && !url.startsWith('data:')) im.crossOrigin = 'anonymous'
    im.onload = () => {
      this.imgs[url] = im
      this.forceAll()
      this.portfolioMasks()
    }
    im.onerror = () => {
      this.imgs[url] = false
      if (onFail) onFail()
    }
    im.src = url
  }
  ready(img) {
    return img && img !== true ? img : null
  }
  forceAll() {
    for (const k in this.slideEls) if (this.slideEls[k]) this.slideEls[k].dataset.key = ''
    for (const k in this.webEls) if (this.webEls[k]) this.webEls[k].dataset.key = ''
    if (this.fdtEl) this.fdtEl.dataset.key = ''
    if (this.reelEl) this.reelEl.dataset.key = ''
    for (const k in this.simEls) if (this.simEls[k]) this.simEls[k].dataset.key = ''
    this.schedule()
  }
  schedule() {
    if (this.raf) return
    this.raf = requestAnimationFrame(() => {
      this.raf = 0
      if (this.deck()) this.draw()
      this.drawSeriesAll()
      this.drawChartAll()
      this.drawNewsAll()
      this.drawOvAll()
      this.drawPortraitAll()
    })
  }
  art() {
    return this.state.arts[this.state.sel]
  }
  deck() {
    return this.state.sel >= 0 ? this.state.decks[this.state.sel] : null
  }
  setDeck(patch, extra) {
    const st = this.state,
      sel = st.sel
    const decks = st.decks.map((d, i) => (i === sel ? { ...d, ...patch } : d))
    this.setState({ decks, ...(extra || {}) })
  }
  setPhoto(j, patch, extra) {
    const d = this.deck()
    this.setDeck({ photos: d.photos.map((p, k) => (k === j ? { ...p, ...patch } : p)) }, extra)
  }
  setTStyle(patch) {
    const d = this.deck(),
      k = this.state.editKey,
      all = { ...(d.tstyle || {}) }
    if (k === null || k === undefined) return
    all[k] = { ...(all[k] || {}), ...patch }
    this.setDeck({ tstyle: all })
  }
  setQuote(k, patch) {
    const d = this.deck()
    this.setDeck({ quotes: d.quotes.map((q, j) => (j === k ? { ...q, ...patch } : q)) })
  }
  fmt() {
    const id = this.state.format
    return FORMATS.filter((f) => f.id === id)[0]
  }
  onRegs(p) {
    return (p && p.regions ? p.regions : []).filter((r) => r.on)
  }

  // The slide list. Content slides get a picture automatically: further article photos
  // and details of the cover photo take turns. Each slide can be overridden.
  plan() {
    // «Ganz ohne Fotos» (d.noPhotos): every slide is type on colour, no photo slides, no picture strips.
    // «Ohne Foto» on the title (d.coverNone) only takes the photo off the cover.
    const d = this.deck(),
      self = this,
      noPh = !!d.noPhotos,
      cp = noPh ? -1 : d.coverPhoto,
      cov = d.photos[cp],
      out = []
    const regs = d.coverNone ? [] : this.onRegs(cov)
    out.push({
      kind: 'cover',
      text: d.cover,
      field: 'cover',
      photo: cov && !d.coverNone ? cp : -1,
      frage: d.poll ? d.qMode || 'fuellen' : false
    })
    const others = [],
      details = [],
      queue = []
    if (!noPh)
      d.photos.forEach((p, j) => {
        if (j !== cp && p.use) others.push({ kind: 'foto', photo: j })
      })
    const dRegs = regs.length > 1 ? regs.slice(1) : regs
    dRegs.forEach((r) => details.push({ kind: 'detail', photo: cp, region: r }))
    while (others.length || details.length) {
      if (others.length) queue.push(others.shift())
      if (details.length) queue.push(details.shift())
    }
    const qa = []
    ;(d.quotes || []).forEach((q, k) => {
      if (q.on)
        qa.push(
          self.quotePages({
            kind: 'zitat',
            text: q.text,
            author: q.author,
            field: 'q' + k,
            qi: k,
            photo: !noPh && q.photo >= 0 && d.photos[q.photo] ? q.photo : -1,
            head: q.head || '',
            ...(d.poll
              ? {
                  mono: q.mono || '',
                  rating: q.rating || 0,
                  ratings: q.ratings || 0,
                  stance: q.stance >= 0 ? q.stance : -1,
                  cut: !!q.full && quoteState(q.text, q.full) === 'gekuerzt',
                  changed: !!q.full && quoteState(q.text, q.full) === 'geaendert',
                  answers: d.poll.answers
                }
              : {})
          })
        )
    })
    for (let i = 0; i < d.texts.length; i++) {
      const p = d.pick[i]
      let v
      if (p === 'ohne') v = { kind: 'text', photo: -1 }
      else if (p === 'none') v = { kind: 'text', photo: cp }
      else if (!noPh && typeof p === 'number' && d.photos[p]) v = { kind: 'foto', photo: p }
      else v = queue[i] || { kind: 'text', photo: cp }
      out.push({
        text: d.texts[i],
        head: (d.heads || [])[i] || '',
        field: i,
        region: null,
        ...v,
        ...(d.poll && i === 0 && d.fact ? { fact: d.fact } : {})
      })
      if (qa[i] && !d.poll) out.push(...qa[i])
    }
    if (d.poll) {
      // Frage des Tages: the result of the vote, then all answers that are switched on.
      if (d.poll.answers.length)
        out.push({ kind: 'umfrage', text: d.poll.head, field: 'poll', photo: -1, answers: d.poll.answers })
      qa.forEach((q) => out.push(...q))
    } else for (let qi = d.texts.length; qi < qa.length; qi++) out.push(...qa[qi])
    out.push({
      kind: 'end',
      text: d.end,
      field: 'end',
      photo: cp,
      ...(d.poll ? { answers: d.poll.answers } : {})
    })
    // Einzelbild: only the title slide, as a single picture post.
    if (this.state.single) out.length = 1
    const A = this.fmt().w / this.fmt().h,
      cfg = d.cfg || {}
    let tn = 0
    out.forEach((s) => {
      if (s.kind === 'text') s.ti = tn++
    })
    return out.map((s) => {
      s.photoObj = d.photos[s.photo] || null
      s.tstyle = (d.tstyle || {})[String(s.field)] || null
      if (
        s.photoObj &&
        (s.kind === 'cover' || s.kind === 'detail' || s.kind === 'foto' || s.kind === 'zitat')
      ) {
        const c = cfg[String(s.field)]
        s.spec = c && c.photo === s.photo ? c : self.autoSpec(s, A)
        s.custom = !!(c && c.photo === s.photo)
      }
      return s
    })
  }
  /**
   * Room for the text of a quote slide: below the portrait, beside the monogram, or under the big «.
   * The same numbers place it in `drawSlide`.
   */
  quoteBox(ctx, s, page) {
    const st = this.state,
      f = this.fmt(),
      W = f.w,
      H = f.h,
      pad = 64,
      logo = st.logoOn && st.logoWhere === 'alle' ? Math.round(W * 0.11) + 24 : 0,
      bb = st.logoPos.charAt(0) === 'b' ? logo : 0,
      lt = st.logoPos.charAt(0) === 't' ? logo : 0,
      w = W - pad * 2,
      // «Ganze Antwort auf bajour.ch» below a shortened answer
      note = s.cut ? 60 : 0
    const headLines = (size, width, n) => {
      const q = String(s.head || '').trim()
      if (!q) return 0
      ctx.font = '700 ' + size + 'px Roboto, sans-serif'
      return wrapLines(ctx, q, width).slice(0, n).length
    }
    if (page > 0) {
      const y = pad + Math.max(110, lt + 20)
      return { y, w, h: H - y - pad - bb - 70 - note, max: 64 }
    }
    if (s.photo >= 0) {
      const ph = Math.round(H * 0.42),
        n = s.answers ? 0 : headLines(28, w, 2),
        y = ph + 200 + (n ? 46 + n * 34 : 0)
      return { y, w, h: H - y - 140 - bb - (s.ratings ? 52 : 0) - note, max: 60 }
    }
    if (s.mono !== undefined) {
      const y = pad + lt + 470
      return { y, w, h: H - y - pad - bb - 90 - (s.ratings ? 56 : 0) - note, max: 64 }
    }
    const tr = logo && st.logoPos === 'tr' ? Math.round(W * 0.11) + 20 : 0,
      n = headLines(32, w - tr, 3),
      y = 360 + (st.logoOn && st.logoPos === 'tl' ? Math.round(W * 0.11) + 10 : 0) + (n ? 50 + n * 40 : 0)
    return { y, w, h: H - y - 160 - bb, max: 76 }
  }
  /** A quote as one slide, or as several when it is too long for a readable size (lib/carousel/flow.ts). */
  quotePages(s) {
    const text = bareQuote(s.text)
    const ctx = (this.measureCtx = this.measureCtx || document.createElement('canvas').getContext('2d'))
    const b0 = this.quoteBox(ctx, s, 0),
      b1 = this.quoteBox(ctx, s, 1)
    const key = JSON.stringify([text, b0, b1])
    this.flowCache = this.flowCache || {}
    const flow = (this.flowCache[key] =
      this.flowCache[key] ||
      flowText(
        (t, size) => {
          ctx.font = '900 ' + size + 'px Roboto, sans-serif'
          return ctx.measureText(t).width
        },
        text,
        (page) => (page === 0 ? b0 : b1),
        { max: b0.max, lh: 1.15 }
      ))
    const pages = flow.pages.length
    return flow.pages.map((t, page) => ({
      ...s,
      text: pages > 1 ? '«' + t + '»' : s.text,
      whole: s.text,
      size: flow.size,
      page,
      pages,
      ...(page > 0
        ? {
            photo: -1,
            onPaper: s.photo >= 0,
            head: '',
            ...(s.answers ? { mono: '', rating: 0, ratings: 0, stance: -1 } : {})
          }
        : {})
    }))
  }
  autoSpec(s, A) {
    const regs = this.onRegs(s.photoObj).map((r) => ({ ...r }))
    if (s.kind === 'detail') {
      const r = s.region,
        hN = Math.max(0.28, Math.min(1, Math.max(r.h, (r.w / A) * 1.5) * 1.6))
      return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, hN, mode: 'ganz', regions: [{ ...r, on: true }] }
    }
    const r0 = regs[0]
    if (s.kind === 'zitat')
      return {
        cx: r0 ? r0.x + r0.w / 2 : 0.5,
        cy: r0 ? r0.y + r0.h / 2 : 0.35,
        hN: 1,
        mode: regs.length ? 'ort' : 'ganz',
        regions: regs
      }
    return {
      cx: r0 ? r0.x + r0.w / 2 : 0.5,
      cy: s.kind === 'cover' ? 0.5 : r0 ? r0.y + r0.h / 2 : 0.45,
      hN: 1,
      mode: regs.length ? 'lupe' : 'collage',
      regions: regs
    }
  }
  /** Text set as a field of dots: the letters are sampled on a grid, each hit is a dot. */
  dotWord(ctx, text, x, yBase, size, color, cell) {
    if (!text) return 0
    const c = document.createElement('canvas'),
      cx = c.getContext('2d')
    cx.font = '900 ' + size + 'px Roboto, sans-serif'
    const w = Math.ceil(cx.measureText(text).width) + 4,
      h = Math.ceil(size * 1.05)
    c.width = w
    c.height = h
    cx.font = '900 ' + size + 'px Roboto, sans-serif'
    cx.fillStyle = '#000'
    cx.textBaseline = 'alphabetic'
    cx.fillText(text, 2, Math.round(size * 0.86))
    const data = cx.getImageData(0, 0, w, h).data
    ctx.fillStyle = color
    for (let yy = cell / 2; yy < h; yy += cell) {
      for (let xx = cell / 2; xx < w; xx += cell) {
        const a = data[(Math.floor(yy) * w + Math.floor(xx)) * 4 + 3]
        if (a > 100) {
          ctx.beginPath()
          ctx.arc(
            x + xx,
            yBase - Math.round(size * 0.86) + yy,
            cell * 0.42 * (0.55 + (a / 255) * 0.45),
            0,
            Math.PI * 2
          )
          ctx.fill()
        }
      }
    }
    return w
  }
  /** Five rating dots (filled up to the rounded mean) and how many readers rated. */
  ratingRow(ctx, rating, ratings, x, yBase, on, off) {
    const r = 11,
      full = Math.round(rating)
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.arc(x + r + i * (r * 2 + 8), yBase - r + 2, r, 0, Math.PI * 2)
      if (i < full) {
        ctx.fillStyle = on
        ctx.fill()
      } else {
        ctx.strokeStyle = off
        ctx.lineWidth = 3
        ctx.stroke()
      }
    }
    ctx.fillStyle = off
    ctx.font = '500 28px Roboto, sans-serif'
    ctx.fillText(
      'Bewertet von ' + ratings + (ratings === 1 ? ' Leser*in' : ' Leser*innen'),
      x + 5 * (r * 2 + 8) + 14,
      yBase
    )
  }
  /** A 10 × 10 grid of dots, filled in order with one colour per answer. */
  dotGridDraw(ctx, counts, colors, x, y, size) {
    const cell = size / 10
    let k = 0,
      filled = 0
    for (let i = 0; i < 100; i++) {
      while (k < counts.length && i >= filled + counts[k]) {
        filled += counts[k]
        k++
      }
      ctx.fillStyle = colors[Math.min(k, colors.length - 1)]
      ctx.beginPath()
      ctx.arc(
        x + (i % 10) * cell + cell / 2,
        y + Math.floor(i / 10) * cell + cell / 2,
        cell * 0.38,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
  }
  frame(img, full) {
    const iw = img.naturalWidth,
      ih = img.naturalHeight
    if (full) return { ox: 0, oy: 0, sw: iw, sh: ih }
    let sw = iw,
      sh = iw / 1.5
    if (sh > ih) {
      sh = ih
      sw = ih * 1.5
    }
    return { ox: (iw - sw) / 2, oy: (ih - sh) / 2, sw, sh }
  }
  cropRect(fr, cx, cy, hN, aspect) {
    let hPx = Math.min(fr.sh, hN * fr.sh),
      wPx = hPx * aspect
    if (wPx > fr.sw) {
      wPx = fr.sw
      hPx = wPx / aspect
    }
    let x = cx * fr.sw - wPx / 2,
      y = cy * fr.sh - hPx / 2
    x = Math.max(0, Math.min(fr.sw - wPx, x))
    y = Math.max(0, Math.min(fr.sh - hPx, y))
    return { x: x / fr.sw, y: y / fr.sh, w: wPx / fr.sw, h: hPx / fr.sh }
  }
  rasterLayer(photo, rect, W, H, look, regions, mode, band, key, o) {
    const st = this.state
    o = o || {}
    const cell0 = o.cell != null ? o.cell : st.cell,
      cell =
        o.fixedCell != null
          ? o.fixedCell
          : st.autoCell
            ? Math.round(cell0 * this.shotFactor(photo) * 100) / 100
            : cell0,
      bright = o.bright != null ? o.bright : st.bright,
      rseed = st.seed + (o.seedOff || 0)
    const cm = o.colorMode || st.colorMode
    // Bold styles belong to the picture posts (`social`); a caller may also ask for one itself.
    const bold = o.style || (o.social ? st.rasterStyle : 'fein'),
      isBold = bold !== 'fein'
    const boldOpts = isBold
      ? {
          cell: o.fixedCell != null ? o.fixedCell : boldCell(W, st.rasterSize),
          dark: hexRgb(o.pal ? o.pal.dark : st.ink1),
          accent: hexRgb(o.pal ? o.pal.accent : st.ink2),
          paper: hexRgb(o.ground && bold === 'aufloesung' ? o.ground : o.pal ? o.pal.paper : st.paper),
          bright: (bright / 100) * 0.6,
          fade: o.fade || 'unten',
          faces: this.mapRegions(
            this.onRegs(photo).filter((r) => r.kind === 'gesicht'),
            rect
          )
        }
      : null
    // The fine steps of «Stufen» lie where the face is.
    if (boldOpts && boldOpts.faces[0]) boldOpts.flip = boldOpts.faces[0].x + boldOpts.faces[0].w / 2 > 0.5
    // «Personen freistellen»: the person mask is computed once per photo, in the background.
    const cut = o.noCut ? 'aus' : o.cut || st.cutout || 'aus'
    this.masks = this.masks || {}
    const mask = cut !== 'aus' ? this.masks[photo.img] : undefined
    if (cut !== 'aus' && mask === undefined) this.ensureMask(photo)
    const cutKey = cut !== 'aus' && mask ? cut : 'aus'
    const cacheKey =
      key +
      '|' +
      photo.img +
      '|' +
      JSON.stringify([
        rect,
        W,
        H,
        look,
        regions,
        mode,
        band,
        cell,
        bright,
        o.coarse,
        o.zoom,
        o.win,
        !!o.winClear,
        st.ink1,
        st.ink2,
        st.paper,
        rseed,
        cm,
        st.ocol,
        st.oalpha,
        st.winColor,
        cutKey,
        bold,
        boldOpts
      ])
    if (this.layerCache[cacheKey]) return this.layerCache[cacheKey]
    const img = this.imgs[photo.img],
      fr = this.frame(img, photo.full)
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      img,
      fr.ox + rect.x * fr.sw,
      fr.oy + rect.y * fr.sh,
      rect.w * fr.sw,
      rect.h * fr.sh,
      0,
      0,
      W,
      H
    )
    const data = ctx.getImageData(0, 0, W, H),
      s = Math.max(1.5, (cell * W) / 1200)
    const sw = Math.max(1, Math.round(W / s)),
      sh = Math.max(1, Math.round(H / s))
    const small = document.createElement('canvas')
    small.width = sw
    small.height = sh
    small.getContext('2d').drawImage(cv, 0, 0, sw, sh)
    const big = document.createElement('canvas')
    big.width = W
    big.height = H
    const bc = big.getContext('2d', { willReadFrequently: true })
    bc.imageSmoothingQuality = 'high'
    bc.drawImage(small, 0, 0, W, H)
    const pal = { i1: hexRgb(st.ink1), i2: hexRgb(st.ink2), pa: hexRgb(st.paper) }
    const ex = { regions, mode, band, bright: (bright / 100) * 0.6 }
    if (o.coarse) ex.coarse = o.coarse
    if (o.zoom) ex.zoom = o.zoom
    if (o.win) ex.win = o.win
    if (o.winClear) ex.winClear = true
    let seed = 0
    for (let i = 0; i < photo.img.length; i++) seed = (seed * 31 + photo.img.charCodeAt(i)) % 9973
    let res
    if (isBold) {
      res = new ImageData(renderBold(bold, data.data, W, H, boldOpts), W, H)
    } else if (cm === 'film') {
      res = renderLookReal(
        look,
        data,
        bc.getImageData(0, 0, W, H),
        W,
        H,
        s,
        { x: 0.5, y: 0.45 },
        rseed * 31 + seed,
        ex
      )
    } else if ((look === 'weingart' || look === 'duotone') && cm !== 'palette') {
      // Colour screen: dot colours come from the photo; windows show a finer (faces) or coarser screen.
      const coarse = o.coarse || 3.5
      const cw = Math.max(1, Math.round(W / (s * coarse))),
        ch = Math.max(1, Math.round(H / (s * coarse)))
      const small2 = document.createElement('canvas')
      small2.width = cw
      small2.height = ch
      small2.getContext('2d').drawImage(cv, 0, 0, cw, ch)
      const big2 = document.createElement('canvas')
      big2.width = W
      big2.height = H
      const bc2 = big2.getContext('2d', { willReadFrequently: true })
      bc2.imageSmoothingQuality = 'high'
      bc2.drawImage(small2, 0, 0, W, H)
      const cex = {
        base: cm,
        regions,
        mode: look === 'duotone' ? 'aus' : mode,
        winColor: st.winColor,
        coarse,
        zoom: o.zoom,
        ocol: hexRgb(st.ocol),
        alpha: st.oalpha / 100,
        follow: 'schatten',
        gap: 0.3,
        paper: [255, 255, 255],
        sat: 0.1,
        bright: (bright / 100) * 0.6,
        win: o.win,
        winClear: !!o.winClear
      }
      res = renderColorLook(
        data,
        bc.getImageData(0, 0, W, H),
        bc2.getImageData(0, 0, W, H),
        W,
        H,
        s,
        rseed * 31 + seed,
        cex
      )
      ex.winOut = cex.winOut
    } else {
      res = renderLook(
        look,
        data,
        bc.getImageData(0, 0, W, H),
        W,
        H,
        s,
        1,
        pal,
        { x: 0.5, y: 0.45 },
        rseed * 31 + seed,
        ex
      )
    }
    if (cutKey !== 'aus')
      res = this.applyCut(
        res,
        data,
        photo,
        rect,
        W,
        H,
        s,
        cell,
        mask,
        cutKey,
        (extra) =>
          this.rasterLayer(
            photo,
            rect,
            W,
            H,
            look,
            isBold ? [] : regions,
            isBold ? 'aus' : mode,
            band && !isBold,
            key + '|cut',
            {
              ...o,
              ...extra,
              // Beside a bold background the person stands in the fine screen.
              style: 'fein',
              noCut: true
            }
          ),
        isBold
      )
    // Where the coarse windows ended up (0 … 1 of the layer), for the unrastered window and the editor.
    res.win = ex.winOut || []
    // A moving picture asks for a new layer every frame: keeping them would fill the memory.
    if (o.noCache) return res
    if (Object.keys(this.layerCache).length > 80) this.layerCache = {}
    this.layerCache[cacheKey] = res
    return res
  }
  /** Starts the person segmentation of a photo once; the pictures redraw when the mask is there. */
  ensureMask(photo) {
    this.masks = this.masks || {}
    this.maskJobs = this.maskJobs || {}
    if (this.maskJobs[photo.img]) return
    const img = this.ready(this.imgs[photo.img])
    if (!img) return
    this.maskJobs[photo.img] = true
    this.setState({ cutStatus: 'Personen werden gesucht …' })
    import('@/lib/carousel/segment')
      .then(({ personMask }) => personMask(img))
      .then((m) => {
        this.masks[photo.img] = m
        this.setState((s2) => ({ maskVer: (s2.maskVer || 0) + 1, cutStatus: '' }))
        this.forceAll()
      })
      .catch(() => {
        this.masks[photo.img] = null
        this.setState({ cutStatus: 'Freistellen hat nicht geklappt. Das Bild bleibt im normalen Look.' })
      })
  }

  /**
   * Puts the person and the background together by the mask (lib/carousel/cutout.ts).
   * `base` is the picture in the chosen look, `src` the untouched crop, `layer(o)` rasters the
   * same crop with other options. «fein»: the person finer; «echt»: the person in Farbraster on
   * the palette film; «flaeche»: the person on a colour field with a dotted halo; «original»:
   * the person stays the photo.
   */
  applyCut(base, src, photo, rect, W, H, s, cell, mask, cut, layer, bold) {
    const st = this.state,
      img = this.imgs[photo.img],
      fr = this.frame(img, photo.full)
    // The mask grid mapped onto this crop: R = probability, G = nearness, B = person opacity.
    if (!mask.cv) {
      const cv = document.createElement('canvas')
      cv.width = mask.w
      cv.height = mask.h
      const c = cv.getContext('2d'),
        id = c.createImageData(mask.w, mask.h)
      for (let i = 0; i < mask.w * mask.h; i++) {
        id.data[i * 4] = Math.round(mask.data[i] * 255)
        id.data[i * 4 + 1] = Math.round(mask.near[i] * 255)
        id.data[i * 4 + 2] = Math.round(edgeAlpha(mask.data[i]) * 255)
        id.data[i * 4 + 3] = 255
      }
      c.putImageData(id, 0, 0)
      mask.cv = cv
    }
    const kx = mask.w / img.naturalWidth,
      ky = mask.h / img.naturalHeight
    const mc = document.createElement('canvas')
    mc.width = W
    mc.height = H
    const mctx = mc.getContext('2d', { willReadFrequently: true })
    mctx.imageSmoothingQuality = 'high'
    mctx.drawImage(
      mask.cv,
      (fr.ox + rect.x * fr.sw) * kx,
      (fr.oy + rect.y * fr.sh) * ky,
      rect.w * fr.sw * kx,
      rect.h * fr.sh * ky,
      0,
      0,
      W,
      H
    )
    const M = mctx.getImageData(0, 0, W, H).data
    let person = src,
      back = base
    if (cut === 'fein') person = layer({ fixedCell: Math.max(2, cell * 0.5) })
    else if (cut === 'echt') {
      person = layer({ fixedCell: Math.max(2, cell * 0.75), colorMode: 'farbraster' })
      if (!bold) back = layer({ colorMode: 'palette' })
    } else if (cut === 'flaeche') person = layer({ fixedCell: Math.max(2, cell * 0.7) })
    const out = new ImageData(W, H),
      o = out.data,
      P = person.data,
      B = back.data
    if (cut === 'flaeche') {
      // Colour field (Farbe 2) with dots in Farbe 1 that grow towards the outline.
      const f = hexRgb(st.ink2),
        dc = hexRgb(st.ink1),
        g = Math.max(5, s * 2.2)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4
          const cx = Math.min(W - 1, Math.floor(x / g) * g + g / 2),
            cy = Math.min(H - 1, Math.floor(y / g) * g + g / 2)
          const ci = (Math.round(cy) * W + Math.round(cx)) * 4
          const r = (g / 2) * 1.05 * haloDot(M[ci] / 255, M[ci + 1] / 255)
          const dot = r > 0.4 && (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r
          const bg = dot ? dc : f,
            a = M[i + 2] / 255
          o[i] = bg[0] * (1 - a) + P[i] * a
          o[i + 1] = bg[1] * (1 - a) + P[i + 1] * a
          o[i + 2] = bg[2] * (1 - a) + P[i + 2] * a
          o[i + 3] = 255
        }
      return out
    }
    if (cut === 'fein') {
      // No hard cut: outside the outline the raster grows from fine over a middle step to the
      // background's cell, across the band of the blurred mask (G).
      const D = layer({ fixedCell: Math.max(2, cell * 0.72) }).data
      for (let i = 0; i < o.length; i += 4) {
        const u = Math.min(1, (M[i + 2] / 255) * 0.5 + (M[i + 1] / 255) * 1.3)
        const lo = u < 0.5 ? B : D,
          hi = u < 0.5 ? D : P,
          a = u < 0.5 ? u * 2 : (u - 0.5) * 2
        o[i] = lo[i] * (1 - a) + hi[i] * a
        o[i + 1] = lo[i + 1] * (1 - a) + hi[i + 1] * a
        o[i + 2] = lo[i + 2] * (1 - a) + hi[i + 2] * a
        o[i + 3] = 255
      }
      return out
    }
    for (let i = 0; i < o.length; i += 4) {
      const a = M[i + 2] / 255
      o[i] = B[i] * (1 - a) + P[i] * a
      o[i + 1] = B[i + 1] * (1 - a) + P[i + 1] * a
      o[i + 2] = B[i + 2] * (1 - a) + P[i + 2] * a
      o[i + 3] = 255
    }
    return out
  }

  /** Raster factor for the shot size of a photo (see lib/carousel/scale.ts), measured once per photo. */
  shotFactor(photo) {
    this.shotCache = this.shotCache || {}
    if (this.shotCache[photo.img] != null) return this.shotCache[photo.img]
    const img = this.ready(this.imgs[photo.img])
    if (!img) return 1
    const w = SCALE_WIDTH,
      h = Math.max(3, Math.round((w * img.naturalHeight) / img.naturalWidth))
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, w, h)
    const f = shotCellFactor(edgeDensity(luminance(ctx.getImageData(0, 0, w, h).data, w, h), w, h))
    this.shotCache[photo.img] = f
    return f
  }
  mapRegions(regs, rect) {
    return regs
      .map((r) => ({
        kind: r.kind,
        label: r.label,
        x: (r.x - rect.x) / rect.w,
        y: (r.y - rect.y) / rect.h,
        w: r.w / rect.w,
        h: r.h / rect.h
      }))
      .filter((r) => r.x + r.w > 0 && r.y + r.h > 0 && r.x < 1 && r.y < 1)
  }
  credit(ctx, photo, W, yBottom, pad) {
    if (!photo) return
    const t = creditText(photo.credit),
      size = 22
    ctx.font = '500 ' + size + 'px Roboto, sans-serif'
    const w = ctx.measureText(t).width + 20,
      h = size + 14
    ctx.fillStyle = photo.credit ? 'rgba(26,26,26,0.72)' : '#FF0D63'
    ctx.fillRect(W - pad - w, yBottom - h, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(t, W - pad - w + 10, yBottom - h / 2)
    ctx.textBaseline = 'alphabetic'
  }
  drawSlide(el, slide, idx, total) {
    const st = this.state,
      art = this.art(),
      photo = slide.photoObj,
      img = photo ? this.ready(this.imgs[photo.img]) : null
    const f = this.fmt(),
      W = f.w,
      H = f.h
    const key = JSON.stringify([
      slide.tstyle,
      st.rasterStyle,
      st.rasterSize,
      st.logoOn,
      st.logoPos,
      st.logoColor,
      st.logoWhere,
      st.sel,
      slide.kind,
      slide.ti,
      slide.text,
      slide.head,
      slide.author,
      slide.stance,
      slide.page,
      slide.pages,
      slide.size,
      slide.onPaper,
      slide.cut,
      slide.fact,
      slide.answers,
      slide.frage,
      slide.region,
      slide.spec,
      slide.photo,
      photo,
      !!img,
      idx,
      total,
      f.id,
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor,
      art.pre,
      this.fontKey
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.width = W
    el.height = H
    el._win = null
    el._cut = false
    // Remembers when a text did not fit and lost words, for the note before the export.
    const fitText = (...a) => {
      const r = fitToBox(...a)
      if (r.cut) el._cut = true
      return r
    }
    const ctx = el.getContext('2d'),
      fr = img ? this.frame(img, photo.full) : null,
      regs = this.onRegs(photo)
    const I1 = st.ink1,
      I2 = st.ink2,
      PA = st.paper,
      pad = 64,
      self = this
    const showLogo =
      st.logoOn && (st.logoWhere === 'alle' || idx === 0 || (st.logoWhere === 'rand' && idx === total - 1))
    const bb = showLogo && st.logoPos.charAt(0) === 'b' ? Math.round(W * 0.11) + 24 : 0,
      lt = showLogo && st.logoPos.charAt(0) === 't' ? Math.round(W * 0.11) + 24 : 0
    const ts = slide.tstyle || {},
      free = ts.mode === 'frei',
      onTop = ts.pos === 'oben'
    const resolve = (v) => (v === 'paper' ? PA : v === 'ink1' ? I1 : v === 'ink2' ? I2 : v)
    const autoColor = !ts.color || ts.color === 'auto'
    let tc = resolve((TEXT_COLORS.filter((c) => c.id === ts.color)[0] || TEXT_COLORS[0]).v)
    // «Auto»: read the rastered pixels under the text block and take the colour with the most contrast.
    const pickColor = (x, y, w, h) => {
      if (!autoColor) return
      const x0 = Math.max(0, Math.round(x)),
        y0 = Math.max(0, Math.round(y))
      const w0 = Math.min(W - x0, Math.round(w)),
        h0 = Math.min(H - y0, Math.round(h))
      if (w0 < 1 || h0 < 1) return
      // Pink is a mid-tone: on a raster it never reads well, so «Auto» leaves it out.
      tc = bestTextColor(
        ctx.getImageData(x0, y0, w0, h0).data,
        w0,
        TEXT_COLORS.filter((c) => c.id !== 'pink').map((c) => resolve(c.v)),
        Math.round(W / 45)
      )
    }
    const paint = (rect, w, h, look, rg, mode, band, k, x, y, o) => {
      if (img) {
        const layer = self.rasterLayer(photo, rect, w, h, look, rg, mode, band, k, {
          ...(o || {}),
          social: true,
          // «Auflösung»: towards the text, into the colour the slide has there.
          fade: y > 0 && w === W ? 'oben' : onTop && h === H ? 'oben' : 'unten',
          ground: k.startsWith('strip') && !k.startsWith('strip-u') ? I1 : PA
        })
        ctx.putImageData(layer, x || 0, y || 0)
        return layer
      }
      ctx.fillStyle = I1
      ctx.fillRect(x || 0, y || 0, w, h)
      return null
    }
    const rasterSpec = (sp, textZone, k, w, h) => {
      w = w || W
      h = h || H
      const rect = fr ? self.cropRect(fr, sp.cx, sp.cy, sp.hN, w / h) : null
      const mapped = rect
        ? self.mapRegions(
            sp.regions.filter((r) => r.on),
            rect
          )
        : []
      let rg = [],
        mode = 'collage',
        band = true
      if (sp.mode === 'lupe' && mapped.length) {
        rg = mapped.concat([textZone])
        mode = 'lupe'
      } else if (sp.mode === 'ort' && mapped.length) {
        rg = mapped
        mode = 'ort'
        band = false
      } else if (sp.mode === 'ganz') {
        rg = [{ kind: 'motiv', x: 0, y: 0, w: 1, h: 1 }]
        mode = 'ort'
        band = false
      }
      if (sp.band === false) band = false
      const clear = sp.winKind === 'klar'
      const layer = paint(rect, w, h, 'weingart', rg, mode, band, k, 0, 0, {
        cell: sp.cell,
        bright: sp.bright,
        seedOff: sp.seedOff,
        coarse: sp.coarse,
        zoom: sp.lzoom,
        win: sp.win || null,
        winClear: clear
      })
      const wins = layer && layer.win ? layer.win : []
      // «Ungerastert»: the window shows the photo itself instead of the coarse film.
      if (clear && img && rect)
        for (const q of wins) {
          const pt = clearPatch(windowToFrame(q, rect), rect, fr, w, h)
          if (pt) ctx.drawImage(img, pt.sx, pt.sy, pt.sw, pt.sh, pt.dx, pt.dy, pt.dw, pt.dh)
        }
      // The slide editor's preview shows this window as a frame to drag (one window only).
      if (wins.length === 1) el._win = { q: wins[0], ly: h / H }
    }
    // One colour per poll answer, shared by the dot grid, the numbers and the stance word.
    const answerColor = (k, onPaper) =>
      k === 0 ? I2 : k === 1 ? (onPaper ? I1 : PA) : k === 2 ? '#c9b2aa' : '#1a1a1a'
    if (slide.kind === 'cover' && slide.frage === 'raster' && img) {
      // Own picture: rastered as the whole background, the question mark in dots on top.
      rasterSpec(
        slide.spec || { cx: 0.5, cy: 0.5, hN: 1, mode: 'collage', regions: [] },
        { kind: 'motiv', label: 'Text', x: 0, y: 0.62, w: 1, h: 0.38 },
        'cover'
      )
      const qSize2 = Math.round(H * 0.78)
      ctx.font = '900 ' + qSize2 + 'px Roboto, sans-serif'
      const qW2 = ctx.measureText('?').width
      this.dotWord(
        ctx,
        '?',
        W - pad - qW2 + qSize2 * 0.04,
        pad + lt + qSize2 * 0.74,
        qSize2,
        I2,
        Math.max(14, Math.round(W / 40))
      )
      const fitR = fitText(ctx, slide.text, '900', W - pad * 2, H * 0.3 - bb, 84, 44, 1.08)
      const blockR = 60 + fitR.lines.length * fitR.size * 1.08,
        yR = H - pad - bb - blockR
      pickColor(pad, yR, W - pad * 2, blockR + fitR.size * 0.3)
      const boxedR = !!img && this.boldTitle(),
        preR = String(art.pre || 'Frage des Tages').toUpperCase()
      ctx.font = '700 30px Roboto, sans-serif'
      if (boxedR) {
        if (preR) {
          ctx.fillStyle = I2
          ctx.fillRect(pad - 16, yR - 6, ctx.measureText(preR).width + 32, 50)
        }
        ctx.fillStyle = '#ffffff'
      } else ctx.fillStyle = tc
      ctx.fillText(preR, pad, yR + 30)
      if (boxedR) this.titleBoxes(ctx, fitR, pad, yR + 60 + fitR.size * 0.85, 1.08)
      ctx.fillStyle = boxedR ? '#1a1a1a' : tc
      ctx.font = '900 ' + fitR.size + 'px Roboto, sans-serif'
      drawLines(ctx, fitR, pad, yR + 60 + fitR.size * 0.85, 1.08)
      this.credit(ctx, photo, W, pad + lt + 36, pad)
    } else if (slide.kind === 'cover' && slide.frage) {
      ctx.fillStyle = I1
      ctx.fillRect(0, 0, W, H)
      const qSize = Math.round(H * 0.82)
      ctx.font = '900 ' + qSize + 'px Roboto, sans-serif'
      const qW = ctx.measureText('?').width,
        qx = W - pad - qW + qSize * 0.04,
        qy = pad + lt + qSize * 0.74
      if (img) {
        // The rastered photo shows only inside the question mark.
        const tmp = document.createElement('canvas')
        tmp.width = W
        tmp.height = H
        const tc2 = tmp.getContext('2d'),
          sp = slide.spec || { cx: 0.5, cy: 0.5, hN: 1, mode: 'collage', regions: [] }
        const rect = fr ? this.cropRect(fr, sp.cx, sp.cy, sp.hN, W / H) : null
        tc2.putImageData(
          this.rasterLayer(photo, rect, W, H, 'weingart', [], 'collage', true, 'frage', {
            cell: sp.cell,
            bright: sp.bright,
            seedOff: sp.seedOff,
            coarse: sp.coarse,
            zoom: sp.lzoom,
            // Dissolving, the question mark would lose its dot.
            style: st.rasterStyle === 'aufloesung' ? 'punkte' : st.rasterStyle
          }),
          0,
          0
        )
        tc2.globalCompositeOperation = 'destination-in'
        tc2.font = '900 ' + qSize + 'px Roboto, sans-serif'
        tc2.fillStyle = '#000'
        tc2.fillText('?', qx, qy)
        ctx.drawImage(tmp, 0, 0)
      } else {
        ctx.fillStyle = I2
        ctx.fillText('?', qx, qy)
      }
      const fitQ = fitText(ctx, slide.text, '900', W - pad * 2, H * 0.3 - bb, 84, 44, 1.08)
      const blockQ = 60 + fitQ.lines.length * fitQ.size * 1.08,
        yQ = H - pad - bb - blockQ
      ctx.fillStyle = I2
      ctx.font = '700 30px Roboto, sans-serif'
      ctx.fillText(String(art.pre || 'Frage des Tages').toUpperCase(), pad, yQ + 30)
      ctx.fillStyle = PA
      ctx.font = '900 ' + fitQ.size + 'px Roboto, sans-serif'
      drawLines(ctx, fitQ, pad, yQ + 60 + fitQ.size * 0.85, 1.08)
      if (img) this.credit(ctx, photo, W, pad + lt + 36, pad)
    } else if (slide.kind === 'cover' && free) {
      const zone = onTop
        ? { kind: 'motiv', label: 'Text', x: 0, y: 0, w: 1, h: 0.45 }
        : { kind: 'motiv', label: 'Text', x: 0, y: 0.55, w: 1, h: 0.45 }
      rasterSpec(slide.spec || { cx: 0.5, cy: 0.5, hN: 1, mode: 'collage', regions: [] }, zone, 'cover')
      const fitC = fitText(ctx, slide.text, '900', W - pad * 2, H * 0.34 - (onTop ? lt : bb), 84, 44, 1.08)
      const blockC = 60 + fitC.lines.length * fitC.size * 1.08,
        yC = onTop ? pad + lt : H - pad - bb - blockC
      pickColor(pad, yC, W - pad * 2, blockC + fitC.size * 0.3)
      const boxedC = !!img && this.boldTitle(),
        preC = String(art.pre || '').toUpperCase()
      ctx.font = '700 30px Roboto, sans-serif'
      if (boxedC) {
        if (preC) {
          ctx.fillStyle = I2
          ctx.fillRect(pad - 16, yC - 6, ctx.measureText(preC).width + 32, 50)
        }
        ctx.fillStyle = '#ffffff'
      } else ctx.fillStyle = tc
      ctx.fillText(preC, pad, yC + 30)
      if (boxedC) this.titleBoxes(ctx, fitC, pad, yC + 60 + fitC.size * 0.85, 1.08)
      ctx.fillStyle = boxedC ? '#1a1a1a' : tc
      ctx.font = '900 ' + fitC.size + 'px Roboto, sans-serif'
      drawLines(ctx, fitC, pad, yC + 60 + fitC.size * 0.85, 1.08)
      this.credit(ctx, photo, W, onTop ? H - pad - bb : pad + lt + 36, pad)
    } else if (slide.kind === 'cover') {
      const panelTop = 0.6
      rasterSpec(
        slide.spec || { cx: 0.5, cy: 0.5, hN: 1, mode: 'collage', regions: [] },
        { kind: 'motiv', label: 'Text', x: 0, y: panelTop, w: 1, h: 1 - panelTop },
        'cover'
      )
      const py = Math.round(H * panelTop)
      ctx.fillStyle = PA
      ctx.fillRect(0, py, W, H - py)
      ctx.fillStyle = I1
      ctx.font = '700 30px Roboto, sans-serif'
      ctx.fillText(String(art.pre || '').toUpperCase(), pad, py + 64)
      ctx.fillStyle = '#1a1a1a'
      const fit = fitText(ctx, slide.text, '900', W - pad * 2, H - py - 64 - 130 - bb, 84, 44, 1.08)
      drawLines(ctx, fit, pad, py + 64 + 30 + fit.size, 1.08)
      if (photo) this.credit(ctx, photo, W, py - 16, pad)
    } else if (slide.kind === 'detail' || slide.kind === 'foto') {
      const sp2 = slide.spec || { cx: 0.5, cy: 0.45, hN: 1, mode: 'collage', regions: [] }
      rasterSpec(
        sp2,
        onTop
          ? { kind: 'motiv', label: 'Text', x: 0, y: 0, w: 1, h: 0.38 }
          : { kind: 'motiv', label: 'Text', x: 0, y: 0.62, w: 1, h: 0.38 },
        'img'
      )
      const head = String(slide.head || '').trim(),
        headH = head ? 46 : 0
      if (free) {
        const fitF = fitText(
          ctx,
          slide.text,
          '900',
          W - pad * 2,
          H * 0.4 - (onTop ? lt : bb) - headH,
          64,
          36,
          1.15
        )
        const blockF = fitF.lines.length * fitF.size * 1.15 + headH,
          yF = onTop ? pad + lt : H - pad - bb - blockF
        pickColor(pad, yF, W - pad * 2, blockF + fitF.size * 0.3)
        ctx.fillStyle = tc
        if (head) {
          ctx.font = '700 30px Roboto, sans-serif'
          ctx.fillText(head.toUpperCase(), pad, yF + 26)
        }
        ctx.font = '900 ' + fitF.size + 'px Roboto, sans-serif'
        drawLines(ctx, fitF, pad, yF + headH + fitF.size * 0.85, 1.15)
        this.credit(ctx, photo, W, onTop ? H - pad - bb : yF - 14, pad)
      } else {
        ctx.font = '900 50px Roboto, sans-serif'
        const fit2 = fitText(ctx, slide.text, '900', W - pad * 4, H * 0.4 - headH, 58, 34, 1.15)
        const boxH = fit2.lines.length * fit2.size * 1.15 + pad * 1.4 + headH,
          by = onTop ? pad + lt : H - pad - boxH - bb
        ctx.fillStyle = PA
        ctx.fillRect(pad, by, W - pad * 2, boxH)
        if (head) {
          ctx.fillStyle = I1
          ctx.font = '700 28px Roboto, sans-serif'
          ctx.fillText(head.toUpperCase(), pad * 2, by + pad * 0.7 + 22)
        }
        ctx.fillStyle = '#1a1a1a'
        ctx.font = '900 ' + fit2.size + 'px Roboto, sans-serif'
        drawLines(ctx, fit2, pad * 2, by + pad * 0.7 + headH + fit2.size * 0.85, 1.15)
        this.credit(ctx, photo, W, onTop ? by + boxH + 50 : by - 14, pad)
      }
    } else if (slide.kind === 'zitat') {
      const qt = bareQuote(slide.text),
        au = String(slide.author || '').trim(),
        page = slide.page || 0,
        pages = slide.pages || 1,
        box = this.quoteBox(ctx, { ...slide, photo: img && slide.spec ? slide.photo : -1 }, page),
        size = slide.size || box.max,
        auW = W - pad * 2 - (pages > 1 ? 150 : 0)
      // The quote goes on: «1/2 →» at the bottom right.
      const pageMark = (color) => {
        if (pages < 2) return
        ctx.fillStyle = color
        ctx.font = '700 32px Roboto, sans-serif'
        ctx.textAlign = 'right'
        ctx.fillText(page + 1 + '/' + pages + (page < pages - 1 ? ' →' : ''), W - pad, H - pad - bb)
        ctx.textAlign = 'left'
      }
      const setQuote = (color) => {
        ctx.fillStyle = color
        const fq = fitText(ctx, qt, '900', box.w, box.h, size, Math.min(size, 20), 1.15)
        drawLines(ctx, fq, pad, box.y + fq.size, 1.15)
        if (slide.cut && page === pages - 1) {
          ctx.font = '500 28px Roboto, sans-serif'
          ctx.fillText('Ganze Antwort auf bajour.ch', pad, box.y + fq.lines.length * fq.size * 1.15 + 48)
        }
      }
      if (page > 0) {
        // Continuation: only text, who speaks small above it.
        const fg = slide.onPaper ? '#1a1a1a' : PA,
          soft = slide.onPaper ? I1 : PA
        ctx.fillStyle = slide.onPaper ? PA : I1
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = soft
        ctx.font = '700 32px Roboto, sans-serif'
        wrapLines(ctx, au, W - pad * 2 - (lt ? Math.round(W * 0.11) + 24 : 0))
          .slice(0, 1)
          .forEach((l) => ctx.fillText(l, st.logoPos === 'tl' && lt ? pad + lt : pad, pad + 34))
        ctx.fillStyle = I2
        for (let k = 0; k < 9; k++) {
          ctx.beginPath()
          ctx.arc(
            (st.logoPos === 'tl' && lt ? pad + lt : pad) + 9 + k * 24,
            pad + 66,
            9 - k * 0.85,
            0,
            Math.PI * 2
          )
          ctx.fill()
        }
        setQuote(fg)
        pageMark(soft)
      } else if (img && slide.spec) {
        const ph = Math.round(H * 0.42)
        ctx.fillStyle = PA
        ctx.fillRect(0, 0, W, H)
        rasterSpec(slide.spec, { kind: 'motiv', x: 0, y: 1, w: 0, h: 0 }, 'quote', W, ph)
        this.credit(ctx, photo, W, ph - 14, pad)
        const qHead = String(slide.head || '').trim()
        let qHeadLines = []
        if (qHead && !slide.answers) {
          // Interview: the question, small, between photo and answer.
          ctx.fillStyle = I1
          ctx.font = '700 28px Roboto, sans-serif'
          qHeadLines = wrapLines(ctx, qHead, W - pad * 2).slice(0, 2)
          qHeadLines.forEach((l, li) => ctx.fillText(l, pad, ph + 50 + li * 34))
        }
        const stanceP =
          slide.answers && slide.stance >= 0 && slide.answers[slide.stance]
            ? slide.answers[slide.stance].answer
            : ''
        const hOff = qHeadLines.length ? 46 + qHeadLines.length * 34 : 0
        ctx.fillStyle = I2
        ctx.font = '900 220px Roboto, sans-serif'
        ctx.fillText('«', pad - 10, ph + 190 + hOff)
        if (stanceP) {
          const wP = stanceP.toUpperCase().slice(0, 12)
          ctx.font = '900 130px Roboto, sans-serif'
          this.dotWord(
            ctx,
            wP,
            Math.max(pad + 200, W - pad - ctx.measureText(wP).width),
            ph + 170 + hOff,
            130,
            answerColor(slide.stance, true),
            8
          )
        }
        setQuote('#1a1a1a')
        ctx.fillStyle = I1
        ctx.font = '700 30px Roboto, sans-serif'
        const al = wrapLines(ctx, au ? '— ' + au : '', auW).slice(0, 2)
        for (let ai = 0; ai < al.length; ai++)
          ctx.fillText(al[ai], pad, H - pad - bb - (al.length - 1 - ai) * 38)
        if (slide.ratings)
          this.ratingRow(ctx, slide.rating, slide.ratings, pad, H - pad - bb - al.length * 38 - 18, I2, I1)
        pageMark(I1)
      } else {
        const qo = st.logoOn && st.logoPos === 'tl' ? Math.round(W * 0.11) + 10 : 0
        ctx.fillStyle = I1
        ctx.fillRect(0, 0, W, H)
        if (slide.mono !== undefined) {
          // A reader's answer without a picture: monogram in dots, stance, rating.
          const top0 = pad + lt
          if (slide.mono) this.dotWord(ctx, slide.mono, pad - 6, top0 + 250, 290, PA, 11)
          const stanceN =
            slide.answers && slide.stance >= 0 && slide.answers[slide.stance]
              ? slide.answers[slide.stance].answer
              : ''
          if (stanceN) {
            const word = stanceN.toUpperCase().slice(0, 12)
            ctx.font = '900 150px Roboto, sans-serif'
            const sw = ctx.measureText(word).width
            this.dotWord(
              ctx,
              word,
              Math.max(pad, W - pad - sw),
              top0 + 250,
              150,
              answerColor(slide.stance, false),
              9
            )
          }
          ctx.fillStyle = I2
          ctx.font = '900 200px Roboto, sans-serif'
          ctx.fillText('«', pad - 10, top0 + 450)
          setQuote(PA)
          ctx.fillStyle = PA
          ctx.font = '700 32px Roboto, sans-serif'
          const al3 = wrapLines(ctx, au, auW).slice(0, 2)
          for (let aj = 0; aj < al3.length; aj++)
            ctx.fillText(al3[aj], pad, H - pad - bb - (al3.length - 1 - aj) * 40)
          if (slide.ratings)
            this.ratingRow(ctx, slide.rating, slide.ratings, pad, H - pad - bb - al3.length * 40 - 18, I2, PA)
          pageMark(PA)
        } else {
          const qh = String(slide.head || '').trim()
          let qhLines = []
          if (qh) {
            // Interview: the question, small, above the answer.
            ctx.fillStyle = I2
            ctx.font = '700 32px Roboto, sans-serif'
            qhLines = wrapLines(
              ctx,
              qh,
              W - pad * 2 - (showLogo && st.logoPos === 'tr' ? Math.round(W * 0.11) + 20 : 0)
            ).slice(0, 3)
            qhLines.forEach((l, li) => ctx.fillText(l, pad, pad + lt + 30 + li * 40))
          }
          const qhOff = qh ? 50 + qhLines.length * 40 : 0
          ctx.fillStyle = I2
          ctx.font = '900 320px Roboto, sans-serif'
          ctx.fillText('«', pad - 14, pad + 260 + qo + qhOff)
          setQuote(PA)
          ctx.fillStyle = PA
          ctx.font = '700 32px Roboto, sans-serif'
          const al2 = wrapLines(ctx, au, auW).slice(0, 2)
          for (let aj = 0; aj < al2.length; aj++)
            ctx.fillText(al2[aj], pad, H - pad - bb - (al2.length - 1 - aj) * 40)
          pageMark(PA)
        }
      }
    } else if (slide.kind === 'umfrage') {
      const answers = slide.answers || [],
        shares = pollShares(answers),
        top = Math.max(...shares)
      const total = answers.reduce((sum, a) => sum + a.votes, 0)
      ctx.fillStyle = I1
      ctx.fillRect(0, 0, W, H)
      let y = pad + lt + 30
      ctx.fillStyle = I2
      ctx.font = '700 30px Roboto, sans-serif'
      ctx.fillText(String(art.pre || 'Frage des Tages').toUpperCase(), pad, y)
      ctx.fillStyle = PA
      const fitH = fitText(ctx, slide.text, '900', W - pad * 2, H * 0.22, 64, 36, 1.12)
      drawLines(ctx, fitH, pad, y + 30 + fitH.size, 1.12)
      const size = answers.length <= 2 ? 120 : answers.length === 3 ? 96 : 72,
        rowH = size * 1.08
      const yEnd = H - pad - bb - 60
      let ry = yEnd - rowH * answers.length + size * 0.85
      // A hundred dots, one per percent, coloured by answer.
      const gTop = y + 30 + fitH.lines.length * fitH.size * 1.12 + 40,
        gBottom = ry - size - 40
      const gSize = Math.max(0, Math.min(W - pad * 2, gBottom - gTop))
      if (gSize > 200)
        this.dotGridDraw(
          ctx,
          dotGrid(answers),
          answers.map((_, k) => answerColor(k, false)),
          pad,
          gTop,
          gSize
        )
      answers.forEach((a, k) => {
        const pct = shares[k] + '%'
        ctx.font = '900 ' + size + 'px Roboto, sans-serif'
        ctx.fillStyle = answerColor(k, false)
        ctx.fillText(pct, pad, ry)
        const nx = pad + ctx.measureText(pct).width + 28
        ctx.fillStyle = PA
        ctx.font = '700 ' + Math.round(size * 0.32) + 'px Roboto, sans-serif'
        const al = wrapLines(ctx, a.answer, W - pad - nx).slice(0, 2)
        al.forEach((line, li) => ctx.fillText(line, nx, ry - (al.length - 1 - li) * size * 0.36))
        ry += rowH
      })
      ctx.fillStyle = PA
      ctx.font = '500 28px Roboto, sans-serif'
      ctx.fillText(
        total.toLocaleString('de-CH') +
          ' Stimmen · Stand ' +
          new Date().toLocaleDateString('de-CH', { day: 'numeric', month: 'long' }),
        pad,
        H - pad - bb
      )
    } else if (slide.kind === 'text' && slide.fact) {
      ctx.fillStyle = I1
      ctx.fillRect(0, 0, W, H)
      const fy = pad + lt + 20
      const fitF2 = fitText(ctx, slide.fact.big, '900', W - pad * 2, H * 0.2, 190, 90, 1)
      ctx.fillStyle = I2
      ctx.font = '900 ' + fitF2.size + 'px Roboto, sans-serif'
      drawLines(ctx, fitF2, pad, fy + fitF2.size * 0.85, 1)
      const yS = fy + fitF2.lines.length * fitF2.size + 20
      ctx.fillStyle = PA
      const fitS = fitText(ctx, slide.fact.sentence, '700', W - pad * 2, H * 0.16, 40, 28, 1.2)
      ctx.font = '700 ' + fitS.size + 'px Roboto, sans-serif'
      drawLines(ctx, fitS, pad, yS + fitS.size, 1.2)
      const yT = yS + fitS.lines.length * fitS.size * 1.2 + pad
      const head5 = String(slide.head || '').trim(),
        headH5 = head5 ? 50 : 0
      if (head5) {
        ctx.fillStyle = I2
        ctx.font = '700 30px Roboto, sans-serif'
        ctx.fillText(head5.toUpperCase(), pad, yT + 26)
      }
      ctx.fillStyle = PA
      const fit5 = fitText(ctx, slide.text, '900', W - pad * 2, H - yT - pad - bb - headH5, 56, 32, 1.15)
      drawLines(ctx, fit5, pad, yT + headH5 + fit5.size, 1.15)
    } else if (slide.kind === 'text') {
      // Text slides take turns between layouts so a carousel does not repeat itself; the slide
      // editor can fix one («Aufbau»). Each slide shows another part of the photo: its marked
      // regions in turn, else spread positions.
      const ti = slide.ti || 0,
        lay = img ? ts.layout || textLayout(ti) : 'farbe'
      const spots = regs
        .map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }))
        .concat([
          { x: 0.5, y: 0.45 },
          { x: 0.25, y: 0.3 },
          { x: 0.75, y: 0.65 }
        ])
      const spot = spots[ti % spots.length],
        fx = spot.x,
        fy = spot.y
      const head3 = String(slide.head || '').trim(),
        headH3 = head3 ? 50 : 0
      const block = (x, y, w, h, fg, hc, maxSize) => {
        if (head3) {
          ctx.fillStyle = hc
          ctx.font = '700 30px Roboto, sans-serif'
          ctx.fillText(head3.toUpperCase(), x, y + 26)
        }
        ctx.fillStyle = fg
        const ft = fitText(ctx, slide.text, '900', w, h - headH3, maxSize, 36, 1.15)
        drawLines(ctx, ft, x, y + headH3 + ft.size, 1.15)
      }
      if (lay === 'unten') {
        // Text on paper at the top, picture strip at the bottom.
        const stripH = Math.round(H * 0.4),
          y0 = pad + lt
        ctx.fillStyle = PA
        ctx.fillRect(0, 0, W, H)
        block(pad, y0, W - pad * 2, H - stripH - y0 - pad, I1, I2, 64)
        paint(
          this.cropRect(fr, fx, fy, 1, W / stripH),
          W,
          stripH,
          'duotone',
          [],
          'ort',
          false,
          'strip-u' + ti,
          0,
          H - stripH
        )
        this.credit(ctx, photo, W, H - 12 - bb, pad)
      } else if (lay === 'seite') {
        // Tall picture on the left, text beside it.
        const sw = Math.round(W * 0.4),
          x0 = sw + pad * 0.75
        ctx.fillStyle = I1
        ctx.fillRect(0, 0, W, H)
        paint(this.cropRect(fr, fx, fy, 1, sw / H), sw, H, 'duotone', [], 'ort', false, 'strip-s' + ti)
        block(x0, pad + lt, W - x0 - pad, H - pad * 2 - lt - bb, PA, I2, 64)
        this.credit(ctx, photo, sw + pad, H - 12 - bb, pad)
      } else if (lay === 'farbe') {
        // Type only, on a colour that changes from slide to slide.
        const sets = [
            [I1, PA, I2],
            [PA, I1, I2],
            [I2, PA, I1]
          ],
          [bg, fg, hc] = sets[ti % 3]
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, W, H)
        block(pad, pad + lt + 40, W - pad * 2, H - pad * 2 - lt - bb - 40, fg, hc, 88)
      } else {
        // Picture strip at the top, text below.
        const stripH = Math.round(H * 0.36)
        ctx.fillStyle = I1
        ctx.fillRect(0, 0, W, H)
        paint(this.cropRect(fr, fx, fy, 1, W / stripH), W, stripH, 'duotone', [], 'ort', false, 'strip' + ti)
        block(pad, stripH + pad * 1.2, W - pad * 2, H - stripH - pad * 3 - bb, PA, I2, 64)
        this.credit(ctx, photo, W, stripH - 12, pad)
      }
    } else if (slide.kind === 'end' && slide.answers) {
      ctx.fillStyle = PA
      ctx.fillRect(0, 0, W, H)
      const gs = Math.round(Math.min(W * 0.42, H * 0.36)),
        gy = pad + lt + 20
      this.dotGridDraw(
        ctx,
        dotGrid(slide.answers),
        slide.answers.map((_, k) => answerColor(k, true)),
        pad,
        gy,
        gs
      )
      const sh = pollShares(slide.answers)
      ctx.font = '700 32px Roboto, sans-serif'
      slide.answers.slice(0, 4).forEach((a, k) => {
        ctx.fillStyle = answerColor(k, true)
        ctx.fillText(sh[k] + '% ' + a.answer, pad + gs + 40, gy + 40 + k * 46)
      })
      ctx.fillStyle = I1
      ctx.font = '900 150px Roboto, sans-serif'
      ctx.fillText('Und du?', pad - 4, gy + gs + 190)
      ctx.fillStyle = '#FF0D63'
      const fit6 = fitText(
        ctx,
        slide.text,
        '900',
        W - pad * 2,
        H - (gy + gs + 230) - pad * 2.2 - bb,
        72,
        40,
        1.08
      )
      drawLines(ctx, fit6, pad, gy + gs + 230 + fit6.size, 1.08)
      ctx.fillStyle = I1
      ctx.font = '700 36px Roboto, sans-serif'
      ctx.fillText('Link in Bio', pad, H - pad - bb)
    } else {
      ctx.fillStyle = PA
      ctx.fillRect(0, 0, W, H)
      // Without a photo the closing line takes the space of the picture square.
      const sq = img ? Math.round(Math.min(W - pad * 2, H * 0.5)) : 0,
        top4 = img ? pad + 70 + sq + pad : pad + lt + 70
      if (img) {
        paint(
          this.cropRect(fr, regs[0] ? regs[0].x + regs[0].w / 2 : 0.5, 0.5, 1, 1),
          sq,
          sq,
          'duotone',
          [],
          'ort',
          false,
          'end',
          pad,
          pad + 70
        )
        this.credit(ctx, photo, W - (W - pad - sq) + pad, pad + 70 + sq - 10, pad + 10)
      }
      ctx.fillStyle = '#FF0D63'
      const fit4 = fitText(
        ctx,
        slide.text,
        '900',
        W - pad * 2,
        H - top4 - pad * 1.6 - bb,
        img ? 76 : 110,
        40,
        1.08
      )
      drawLines(ctx, fit4, pad, top4 + fit4.size, 1.08)
      ctx.fillStyle = I1
      ctx.font = '700 36px Roboto, sans-serif'
      ctx.fillText('Link in Bio', pad, H - pad - bb)
    }
    if (showLogo) {
      const lc = LOGO_COLORS.filter((c) => c.id === st.logoColor)[0] || LOGO_COLORS[0]
      const col = (v) => (v === 'ink1' ? I1 : v === 'ink2' ? I2 : v === 'paper' ? PA : v)
      const ls = Math.round(W * 0.11),
        lx =
          st.logoPos.charAt(1) === 'l'
            ? pad
            : st.logoPos.charAt(1) === 'c'
              ? Math.round((W - ls) / 2)
              : W - pad - ls,
        ly = st.logoPos.charAt(0) === 't' ? pad : H - pad - ls
      drawLogo(ctx, lx, ly, ls, col(lc.circle), col(lc.b))
    }
    if (el === this.editPrevEl && el._win) this.drawWinFrame(ctx, el._win, W, H)
  }
  /** The window frame on the editor's preview: dashed, with a handle at the lower right corner. */
  drawWinFrame(ctx, wf, W, H) {
    const q = wf.q,
      x = q.x * W,
      y = q.y * wf.ly * H,
      w = q.w * W,
      h = q.h * wf.ly * H
    const hs = Math.round(W * 0.03)
    ctx.save()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#1a1a1a'
    ctx.strokeRect(x, y, w, h)
    ctx.lineWidth = 4
    ctx.setLineDash([18, 12])
    ctx.strokeStyle = '#ffffff'
    ctx.strokeRect(x, y, w, h)
    ctx.setLineDash([])
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x + w - hs / 2, y + h - hs / 2, hs, hs)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#1a1a1a'
    ctx.strokeRect(x + w - hs / 2, y + h - hs / 2, hs, hs)
    ctx.restore()
  }
  draw() {
    const plan = this.plan()
    for (let i = 0; i < plan.length; i++) {
      const el = this.slideEls[i]
      if (el) this.drawSlide(el, plan[i], i, plan.length)
    }
    const cut = plan.map((_, i) => i + 1).filter((n) => this.slideEls[n - 1] && this.slideEls[n - 1]._cut)
    if (cut.join() !== this.state.cutSlides.join()) this.setState({ cutSlides: cut })
    for (const k in this.webEls) if (this.webEls[k]) this.drawWeb(this.webEls[k], Number(k))
    if (this.fdtEl) this.drawFdt(this.fdtEl)
    if (this.reelEl) this.drawReel(this.reelEl)
    for (const k in this.simEls)
      if (this.simEls[k] && this.simSpecs[k]) this.drawSim(this.simEls[k], this.simSpecs[k])
    const es = this.editSlide(plan)
    if (es) {
      if (this.editPrevEl) this.drawSlide(this.editPrevEl, es.s, es.i, plan.length)
      if (this.editSrcEl) this.drawEditSrc(this.editSrcEl, es.s)
    }
  }
  /**
   * An article photo for the website, whole and in its own proportions, in the chosen look:
   * «Mit Fenster» rasters the photo, faces finer and other marked motifs in a coarser window,
   * «Ganz gerastert» rasters everything evenly, «Original» shows it untouched for comparison.
   */
  drawWeb(el, j) {
    const st = this.state,
      d = this.deck(),
      photo = d && d.photos[j],
      img = photo ? this.ready(this.imgs[photo.img]) : null
    if (!img) return
    const fr = this.frame(img, true),
      W = WEB_WIDTH,
      H = Math.round((W * fr.sh) / fr.sw)
    const key = JSON.stringify([
      photo.img,
      photo.regions,
      st.webLook,
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.width = W
    el.height = H
    const ctx = el.getContext('2d'),
      rect = { x: 0, y: 0, w: 1, h: 1 },
      ph = { ...photo, full: true }
    if (st.webLook === 'original') {
      ctx.drawImage(img, 0, 0, W, H)
      return
    }
    if (st.webLook === 'voll') {
      ctx.putImageData(this.rasterLayer(ph, rect, W, H, 'duotone', [], 'aus', false, 'web' + j), 0, 0)
      return
    }
    const regs = this.mapRegions(this.onRegs(photo), rect)
    ctx.putImageData(
      this.rasterLayer(
        ph,
        rect,
        W,
        H,
        'weingart',
        regs,
        regs.length ? 'ort' : 'collage',
        !regs.length,
        'web' + j
      ),
      0,
      0
    )
  }
  /**
   * Title image of a «Frage des Tages» for the website, 3:2 like the ones before. Three layouts:
   * «bild» the question on the rastered photo, «fuellen» a big question mark cut out of the
   * rastered photo on colour, «raster» a dotted question mark over the rastered photo.
   * The question takes the colour with the most contrast to the picture beneath, no outline.
   */
  drawFdt(el) {
    const st = this.state,
      d = this.deck()
    if (!d || !(d.poll || d.fdtManual)) return
    const j = fdtPhotoIndex(this.ownPhotos(d), d.fdtPhoto),
      photo = j >= 0 ? d.photos[j] : null
    const img = photo ? this.ready(this.imgs[photo.img]) : null,
      layout = d.fdtLayout || (photo ? 'bild' : 'fuellen')
    const q = String(d.fdtQ !== undefined ? d.fdtQ : d.cover || '').trim()
    const key = JSON.stringify([
      q,
      photo && photo.img,
      photo && photo.regions,
      photo && photo.credit,
      !!img,
      layout,
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor,
      st.rasterStyle,
      st.rasterSize,
      st.cutout,
      st.maskVer,
      this.fontKey
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    const W = FDT_W,
      H = FDT_H,
      pad = 90,
      I1 = st.ink1,
      I2 = st.ink2,
      PA = st.paper
    el.width = W
    el.height = H
    const ctx = el.getContext('2d')
    // The photo, rastered over the whole image; faces centre the crop and get the fine window.
    let rect = null,
      regs = [],
      ph = null
    if (img) {
      ph = { ...photo, full: true }
      const fr = this.frame(img, true),
        on = this.onRegs(photo),
        f0 = on[0]
      rect = this.cropRect(fr, f0 ? f0.x + f0.w / 2 : 0.5, f0 ? f0.y + f0.h / 2 : 0.5, 1, W / H)
      regs = this.mapRegions(on, rect)
    }
    const rastered = () =>
      this.rasterLayer(ph, rect, W, H, 'weingart', regs, regs.length ? 'ort' : 'aus', false, 'fdt-' + layout)
    // The question sits in the middle of the image, centred line by line.
    const question = (maxW, maxH, maxSize, fill) =>
      this.plainTitle(ctx, W, H, q || 'Frage des Tages?', W / 2, 0, maxW, maxH, maxSize, fill, {
        center: true,
        middle: H / 2 + 20
      })
    // «Frage des Tages» as a label in the corner, as on the current title images.
    const tag = (right) => {
      ctx.font = '900 40px Roboto, sans-serif'
      const t1 = 'FRAGE',
        t2 = 'DES TAGES',
        w = Math.max(ctx.measureText(t1).width, ctx.measureText(t2).width) + 36,
        h = 108
      const x = right ? W - pad + 18 - w : pad - 18,
        y = pad - 40
      ctx.fillStyle = I2
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(t1, x + 18, y + 48)
      ctx.fillText(t2, x + 18, y + 92)
    }
    const qMark = (size) => {
      ctx.font = '900 ' + size + 'px Roboto, sans-serif'
      const qw = ctx.measureText('?').width
      return { size, x: (W - qw) / 2, y: H / 2 + size * 0.37 }
    }
    if (layout === 'fuellen') {
      ctx.fillStyle = I1
      ctx.fillRect(0, 0, W, H)
      const m = qMark(Math.round(H * 1.02))
      if (img) {
        const tmp = document.createElement('canvas')
        tmp.width = W
        tmp.height = H
        const t2 = tmp.getContext('2d')
        t2.putImageData(rastered(), 0, 0)
        t2.globalCompositeOperation = 'destination-in'
        t2.font = '900 ' + m.size + 'px Roboto, sans-serif'
        t2.fillStyle = '#000'
        t2.fillText('?', m.x, m.y)
        ctx.drawImage(tmp, 0, 0)
      } else {
        ctx.fillStyle = I2
        ctx.fillText('?', m.x, m.y)
      }
      tag(true)
      question(Math.round(W * 0.8), H - pad * 2 - 200, 136, PA)
    } else {
      if (img) ctx.putImageData(rastered(), 0, 0)
      else {
        ctx.fillStyle = I1
        ctx.fillRect(0, 0, W, H)
      }
      if (layout === 'raster') {
        const m = qMark(Math.round(H * 0.95))
        this.dotWord(ctx, '?', m.x, m.y, m.size, I2, Math.max(18, Math.round(W / 50)))
        question(Math.round(W * 0.8), H - pad * 2 - 200, 136, '')
      } else {
        question(Math.round(W * 0.82), H - pad * 2 - 200, 150, '')
      }
      tag(true)
    }
    if (img) this.credit(ctx, photo, W, H - 24, 24)
  }
  fdtRef = (el) => {
    this.fdtEl = el
    if (el) {
      el.dataset.key = ''
      this.schedule()
    }
  }
  /**
   * A title set from its last line up, without outline (not in the CI). Without a fill colour
   * it takes the one with the most contrast to the pixels beneath. Returns the top of the first line.
   */
  /** Paper behind each line of a title: on a bold raster, letters alone would drown in the dots. */
  titleBoxes(ctx, ft, x, yBase, lh) {
    ctx.font = '900 ' + ft.size + 'px Roboto, sans-serif'
    ctx.fillStyle = this.state.paper
    ft.lines.forEach((l, i) =>
      ctx.fillRect(
        x - 16,
        Math.round(yBase + i * ft.size * lh - ft.size * 0.87),
        Math.ceil(ctx.measureText(l).width) + 32,
        Math.ceil(ft.size * lh) + 1
      )
    )
  }
  /** Titles on the photo need `titleBoxes` in every bold style; in «Auflösung» they melt into the paper. */
  boldTitle() {
    return this.state.rasterStyle !== 'fein'
  }
  plainTitle(ctx, W, H, text, x, yBottom, maxW, maxH, maxSize, fill, opts) {
    const st = this.state,
      I1 = st.ink1,
      PA = st.paper,
      o = opts || {}
    ctx.font = '900 ' + maxSize + 'px Roboto, sans-serif'
    const ft = fitText(ctx, text, '900', maxW, maxH, maxSize, 56, 1.04)
    const lh = ft.size * 1.04
    // Centred: x is the middle of the block; o.middle sets the visual middle of the lines.
    if (o.middle !== undefined) yBottom = o.middle + ((ft.lines.length - 1) * lh) / 2 + ft.size * 0.275
    const y0 = yBottom - (ft.lines.length - 1) * lh,
      left = o.center ? x - maxW / 2 : x
    let tc = fill
    if (o.boxes) {
      tc = '#1a1a1a'
      this.titleBoxes(ctx, ft, left, y0, 1.04)
    }
    if (!tc) {
      const top = Math.max(0, Math.round(y0 - ft.size)),
        hh = Math.min(H - top, Math.round(yBottom - y0 + ft.size * 1.2))
      const lx = Math.max(0, Math.round(left)),
        lw = Math.min(W - lx, Math.round(maxW))
      tc = bestTextColor(ctx.getImageData(lx, top, lw, hh).data, lw, [PA, '#ffffff', I1, '#1a1a1a'], 40)
    }
    // No outline (not in the CI): like the carousel cover, the colour alone carries the contrast.
    ctx.font = '900 ' + ft.size + 'px Roboto, sans-serif'
    if (o.center) ctx.textAlign = 'center'
    ctx.fillStyle = tc
    ft.lines.forEach((ln, k) => ctx.fillText(ln, x, y0 + k * lh))
    ctx.textAlign = 'left'
    return y0 - ft.size
  }
  /** The picture a reel cover starts from: the editor's choice, else the carousel's cover photo. */
  reelPhotoIndex(d) {
    if (d.reelPhoto !== undefined && (d.reelPhoto === -1 || d.photos[d.reelPhoto])) return d.reelPhoto
    if (d.poll) return fdtPhotoIndex(this.ownPhotos(d), undefined)
    return d.coverPhoto >= 0 && d.photos[d.coverPhoto] ? d.coverPhoto : -1
  }
  /**
   * Cover of a reel, 9:16 (1080 × 1920). Title and logo stay inside the area that is neither
   * covered by Instagram's interface nor cut off in the 3:4 profile grid (`reelZones`).
   * «bild»: title on the rastered photo; «balken»: title in a box on the photo.
   * The clean image is kept for export; the preview adds the Redzone on request.
   */
  drawReel(el) {
    const st = this.state,
      d = this.deck(),
      it = this.art()
    if (!d) return
    const j = this.reelPhotoIndex(d),
      photo = j >= 0 ? d.photos[j] : null,
      img = photo ? this.ready(this.imgs[photo.img]) : null
    const layout = d.reelLayout || 'bild',
      title = String(d.reelText !== undefined ? d.reelText : d.cover || '').trim()
    const pre = String(d.reelPre !== undefined ? d.reelPre : (it && it.pre) || '').trim()
    const key = JSON.stringify([
      title,
      pre,
      photo && photo.img,
      photo && photo.regions,
      photo && photo.credit,
      !!img,
      layout,
      st.reelRed,
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor,
      st.rasterStyle,
      st.rasterSize,
      st.cutout,
      st.maskVer,
      this.fontKey
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    const W = 1080,
      H = 1920,
      z = reelZones(W, H),
      S = z.safe,
      I1 = st.ink1,
      I2 = st.ink2,
      PA = st.paper
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const ctx = cv.getContext('2d')
    if (img) {
      const ph = { ...photo, full: true },
        fr = this.frame(img, true),
        on = this.onRegs(photo),
        f0 = on[0]
      const rect = this.cropRect(fr, f0 ? f0.x + f0.w / 2 : 0.5, f0 ? f0.y + f0.h / 2 : 0.5, 1, W / H),
        regs = this.mapRegions(on, rect)
      ctx.putImageData(
        this.rasterLayer(ph, rect, W, H, 'weingart', regs, regs.length ? 'ort' : 'aus', false, 'reel', {
          social: true
        }),
        0,
        0
      )
    } else {
      ctx.fillStyle = I1
      ctx.fillRect(0, 0, W, H)
    }
    const yBottom = S.y + S.h - 10
    // One line, cut with «…» when it does not fit.
    const oneLine = (t, maxW) => {
      let out = t
      while (out.length > 4 && ctx.measureText(out).width > maxW) out = out.slice(0, -2).trim() + '…'
      return out.replace(/…+$/, '…')
    }
    if (layout === 'balken') {
      ctx.font = '900 84px Roboto, sans-serif'
      const ft = fitText(ctx, title, '900', S.w - 80, S.h * 0.42, 84, 46, 1.06)
      const bh = 40 + (pre ? 50 : 0) + ft.lines.length * ft.size * 1.06 + 30,
        by = yBottom - bh
      ctx.fillStyle = PA
      ctx.fillRect(S.x, by, S.w, bh)
      if (pre) {
        ctx.fillStyle = I1
        ctx.font = '700 30px Roboto, sans-serif'
        ctx.fillText(oneLine(pre.toUpperCase(), S.w - 80), S.x + 40, by + 64)
      }
      ctx.fillStyle = '#1a1a1a'
      ctx.font = '900 ' + ft.size + 'px Roboto, sans-serif'
      drawLines(ctx, ft, S.x + 40, by + 40 + (pre ? 50 : 0) + ft.size * 0.9, 1.06)
    } else {
      const top = this.plainTitle(
        ctx,
        W,
        H,
        title || 'Titel',
        S.x,
        yBottom,
        S.w,
        S.h * 0.5,
        120,
        img ? '' : PA,
        { boxes: !!img && this.boldTitle() }
      )
      if (pre) {
        ctx.font = '900 32px Roboto, sans-serif'
        const pt = oneLine(pre.toUpperCase(), S.w - 32),
          pw = ctx.measureText(pt).width + 32
        ctx.fillStyle = I2
        ctx.fillRect(S.x, top - 72, pw, 52)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(pt, S.x + 16, top - 34)
      }
    }
    if (img) this.credit(ctx, photo, S.x + S.w, S.y + 40, 0)
    this.reelClean = cv
    el.width = W
    el.height = H
    const out = el.getContext('2d')
    out.drawImage(cv, 0, 0)
    if (st.reelRed) {
      // Redzone: what the 3:4 profile grid cuts off. Preview only.
      out.fillStyle = 'rgba(255, 0, 0, 0.32)'
      z.red.forEach((r) => out.fillRect(r.x, r.y, r.w, r.h))
      out.setLineDash([18, 12])
      out.lineWidth = 4
      out.strokeStyle = '#ffffff'
      out.strokeRect(z.grid.x + 2, z.grid.y, z.grid.w - 4, z.grid.h)
      out.setLineDash([])
      out.font = '700 30px Roboto, sans-serif'
      out.fillStyle = '#ffffff'
      out.fillText('Im Profilraster abgeschnitten', 24, z.grid.y - 24)
      out.fillText('Im Profilraster abgeschnitten', 24, z.grid.y + z.grid.h + 48)
    }
  }
  /**
   * Baukasten simulation: one picture as a website would get it from an image server with a
   * look setting — cropped to `aspect` (or whole), rendered for `css` pixels at twice the
   * resolution, dots the same size on screen at every width (`lookCell`). The site-wide look
   * (`bkLook`) applies unless the picture keeps its original (`bkOff`).
   */
  drawSim(el, spec) {
    const st = this.state,
      d = this.deck(),
      photo = spec.photo || (d && d.photos[spec.j]),
      img = photo ? this.ready(this.imgs[photo.img]) : null
    if (!img) return
    const look = spec.look || (photo.bkOff ? 'aus' : st.bkLook),
      fr = this.frame(img, true),
      aspect = spec.aspect || fr.sw / fr.sh
    const W = Math.round(spec.css * 2),
      H = Math.round(W / aspect)
    const key = JSON.stringify([
      photo.img,
      photo.regions,
      look,
      spec,
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.ocol,
      st.oalpha,
      st.winColor
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.width = W
    el.height = H
    const ctx = el.getContext('2d'),
      on = this.onRegs(photo),
      f0 = on[0]
    const rect = this.cropRect(fr, f0 ? f0.x + f0.w / 2 : 0.5, f0 ? f0.y + f0.h / 2 : 0.5, 1, aspect)
    if (look === 'aus') {
      ctx.drawImage(
        img,
        fr.ox + rect.x * fr.sw,
        fr.oy + rect.y * fr.sh,
        rect.w * fr.sw,
        rect.h * fr.sh,
        0,
        0,
        W,
        H
      )
      return
    }
    const regs = this.mapRegions(on, rect)
    ctx.putImageData(
      this.rasterLayer(
        { ...photo, full: true },
        rect,
        W,
        H,
        'weingart',
        regs,
        // `full`: the whole film as on a carousel cover (coarse windows, moiré band).
        spec.full ? 'collage' : regs.length ? 'ort' : 'aus',
        !!spec.full,
        'sim',
        { cell: lookCell(st.cell, spec.css), colorMode: look, cut: spec.cut, style: spec.style }
      ),
      0,
      0
    )
  }
  simRef(key, spec) {
    this.simSpecs[key] = spec
    if (spec.photo) this.loadImg(spec.photo.img)
    if (!this.simRefs[key])
      this.simRefs[key] = (el) => {
        if (el) {
          this.simEls[key] = el
          el.dataset.key = ''
          this.schedule()
        } else delete this.simEls[key]
      }
    return this.simRefs[key]
  }
  // --- Bauchbinde (animated lower third) ------------------------------------------
  // The preview loops on its own requestAnimationFrame; the time lives on the instance,
  // not in state, so playing does not re-render the page 60 times a second.

  ltSpec() {
    const st = this.state
    const pr = LT_PRESETS.find((x) => x.id === st.ltPreset) || LT_PRESETS[0]
    return {
      name: st.ltName.trim() || 'Vorname Nachname',
      role: st.ltRole.trim() || 'Funktion',
      dur: st.ltDur,
      nameBg: pr.nameBg,
      nameFg: pr.nameFg,
      roleBg: pr.roleBg,
      roleFg: pr.roleFg,
      style: st.ltStyle
    }
  }

  ltRef = (el) => {
    this.ltEl = el
    if (this.ltRaf) cancelAnimationFrame(this.ltRaf)
    this.ltRaf = 0
    if (!el) return
    if (this.ltT === undefined) this.ltT = 0
    let last = performance.now()
    const tick = (now) => {
      const st = this.state,
        dur = st.ltDur
      if (st.ltPlay) this.ltT = (this.ltT + (now - last) / 1000) % (dur + 0.8) // a short pause between loops
      last = now
      this.drawLtPreview()
      if (this.ltSlider && st.ltPlay) this.ltSlider.value = String(Math.min(this.ltT, dur))
      this.ltRaf = requestAnimationFrame(tick)
    }
    this.ltRaf = requestAnimationFrame(tick)
  }

  /** Frame of the export: 1080 × 1920 for reels, 1920 × 1080 for landscape video. */
  ltSize() {
    return this.state.ltFormat === '169' ? [1920, 1080] : [1080, 1920]
  }

  drawLtPreview() {
    const el = this.ltEl
    if (!el) return
    const [W, H] = this.state.ltFormat === '169' ? [960, 540] : [540, 960]
    if (el.width !== W) {
      el.width = W
      el.height = H
    }
    const ctx = el.getContext('2d'),
      bg = this.state.ltBg
    ctx.clearRect(0, 0, W, H)
    if (bg === 'bild' && this.ltBgImg) {
      const im = this.ltBgImg,
        sc = Math.max(W / im.naturalWidth, H / im.naturalHeight)
      ctx.drawImage(
        im,
        (W - im.naturalWidth * sc) / 2,
        (H - im.naturalHeight * sc) / 2,
        im.naturalWidth * sc,
        im.naturalHeight * sc
      )
    } else if (bg === 'dunkel' || bg === 'hell') {
      ctx.fillStyle = bg === 'dunkel' ? '#3d3d3d' : '#f2ece8'
      ctx.fillRect(0, 0, W, H)
    } else {
      // Checkerboard: the exported frames are transparent.
      for (let y = 0; y < H; y += 20)
        for (let x = 0; x < W; x += 20) {
          ctx.fillStyle = (x + y) % 40 === 0 ? '#e9e9e9' : '#ffffff'
          ctx.fillRect(x, y, 20, 20)
        }
    }
    drawLowerThird(ctx, Math.min(this.ltT || 0, this.state.ltDur), this.ltSpec(), W, H)
  }

  ltBgFile(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (!isImageFile(f) || isHeic(f)) {
      this.setState({ ltStatus: 'Bitte ein JPG oder PNG wählen (z. B. ein Standbild aus dem Video).' })
      return
    }
    const im = new Image()
    im.onload = () => {
      this.ltBgImg = im
      this.setState({ ltBg: 'bild', ltStatus: '' })
    }
    im.src = URL.createObjectURL(f)
  }

  ltBase() {
    return this.state.ltName.trim() || 'bauchbinde'
  }

  /** One frame at full size, transparent, as PNG bytes. */
  ltFrame(cv, t) {
    const ctx = cv.getContext('2d')
    const [W, H] = this.ltSize()
    ctx.clearRect(0, 0, W, H)
    drawLowerThird(ctx, t, this.ltSpec(), W, H)
    return new Promise((res, rej) =>
      cv.toBlob(
        (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error('png'))),
        'image/png'
      )
    )
  }

  /** The animation as a transparent video (.mov, PNG frames) or as a PNG sequence in a ZIP. */
  async saveLtSequence(as = 'mov') {
    if (this.state.ltBusy) return
    const dur = this.state.ltDur,
      n = ltFrames(dur),
      base = this.ltBase()
    this.setState({ ltBusy: true, ltStatus: 'Bilder werden berechnet … 0 / ' + n })
    try {
      const cv = document.createElement('canvas')
      const [W, H] = this.ltSize()
      cv.width = W
      cv.height = H
      const files = []
      for (let i = 0; i < n; i++) {
        files.push({ name: ltFrameName(base, i), data: await this.ltFrame(cv, i / LT_FPS) })
        if (i % 10 === 9) this.setState({ ltStatus: 'Bilder werden berechnet … ' + (i + 1) + ' / ' + n })
      }
      const name =
        ltFrameName(base, 0).replace(/_00000\.png$/, '') +
        '-' +
        this.state.ltStyle +
        (this.state.ltFormat === '169' ? '-16x9' : '')
      const blob =
        as === 'mov'
          ? new Blob(
              [
                movPng(
                  files.map((f) => f.data),
                  { width: W, height: H, fps: LT_FPS }
                )
              ],
              {
                type: 'video/quicktime'
              }
            )
          : new Blob([zipStore(files)], { type: 'application/zip' })
      const u = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = u
      link.download = as === 'mov' ? name + '.mov' : name + '-' + LT_FPS + 'fps.zip'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 4000)
      this.setState({
        ltBusy: false,
        ltStatus:
          as === 'mov'
            ? 'Video geladen (' + dur + (dur === 1 ? ' Sekunde' : ' Sekunden') + ', transparent).'
            : n + ' Bilder als ZIP geladen.'
      })
    } catch (err) {
      this.setState({ ltBusy: false, ltStatus: 'Export fehlgeschlagen. Bitte nochmals versuchen.' })
    }
  }

  async saveLtStill() {
    const cv = document.createElement('canvas')
    ;[cv.width, cv.height] = this.ltSize()
    const data = await this.ltFrame(cv, this.state.ltDur / 2)
    const u = URL.createObjectURL(new Blob([data], { type: 'image/png' }))
    const link = document.createElement('a')
    link.href = u
    link.download = ltFrameName(this.ltBase(), 0).replace(/_00000\.png$/, '') + '-standbild.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(u), 4000)
  }

  // --- Blenden & Glitches ----------------------------------------------------------

  trSpec() {
    const st = this.state
    return { kind: st.trKind, order: st.trOrder, color: st.trColor, dur: st.trDur }
  }

  trSize() {
    return this.state.trFormat === '16:9' ? [1920, 1080] : [1080, 1920]
  }

  trRef = (el) => {
    this.trEl = el
    if (this.trRaf) cancelAnimationFrame(this.trRaf)
    this.trRaf = 0
    if (!el) return
    if (this.trT === undefined) this.trT = 0
    let last = performance.now()
    const tick = (now) => {
      const st = this.state
      if (st.trPlay) this.trT = (this.trT + (now - last) / 1000) % (st.trDur + 0.7)
      last = now
      this.drawTrPreview()
      if (this.trSlider && st.trPlay) this.trSlider.value = String(Math.min(this.trT, st.trDur))
      this.trRaf = requestAnimationFrame(tick)
    }
    this.trRaf = requestAnimationFrame(tick)
  }

  /** Stand-in for a video clip in the preview. */
  drawDemoClip(ctx, W, H, which) {
    ctx.fillStyle = which === 'A' ? '#3d3d3d' : '#f2ece8'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = which === 'A' ? '#ffffff' : '#770A6A'
    ctx.font = `900 ${Math.round(Math.min(W, H) * 0.16)}px Roboto, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('Clip ' + which, W / 2, H / 2)
    ctx.textAlign = 'left'
  }

  drawTrPreview() {
    const el = this.trEl
    if (!el) return
    const [FW, FH] = this.trSize(),
      sc = 640 / Math.max(FW, FH),
      W = Math.round(FW * sc),
      H = Math.round(FH * sc)
    if (el.width !== W || el.height !== H) {
      el.width = W
      el.height = H
    }
    const ctx = el.getContext('2d'),
      st = this.state,
      tr = this.trSpec(),
      t = Math.min(this.trT || 0, st.trDur)
    ctx.clearRect(0, 0, W, H)
    this.composeTr(ctx, W, H, t, tr, (c, which) => this.drawDemoClip(c, W, H, which), st.trMatte)
  }

  /** A transition over two clips as Premiere would show it; `clip(ctx, 'A' | 'B')` draws one. */
  composeTr(ctx, W, H, t, tr, clip, showMatte) {
    if (tr.kind === 'maske' && !showMatte) {
      // Clip B through the white dots of the matte, as Track Matte Key does it.
      clip(ctx, 'A')
      const off = this.trOff || (this.trOff = document.createElement('canvas')),
        clipB = this.trOffB || (this.trOffB = document.createElement('canvas'))
      off.width = clipB.width = W
      off.height = clipB.height = H
      clip(clipB.getContext('2d'), 'B')
      const o = off.getContext('2d')
      drawTransition(o, t, tr, W, H, 25, { alphaMatte: true })
      o.globalCompositeOperation = 'source-in' // one draw: clip B only where the dots are
      o.drawImage(clipB, 0, 0)
      o.globalCompositeOperation = 'source-over'
      ctx.drawImage(off, 0, 0)
      return
    }
    if (tr.kind !== 'maske') clip(ctx, tr.kind === 'blende' && t >= tr.dur / 2 ? 'B' : 'A')
    drawTransition(ctx, t, tr, W, H)
  }

  trBase() {
    const st = this.state
    const color = (TR_COLORS.find((c) => c.id === st.trColor) || TR_COLORS[0]).name
    return [
      'raster',
      st.trKind,
      st.trKind === 'glitch' ? '' : st.trOrder,
      st.trKind === 'maske' ? '' : color,
      st.trFormat.replace(':', 'x')
    ]
      .filter(Boolean)
      .join('-')
      .toLowerCase()
  }

  /** The transition as a video (.mov, PNG frames, transparent where it is) or as a PNG sequence in a ZIP. */
  async saveTrSequence(as = 'mov') {
    if (this.state.trBusy) return
    const [W, H] = this.trSize(),
      n = ltFrames(this.state.trDur),
      base = this.trBase(),
      tr = this.trSpec()
    this.setState({ trBusy: true, trStatus: 'Bilder werden berechnet … 0 / ' + n })
    try {
      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      const ctx = cv.getContext('2d')
      const files = []
      for (let i = 0; i < n; i++) {
        ctx.clearRect(0, 0, W, H)
        drawTransition(ctx, i / LT_FPS, tr, W, H, LT_FPS)
        const data = await new Promise((res, rej) =>
          cv.toBlob(
            (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error('png'))),
            'image/png'
          )
        )
        files.push({ name: ltFrameName(base, i), data })
        if (i % 5 === 4) this.setState({ trStatus: 'Bilder werden berechnet … ' + (i + 1) + ' / ' + n })
      }
      const blob =
        as === 'mov'
          ? new Blob(
              [
                movPng(
                  files.map((f) => f.data),
                  { width: W, height: H, fps: LT_FPS }
                )
              ],
              {
                type: 'video/quicktime'
              }
            )
          : new Blob([zipStore(files)], { type: 'application/zip' })
      const u = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = u
      link.download = as === 'mov' ? base + '.mov' : base + '-' + LT_FPS + 'fps.zip'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 4000)
      this.setState({
        trBusy: false,
        trStatus:
          as === 'mov'
            ? 'Video geladen (' +
              this.state.trDur +
              (this.state.trDur === 1 ? ' Sekunde' : ' Sekunden') +
              ').'
            : n + ' Bilder als ZIP geladen.'
      })
    } catch (err) {
      this.setState({ trBusy: false, trStatus: 'Export fehlgeschlagen. Bitte nochmals versuchen.' })
    }
  }

  // --- Portfolio ------------------------------------------------------------------
  // A second instance of this component (props.portfolio) with default settings and its own
  // example article; it shows every tool's output, drawn live by the same code as the tools.

  portfolioPick(n) {
    const st = this.state,
      a = st.arts[n]
    if (!a) return
    if (st.decks[n]) {
      this.setState({ sel: n, pfIdx: n })
      return
    }
    this.setState({ pfIdx: n, pfStatus: 'Beispielartikel wird geladen …' })
    this.api('article', { query: { link: a.slug } })
      .then((full) => {
        // Skip articles without photos: the portfolio is about pictures.
        if (!(full.photos || []).length && n + 1 < this.state.arts.length && n < 10) {
          this.portfolioPick(n + 1)
          return
        }
        this.installArticle(n, full)
        this.setState((s2) => {
          const decks = s2.decks.slice()
          decks[n] = { ...decks[n], fdtManual: true, fdtQ: PF_QUESTION, fdtPhoto: 0 }
          return { decks, pfStatus: '' }
        })
      })
      .catch((e) => this.setState({ pfStatus: e.message }))
  }

  /** Canvases that animate on their own; one shared loop at 25 frames per second. */
  loopRef(key, draw) {
    this.loops = this.loops || {}
    this.loopRefs = this.loopRefs || {}
    this.loops[key] = { ...(this.loops[key] || {}), draw }
    if (!this.loopRefs[key])
      this.loopRefs[key] = (el) => {
        this.loops[key].el = el
        if (el) this.startLoops()
      }
    return this.loopRefs[key]
  }

  startLoops() {
    if (this.loopRaf) return
    let last = 0
    const tick = (now) => {
      let any = false
      const due = now - last >= 1000 / LT_FPS
      if (due) last = now
      for (const k in this.loops) {
        const L = this.loops[k]
        if (!L.el) continue
        any = true
        if (due) L.draw(L.el, now / 1000)
      }
      this.loopRaf = any ? requestAnimationFrame(tick) : 0
    }
    this.loopRaf = requestAnimationFrame(tick)
  }

  /** Photo `j` of the example article, filling the frame; a placeholder until it is loaded. */
  pfPhoto(ctx, W, H, j, which) {
    const d = this.deck(),
      p = d && d.photos[j],
      img = p ? this.ready(this.imgs[p.img]) : null
    if (!img) {
      this.drawDemoClip(ctx, W, H, which || 'A')
      return
    }
    const sc = Math.max(W / img.naturalWidth, H / img.naturalHeight)
    ctx.drawImage(
      img,
      (W - img.naturalWidth * sc) / 2,
      (H - img.naturalHeight * sc) / 2,
      img.naturalWidth * sc,
      img.naturalHeight * sc
    )
  }

  pfSize(el, W, H) {
    if (el.width !== W || el.height !== H) {
      el.width = W
      el.height = H
    }
    return el.getContext('2d')
  }

  reelRef = (el) => {
    this.reelEl = el
    if (el) {
      el.dataset.key = ''
      this.schedule()
    }
  }
  // --- Story-Overlay (lib/carousel/overlay.ts) ----------------------------------------------
  // A transparent 9:16 PNG over the clips of a story reportage: roof line, place, an uploaded
  // coat of arms or logo; sales in the partner green with «präsentiert von …».

  setOv(patch) {
    this.setState((s) => ({ ov: { ...s.ov, ...patch } }))
  }
  /** Canvas ref for an overlay preview; `spec` overrides the tool's (portfolio examples). */
  ovRef(key, spec) {
    if (!this.ovEls) this.ovEls = {}
    if (!this.ovRefs) this.ovRefs = {}
    if (!this.ovSpecs) this.ovSpecs = {}
    this.ovSpecs[key] = spec || null
    if (!this.ovRefs[key])
      this.ovRefs[key] = (el) => {
        if (el) this.ovEls[key] = el
        else delete this.ovEls[key]
        this.schedule()
      }
    return this.ovRefs[key]
  }
  ovDraw() {
    const st = this.state,
      em = this.ovEmblem
    return {
      colors: overlayColors(st.ov.sender, st.ink1, st.ink2, st.paper),
      emblem: em ? em.img : null,
      emblemW: em ? em.w : 0,
      emblemH: em ? em.h : 0
    }
  }
  drawOvAll() {
    for (const [key, el] of Object.entries(this.ovEls || {}))
      this.drawOvEl(el, true, (this.ovSpecs && this.ovSpecs[key]) || this.state.ov)
  }
  /** Preview: background (checkerboard, grey, a photo) and the free zone; export: the overlay alone. */
  drawOvEl(el, preview, spec) {
    const st = this.state,
      o = spec || st.ov
    const W = preview ? 540 : OV_W,
      H = preview ? 960 : OV_H
    if (el.width !== W) {
      el.width = W
      el.height = H
    }
    const ctx = el.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    if (preview) {
      const bg = st.ovBg
      if (bg === 'bild' && this.ovBgImg) {
        const im = this.ovBgImg,
          sc = Math.max(W / im.naturalWidth, H / im.naturalHeight)
        ctx.drawImage(
          im,
          (W - im.naturalWidth * sc) / 2,
          (H - im.naturalHeight * sc) / 2,
          im.naturalWidth * sc,
          im.naturalHeight * sc
        )
      } else if (bg === 'dunkel' || bg === 'hell') {
        ctx.fillStyle = bg === 'dunkel' ? '#3d3d3d' : '#f2ece8'
        ctx.fillRect(0, 0, W, H)
      } else
        for (let y = 0; y < H; y += 20)
          for (let x = 0; x < W; x += 20) {
            ctx.fillStyle = (x + y) % 40 === 0 ? '#e9e9e9' : '#ffffff'
            ctx.fillRect(x, y, 20, 20)
          }
    }
    drawOverlay(
      ctx,
      o,
      { ...this.ovDraw(), colors: overlayColors(o.sender, st.ink1, st.ink2, st.paper) },
      W,
      H
    )
    if (preview && st.ovSafe) {
      // Redzone, drawn like the reel cover's: where Instagram puts its bars (top: progress bar
      // and profile; bottom: reply field). Shown, never exported.
      const z = storySafe(W, H),
        f = W / 1080
      ctx.fillStyle = 'rgba(255, 0, 0, 0.32)'
      ctx.fillRect(0, 0, W, z.y)
      ctx.fillRect(0, z.y + z.h, W, H - z.y - z.h)
      ctx.setLineDash([18 * f, 12 * f])
      ctx.lineWidth = Math.max(1, 4 * f)
      ctx.strokeStyle = '#ffffff'
      ctx.strokeRect(z.x, z.y, z.w, z.h)
      ctx.setLineDash([])
      if (W >= 300) {
        ctx.font = `700 ${Math.round(30 * f)}px Roboto, sans-serif`
        ctx.fillStyle = '#ffffff'
        ctx.fillText('Profil und Fortschrittsbalken', 24 * f, z.y - 24 * f)
        ctx.fillText('Antwortfeld', 24 * f, z.y + z.h + 48 * f)
      }
    }
  }
  /** The coat of arms or logo: any picture, PNG with transparency looks best. Kept only in the page. */
  ovEmblemFile(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (!isImageFile(f) || isHeic(f)) {
      this.setState({ ovStatus: 'Bitte ein PNG, JPG, WebP oder SVG wählen.' })
      return
    }
    const im = new Image()
    im.onload = () => {
      this.ovEmblem = { img: im, w: im.naturalWidth || 600, h: im.naturalHeight || 600 }
      this.setState({ ovEmblemName: f.name, ovStatus: '' })
    }
    im.onerror = () => this.setState({ ovStatus: 'Diese Datei konnte nicht gelesen werden.' })
    im.src = URL.createObjectURL(f)
  }
  ovWappen(key) {
    const w = WAPPEN.find((x) => x.key === key)
    if (!w) return
    const im = new Image()
    im.onload = () => {
      this.ovEmblem = { img: im, w: im.naturalWidth || 600, h: im.naturalHeight || 600 }
      this.setState({ ovEmblemName: 'Wappen ' + w.name, ovStatus: '' })
    }
    im.src = w.src
  }
  ovBgFile(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (!isImageFile(f) || isHeic(f)) {
      this.setState({ ovStatus: 'Bitte ein JPG oder PNG wählen (z. B. ein Bild aus der Story).' })
      return
    }
    const im = new Image()
    im.onload = () => {
      this.ovBgImg = im
      this.setState({ ovBg: 'bild', ovStatus: '' })
    }
    im.src = URL.createObjectURL(f)
  }
  saveOv() {
    const cv = document.createElement('canvas')
    this.drawOvEl(cv, false)
    cv.toBlob((blob) => {
      if (!blob) return
      const u = URL.createObjectURL(blob),
        link = document.createElement('a')
      link.href = u
      link.download = overlayFileName(this.state.ov)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 2000)
      this.setState({ ovStatus: 'Overlay geladen (1080 × 1920, transparent).' })
    }, 'image/png')
  }

  saveReel(type) {
    const el = this.reelClean,
      it = this.art()
    if (!el) return
    el.toBlob(
      (blob) => {
        if (!blob) return
        const u = URL.createObjectURL(blob),
          link = document.createElement('a')
        link.href = u
        link.download =
          'reel-titelbild-' +
          String(it.slug || it.pre || 'bajour')
            .toLowerCase()
            .replace(/[^a-z0-9äöü]+/g, '-')
            .slice(0, 60) +
          (type === 'png' ? '.png' : '.jpg')
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(u), 2000)
      },
      type === 'png' ? 'image/png' : 'image/jpeg',
      0.92
    )
  }
  /**
   * Reads one uploaded picture for the title-image tools and hands the new photo to `put`.
   * Says so when the browser cannot read the file (HEIC from an iPhone, outside Safari).
   */
  takeUpload(e, put) {
    const file = Array.prototype.slice.call(e.target.files || []).filter(isImageFile)[0]
    e.target.value = ''
    if (!file) {
      this.setState({ uploadStatus: 'Das ist kein Bild. Erlaubt sind JPG, PNG, WebP oder HEIC.' })
      return
    }
    const u = URL.createObjectURL(file)
    const fail = () =>
      this.setState({
        uploadStatus: isHeic(file)
          ? 'Dieses iPhone-Foto (HEIC) kann der Browser nicht lesen. Exportiere es als JPG (oder öffne die Seite in Safari) und lade es nochmals hoch.'
          : 'Dieses Bild konnte nicht gelesen werden. Versuche es als JPG.'
      })
    this.loadImg(u, fail)
    this.setState({ uploadStatus: 'Foto «' + file.name + '» hochgeladen. Trage den Credit ein.' })
    put({ img: u, credit: '', caption: file.name, full: true, use: false, own: true, regions: [] })
  }
  /** Photos with `own` set for those uploaded by hand (object URLs), for fdtPhotoIndex. */
  ownPhotos(d) {
    return d.photos.map((p) => ({ portrait: p.portrait, own: p.own || /^blob:/.test(p.img) }))
  }
  saveFdt(type) {
    const el = this.fdtEl,
      it = this.art()
    if (!el) return
    el.toBlob(
      (blob) => {
        if (!blob) return
        const u = URL.createObjectURL(blob),
          link = document.createElement('a')
        link.href = u
        link.download =
          'frage-des-tages-' +
          String(it.slug || 'titelbild').slice(0, 60) +
          (type === 'png' ? '.png' : '.jpg')
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(u), 2000)
      },
      type === 'png' ? 'image/png' : 'image/jpeg',
      0.92
    )
  }
  webRef(j) {
    if (!this.webRefs[j])
      this.webRefs[j] = (el) => {
        if (el) {
          this.webEls[j] = el
          el.dataset.key = ''
          this.schedule()
        } else delete this.webEls[j]
      }
    return this.webRefs[j]
  }
  saveWeb(j) {
    const el = this.webEls[j],
      it = this.art()
    if (!el) return Promise.resolve()
    return new Promise((resolve) => {
      el.toBlob(
        (blob) => {
          if (!blob) {
            resolve()
            return
          }
          const u = URL.createObjectURL(blob),
            link = document.createElement('a')
          link.href = u
          link.download = webFileName(it.slug || it.pre || 'bajour', j)
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(() => URL.revokeObjectURL(u), 2000)
          setTimeout(resolve, 350)
        },
        'image/jpeg',
        0.9
      )
    })
  }
  async saveAllWeb() {
    const ids = Object.keys(this.webEls)
      .map(Number)
      .sort((a, b) => a - b)
    this.setState({ webStatus: ids.length + ' Bilder werden gespeichert …' })
    for (const j of ids) await this.saveWeb(j)
    this.setState({ webStatus: ids.length + ' Bilder gespeichert.' })
  }
  editSlide(plan) {
    const k = this.state.editKey
    if (k === null || k === undefined) return null
    for (let i = 0; i < plan.length; i++) if (String(plan[i].field) === k) return { s: plan[i], i }
    return null
  }
  drawEditSrc(el, s) {
    const photo = s.photoObj,
      img = photo ? this.ready(this.imgs[photo.img]) : null
    if (!img) {
      el.width = 720
      el.height = 480
      const c0 = el.getContext('2d')
      c0.fillStyle = '#f2ebe8'
      c0.fillRect(0, 0, 720, 480)
      el.dataset.key = ''
      return
    }
    const fr = this.frame(img, photo.full),
      W = 900,
      H = Math.round((W * fr.sh) / fr.sw),
      sp = s.spec,
      f = this.fmt()
    const key = JSON.stringify([photo.img, sp, f.id, W])
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.width = W
    el.height = H
    const ctx = el.getContext('2d')
    ctx.drawImage(img, fr.ox, fr.oy, fr.sw, fr.sh, 0, 0, W, H)
    if (!sp) return
    const rc = this.cropRect(fr, sp.cx, sp.cy, sp.hN, s.kind === 'zitat' ? f.w / (f.h * 0.42) : f.w / f.h)
    ctx.fillStyle = 'rgba(26,26,26,0.55)'
    ctx.fillRect(0, 0, W, rc.y * H)
    ctx.fillRect(0, (rc.y + rc.h) * H, W, H - (rc.y + rc.h) * H)
    ctx.fillRect(0, rc.y * H, rc.x * W, rc.h * H)
    ctx.fillRect((rc.x + rc.w) * W, rc.y * H, W - (rc.x + rc.w) * W, rc.h * H)
    ctx.lineWidth = 3
    ctx.setLineDash([12, 8])
    ctx.strokeStyle = '#ffffff'
    ctx.strokeRect(rc.x * W, rc.y * H, rc.w * W, rc.h * H)
    ctx.setLineDash([])
    sp.regions.forEach((r, k) => {
      const col = r.kind === 'gesicht' ? '#FF0D63' : '#770A6A'
      ctx.globalAlpha = r.on ? 1 : 0.45
      ctx.lineWidth = 5
      ctx.strokeStyle = '#ffffff'
      ctx.strokeRect(r.x * W, r.y * H, r.w * W, r.h * H)
      ctx.lineWidth = 3
      ctx.strokeStyle = col
      ctx.strokeRect(r.x * W, r.y * H, r.w * W, r.h * H)
      ctx.fillStyle = col
      ctx.fillRect(r.x * W, r.y * H, 30, 30)
      ctx.fillStyle = '#ffffff'
      ctx.font = '700 20px Roboto, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(k + 1), r.x * W + 9, r.y * H + 16)
      ctx.textBaseline = 'alphabetic'
      ctx.globalAlpha = 1
    })
  }
  updSlide(patch) {
    const es = this.editSlide(this.plan())
    if (!es || !es.s.spec) return
    const d = this.deck(),
      cfg = { ...(d.cfg || {}) }
    cfg[String(es.s.field)] = {
      photo: es.s.photo,
      ...es.s.spec,
      regions: es.s.spec.regions.slice(),
      ...patch
    }
    this.setDeck({ cfg })
  }
  previewToFrame(p) {
    const es = this.editSlide(this.plan())
    if (!es || !es.s.spec) return null
    const photo = es.s.photoObj,
      img = photo ? this.ready(this.imgs[photo.img]) : null
    if (!img) return null
    const f = this.fmt()
    let A = f.w / f.h,
      py = p.y
    if (es.s.kind === 'zitat') {
      if (p.y > 0.42) return null
      py = p.y / 0.42
      A = f.w / (f.h * 0.42)
    }
    const rc = this.cropRect(this.frame(img, photo.full), es.s.spec.cx, es.s.spec.cy, es.s.spec.hN, A)
    return { x: rc.x + p.x * rc.w, y: rc.y + py * rc.h }
  }
  bindEditDrag(el, preview) {
    if (el._dragBound) return
    el._dragBound = true
    const self = this
    const pos = (e) => {
      const rc = el.getBoundingClientRect()
      return { x: clamp01((e.clientX - rc.left) / rc.width), y: clamp01((e.clientY - rc.top) / rc.height) }
    }
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId)
      const p0 = pos(e)
      self.dragSnap = el.getContext('2d').getImageData(0, 0, el.width, el.height)
      // On the preview, the window frame can be moved (inside) or resized (corner).
      const wf = preview ? el._win : null
      const how = wf ? windowGrip(wf.q, { x: p0.x, y: p0.y / wf.ly }, 0.05) : null
      if (how) {
        self.winDrag = { how, wf, p0, q: wf.q }
        return
      }
      self.drag = { x0: p0.x, y0: p0.y, x1: p0.x, y1: p0.y }
    })
    el.addEventListener('pointermove', (e) => {
      const wd = self.winDrag
      if (wd) {
        const p1 = pos(e)
        wd.q = dragWindow(wd.wf.q, wd.how, p1.x - wd.p0.x, (p1.y - wd.p0.y) / wd.wf.ly)
        const ctx = el.getContext('2d')
        ctx.putImageData(self.dragSnap, 0, 0)
        self.drawWinFrame(ctx, { q: wd.q, ly: wd.wf.ly }, el.width, el.height)
        return
      }
      if (!self.drag) return
      const p1 = pos(e),
        d = self.drag,
        ctx = el.getContext('2d')
      d.x1 = p1.x
      d.y1 = p1.y
      ctx.putImageData(self.dragSnap, 0, 0)
      const x = Math.min(d.x0, d.x1) * el.width,
        y = Math.min(d.y0, d.y1) * el.height
      const w = Math.abs(d.x1 - d.x0) * el.width,
        h = Math.abs(d.y1 - d.y0) * el.height
      ctx.save()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#1a1a1a'
      ctx.strokeRect(x, y, w, h)
      ctx.strokeStyle = '#FF0D63'
      ctx.setLineDash([12, 8])
      ctx.strokeRect(x, y, w, h)
      ctx.restore()
    })
    const finish = () => {
      const wd = self.winDrag
      if (wd) {
        self.winDrag = null
        self.dragSnap = null
        el.dataset.key = ''
        if (wd.q !== wd.wf.q) self.updSlide({ win: wd.q })
        else self.schedule()
        return
      }
      const d = self.drag
      if (!d) return
      self.drag = null
      self.dragSnap = null
      el.dataset.key = ''
      const es = self.editSlide(self.plan())
      if (!es || !es.s.spec) {
        self.schedule()
        return
      }
      let a0 = { x: d.x0, y: d.y0 },
        a1 = { x: d.x1, y: d.y1 }
      if (preview) {
        const tiny = Math.abs(d.x1 - d.x0) < 0.02 && Math.abs(d.y1 - d.y0) < 0.02
        a0 = self.previewToFrame(a0)
        a1 = self.previewToFrame({ x: d.x1, y: Math.min(d.y1, es.s.kind === 'zitat' ? 0.42 : 1) })
        if (tiny || !a0 || !a1) {
          self.schedule()
          return
        }
      }
      const x = Math.min(a0.x, a1.x),
        y = Math.min(a0.y, a1.y),
        w = Math.abs(a1.x - a0.x),
        h = Math.abs(a1.y - a0.y)
      if (w < 0.01 && h < 0.01 && !preview) {
        self.updSlide({ cx: a1.x, cy: a1.y })
        return
      }
      if (w < 0.01 || h < 0.01) {
        self.schedule()
        return
      }
      const sp = es.s.spec,
        regs = sp.regions,
        n = regs.filter((r) => r.manual).length + 1
      const own = { kind: 'motiv', label: 'Eigener Ausschnitt ' + n, manual: true, on: true, x, y, w, h }
      // A new detail becomes the magnifier: the window follows it again.
      const patch = {
        regions: [own].concat(regs),
        mode: sp.mode === 'collage' || sp.mode === 'ganz' ? 'lupe' : sp.mode,
        win: null
      }
      const photo = es.s.photoObj,
        img = photo ? self.ready(self.imgs[photo.img]) : null
      if (img) {
        const f = self.fmt(),
          A = es.s.kind === 'zitat' ? f.w / (f.h * 0.42) : f.w / f.h,
          fr = self.frame(img, photo.full)
        const rc = self.cropRect(fr, sp.cx, sp.cy, sp.hN, A)
        if (x < rc.x || y < rc.y || x + w > rc.x + rc.w || y + h > rc.y + rc.h) {
          const need = Math.min(1, Math.max(h, (w * fr.sw) / (A * fr.sh)) * 1.8)
          patch.cx = x + w / 2
          patch.cy = y + h / 2
          patch.hN = Math.max(sp.hN, need)
        }
      }
      self.updSlide(patch)
    }
    el.addEventListener('pointerup', finish)
    el.addEventListener('pointercancel', finish)
  }
  /** Copies text to the clipboard and marks which button did it. */
  copyText(text, mark) {
    const done = () => this.setState({ altCopied: mark })
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(done, () => {})
  }
  saveCanvas(i) {
    const el = this.slideEls[i],
      it = this.art()
    if (!el) return Promise.resolve()
    const name = slideFileName(it.pre, i)
    return new Promise((resolve) => {
      el.toBlob((blob) => {
        if (!blob) {
          resolve()
          return
        }
        const u = URL.createObjectURL(blob),
          link = document.createElement('a')
        link.href = u
        link.download = name
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(u), 2000)
        setTimeout(resolve, 350)
      }, 'image/png')
    })
  }
  editCanvas(maxW, j) {
    const d = this.deck(),
      p = d.photos[j === undefined ? d.editPhoto : j],
      img = p ? this.ready(this.imgs[p.img]) : null
    if (!img) return null
    const fr = this.frame(img, p.full),
      sc = Math.min(1, maxW / fr.sw),
      cv = document.createElement('canvas')
    cv.width = Math.round(fr.sw * sc)
    cv.height = Math.round(fr.sh * sc)
    cv.getContext('2d').drawImage(img, fr.ox, fr.oy, fr.sw, fr.sh, 0, 0, cv.width, cv.height)
    return cv
  }

  // --- Actions with the backend ------------------------------------------------------

  generate() {
    const st = this.state,
      d = this.deck(),
      it = this.art(),
      sel = st.sel
    if (st.generating) return
    if (!it.lead && !d.body) {
      this.setState({
        genStatus: 'Füge zuerst den Artikeltext ein, sonst hat Claude nichts, woraus es schreiben kann.'
      })
      return
    }
    this.setState({
      generating: true,
      genStatus: 'Claude schreibt die Slides. Das dauert meist 10 bis 30 Sekunden.'
    })
    const sections = it.listicle ? (it.sections || []).filter((x) => x.photo >= 0).slice(0, 10) : []
    this.api('slides', {
      body: {
        pre: it.pre,
        title: d.cover,
        lead: it.lead || '',
        body: d.body,
        sections: sections.map((x) => ({ title: x.title, text: x.text }))
      }
    })
      .then((res) => {
        const pick = {}
        sections.forEach((x, i) => {
          if (i < res.slides.length) pick[i] = x.photo
        })
        const decks = this.state.decks.map((dd, i) =>
          i === sel
            ? {
                ...dd,
                texts: res.slides,
                heads: res.heads || [],
                pick,
                cfg: dd.cfg && dd.cfg.cover ? { cover: dd.cfg.cover } : {},
                caption: res.caption || dd.caption,
                source: 'claude'
              }
            : dd
        )
        this.setState({
          decks,
          generating: false,
          genStatus:
            'Claude hat ' +
            res.slides.length +
            ' Slides und die Caption geschrieben. Prüfe die Fakten vor dem Posten.'
        })
      })
      .catch((e) =>
        this.setState({
          generating: false,
          genStatus: e.message,
          ...(e.status === 503 ? { canSample: false, canImages: false } : {})
        })
      )
  }
  findQuotesAi() {
    const st = this.state,
      d = this.deck(),
      body = d.body,
      sel = st.sel
    if (st.quoting) return
    if (!body) {
      this.setState({ quoteStatus: 'Füge zuerst den Artikeltext unter 2 ein.' })
      return
    }
    this.setState({ quoting: true, quoteStatus: 'Claude sucht Zitate. Das dauert meist 10 bis 30 Sekunden.' })
    this.api('quotes', { body: { body } })
      .then((res) => {
        const dd = this.state.decks[sel],
          have = dd.quotes.map((q) => normText(q.text))
        const found = res.quotes
          .filter((q) => !have.includes(normText(q.text)))
          .map((q) => ({ ...q, photo: -1, on: true }))
        const decks = this.state.decks.map((x, i) =>
          i === sel ? { ...x, quotes: x.quotes.concat(found) } : x
        )
        const skipped = res.dropped + (res.quotes.length - found.length)
        this.setState({
          decks,
          quoting: false,
          quoteStatus: found.length
            ? found.length +
              ' Zitate gefunden. Prüfe, wer spricht.' +
              (skipped > 0
                ? ' ' + skipped + ' weitere standen nicht wörtlich im Text oder waren schon da.'
                : '')
            : 'Keine neuen Zitate gefunden.'
        })
      })
      .catch((e) =>
        this.setState({
          quoting: false,
          quoteStatus: e.message,
          ...(e.status === 503 ? { canSample: false, canImages: false } : {})
        })
      )
  }
  detect(jj) {
    const st = this.state,
      d = this.deck(),
      j = jj === undefined ? d.editPhoto : jj,
      cv = this.editCanvas(1000, j),
      sel = st.sel
    if (!cv || st.detecting) return
    let image
    try {
      image = cv.toDataURL('image/jpeg', 0.85)
    } catch {
      this.setState({
        detectStatus: 'Dieses Foto darf nicht ausgelesen werden. Lade es herunter und wieder hoch.'
      })
      return
    }
    this.setState({
      detecting: true,
      detectStatus: 'Claude sucht Gesichter und Motive. Das dauert meist 10 bis 40 Sekunden.'
    })
    this.api('detect', { body: { image } })
      .then((res) => {
        const regs = res.regions.map((r) => ({ on: true, ...r }))
        const decks = this.state.decks.map((dd, i) =>
          i !== sel ? dd : { ...dd, photos: dd.photos.map((p, k) => (k === j ? { ...p, regions: regs } : p)) }
        )
        this.setState({
          decks,
          detecting: false,
          detectStatus: regs.length
            ? 'Claude hat ' + regs.length + ' Bereiche markiert.'
            : 'Claude hat keine Gesichter oder Motive gefunden.'
        })
      })
      .catch((e) =>
        this.setState({
          detecting: false,
          detectStatus: e.message,
          ...(e.status === 503 ? { canSample: false, canImages: false } : {})
        })
      )
  }

  // --- Rendering -----------------------------------------------------------------------

  renderArticles(): ReactNode {
    const st = this.state
    return (
      <div style={css('display: flex; flex-direction: column; gap: 8px')}>
        <div style={css(SECTION_HEAD)}>Artikel wählen</div>
        <label htmlFor="sc-link" style={css('font-size: 13px; font-weight: 500')}>
          Artikel-Link einfügen
        </label>
        <div style={css('display: flex; gap: 6px')}>
          <input
            id="sc-link"
            type="url"
            value={st.link}
            onChange={(e) => this.setState({ link: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                this.loadLink()
              }
            }}
            placeholder="https://bajour.ch/a/…"
            style={css(
              "flex: 1; min-width: 0; min-height: 40px; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 13px 'Roboto', sans-serif"
            )}
          />
          <button
            type="button"
            className="btn"
            onClick={() => this.loadLink()}
            style={css(
              "min-height: 40px; padding: 0 12px; border-radius: 8px; border: 2px solid #770A6A; background: #770A6A; color: #ffffff; font: 700 14px 'Roboto', sans-serif; cursor: pointer"
            )}
          >
            Laden
          </button>
        </div>
        <div role="status" style={css(HINT)}>
          {st.linkStatus}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => this.newPost()}
          style={css(BTN_OUTLINE + '; padding: 0 12px')}
        >
          + Leerer Post (eigene Fotos und Texte)
        </button>
        <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
          {[
            ['artikel', 'Neuste Artikel'],
            ['fdt', 'Frage des Tages']
          ].map(([mode, name]) => (
            <button
              key={mode}
              type="button"
              className="btn"
              onClick={() => (mode === 'fdt' ? this.loadFdt() : this.setState({ listMode: 'artikel' }))}
              aria-pressed={st.listMode === mode}
              style={css(
                `min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: ${st.listMode === mode ? '#770A6A' : 'transparent'}; color: ${st.listMode === mode ? '#ffffff' : '#770A6A'}; font: 500 14px 'Roboto', sans-serif; cursor: pointer`
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 6px; max-height: 62vh; overflow: auto; padding-right: 4px'
          )}
        >
          {st.arts.map((a, n) =>
            (st.listMode === 'fdt') !== !!(a.fdt || a.pre === 'Frage des Tages') ? null : (
              <button
                key={a.slug}
                type="button"
                className="btn"
                onClick={() => this.pickArticle(n)}
                aria-pressed={st.sel === n}
                disabled={st.loadingArt === n}
                style={css(
                  `display: flex; gap: 10px; align-items: center; padding: 6px; border-radius: 8px; border: 2px solid ${st.sel === n ? '#FF0D63' : '#ffffff'}; background: #ffffff; text-align: left; cursor: pointer; font-family: 'Roboto', sans-serif; color: #1a1a1a`
                )}
              >
                <img
                  src={a.img || BLANK}
                  alt=""
                  style={css(
                    'flex: 0 0 72px; width: 72px; height: 48px; object-fit: cover; border-radius: 4px; background: #c9b2aa'
                  )}
                />
                <span style={css('display: flex; flex-direction: column; gap: 2px; min-width: 0')}>
                  <span style={css('font-size: 11px; font-weight: 700; color: #770A6A')}>
                    {a.pre || 'Bajour'}
                  </span>
                  <span
                    className="clamp2"
                    style={css('font-size: 13px; font-weight: 700; line-height: 1.25')}
                  >
                    {a.title}
                  </span>
                  <span style={css('font-size: 11px; color: #3d3d3d')}>
                    {st.loadingArt === n
                      ? 'Wird geladen …'
                      : a.manual
                        ? 'Von Hand'
                        : typeof a.photos === 'number'
                          ? a.photos === 0
                            ? 'Ohne Foto'
                            : a.photos === 1
                              ? '1 Foto'
                              : a.photos + ' Fotos'
                          : a.photos.length + ' Fotos'}
                  </span>
                </span>
              </button>
            )
          )}
          {st.listMode === 'artikel' && st.listStatus ? (
            <div role="status" style={css(STATUS)}>
              {st.listStatus}
            </div>
          ) : null}
          {st.listMode === 'fdt' && st.fdtStatus ? (
            <div role="status" style={css(STATUS)}>
              {st.fdtStatus}
            </div>
          ) : null}
        </div>
        <div style={css(HINT)}>
          {st.listMode === 'fdt'
            ? 'Die neusten 30 Fragen des Tages. Das Carousel zeigt Frage, Kontext, Resultat und ausgewählte Antworten aus der Community.'
            : 'Die neusten 30 Artikel von bajour.ch mit Fotos. Ältere Artikel oder solche ohne Foto holst du mit ihrem Link.'}
        </div>
      </div>
    )
  }

  render(): ReactNode {
    const st = this.state
    if (this.props.portfolio) return this.renderPortfolio()
    const d = this.deck()
    const step = d ? st.step : 1,
      web = st.channel === 'web',
      video = st.channel === 'video',
      pf = st.channel === 'portfolio'
    return (
      <div
        className="bjc bjc-root"
        style={css(
          'max-width: 1440px; margin: 0 auto; padding: 28px 32px 64px; box-sizing: border-box; display: flex; flex-direction: column; gap: 24px'
        )}
      >
        <style>{GLOBAL_CSS}</style>
        <header
          style={css(
            'display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: baseline; justify-content: space-between'
          )}
        >
          <div style={css('display: flex; flex-direction: column; gap: 4px; min-width: 0')}>
            <div
              style={css(
                'font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #770A6A'
              )}
            >
              Bajour · Rasterfilm
            </div>
            <h1
              className="bjc-h1"
              style={css('margin: 0; font-size: 34px; line-height: 1.1; font-weight: 900')}
            >
              {pf
                ? 'Portfolio: der neue Bildlook'
                : web
                  ? 'Bilder fürs Web'
                  : video
                    ? 'Video-Elemente für Premiere'
                    : 'Bilder für Social Media'}
            </h1>
          </div>
          {d && !pf ? (
            <div
              className="clamp2"
              style={css('max-width: 620px; font-size: 15px; font-weight: 700; color: #3d3d3d')}
            >
              {this.art().pre ? this.art().pre + ' · ' : ''}
              {d.cover}
            </div>
          ) : null}
        </header>
        {this.renderChannels()}
        {pf ? (
          <CarouselGenerator portfolio />
        ) : web ? (
          this.renderWeb()
        ) : video ? (
          this.renderVideo()
        ) : (
          <>
            {this.renderToolSwitch(
              'socialTool',
              [
                {
                  label: 'Posts',
                  tools: [
                    [
                      'carousel',
                      'Carousel',
                      'Aus einem bajour.ch-Artikel: Slides mit Fotos im Look, Texten und Zitaten.'
                    ],
                    [
                      'serien',
                      'Wiederkehrende Posts',
                      'Abstimmungssonntag (mit Resultaten vom BFS), Kulturtipp und «Bajour, was lauft?», auch für Sales.'
                    ],
                    [
                      'kurznews',
                      'Kurz-News',
                      'Die Kurz-News der Woche als Carousel oder eine einzelne als Karte.'
                    ],
                    [
                      'grafik',
                      'Grafik & Statistik',
                      'Balken, Säulen, Linie, Ring, Punkte oder grosse Zahl, auch aus Excel oder PDF.'
                    ]
                  ]
                },
                {
                  label: 'Story & Reel',
                  tools: [
                    [
                      'overlay',
                      'Story-Overlay',
                      'Transparente Ebene für Story-Reportagen: Dachzeile, Ort, Wappen oder Partner-Logo.'
                    ],
                    [
                      'reel',
                      'Reel-Titelbild',
                      'Titelbild 9:16 für ein Reel, mit dem Ausschnitt fürs Profilraster.'
                    ]
                  ]
                }
              ],
              (id) => {
                // The same chart: social opens it in 4:5, web in 16:10.
                if (id === 'grafik' && /^web/.test(st.chartFormat)) this.setState({ chartFormat: 'social' })
                if (id === 'kurznews' && !st.newsLoaded) this.loadNews()
              }
            )}
            {st.socialTool === 'kurznews'
              ? this.renderNewsTool()
              : st.socialTool === 'serien'
                ? this.renderSeriesTool()
                : st.socialTool === 'grafik'
                  ? this.renderChartTool()
                  : st.socialTool === 'reel'
                    ? this.renderReelTool()
                    : st.socialTool === 'overlay'
                      ? this.renderOverlayTool()
                      : this.renderSocialSteps(step, d)}
          </>
        )}
      </div>
    )
  }

  renderSocialSteps(step, d): ReactNode {
    return (
      <>
        {this.renderStepBar(step, !!d)}
        {step === 1
          ? this.renderStep1()
          : step === 2
            ? this.renderStep2()
            : step === 3
              ? this.renderStep3()
              : this.renderStep4()}
        {d ? this.renderNav(step) : null}
      </>
    )
  }

  /** Pill buttons that switch between the tools of a channel (state[field]). */
  /**
   * The tools of a channel, in groups: `groups` = [{ label, tools: [[id, name, hint]] }]. The hint
   * of the chosen tool stands below, so a tool can be found by what it makes.
   */
  renderToolSwitch(field, groups, onPick): ReactNode {
    const st = this.state
    const all = groups.flatMap((g) => g.tools)
    const cur = all.find(([id]) => st[field] === id) || all[0]
    return (
      <div style={css('display: flex; flex-direction: column; gap: 8px')}>
        <div
          role="radiogroup"
          aria-label="Werkzeug"
          className="bjc-tools"
          style={css('display: flex; flex-wrap: wrap; gap: 10px 22px; align-items: flex-end')}
        >
          {groups.map((g) => (
            <div key={g.label} style={css('display: flex; flex-direction: column; gap: 4px')}>
              <div
                style={css(
                  'font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #770A6A'
                )}
              >
                {g.label}
              </div>
              <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
                {g.tools.map(([id, name, hint]) => {
                  const on = st[field] === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={hint}
                      className="btn"
                      onClick={() => {
                        this.setState({ [field]: id, editKey: null })
                        if (onPick) onPick(id)
                      }}
                      style={css(
                        `min-height: 40px; padding: 0 16px; border-radius: 20px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : '#ffffff'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 700 14px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        {cur && cur[2] ? <div style={css('font-size: 14px; color: #3d3d3d')}>{cur[2]}</div> : null}
      </div>
    )
  }

  // --- Serien-Posts (lib/carousel/series.ts) -------------------------------------------
  // Recurring graphic posts filled in by hand: voting Sunday, Kulturtipp, «Was lauft». They
  // need no article; photos are uploaded here. «Sales» draws the same formats in the partner green.

  /** The current series post with the sender applied. */
  seriesPost() {
    const st = this.state
    return { ...st.seriesPosts[st.seriesKind], sender: st.seriesSender, partner: st.seriesPartner }
  }
  setSeries(patch) {
    this.setState((s) => ({
      seriesPosts: { ...s.seriesPosts, [s.seriesKind]: { ...s.seriesPosts[s.seriesKind], ...patch } }
    }))
  }
  setSeriesItem(field, k, patch) {
    const post = this.state.seriesPosts[this.state.seriesKind]
    this.setSeries({ [field]: post[field].map((x, j) => (j === k ? { ...x, ...patch } : x)) })
  }
  /**
   * Results of a voting Sunday from the BFS. `voteLatest`: the newest Sunday with results, else the
   * date in the field. `mode`: 'click' fills the post; 'peek' (opening the tool) fills it only while
   * it is empty; 'auto' (every minute) fills it again when the BFS has published something new.
   */
  loadVotes(mode = 'click') {
    if (this.state.voteLoading) return
    this.voteTried = true
    const st = this.state,
      date = st.voteLatest ? '' : st.voteDate
    this.setState({
      voteLoading: true,
      ...(mode === 'auto' ? {} : { voteStatus: 'Resultate werden beim BFS geholt …' })
    })
    this.api('votes', date ? { query: { date } } : {})
      .then((day) => {
        const prev = this.state.voteDay
        const same = prev && prev.date === day.date
        const keys = same && this.state.voteKeys.length ? this.state.voteKeys : defaultVoteKeys(day)
        const empty = !this.state.seriesPosts.abstimmung.votes.some((g) =>
          (g.rows || []).some((r) => String(r.title).trim() || String(r.yes).trim())
        )
        const fresh = !same || prev.updated !== day.updated
        this.setState({
          voteDay: day,
          voteLoading: false,
          voteChecked: new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }),
          voteDate: day.date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
        })
        if (mode === 'click' || (mode === 'peek' && empty) || (mode === 'auto' && fresh))
          this.applyVotes(day, keys)
        else if (mode === 'peek') this.setState({ voteKeys: keys, voteStatus: '' })
      })
      .catch((e) =>
        this.setState({ voteLoading: false, ...(mode === 'auto' ? {} : { voteStatus: e.message }) })
      )
  }
  /** The majority elections of Basel-Stadt on data.bs.ch, newest first (opening «Wahlsonntag»). */
  /** «Basel in Zahlen»: the current figures of data.bs.ch, offered to pick from. */
  loadFacts() {
    this.factsTried = true
    this.setState({ factsLoading: true, factsStatus: 'Zahlen werden auf data.bs.ch geholt …' })
    this.api('facts', {})
      .then((list) => this.setState({ factsList: list, factsLoading: false, factsStatus: '' }))
      .catch((e) => this.setState({ factsList: [], factsLoading: false, factsStatus: e.message }))
  }
  /** Adds loaded figures: an empty fact is filled first, a figure already there is replaced. */
  addFacts(list) {
    const raw = this.state.seriesPosts.zahlen
    let facts = (raw.facts || []).filter((f) => String(f.value).trim() || String(f.label).trim())
    for (const d of list) {
      const f = factFromData(d)
      const at = facts.findIndex((x) => x.label === f.label)
      facts = at >= 0 ? facts.map((x, i) => (i === at ? f : x)) : facts.concat([f])
    }
    this.setSeries({ facts })
  }
  renderFactLoader(group) {
    const st = this.state
    if (!this.factsTried && !this.props.portfolio && !this.props.publicView)
      setTimeout(() => this.loadFacts(), 0)
    this.factsTried = true
    const list = st.factsList || []
    const have = new Set((st.seriesPosts.zahlen.facts || []).map((f) => f.label))
    return group(
      <>
        <div style={css('font-size: 14px; font-weight: 700')}>Aktuelle Zahlen von data.bs.ch</div>
        <div style={css(HINT)}>
          Offene Daten des Kantons: Rheintemperatur, die Velo-Zählstelle der Woche, Wetter in Basel-Binningen
          und die Bevölkerung. Antippen übernimmt die Zahl samt Quelle; danach ist alles änderbar.
        </div>
        {list.map((d) => (
          <button
            key={d.key}
            type="button"
            className="btn"
            onClick={() => this.addFacts([d])}
            style={css(
              BTN_OUTLINE +
                '; min-height: 40px; text-align: left; justify-content: flex-start; font-weight: ' +
                (have.has(d.label) ? '700' : '400')
            )}
          >
            {(have.has(d.label) ? '✓ ' : '+ ') + d.label + ': ' + factValue(factFromData(d))}
          </button>
        ))}
        <div style={css('display: flex; gap: 8px; flex-wrap: wrap')}>
          {list.length ? (
            <button
              type="button"
              className="btn"
              onClick={() => this.addFacts(list)}
              style={css(BTN_OUTLINE)}
            >
              Alle übernehmen
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            disabled={st.factsLoading}
            onClick={() => this.loadFacts()}
            style={css(BTN_OUTLINE)}
          >
            {list.length ? 'Neu laden' : 'Zahlen laden'}
          </button>
        </div>
        {st.factsStatus ? <div style={css(HINT)}>{st.factsStatus}</div> : null}
      </>,
      'facts-bs'
    )
  }
  loadElectionList() {
    this.elTried = true
    this.setState({ elStatus: 'Wahlen werden auf data.bs.ch gesucht …' })
    this.api('elections', {})
      .then((list) =>
        this.setState({
          elList: list,
          elId: this.state.elId || (list[0] ? list[0].id : ''),
          elStatus: list.length ? '' : 'Auf data.bs.ch ist gerade keine Wahl zu finden.'
        })
      )
      .catch((e) => this.setState({ elList: [], elStatus: e.message }))
  }
  /**
   * Fills the races from one election: a race with the same heading is replaced (its coat of arms
   * and portraits stay when the names match), empty races are dropped, new ones appended.
   */
  loadElection() {
    const id = this.state.elId
    if (!id || this.state.elLoading) return
    this.setState({ elLoading: true, elStatus: 'Resultate werden geholt …' })
    this.api('elections', { query: { id } })
      .then((e) => {
        if (!e.counted) {
          this.setState({
            elLoading: false,
            elStatus: 'Der Datensatz ist angelegt, aber es sind noch keine Resultate publiziert.'
          })
          return
        }
        const raw = this.state.seriesPosts.wahl
        const keep = (raw.races || []).filter((r) => r.candidates.some((c) => String(c.name).trim()))
        const next = keep.slice()
        for (const er of e.races) {
          const race = raceFromElection(er)
          const at = next.findIndex((r) => r.heading.trim() === race.heading)
          const old = at >= 0 ? next[at] : null
          if (old) {
            race.emblem = old.emblem
            race.candidates = race.candidates.map((c) => {
              const same = old.candidates.find((o) => o.name.trim() === c.name)
              return same ? { ...c, photo: same.photo, party: c.party || same.party } : c
            })
            next[at] = race
          } else next.push(race)
        }
        this.setSeries({ races: next })
        const day = (e.races[0] && e.races[0].date) || ''
        this.setState({
          elLoading: false,
          elStatus:
            'Übernommen: ' +
            e.races.map((r) => r.heading).join(', ') +
            (day ? ' (' + day.split('-').reverse().join('.') + ')' : '') +
            '. Parteien fehlen oft in den Daten: bitte ergänzen, Porträts hochladen.'
        })
      })
      .catch((err) => this.setState({ elLoading: false, elStatus: err.message }))
  }
  /** Checks the BFS every minute while switched on (on the day itself, while counting). */
  setVoteAuto(on) {
    if (this.voteTimer) clearInterval(this.voteTimer)
    this.voteTimer = on ? setInterval(() => this.loadVotes('auto'), 60000) : null
    this.setState({ voteAuto: on })
    if (on) this.loadVotes('auto')
  }
  /** The chosen groups replace the levels of the post; the line under the label gets the date. */
  applyVotes(day, keys) {
    const { groups: fresh, notes } = voteDayGroups(day, keys)
    // A coat of arms chosen for a level stays when the numbers are refreshed.
    const old = this.state.seriesPosts.abstimmung.votes
    const groups = fresh.map((g) => {
      const was = old.find((o) => o.heading.trim() === g.heading)
      return was && was.emblem != null ? { ...g, emblem: was.emblem } : g
    })
    const stamp = String(day.updated || '').match(/T(\d{2}):(\d{2})/)
    this.setSeries({ votes: groups, sub: voteDayLabel(day.date) })
    this.setState({
      voteKeys: keys,
      voteNotes: notes,
      voteStatus:
        (groups.length ? 'Resultate vom ' + voteDayLabel(day.date) + ' übernommen' : 'Keine Ebene gewählt') +
        (stamp ? ' (Stand BFS ' + stamp[1] + ':' + stamp[2] + ' Uhr).' : '.')
    })
  }
  /** Canvas ref for one series slide; `spec` = { post, photos, i, slide }. */
  seriesRef(key, spec) {
    this.seriesSpecs = this.seriesSpecs || {}
    this.seriesRefs = this.seriesRefs || {}
    this.seriesEls = this.seriesEls || {}
    this.seriesSpecs[key] = spec
    for (const ph of spec.photos) this.loadImg(ph.img)
    if (!this.seriesRefs[key])
      this.seriesRefs[key] = (el) => {
        if (el) {
          this.seriesEls[key] = el
          el.dataset.key = ''
          this.schedule()
        } else delete this.seriesEls[key]
      }
    return this.seriesRefs[key]
  }
  drawSeriesAll() {
    for (const k in this.seriesEls || {}) {
      const el = this.seriesEls[k],
        spec = this.seriesSpecs[k]
      if (el && spec) this.drawSeriesEl(el, spec)
    }
  }
  drawSeriesEl(el, spec, force) {
    const st = this.state
    const key = JSON.stringify([
      spec.slide,
      spec.post.sender,
      spec.post.partner,
      spec.photos.map((p) => [p.img, p.credit, !!this.ready(this.imgs[p.img])]),
      st.cell,
      st.autoCell,
      st.cutout,
      st.maskVer,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor,
      st.rasterStyle,
      st.rasterSize,
      st.cutout,
      st.maskVer,
      this.fontKey
    ])
    const fmt = socialFormat(spec.format || st.seriesFormat)
    if (!force && el.dataset.key === key + fmt.id) return
    el.dataset.key = key + fmt.id
    el.width = fmt.w
    el.height = fmt.h
    const ctx = el.getContext('2d'),
      sp = seriesPalette(spec.post.sender, st.ink1, st.ink2, st.paper),
      boldPal = { dark: sp.dark, accent: sp.accent, paper: sp.bg }
    drawSeriesSlide(
      ctx,
      spec.slide,
      {
        inset: formatInset(fmt.w, fmt.h),
        pal: seriesPalette(spec.post.sender, st.ink1, st.ink2, st.paper),
        sender: spec.post.sender,
        partner: spec.post.partner,
        photo: (j, x, y, w, h) => {
          const ph = spec.photos[j],
            img = ph ? this.ready(this.imgs[ph.img]) : null
          if (!img) return false
          const fr = this.frame(img, true),
            rect = this.cropRect(fr, 0.5, 0.42, 1, w / h)
          ctx.putImageData(
            this.rasterLayer(
              { ...ph, full: true },
              rect,
              Math.round(w),
              Math.round(h),
              'weingart',
              [],
              // Full-bleed covers get the whole film (coarse windows, moiré band), pictures in a slide the screen.
              'collage',
              w >= fmt.w,
              'serie',
              { social: true, pal: boldPal, ground: boldPal.paper }
            ),
            Math.round(x),
            Math.round(y)
          )
          return true
        },
        credit: (j) => (spec.photos[j] && spec.photos[j].credit ? creditText(spec.photos[j].credit) : ''),
        // A coat of arms: the uploaded picture itself, whole, faint and slightly soft.
        emblem: (j, x, y, w, h) => {
          const ph = spec.photos[j],
            img = ph ? this.ready(this.imgs[ph.img]) : null
          if (!img) return false
          const k = Math.min(w / img.naturalWidth, h / img.naturalHeight),
            iw = img.naturalWidth * k,
            ih = img.naturalHeight * k
          ctx.save()
          ctx.globalAlpha = 0.2
          ctx.filter = 'blur(2px)'
          ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih)
          ctx.restore()
          return true
        }
      },
      fmt.w,
      fmt.h
    )
  }
  /** Index of a built-in coat of arms among the post's photos; added on first use. */
  wappenPhoto(key) {
    const w = WAPPEN.find((x) => x.key === key)
    const list = this.state.seriesPhotos
    const at = list.findIndex((p) => p.builtin === key)
    if (at >= 0 || !w) return at
    this.loadImg(w.src)
    this.setState((st) => ({
      seriesPhotos: st.seriesPhotos.concat([
        {
          img: w.src,
          credit: '',
          caption: 'Wappen ' + w.name,
          full: true,
          use: false,
          own: false,
          builtin: key,
          regions: []
        }
      ])
    }))
    return list.length
  }
  seriesUpload(e) {
    this.takeUpload(e, (ph) => this.setState((s) => ({ seriesPhotos: s.seriesPhotos.concat([ph]) })))
  }
  async saveSeries(only) {
    const post = this.seriesPost(),
      photos = this.state.seriesPhotos,
      slides = seriesSlides(post)
    const pngOf = (slide) =>
      new Promise((res, rej) => {
        const cv = document.createElement('canvas')
        this.drawSeriesEl(cv, { post, photos, slide }, true)
        cv.toBlob(
          (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error('png'))),
          'image/png'
        )
      })
    const download = (blob, name) => {
      const u = URL.createObjectURL(blob),
        link = document.createElement('a')
      link.href = u
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 4000)
    }
    try {
      if (only != null) {
        download(
          new Blob([await pngOf(slides[only])], { type: 'image/png' }),
          seriesFileName(post.kind, only).replace(/\.png$/, formatSuffix(this.state.seriesFormat) + '.png')
        )
        return
      }
      const files = []
      for (let i = 0; i < slides.length; i++)
        files.push({
          name: seriesFileName(post.kind, i).replace(
            /\.png$/,
            formatSuffix(this.state.seriesFormat) + '.png'
          ),
          data: await pngOf(slides[i])
        })
      download(
        new Blob([zipStore(files)], { type: 'application/zip' }),
        post.kind + (post.sender === 'sales' ? '-sales' : '') + '.zip'
      )
      this.setState({ seriesStatus: slides.length + ' Slides als ZIP geladen.' })
    } catch (err) {
      this.setState({ seriesStatus: 'Export fehlgeschlagen. Bitte nochmals versuchen.' })
    }
  }

  /** The votes of one level: a title and the yes share per row, the no share computed beside it. */
  setVoteRows(j, rows) {
    this.setSeriesItem('votes', j, { rows: rows.length ? rows : [{ title: '', yes: '' }] })
  }
  renderVoteRows(g, j) {
    const rows = g.rows || []
    const cell =
      "box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 6px 8px; font: 400 15px 'Roboto', sans-serif; background: #ffffff; min-height: 40px"
    const pasteRows = (e, i) => {
      const text = e.clipboardData.getData('text')
      if (!/\n/.test(text.trim())) return
      e.preventDefault()
      const pasted = parseVotes(text)
      if (pasted.length) this.setVoteRows(j, rows.slice(0, i).concat(pasted, rows.slice(i + 1)))
    }
    return (
      <div style={css('display: flex; flex-direction: column; gap: 6px')}>
        <div style={css('font-size: 14px; font-weight: 500')}>Vorlagen und Ja-Anteil</div>
        {rows.map((r, i) => {
          const n = parseNumber(r.yes)
          const no =
            n === null
              ? ''
              : '= ' + formatShare(votePair(n).no, String(r.yes).match(/[.,]\d/) ? 1 : 0) + ' Nein'
          return (
            <div
              key={i}
              style={css(
                'display: grid; grid-template-columns: 110px 1fr 30px; gap: 6px; align-items: center; padding-bottom: 6px; border-bottom: 1px dashed #e6c7bb'
              )}
            >
              <textarea
                aria-label={'Vorlage ' + (i + 1)}
                value={r.title}
                rows={2}
                placeholder={i === 0 ? '«Fairer Arbeitsmarkt»' : 'Titel der Vorlage'}
                onPaste={(e) => pasteRows(e, i)}
                onChange={(e) =>
                  this.setVoteRows(
                    j,
                    rows.map((x, q) => (q === i ? { ...x, title: e.target.value.replace(/\n/g, ' ') } : x))
                  )
                }
                style={css(cell + '; grid-column: 1 / 4; width: 100%; resize: vertical; line-height: 1.3')}
              />
              <input
                type="text"
                inputMode="decimal"
                aria-label={'Ja-Anteil in Prozent, Vorlage ' + (i + 1)}
                value={r.yes}
                placeholder="% Ja"
                onPaste={(e) => pasteRows(e, i)}
                onChange={(e) =>
                  this.setVoteRows(
                    j,
                    rows.map((x, q) => (q === i ? { ...x, yes: e.target.value } : x))
                  )
                }
                style={css(
                  cell +
                    '; width: 100%; text-align: right' +
                    (String(r.yes).trim() && n === null ? '; border-color: #FF0D63; background: #FFE3EC' : '')
                )}
              />
              <div style={css('font-size: 14px; color: #3d3d3d')}>
                {n === null ? (String(r.yes).trim() ? 'keine Zahl' : '% Ja') : '% Ja ' + no}
              </div>
              <button
                type="button"
                className="btn"
                aria-label={'Vorlage ' + (i + 1) + ' entfernen'}
                onClick={() =>
                  this.setVoteRows(
                    j,
                    rows.filter((_, q) => q !== i)
                  )
                }
                style={css(
                  'border: none; background: transparent; color: #770A6A; font-size: 20px; cursor: pointer; padding: 0'
                )}
              >
                ×
              </button>
            </div>
          )
        })}
        <button
          type="button"
          className="btn"
          onClick={() => this.setVoteRows(j, rows.concat([{ title: '', yes: '' }]))}
          style={css(BTN_OUTLINE + '; min-height: 34px')}
        >
          + Vorlage
        </button>
        <div style={css(HINT)}>
          Ja-Anteil mit Komma, z. B. 38,2. Eine Liste oder Tabelle aus Excel (Titel und Zahl pro Zeile) lässt
          sich direkt in ein Feld einfügen.
        </div>
      </div>
    )
  }
  /** Format pills (as in «Grafik & Statistik»): `list` of { id, label, w, h }. */
  formatPicker(list, current, onPick, label = 'Format') {
    return (
      <div role="radiogroup" aria-label={label} style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
        {list.map((x) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={current === x.id}
            className="btn"
            onClick={() => onPick(x.id)}
            style={css(
              `min-height: 40px; padding: 0 14px; border-radius: 20px; border: 2px solid #770A6A; background: ${current === x.id ? '#770A6A' : '#ffffff'}; color: ${current === x.id ? '#ffffff' : '#770A6A'}; font: 700 13px 'Roboto', sans-serif; cursor: pointer`
            )}
          >
            {x.label + ' · ' + x.w + ' × ' + x.h}
          </button>
        ))}
      </div>
    )
  }
  renderSeriesTool(): ReactNode {
    const st = this.state,
      post = this.seriesPost(),
      raw = st.seriesPosts[st.seriesKind],
      photos = st.seriesPhotos,
      slides = seriesSlides(post)
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 16px 'Roboto', sans-serif; background: #ffffff"
    const area = field + '; padding: 8px; min-height: 84px; resize: vertical; line-height: 1.4'
    const LBL = 'font-size: 14px; font-weight: 500'
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const input = (id, label, value, onChange, placeholder, multi) => (
      <>
        <label htmlFor={id} style={css(LBL)}>
          {label}
        </label>
        {multi ? (
          <textarea
            id={id}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            style={css(area)}
          />
        ) : (
          <input
            id={id}
            type="text"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            style={css(field)}
          />
        )}
      </>
    )
    const photoSelect = (id, label, value, onChange) => (
      <>
        <label htmlFor={id} style={css(LBL)}>
          {label}
        </label>
        <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))} style={css(field)}>
          <option value={-1}>Kein Foto</option>
          {photos.map((p, j) =>
            p.builtin ? null : (
              <option key={j} value={j}>
                {'Foto ' + (j + 1) + ' · ' + String(p.caption || '').slice(0, 40)}
              </option>
            )
          )}
        </select>
      </>
    )
    // Coat of arms: the built-in ones first (added to the photos on first use), then uploads.
    const emblemSelect = (id, value, onChange) => {
      const wv = (w) => {
        const at = photos.findIndex((p) => p.builtin === w.key)
        return at >= 0 ? String(at) : 'w:' + w.key
      }
      return (
        <>
          <label htmlFor={id} style={css(LBL)}>
            Wappen (gross und blass unten links)
          </label>
          <select
            id={id}
            value={String(value)}
            onChange={(e) => {
              const v = e.target.value
              onChange(v.startsWith('w:') ? this.wappenPhoto(v.slice(2)) : Number(v))
            }}
            style={css(field)}
          >
            <option value="-1">Kein Wappen</option>
            <optgroup label="Wappen">
              {WAPPEN.map((w) => (
                <option key={w.key} value={wv(w)}>
                  {w.name}
                </option>
              ))}
            </optgroup>
            {photos.some((p) => !p.builtin) ? (
              <optgroup label="Hochgeladen">
                {photos.map((p, j) =>
                  p.builtin ? null : (
                    <option key={j} value={String(j)}>
                      {'Foto ' + (j + 1) + ' · ' + String(p.caption || '').slice(0, 40)}
                    </option>
                  )
                )}
              </optgroup>
            ) : null}
          </select>
        </>
      )
    }
    const group = (children, key) => (
      <div
        key={key}
        style={css(
          'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
        )}
      >
        {children}
      </div>
    )
    const k = st.seriesKind
    // Opening «Abstimmungssonntag» shows the newest BFS results at once.
    if (k === 'abstimmung' && !this.voteTried && !this.props.portfolio && !this.props.publicView) {
      this.voteTried = true
      setTimeout(() => this.loadVotes('peek'), 0)
    }
    if (k === 'wahl' && !this.elTried && !this.props.portfolio && !this.props.publicView) {
      this.elTried = true
      setTimeout(() => this.loadElectionList(), 0)
    }
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Wiederkehrende Posts</div>
        <div
          role="radiogroup"
          aria-label="Serie"
          style={css('display: grid; grid-template-columns: 1fr; gap: 6px')}
        >
          {SERIES.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={k === x.id}
              className="btn"
              onClick={() => this.setState({ seriesKind: x.id })}
              style={btn(k === x.id)}
            >
              {x.name}
            </button>
          ))}
        </div>
        <div style={css(HINT)}>{SERIES.find((x) => x.id === k).hint}</div>
        <div style={css(LBL)}>Absender</div>
        <div
          role="radiogroup"
          aria-label="Absender"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {SENDERS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={st.seriesSender === x.id}
              className="btn"
              onClick={() => this.setState({ seriesSender: x.id })}
              style={btn(st.seriesSender === x.id)}
            >
              {x.name}
            </button>
          ))}
        </div>
        {st.seriesSender === 'sales'
          ? input(
              'se-partner',
              'Präsentiert von',
              st.seriesPartner,
              (v) => this.setState({ seriesPartner: v }),
              'Basel Tourismus'
            )
          : null}
        {group(
          <>
            <div style={css(LBL)}>Fotos</div>
            {photos.map((p, j) =>
              p.builtin ? null : (
                <div key={j} style={css('display: flex; gap: 6px; align-items: center')}>
                  <span style={css('font-size: 13px; flex: 0 0 auto')}>{'Foto ' + (j + 1)}</span>
                  <input
                    type="text"
                    aria-label={'Credit Foto ' + (j + 1)}
                    value={p.credit}
                    placeholder="Credit, z. B. Name / Agentur"
                    onChange={(e) =>
                      this.setState((s) => ({
                        seriesPhotos: s.seriesPhotos.map((q, i) =>
                          i === j ? { ...q, credit: e.target.value } : q
                        )
                      }))
                    }
                    style={css(field + '; min-height: 34px; font-size: 14px')}
                  />
                </div>
              )
            )}
            <label
              className="btn"
              style={css(
                BTN_OUTLINE +
                  '; position: relative; display: inline-flex; align-items: center; justify-content: center; border-style: dashed'
              )}
            >
              Foto hochladen …
              <input
                type="file"
                accept="image/*,.heic,.heif"
                onChange={(e) => this.seriesUpload(e)}
                style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
              />
            </label>
            {st.uploadStatus ? <div style={css(HINT)}>{st.uploadStatus}</div> : null}
          </>,
          'fotos'
        )}
        {photos.some((p) => !p.builtin) ? group(this.renderRasterStyle(), 'raster') : null}
        {group(
          <>
            <div style={css(LBL + '; font-weight: 700')}>Titelbild</div>
            {photoSelect('se-cover', 'Foto', raw.photo, (v) => this.setSeries({ photo: v }))}
            {input(
              'se-label',
              'Label oben',
              raw.label || '',
              (v) => this.setSeries({ label: v }),
              k === 'abstimmung'
                ? 'Abstimmungssonntag (oder Wahlsonntag, Wahl- und Abstimmungssonntag …)'
                : SERIES.find((x) => x.id === k).name
            )}
            {input(
              'se-title',
              k === 'abstimmung'
                ? 'Titel'
                : k === 'kulturtipp'
                  ? 'Titel (leer: Name des Anlasses)'
                  : k === 'zitat'
                    ? 'Titel (leer: kein Titelbild, nur die Zitate)'
                    : k === 'kampagne'
                      ? 'Titel (leer und ohne Foto: kein Titelbild)'
                      : 'Titel (optional)',
              raw.title,
              (v) => this.setSeries({ title: v }),
              k === 'abstimmung' ? 'Die Resultate' : k === 'kulturtipp' ? '«FOR SAND»' : ''
            )}
            {input(
              'se-sub',
              'Zeile unter dem Label',
              raw.sub,
              (v) => this.setSeries({ sub: v }),
              k === 'abstimmung'
                ? '29. November 2026'
                : k === 'zahlen'
                  ? 'Woche vom 14. Dezember'
                  : k === 'kampagne'
                    ? 'Werde Member'
                    : 'dieses Wochenende in Basel'
            )}
          </>,
          'titel'
        )}
        {k === 'abstimmung'
          ? group(
              <>
                <div style={css(LBL + '; font-weight: 700')}>Resultate vom BFS laden</div>
                <div style={css(HINT)}>
                  Offizielle Zahlen (opendata.swiss, «VoteInfo»): Schweiz, die kantonalen Vorlagen von
                  Basel-Stadt und Basel-Landschaft und wie die beiden Kantone national gestimmt haben. Am
                  Abstimmungssonntag laufend aktualisiert. Ohne Datum: der neueste Stand.
                </div>
                <div style={css('display: flex; gap: 8px; flex-wrap: wrap; align-items: center')}>
                  <input
                    type="date"
                    aria-label="Abstimmungsdatum"
                    value={st.voteDate}
                    onChange={(e) => this.setState({ voteDate: e.target.value, voteLatest: !e.target.value })}
                    style={css(field + '; width: auto; min-height: 40px')}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={st.voteLoading}
                    onClick={() => this.loadVotes()}
                    style={css(BTN_MAIN_SM)}
                  >
                    {st.voteLoading ? 'Lädt …' : st.voteDay ? 'Übernehmen' : 'Resultate laden'}
                  </button>
                  {!st.voteLatest ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => this.setState({ voteLatest: true }, () => this.loadVotes())}
                      style={css(BTN_OUTLINE + '; min-height: 40px')}
                    >
                      Neueste
                    </button>
                  ) : null}
                </div>
                {st.voteDay ? (
                  <div
                    role="status"
                    style={css(
                      'border-radius: 8px; background: #ffffff; border: 1px solid #e6c7bb; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 1.35'
                    )}
                  >
                    <div style={css('font-weight: 700')}>
                      {voteDayHeadline(st.voteDay, new Date(), st.voteKeys)}
                    </div>
                    <div style={css(HINT)}>
                      {'Stand BFS ' +
                        (String(st.voteDay.updated).match(/T(\d{2}:\d{2})/) || ['', '–'])[1] +
                        ' Uhr' +
                        (st.voteChecked ? ' · zuletzt geprüft ' + st.voteChecked + ' Uhr' : '')}
                    </div>
                    {st.voteDay.groups
                      .filter((g) => !st.voteKeys.length || st.voteKeys.includes(g.key))
                      .map((g) => (
                        <div key={g.key}>
                          <div style={css('font-weight: 700; margin-top: 4px')}>{g.heading}</div>
                          {g.votes.map((v, i) => {
                            const state = voteState(v)
                            return (
                              <div
                                key={i}
                                style={css(
                                  'display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: baseline; padding: 3px 0'
                                )}
                              >
                                <span title={v.fullTitle} style={css('grid-column: 1 / 3')}>
                                  {v.title}
                                </span>
                                <span style={css('font-variant-numeric: tabular-nums; font-weight: 700')}>
                                  {v.yes === null
                                    ? '–'
                                    : formatShare(v.yes, 1) + (v.tieBreak ? ' Initiative' : ' Ja')}
                                </span>
                                <span
                                  style={css(
                                    `font-size: 12px; font-weight: 700; padding: 1px 8px; border-radius: 10px; color: #ffffff; background: ${state === 'final' ? '#1F7A3A' : state === 'partial' ? '#C77700' : '#8a8a8a'}`
                                  )}
                                >
                                  {VOTE_STATE_LABEL[state]}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      ))}
                  </div>
                ) : null}
                <label
                  style={css(
                    'display: flex; gap: 8px; align-items: center; font-size: 14px; cursor: pointer'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={st.voteAuto}
                    onChange={(e) => this.setVoteAuto(e.target.checked)}
                  />
                  Jede Minute automatisch aktualisieren (am Abstimmungstag)
                </label>
                {st.voteAuto ? (
                  <div style={css(HINT)}>
                    Sobald das BFS neue Zahlen veröffentlicht, werden die gewählten Ebenen unten neu
                    ausgefüllt. Von Hand geänderte Felder werden dabei überschrieben.
                  </div>
                ) : null}
                {st.voteDay ? (
                  <div
                    role="group"
                    aria-label="Ebenen aus den BFS-Daten"
                    style={css('display: grid; gap: 4px')}
                  >
                    {st.voteDay.groups.map((g) => (
                      <label
                        key={g.key}
                        style={css(
                          'display: flex; gap: 8px; align-items: center; font-size: 14px; cursor: pointer'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={st.voteKeys.includes(g.key)}
                          onChange={(e) =>
                            this.applyVotes(
                              st.voteDay,
                              e.target.checked
                                ? st.voteDay.groups
                                    .map((x) => x.key)
                                    .filter((x) => x === g.key || st.voteKeys.includes(x))
                                : st.voteKeys.filter((x) => x !== g.key)
                            )
                          }
                        />
                        {g.heading +
                          ' (' +
                          g.votes.length +
                          (g.votes.length === 1 ? ' Vorlage)' : ' Vorlagen)')}
                      </label>
                    ))}
                    <div style={css(HINT)}>
                      Ein Häkchen setzt die Ebenen neu zusammen und überschreibt Änderungen in den Feldern
                      unten. Kurztitel kommen aus dem offiziellen Titel: bitte prüfen.
                    </div>
                  </div>
                ) : null}
                {st.voteStatus ? <div style={css(HINT)}>{st.voteStatus}</div> : null}
                {st.voteNotes.length ? (
                  <ul style={css(HINT + '; margin: 0; padding-left: 18px')}>
                    {st.voteNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                ) : null}
              </>,
              'bfs'
            )
          : k === 'wahl'
            ? group(
                <>
                  <div style={css(LBL + '; font-weight: 700')}>Resultate von data.bs.ch laden</div>
                  <div style={css(HINT)}>
                    Majorzwahlen in Basel-Stadt (Regierungsrat, Regierungspräsidium, Ständerat, Gerichte),
                    publiziert vom Kanton am Wahltag, meist am frühen Nachmittag. Basel-Landschaft und
                    Proporzwahlen (Grosser Rat, Nationalrat) bitte von Hand eintragen.
                  </div>
                  <div style={css('display: flex; gap: 8px; flex-wrap: wrap; align-items: center')}>
                    <select
                      aria-label="Wahl auf data.bs.ch"
                      value={st.elId}
                      onChange={(e) => this.setState({ elId: e.target.value })}
                      style={css(field + '; width: auto; max-width: 100%; min-height: 40px')}
                    >
                      {(st.elList || []).map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn"
                      disabled={st.elLoading || !st.elId}
                      onClick={() => this.loadElection()}
                      style={css(BTN_MAIN_SM)}
                    >
                      {st.elLoading ? 'Lädt …' : 'Übernehmen'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => this.loadElectionList()}
                      style={css(BTN_OUTLINE + '; min-height: 40px')}
                    >
                      Liste aktualisieren
                    </button>
                  </div>
                  {st.elStatus ? <div style={css(HINT)}>{st.elStatus}</div> : null}
                </>,
                'bs'
              )
            : null}
        {k === 'abstimmung'
          ? raw.votes.map((g, j) =>
              group(
                <>
                  {input(
                    'se-vh' + j,
                    'Ebene ' + (j + 1),
                    g.heading,
                    (v) => this.setSeriesItem('votes', j, { heading: v }),
                    'Basel-Stadt'
                  )}
                  {this.renderVoteRows(g, j)}
                  {emblemSelect('se-ve' + j, g.emblem ?? -1, (v) =>
                    this.setSeriesItem('votes', j, { emblem: v })
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => this.setSeries({ votes: raw.votes.filter((_, i) => i !== j) })}
                    style={css(BTN_OUTLINE + '; min-height: 34px')}
                  >
                    Ebene entfernen
                  </button>
                </>,
                'v' + j
              )
            )
          : k === 'wahl'
            ? (raw.races || []).map((r, j) => {
                const setRace = (patch) =>
                  this.setSeries({ races: raw.races.map((x, q) => (q === j ? { ...x, ...patch } : x)) })
                const setCand = (i, patch) =>
                  setRace({ candidates: r.candidates.map((c, q) => (q === i ? { ...c, ...patch } : c)) })
                const pills = (label, items, value, pick) => (
                  <div
                    role="radiogroup"
                    aria-label={label}
                    style={css('display: flex; gap: 6px; flex-wrap: wrap')}
                  >
                    {items.map(([id, name]) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={value === id}
                        className="btn"
                        onClick={() => pick(id)}
                        style={btn(value === id)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )
                return group(
                  <>
                    {input(
                      'se-rh' + j,
                      'Wahl ' + (j + 1),
                      r.heading,
                      (v) => setRace({ heading: v }),
                      'Regierungsrat Basel-Landschaft, 2. Wahlgang'
                    )}
                    {pills(
                      'Darstellung',
                      [
                        ['duell', 'Duell (2–3 nebeneinander)'],
                        ['gewaehlt', 'Gewählt ist …']
                      ],
                      r.mode,
                      (v) => setRace({ mode: v })
                    )}
                    {r.mode === 'gewaehlt' ? (
                      <label style={css('display: flex; gap: 8px; align-items: center; font-size: 14px')}>
                        Gewählt sind die ersten
                        <input
                          type="number"
                          min={1}
                          max={12}
                          aria-label="Anzahl Gewählte"
                          value={r.elected ?? 1}
                          onChange={(e) =>
                            setRace({ elected: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })
                          }
                          style={css(field + '; width: 70px; min-height: 36px')}
                        />
                        <span style={css(HINT)}>(ab 2: Liste «Gewählt sind»)</span>
                      </label>
                    ) : null}
                    {pills(
                      'Werte',
                      [
                        ['prozent', 'in Prozent'],
                        ['stimmen', 'in Stimmen']
                      ],
                      r.unit,
                      (v) => setRace({ unit: v })
                    )}
                    <div style={css('font-size: 14px; font-weight: 500')}>
                      {r.mode === 'gewaehlt' ? 'Gewählt (zuerst), dann die anderen' : 'Kandidierende'}
                    </div>
                    {r.candidates.map((c, i) => (
                      <div
                        key={i}
                        style={css(
                          'display: grid; grid-template-columns: 1fr 1fr 30px; gap: 6px; padding-bottom: 8px; border-bottom: 1px dashed #e6c7bb'
                        )}
                      >
                        <input
                          type="text"
                          aria-label={'Name ' + (i + 1)}
                          placeholder="Vorname Name"
                          value={c.name}
                          onChange={(e) => setCand(i, { name: e.target.value })}
                          style={css(field + '; grid-column: 1 / 3')}
                        />
                        <button
                          type="button"
                          className="btn"
                          aria-label={'Kandidat*in ' + (i + 1) + ' entfernen'}
                          onClick={() => setRace({ candidates: r.candidates.filter((_, q) => q !== i) })}
                          style={css(
                            'border: none; background: transparent; color: #770A6A; font-size: 20px; cursor: pointer; padding: 0'
                          )}
                        >
                          ×
                        </button>
                        <input
                          type="text"
                          aria-label={'Partei ' + (i + 1)}
                          placeholder="Partei"
                          value={c.party}
                          onChange={(e) => setCand(i, { party: e.target.value })}
                          style={css(field)}
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={(r.unit === 'stimmen' ? 'Stimmen ' : 'Prozent ') + (i + 1)}
                          placeholder={r.unit === 'stimmen' ? 'Stimmen' : '% '}
                          value={c.value}
                          onChange={(e) => setCand(i, { value: e.target.value })}
                          style={css(
                            field +
                              '; text-align: right' +
                              (String(c.value).trim() && parseNumber(c.value) === null
                                ? '; border-color: #FF0D63; background: #FFE3EC'
                                : '')
                          )}
                        />
                        <div style={css('grid-column: 1 / 3')}>
                          {photoSelect('se-rp' + j + '-' + i, 'Porträt', c.photo, (v) =>
                            setCand(i, { photo: v })
                          )}
                        </div>
                      </div>
                    ))}
                    {r.candidates.length < (r.mode === 'duell' ? 3 : 6) ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          setRace({
                            candidates: r.candidates.concat([{ name: '', party: '', value: '', photo: -1 }])
                          })
                        }
                        style={css(BTN_OUTLINE + '; min-height: 34px')}
                      >
                        + Kandidat*in
                      </button>
                    ) : null}
                    {input(
                      'se-rn' + j,
                      'Zeile unten (optional)',
                      r.note,
                      (v) => setRace({ note: v }),
                      'Absolutes Mehr: 21’345 · Stimmbeteiligung 41 %'
                    )}
                    {emblemSelect('se-re' + j, r.emblem ?? -1, (v) => setRace({ emblem: v }))}
                    <div style={css(HINT)}>
                      Porträts und Wappen zuerst oben unter «Fotos» hochladen, dann hier wählen. Freigestellte
                      Porträts (PNG) wirken am besten.
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => this.setSeries({ races: raw.races.filter((_, q) => q !== j) })}
                      style={css(BTN_OUTLINE + '; min-height: 34px')}
                    >
                      Wahl entfernen
                    </button>
                  </>,
                  'r' + j
                )
              })
            : k === 'zitat'
              ? (raw.quotes || []).map((q, j) =>
                  group(
                    <>
                      <div style={css(LBL + '; font-weight: 700')}>{'Zitat ' + (j + 1)}</div>
                      {input(
                        'se-qt' + j,
                        'Zitat (ohne Anführungszeichen)',
                        q.text,
                        (v) => this.setSeriesItem('quotes', j, { text: v }),
                        'Wir wollen, dass Basel eine Stadt für alle bleibt.',
                        true
                      )}
                      {input(
                        'se-qn' + j,
                        'Name',
                        q.name,
                        (v) => this.setSeriesItem('quotes', j, { name: v }),
                        'Vorname Nachname'
                      )}
                      {input(
                        'se-qr' + j,
                        'Funktion',
                        q.role,
                        (v) => this.setSeriesItem('quotes', j, { role: v }),
                        'Grossrätin, Quartierverein …'
                      )}
                      {photoSelect('se-qf' + j, 'Porträt', q.photo, (v) =>
                        this.setSeriesItem('quotes', j, { photo: v })
                      )}
                      {(raw.quotes || []).length > 1 ? (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => this.setSeries({ quotes: raw.quotes.filter((_, i) => i !== j) })}
                          style={css(BTN_OUTLINE + '; min-height: 34px')}
                        >
                          Zitat entfernen
                        </button>
                      ) : null}
                    </>,
                    'q' + j
                  )
                )
              : k === 'zahlen'
                ? [this.renderFactLoader(group)].concat(
                    (raw.facts || []).map((f, j) =>
                      group(
                        <>
                          <div style={css(LBL + '; font-weight: 700')}>{'Zahl ' + (j + 1)}</div>
                          {input(
                            'se-fl' + j,
                            'Worum geht es?',
                            f.label,
                            (v) => this.setSeriesItem('facts', j, { label: v }),
                            'So warm ist der Rhein'
                          )}
                          <div style={css('display: grid; grid-template-columns: 2fr 1fr; gap: 8px')}>
                            <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                              {input(
                                'se-fv' + j,
                                'Zahl',
                                f.value,
                                (v) => this.setSeriesItem('facts', j, { value: v }),
                                '16,4'
                              )}
                            </div>
                            <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                              {input(
                                'se-fu' + j,
                                'Einheit',
                                f.unit,
                                (v) => this.setSeriesItem('facts', j, { unit: v }),
                                '°C'
                              )}
                            </div>
                          </div>
                          {input(
                            'se-fx' + j,
                            'Text (optional)',
                            f.text,
                            (v) => this.setSeriesItem('facts', j, { text: v }),
                            'Ein Satz zur Einordnung',
                            true
                          )}
                          {input(
                            'se-fs' + j,
                            'Quelle',
                            f.source,
                            (v) => this.setSeriesItem('facts', j, { source: v }),
                            'data.bs.ch, Statistisches Amt'
                          )}
                          <button
                            type="button"
                            className="btn"
                            onClick={() => this.setSeries({ facts: raw.facts.filter((_, i) => i !== j) })}
                            style={css(BTN_OUTLINE + '; min-height: 34px')}
                          >
                            Zahl entfernen
                          </button>
                        </>,
                        'f' + j
                      )
                    )
                  )
                : k === 'kampagne'
                  ? group(
                      <>
                        <div style={css(LBL + '; font-weight: 700')}>Fortschritt</div>
                        <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 8px')}>
                          <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                            {input(
                              'se-kc',
                              'Stand',
                              raw.campaign.current,
                              (v) => this.setSeries({ campaign: { ...raw.campaign, current: v } }),
                              '732'
                            )}
                          </div>
                          <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                            {input(
                              'se-kt',
                              'Ziel',
                              raw.campaign.target,
                              (v) => this.setSeries({ campaign: { ...raw.campaign, target: v } }),
                              '1000'
                            )}
                          </div>
                        </div>
                        {input(
                          'se-ku',
                          'Einheit',
                          raw.campaign.unit,
                          (v) => this.setSeries({ campaign: { ...raw.campaign, unit: v } }),
                          'Members, Abos, Franken'
                        )}
                        {input(
                          'se-kh',
                          'Label über der Zahl',
                          raw.campaign.heading,
                          (v) => this.setSeries({ campaign: { ...raw.campaign, heading: v } }),
                          'Unser Ziel'
                        )}
                        {input(
                          'se-kx',
                          'Satz unter den Punkten (optional)',
                          raw.campaign.text,
                          (v) => this.setSeries({ campaign: { ...raw.campaign, text: v } }),
                          'Mit 1000 Members finanzieren wir eine zusätzliche Stelle im Lokaljournalismus.',
                          true
                        )}
                        {!campaignProgress(raw.campaign) ? (
                          <div style={css(HINT)}>
                            Stand und Ziel als Zahlen eintragen, dann erscheint die Slide.
                          </div>
                        ) : null}
                      </>,
                      'k'
                    )
                  : raw.events.map((ev, j) =>
                      group(
                        <>
                          <div style={css(LBL + '; font-weight: 700')}>
                            {k === 'kulturtipp' ? 'Anlass' : 'Anlass ' + (j + 1)}
                          </div>
                          {input(
                            'se-et' + j,
                            'Name',
                            ev.title,
                            (v) => this.setSeriesItem('events', j, { title: v }),
                            'Filmfestival Frauenstark'
                          )}
                          {k === 'waslauft'
                            ? input(
                                'se-ed' + j,
                                'Tag',
                                ev.day,
                                (v) => this.setSeriesItem('events', j, { day: v }),
                                'Freitag & Samstag'
                              )
                            : null}
                          {input(
                            'se-ex' + j,
                            'Text',
                            ev.text,
                            (v) => this.setSeriesItem('events', j, { text: v }),
                            'Zwei, drei Sätze zum Anlass',
                            true
                          )}
                          {input(
                            'se-ew' + j,
                            'Wann?',
                            ev.when,
                            (v) => this.setSeriesItem('events', j, { when: v }),
                            '27. November, 19 Uhr'
                          )}
                          {input(
                            'se-eo' + j,
                            'Wo?',
                            ev.where,
                            (v) => this.setSeriesItem('events', j, { where: v }),
                            'Neues Kino Basel'
                          )}
                          {input(
                            'se-ep' + j,
                            'Wieviel?',
                            ev.price,
                            (v) => this.setSeriesItem('events', j, { price: v }),
                            'Eintritt frei'
                          )}
                          {photoSelect('se-ef' + j, 'Foto', ev.photo, (v) =>
                            this.setSeriesItem('events', j, { photo: v })
                          )}
                          {k === 'waslauft' ? (
                            <button
                              type="button"
                              className="btn"
                              onClick={() => this.setSeries({ events: raw.events.filter((_, i) => i !== j) })}
                              style={css(BTN_OUTLINE + '; min-height: 34px')}
                            >
                              Anlass entfernen
                            </button>
                          ) : null}
                        </>,
                        'e' + j
                      )
                    )}
        {k !== 'kulturtipp' && k !== 'kampagne' ? (
          <button
            type="button"
            className="btn"
            onClick={() =>
              k === 'zitat'
                ? this.setSeries({
                    quotes: (raw.quotes || []).concat([{ text: '', name: '', role: '', photo: -1 }])
                  })
                : k === 'zahlen'
                  ? this.setSeries({
                      facts: (raw.facts || []).concat([
                        { value: '', unit: '', label: '', text: '', source: '' }
                      ])
                    })
                  : k === 'abstimmung'
                    ? this.setSeries({
                        votes: raw.votes.concat([{ heading: '', rows: [{ title: '', yes: '' }] }])
                      })
                    : k === 'wahl'
                      ? this.setSeries({
                          races: (raw.races || []).concat([
                            {
                              heading: '',
                              mode: 'duell',
                              unit: 'prozent',
                              note: '',
                              candidates: [
                                { name: '', party: '', value: '', photo: -1 },
                                { name: '', party: '', value: '', photo: -1 }
                              ]
                            }
                          ])
                        })
                      : this.setSeries({
                          events: raw.events.concat([
                            { title: '', text: '', when: '', where: '', price: '', day: '', photo: -1 }
                          ])
                        })
            }
            style={css(BTN_OUTLINE)}
          >
            {k === 'abstimmung'
              ? '+ Ebene'
              : k === 'wahl'
                ? '+ Wahl'
                : k === 'zitat'
                  ? '+ Zitat'
                  : k === 'zahlen'
                    ? '+ Zahl'
                    : '+ Anlass'}
          </button>
        ) : null}
        {group(
          input(
            'se-cta',
            'Frage auf der letzten Slide (leer: keine)',
            raw.cta,
            (v) => this.setSeries({ cta: v }),
            ''
          ),
          'cta'
        )}
      </>
    )
    const caption = seriesCaption(post)
    const sfmt = socialFormat(st.seriesFormat)
    const right = (
      <>
        {this.formatPicker(SOCIAL_FORMATS, sfmt.id, (id) => this.setState({ seriesFormat: id }))}
        <div style={css('display: flex; flex-wrap: wrap; gap: 16px')}>
          {slides.map((sl, i) => (
            <figure
              key={i}
              style={css('margin: 0; display: flex; flex-direction: column; gap: 6px; width: 260px')}
            >
              <canvas
                ref={this.seriesRef('tool-' + i, { post, photos, slide: sl })}
                role="img"
                aria-label={'Slide ' + (i + 1) + ' von ' + slides.length}
                style={css(
                  `display: block; width: 260px; aspect-ratio: ${sfmt.w} / ${sfmt.h}; height: auto; border-radius: 6px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
                )}
              />
              <button
                type="button"
                className="btn"
                onClick={() => this.saveSeries(i)}
                style={css(BTN_OUTLINE + '; min-height: 34px')}
              >
                {'Slide ' + (i + 1) + ' als PNG'}
              </button>
            </figure>
          ))}
        </div>
        <div style={css('display: flex; gap: 12px; align-items: center; flex-wrap: wrap')}>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveSeries()}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            Alle Slides (ZIP)
          </button>
          <div role="status" style={css(STATUS)}>
            {st.seriesStatus}
          </div>
        </div>
        <label htmlFor="se-caption" style={css(LBL)}>
          Caption
        </label>
        <textarea
          id="se-caption"
          readOnly
          value={caption}
          style={css(area + '; min-height: 160px; max-width: 640px')}
        />
        <button
          type="button"
          className="btn"
          onClick={() => navigator.clipboard && navigator.clipboard.writeText(caption)}
          style={css(BTN_OUTLINE + '; align-self: flex-start; padding: 0 14px')}
        >
          Caption kopieren
        </button>
      </>
    )
    return this.columns(left, right)
  }

  // --- Grafik & Statistik (lib/carousel/chart.ts) -------------------------------------
  // Charts in the raster look: data typed or pasted, or read from a picture or PDF by Claude
  // (POST /carousel/chart). One chart, every format: web first, the same chart for social.

  /** The chart as drawn: the form fields plus the table parsed from the data field. */
  chartSpec() {
    const st = this.state
    // chart.marks count input rows (each stays with its row); the drawing counts drawn rows.
    return {
      ...st.chart,
      ...tableFromRaw(st.chartRaw),
      marks: drawnMarks(st.chartRaw, st.chart.marks || [])
    }
  }
  setChart(patch) {
    this.setState((s) => ({ chart: { ...s.chart, ...patch } }))
  }
  chartRef(key, spec) {
    this.chartEls = this.chartEls || {}
    this.chartSpecs = this.chartSpecs || {}
    this.chartRefs = this.chartRefs || {}
    this.chartSpecs[key] = spec
    if (!this.chartRefs[key])
      this.chartRefs[key] = (el) => {
        if (el) {
          this.chartEls[key] = el
          el.dataset.key = ''
          this.schedule()
        } else delete this.chartEls[key]
      }
    return this.chartRefs[key]
  }
  drawChartAll() {
    for (const k in this.chartEls || {}) {
      const el = this.chartEls[k],
        spec = this.chartSpecs[k]
      if (el && spec) this.drawChartEl(el, spec)
    }
  }
  /** spec: { chart, format, bg, logo } */
  drawChartEl(el, spec, force) {
    const st = this.state
    const f = CHART_FORMATS.find((x) => x.id === spec.format) || CHART_FORMATS[0]
    const key = JSON.stringify([
      spec.chart,
      f.id,
      spec.bg,
      spec.logo,
      st.cell,
      st.ink1,
      st.ink2,
      st.paper,
      this.fontKey
    ])
    if (!force && el.dataset.key === key) return
    el.dataset.key = key
    el.width = f.w
    el.height = f.h
    drawChart(
      el.getContext('2d'),
      spec.chart,
      { pal: chartPalette(spec.bg, st.ink1, st.ink2, st.paper), cell: st.cell, logo: spec.logo },
      f.w,
      f.h
    )
  }
  /** The spec of the editor's own chart in one format. */
  chartToolSpec(format) {
    const st = this.state
    return {
      chart: this.chartSpec(),
      format,
      bg: st.chartBg,
      logo: st.chartLogo
    }
  }
  /** Who reads an uploaded picture or PDF: Claude when it is set up and chosen, else the browser. */
  chartReader() {
    const st = this.state
    return st.canImages && st.chartReaderPick !== 'lokal' ? 'claude' : 'lokal'
  }
  /**
   * Takes an Excel or CSV file, or a picture or PDF of an existing chart or table, and reads its
   * numbers into the form right away; the chart is then drawn anew in the look. The upload itself
   * is never shown. Spreadsheets are always parsed in the browser; pictures and PDFs go to Claude
   * when it is set up and chosen, otherwise the browser reads them (pdf.js, Tesseract OCR).
   */
  chartUploadFile(e) {
    const file = (e.target.files || [])[0]
    e.target.value = ''
    if (!file || this.state.chartBusy) return
    const kind = importKind(file)
    if (!kind) {
      this.setState({
        chartStatus: 'Diese Datei kann nicht gelesen werden. Möglich sind Bilder, PDF, Excel (.xlsx) und CSV.'
      })
      return
    }
    if (kind === 'tabelle' || this.chartReader() === 'lokal') {
      this.chartLocal(file)
      return
    }
    const take = (dataUrl, kind) => {
      this.setState({ chartUpload: { kind, name: file.name, dataUrl } }, () => this.chartRead())
    }
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    if (pdf) {
      if (file.size > 8_000_000) {
        this.setState({
          chartStatus: 'Das PDF ist grösser als 8 MB. Speichere nur die Seite mit der Grafik.'
        })
        return
      }
      const r = new FileReader()
      r.onload = () => take(String(r.result), 'pdf')
      r.readAsDataURL(file)
      return
    }
    if (!isImageFile(file)) {
      this.setState({ chartStatus: 'Das ist weder ein Bild noch ein PDF.' })
      return
    }
    // Pictures go to Claude as JPEG of at most 2000 px: sharp enough for small print, small enough to send.
    const u = URL.createObjectURL(file),
      im = new Image()
    im.onload = () => {
      const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight))
      const cv = document.createElement('canvas')
      cv.width = Math.round(im.naturalWidth * k)
      cv.height = Math.round(im.naturalHeight * k)
      const ctx = cv.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, cv.width, cv.height)
      ctx.drawImage(im, 0, 0, cv.width, cv.height)
      URL.revokeObjectURL(u)
      take(cv.toDataURL('image/jpeg', 0.9), 'image')
    }
    im.onerror = () => {
      URL.revokeObjectURL(u)
      this.setState({
        chartStatus: isHeic(file)
          ? 'Dieses iPhone-Foto (HEIC) kann der Browser nicht lesen. Exportiere es als JPG.'
          : 'Dieses Bild konnte nicht gelesen werden. Versuche es als JPG oder PNG.'
      })
    }
    im.src = u
  }
  /** Reads a file in the browser, without AI, and fills the form with what it found. */
  chartLocal(file) {
    this.setState({ chartBusy: true, chartUpload: null, chartStatus: 'Liest «' + file.name + '» …' })
    readChartFile(file, (line) => this.setState({ chartStatus: line }))
      .then((r) =>
        this.setState((s) => ({
          chartBusy: false,
          chart: {
            ...s.chart,
            ...(r.title ? { title: r.title, subtitle: '' } : {}),
            // Unit and source are the file's: an example's «Beispieldaten» must not stay on real data.
            unit: r.unit,
            source: r.source,
            ...(r.type ? { type: r.type } : {}),
            marks: []
          },
          chartRaw: rawFromTable(r.table),
          chartEstimated: false,
          chartStatus: r.status
        }))
      )
      .catch((err) =>
        this.setState({
          chartBusy: false,
          chartStatus: (err && err.message) || 'Die Datei konnte nicht gelesen werden.'
        })
      )
  }
  chartRead() {
    const st = this.state,
      up = st.chartUpload
    if (!up || st.chartBusy) return
    this.setState({
      chartBusy: true,
      chartStatus: 'Claude liest die Zahlen aus «' + up.name + '». Das dauert meist 10 bis 40 Sekunden.'
    })
    this.api('chart', { body: { file: up.dataUrl, hint: st.chartHint } })
      .then((res) => {
        const { labels, series, estimated, ...form } = res
        this.setState((s) => ({
          chartBusy: false,
          chart: { ...s.chart, ...form, marks: [] },
          chartRaw: rawFromTable({ labels, series }),
          chartEstimated: !!estimated,
          chartStatus:
            'Claude hat ' +
            labels.length +
            ' Werte übertragen. Prüfe sie mit der Vorlage, bevor die Grafik online geht.'
        }))
      })
      .catch((e) =>
        this.setState({
          chartBusy: false,
          chartStatus: e.message,
          ...(e.status === 503 ? { canSample: false, canImages: false } : {})
        })
      )
  }
  saveChart(format) {
    const cv = document.createElement('canvas'),
      spec = this.chartToolSpec(format)
    this.drawChartEl(cv, spec, true)
    cv.toBlob((blob) => {
      if (!blob) return
      const u = URL.createObjectURL(blob),
        link = document.createElement('a')
      link.href = u
      link.download = chartFileName(spec.chart, format)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 2000)
    }, 'image/png')
  }

  /** The data as input fields: label and one value per series in every row, series named on top. */
  renderChartTable(field, LBL): ReactNode {
    const st = this.state,
      r = st.chartRaw,
      bad = notNumbers(r)
    const put = (next) => this.setState({ chartRaw: next, chartEstimated: false })
    const marks = st.chart.marks || []
    // Marks stay with their rows when rows move or go.
    const moveTo = (from, to, focus) => {
      if (to < 0 || to >= r.labels.length || to === from) return
      put(moveRowTo(r, from, to))
      this.setChart({ marks: moveMarks(marks, from, to) })
      // Keyboard: the handle of the moved row keeps the focus.
      if (focus)
        requestAnimationFrame(() => {
          const h = document.querySelector('[data-chart-handle="' + to + '"]')
          if (h) h.focus()
        })
    }
    // Dragging a row by its handle: the target is the row whose label field is nearest the pointer.
    const drag = st.chartDrag
    const rowAt = (y) => {
      let best = -1,
        bd = Infinity
      document.querySelectorAll('[data-chart-row]').forEach((el) => {
        const b = el.getBoundingClientRect(),
          d = Math.abs(y - (b.top + b.height / 2))
        if (d < bd) {
          bd = d
          best = Number(el.getAttribute('data-chart-row'))
        }
      })
      return best
    }
    const handle = (i) => (
      <button
        type="button"
        className="btn"
        data-chart-handle={i}
        aria-label={'Zeile ' + (i + 1) + ' verschieben: ziehen oder Pfeiltasten'}
        title="Zeile verschieben: mit der Maus ziehen (oder Pfeiltasten)"
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          this.setState({ chartDrag: { from: i, to: i } })
        }}
        onPointerMove={(e) => {
          const d = this.state.chartDrag
          if (!d) return
          const to = rowAt(e.clientY)
          if (to >= 0 && to !== d.to) this.setState({ chartDrag: { from: d.from, to } })
        }}
        onPointerUp={() => {
          const d = this.state.chartDrag
          this.setState({ chartDrag: null })
          if (d) moveTo(d.from, d.to, false)
        }}
        onPointerCancel={() => this.setState({ chartDrag: null })}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            moveTo(i, i + (e.key === 'ArrowUp' ? -1 : 1), true)
          }
        }}
        style={css(
          `width: 26px; min-height: 30px; padding: 0; border-radius: 6px; border: 1px solid #770A6A; background: ${drag && drag.from === i ? '#770A6A' : '#ffffff'}; color: ${drag && drag.from === i ? '#ffffff' : '#770A6A'}; font: 700 16px 'Roboto', sans-serif; line-height: 1; cursor: grab; touch-action: none`
        )}
      >
        ⠿
      </button>
    )
    const remove = (i) => {
      put(removeRow(r, i))
      this.setChart({ marks: followMarks(marks, i, -1) })
    }
    const STAR = {
      akzent: ['#FF0D63', '#ffffff'],
      dunkel: ['#1A1A1A', '#ffffff'],
      hell: ['#C17EA3', '#ffffff']
    }
    // Pasting a table (Excel, CSV) into any field replaces the whole table.
    const onPaste = (e) => {
      const text = e.clipboardData ? e.clipboardData.getData('text') : ''
      if (!isTablePaste(text)) return
      e.preventDefault()
      put(rawFromTable(parseTable(text)))
      this.setChart({ marks: [] })
      this.setState({ chartStatus: 'Tabelle eingefügt.' })
    }
    const cell = 'min-height: 36px; font-size: 15px; padding: 0 6px'
    const tiny = (label, onClick, disabled, text) => (
      <button
        type="button"
        className="btn"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        style={css(
          "min-width: 30px; min-height: 30px; padding: 0 6px; border-radius: 6px; border: 1px solid #770A6A; background: #ffffff; color: #770A6A; font: 700 13px 'Roboto', sans-serif; cursor: pointer"
        )}
      >
        {text}
      </button>
    )
    const multi = r.names.length > 1
    const cols = `minmax(76px, 1.5fr) repeat(${r.names.length}, minmax(48px, 1fr)) auto`
    return (
      <div
        role="group"
        aria-label="Daten der Grafik"
        style={css('display: flex; flex-direction: column; gap: 6px')}
      >
        <div style={css(`display: grid; grid-template-columns: ${cols}; gap: 6px; align-items: end`)}>
          <span style={css(LBL + '; font-size: 13px')}>Beschriftung</span>
          {r.names.map((n, k) => (
            <div key={k} style={css('display: flex; flex-direction: column; gap: 4px')}>
              <div
                style={css('display: flex; gap: 4px; align-items: center; justify-content: space-between')}
              >
                <span style={css(LBL + '; font-size: 13px')}>{multi ? 'Reihe ' + (k + 1) : 'Wert'}</span>
                {multi
                  ? tiny('Reihe ' + (k + 1) + ' entfernen', () => put(removeSeries(r, k)), false, '×')
                  : null}
              </div>
              {multi ? (
                <input
                  type="text"
                  aria-label={'Name der Reihe ' + (k + 1)}
                  value={n}
                  placeholder="Name"
                  onPaste={onPaste}
                  onChange={(e) => put(setName(r, k, e.target.value))}
                  style={css(field + '; ' + cell + '; font-weight: 700')}
                />
              ) : null}
            </div>
          ))}
          <span />
          {r.labels.map((l, i) => (
            <Fragment key={i}>
              <input
                type="text"
                data-chart-row={i}
                aria-label={'Beschriftung Zeile ' + (i + 1)}
                value={l}
                placeholder={'Zeile ' + (i + 1)}
                onPaste={onPaste}
                onChange={(e) => put(setLabel(r, i, e.target.value))}
                style={css(
                  field +
                    '; ' +
                    cell +
                    // While dragging: a pink line where the row will land.
                    (drag && drag.to === i && drag.to !== drag.from
                      ? `; box-shadow: 0 ${drag.to > drag.from ? 4 : -4}px 0 0 #FF0D63`
                      : '')
                )}
              />
              {r.names.map((n, k) => {
                const isBad = bad.some(([a, b]) => a === i && b === k)
                return (
                  <input
                    key={k}
                    type="text"
                    inputMode="decimal"
                    aria-label={'Wert Zeile ' + (i + 1) + (multi ? ', ' + (n || 'Reihe ' + (k + 1)) : '')}
                    aria-invalid={isBad}
                    value={(r.cells[i] || [])[k] || ''}
                    onPaste={onPaste}
                    onChange={(e) => put(setCell(r, i, k, e.target.value))}
                    style={css(
                      field +
                        '; ' +
                        cell +
                        '; text-align: right' +
                        (isBad ? '; border: 2px solid #FF0D63; background: #FFF0F4' : '')
                    )}
                  />
                )
              })}
              <div style={css('display: flex; gap: 3px; align-items: center')}>
                {(() => {
                  const m = markOf({ marks }, i)
                  const label = m ? (MARK_COLORS.find((x) => x.id === m) || MARK_COLORS[0]).label : ''
                  const nextIdx = m ? MARK_COLORS.findIndex((x) => x.id === m) + 1 : 0
                  const next = MARK_COLORS[nextIdx]
                  const [bg, fg] = m ? STAR[m] : ['#ffffff', '#FF0D63']
                  return (
                    <button
                      type="button"
                      className="btn"
                      aria-pressed={!!m}
                      title={
                        (m ? 'Hervorgehoben: ' + label + '. ' : '') +
                        (next ? 'Klick: ' + next.label : 'Klick: Hervorhebung entfernen')
                      }
                      aria-label={'Zeile ' + (i + 1) + ' hervorheben' + (m ? ', jetzt ' + label : '')}
                      onClick={() => this.setChart({ marks: cycleMark(marks, i) })}
                      style={css(
                        `min-width: 30px; min-height: 30px; padding: 0 6px; border-radius: 6px; border: 1px solid ${m ? bg : '#FF0D63'}; background: ${bg}; color: ${fg}; font: 700 15px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      ★
                    </button>
                  )
                })()}
                {handle(i)}
                {tiny('Zeile ' + (i + 1) + ' entfernen', () => remove(i), false, '×')}
              </div>
            </Fragment>
          ))}
        </div>
        {bad.length ? (
          <div style={css('font-size: 13px; line-height: 1.4; color: #c4004a')}>
            {bad.length === 1 ? 'Ein Feld enthält' : bad.length + ' Felder enthalten'} keine Zahl (rot
            markiert). Die Grafik lässt den Wert dort aus.
          </div>
        ) : null}
        <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
          <button
            type="button"
            className="btn"
            onClick={() => put(addRow(r))}
            style={css(BTN_OUTLINE + '; padding: 0 12px')}
          >
            + Zeile
          </button>
          <button
            type="button"
            className="btn"
            disabled={r.names.length >= MAX_EDIT_SERIES}
            onClick={() => put(addSeries(r))}
            style={css(BTN_OUTLINE + '; padding: 0 12px')}
          >
            + Reihe
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              put({ labels: ['', '', ''], names: [''], cells: [[''], [''], ['']] })
              this.setChart({ marks: [] })
            }}
            style={css(BTN_OUTLINE + '; padding: 0 12px')}
          >
            Tabelle leeren
          </button>
        </div>
      </div>
    )
  }

  renderChartTool(): ReactNode {
    const st = this.state,
      c = this.chartSpec(),
      warn = chartWarnings(c),
      up = st.chartUpload
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 16px 'Roboto', sans-serif; background: #ffffff"
    const area = field + '; padding: 8px; min-height: 84px; resize: vertical; line-height: 1.4'
    const LBL = 'font-size: 14px; font-weight: 500'
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const input = (id, label, value, onChange, placeholder) => (
      <>
        <label htmlFor={id} style={css(LBL)}>
          {label}
        </label>
        <input
          id={id}
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={css(field)}
        />
      </>
    )
    const radios = (label, items, value, pick, cols) => (
      <>
        <div style={css(LBL)}>{label}</div>
        <div
          role="radiogroup"
          aria-label={label}
          style={css(`display: grid; grid-template-columns: repeat(${cols || 2}, 1fr); gap: 6px`)}
        >
          {items.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={value === x.id}
              title={x.hint}
              className="btn"
              onClick={() => pick(x.id)}
              style={btn(value === x.id)}
            >
              {x.label}
            </button>
          ))}
        </div>
      </>
    )
    const group = (children, key) => (
      <div
        key={key}
        style={css(
          'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
        )}
      >
        {children}
      </div>
    )
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Grafik & Statistik</div>
        <div style={css(LBL + '; font-weight: 700')}>Aus einer Vorlage übernehmen</div>
        <div style={css(HINT)}>
          Excel, CSV, PDF oder ein Bild einer bestehenden Grafik oder Tabelle hochladen (Statistisches Amt,
          Medienmitteilung, Studie). Die Zahlen, Beschriftungen und wenn möglich Titel, Einheit und Quelle
          landen im Formular, die Grafik entsteht neu im Look.
        </div>
        {st.canImages
          ? radios(
              'Bilder und PDF lesen mit',
              [
                { id: 'claude', label: 'Claude' },
                { id: 'lokal', label: 'Im Browser (ohne KI)' }
              ],
              this.chartReader(),
              (id) => this.setState({ chartReaderPick: id })
            )
          : null}
        <div style={css(HINT)}>
          {this.chartReader() === 'claude'
            ? 'Claude liest auch verschachtelte Tabellen und schätzt Werte ab, die nur als Balkenlänge dastehen.'
            : 'Im Browser: Excel und CSV direkt, PDFs über ihren Text, Bilder mit Texterkennung. Nichts verlässt den Computer. Gedruckte Zahlen klappen gut, Handschrift und schräge Fotos nicht; Werte, die nur als Balkenlänge dastehen, fehlen.'}
        </div>
        {this.chartReader() === 'claude'
          ? input(
              'ch-hint',
              'Hinweis für Claude (optional, vor dem Hochladen)',
              st.chartHint,
              (v) => this.setState({ chartHint: v }),
              'z. B. nur Tabelle 2, nur Basel-Stadt'
            )
          : null}
        <label
          className="btn"
          aria-disabled={st.chartBusy}
          style={css(
            BTN_MAIN_SM +
              '; position: relative; display: inline-flex; align-items: center; justify-content: center; padding: 0 14px'
          )}
        >
          {st.chartBusy ? 'Liest …' : 'Datei hochladen und auslesen …'}
          <input
            type="file"
            accept="image/*,.heic,.heif,application/pdf,.pdf,.xlsx,.csv,.tsv,.txt,text/csv"
            disabled={st.chartBusy}
            onChange={(e) => this.chartUploadFile(e)}
            style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
          />
        </label>
        {up && !st.chartBusy && this.chartReader() === 'claude' ? (
          <button
            type="button"
            className="btn"
            onClick={() => this.chartRead()}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            {'«' + up.name + '» nochmals auslesen'}
          </button>
        ) : null}
        <div role="status" style={css(STATUS)}>
          {st.chartStatus}
        </div>
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <div style={css(LBL + '; font-weight: 700')}>Daten</div>
          <div style={css(HINT)}>
            Pro Zeile eine Beschriftung und ein Wert. Mehrere Wertespalten ergeben mehrere Reihen, etwa Ja und
            Nein. Eine Tabelle aus Excel lässt sich in ein beliebiges Feld einfügen. ★ hebt eine Zeile hervor
            (bei einer Reihe), auch mehrere: jeder Klick wechselt die Farbe, Pink, Schwarz, Hell, dann wieder
            aus.
          </div>
        </div>
        {this.renderChartTable(field, LBL)}
        {group(
          <>
            {radios('Darstellung', CHART_TYPES, c.type, (id) => this.setChart({ type: id }))}
            <div style={css(HINT)}>{(CHART_TYPES.find((x) => x.id === c.type) || CHART_TYPES[0]).hint}</div>
          </>,
          'typ'
        )}
        {group(
          <>
            {input(
              'ch-title',
              'Titel',
              st.chart.title,
              (v) => this.setChart({ title: v }),
              'Was die Zahlen zeigen'
            )}
            {input(
              'ch-sub',
              'Untertitel',
              st.chart.subtitle,
              (v) => this.setChart({ subtitle: v }),
              'Was gemessen wird, in welcher Einheit'
            )}
            {input(
              'ch-unit',
              'Einheit',
              st.chart.unit,
              (v) => this.setChart({ unit: v }),
              '%, CHF, Mio., km …'
            )}
            {input(
              'ch-source',
              'Quelle',
              st.chart.source,
              (v) => this.setChart({ source: v }),
              'Statistisches Amt Basel-Stadt'
            )}
          </>,
          'text'
        )}
        {group(
          <>
            {radios('Hintergrund', CHART_BGS, st.chartBg, (id) => this.setState({ chartBg: id }), 3)}
            <label style={css('display: flex; gap: 8px; align-items: center; font-size: 14px')}>
              <input
                type="checkbox"
                checked={st.chartLogo}
                onChange={(e) => this.setState({ chartLogo: e.target.checked })}
              />
              Bajour-Logo
            </label>
          </>,
          'look'
        )}
      </>
    )
    const fmt = CHART_FORMATS.find((x) => x.id === st.chartFormat) || CHART_FORMATS[0]
    const others = CHART_FORMATS.filter((x) => x.id !== fmt.id)
    const alt = chartAlt(c)
    const right = (
      <>
        {this.formatPicker(CHART_FORMATS, fmt.id, (id) => this.setState({ chartFormat: id }))}
        {st.chartEstimated ? (
          <div
            role="note"
            style={css(
              'font-size: 14px; line-height: 1.4; padding: 10px 12px; border-radius: 8px; background: #FFE3EC; color: #1a1a1a; max-width: 760px'
            )}
          >
            Claude hat einige Werte aus Balkenlängen oder einer Linie abgelesen, nicht aus gedruckten Zahlen.
            Prüfe sie mit der Quelle.
          </div>
        ) : null}
        {warn.length ? (
          <ul style={css('margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.5; color: #770A6A')}>
            {warn.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        <canvas
          ref={this.chartRef('tool-main', this.chartToolSpec(fmt.id))}
          role="img"
          aria-label={alt}
          style={css(
            `display: block; width: ${previewWidth(fmt.w > fmt.h ? 900 : 480, fmt.w, fmt.h)}; aspect-ratio: ${fmt.w} / ${fmt.h}; height: auto; border-radius: 6px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <div style={css('display: flex; gap: 12px; flex-wrap: wrap; align-items: center')}>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveChart(fmt.id)}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            {'PNG ' + fmt.label}
          </button>
        </div>
        <div style={css(LBL + '; margin-top: 8px')}>Dieselbe Grafik in den anderen Formaten</div>
        <div style={css('display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end')}>
          {others.map((x) => (
            <figure key={x.id} style={css('margin: 0; display: flex; flex-direction: column; gap: 6px')}>
              <canvas
                ref={this.chartRef('tool-' + x.id, this.chartToolSpec(x.id))}
                role="img"
                aria-label={x.label + ': ' + alt}
                style={css(
                  `display: block; width: ${x.w > x.h ? 300 : 180}px; aspect-ratio: ${x.w} / ${x.h}; height: auto; border-radius: 6px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
                )}
              />
              <button
                type="button"
                className="btn"
                onClick={() => this.saveChart(x.id)}
                style={css(BTN_OUTLINE + '; min-height: 34px')}
              >
                {'PNG ' + x.label}
              </button>
            </figure>
          ))}
        </div>
        <label htmlFor="ch-alt" style={css(LBL + '; margin-top: 8px')}>
          Alt-Text
        </label>
        <textarea id="ch-alt" readOnly value={alt} style={css(area + '; max-width: 760px')} />
        <button
          type="button"
          className="btn"
          onClick={() => navigator.clipboard && navigator.clipboard.writeText(alt)}
          style={css(BTN_OUTLINE + '; align-self: flex-start; padding: 0 14px')}
        >
          Alt-Text kopieren
        </button>
      </>
    )
    return this.columns(left, right)
  }

  // --- Kurz-News (lib/carousel/news.ts) ------------------------------------------------
  // The short news of bajour.ch as slides: one item as a card, or the week as a carousel.

  loadNews() {
    if (this.state.newsLoading) return
    this.setState({ newsLoading: true, newsStatus: 'Kurz-News werden geladen …' })
    this.api('news')
      .then((list) => {
        const items = list || []
        this.setState((s) => ({
          newsList: items,
          newsLoading: false,
          newsLoaded: true,
          newsStatus: items.length ? '' : 'Keine Kurz-News gefunden.',
          newsPick: s.newsPick.length ? s.newsPick : lastWeek(items, new Date()),
          newsOne: s.newsOne || (items[0] ? items[0].slug : '')
        }))
      })
      .catch((e) => this.setState({ newsLoading: false, newsStatus: e.message }))
  }
  newsItems() {
    const st = this.state
    const items =
      st.newsMode === 'einzel'
        ? st.newsList.filter((n) => n.slug === st.newsOne)
        : pickedNews(st.newsList, st.newsPick)
    return withNewsPhotos(items, st.newsPhotos)
  }
  setNewsPhoto(slug, photo) {
    this.setState((s) => {
      const newsPhotos = { ...s.newsPhotos }
      if (photo === undefined) delete newsPhotos[slug]
      else newsPhotos[slug] = photo
      return { newsPhotos }
    })
  }
  /** The picture of one news item: upload, credit, crop, back to bajour.ch's own or none. */
  renderNewsPhoto(n): ReactNode {
    const st = this.state,
      own = st.newsPhotos[n.slug],
      ph = own === undefined ? n.photo : own
    const small = BTN_OUTLINE + '; min-height: 32px; padding: 0 10px; font-size: 13px'
    const set = (patch) => this.setNewsPhoto(n.slug, { ...ph, ...patch })
    const slider = (id, label, value, on) => (
      <label
        key={id}
        style={css('display: flex; gap: 8px; align-items: center; font-size: 12px; font-weight: 500')}
      >
        <span style={css('flex: 0 0 76px')}>{label}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={Math.round(value * 100)}
          onChange={(e) => on(Number(e.target.value) / 100)}
        />
      </label>
    )
    return (
      <div
        style={css(
          'display: flex; flex-direction: column; gap: 6px; padding: 4px 8px 8px 30px; margin-top: -2px'
        )}
      >
        <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
          <label
            className="btn"
            style={css(
              small +
                '; position: relative; display: inline-flex; align-items: center; justify-content: center; border-style: dashed'
            )}
          >
            {ph ? 'Anderes Foto hochladen …' : 'Foto hochladen …'}
            <input
              type="file"
              accept="image/*,.heic,.heif"
              aria-label={'Foto hochladen für «' + n.title + '»'}
              onChange={(e) =>
                this.takeUpload(e, (p) =>
                  this.setNewsPhoto(n.slug, { img: p.img, credit: '', caption: '', own: true })
                )
              }
              style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
            />
          </label>
          {ph ? (
            <button
              type="button"
              className="btn"
              onClick={() => this.setNewsPhoto(n.slug, null)}
              style={css(small)}
            >
              Ohne Foto
            </button>
          ) : null}
          {own !== undefined && n.photo ? (
            <button
              type="button"
              className="btn"
              onClick={() => this.setNewsPhoto(n.slug, undefined)}
              style={css(small)}
            >
              Foto von bajour.ch
            </button>
          ) : null}
        </div>
        {ph && ph.own ? (
          <>
            <input
              type="text"
              aria-label="Credit des Fotos"
              value={ph.credit}
              placeholder="Credit, z. B. Name / Agentur"
              onChange={(e) => set({ credit: e.target.value })}
              style={css(
                `min-height: 34px; box-sizing: border-box; border: 2px solid ${ph.credit.trim() ? '#c9b2aa' : '#FF0D63'}; border-radius: 6px; padding: 0 8px; font: 400 14px 'Roboto', sans-serif`
              )}
            />
            {ph.credit.trim() ? null : (
              <div style={css('font-size: 12px; font-weight: 700; color: #c4004a')}>
                Credit fehlt. Ohne Credit nicht posten.
              </div>
            )}
            <input
              type="text"
              aria-label="Was ist auf dem Foto zu sehen? (Alt-Text)"
              value={ph.caption}
              placeholder="Was ist zu sehen? (Alt-Text)"
              onChange={(e) => set({ caption: e.target.value })}
              style={css(
                "min-height: 34px; box-sizing: border-box; border: 2px solid #c9b2aa; border-radius: 6px; padding: 0 8px; font: 400 14px 'Roboto', sans-serif"
              )}
            />
          </>
        ) : null}
        {ph ? (
          <>
            {slider('y', 'Höhe', ph.cy == null ? 0.45 : ph.cy, (v) => set({ cy: v }))}
            {slider('x', 'Seite', ph.cx == null ? 0.5 : ph.cx, (v) => set({ cx: v }))}
            {slider('z', 'Zoom', ph.zoom || 0, (v) => set({ zoom: v }))}
          </>
        ) : null}
      </div>
    )
  }
  newsSlidesNow() {
    const st = this.state,
      f = socialFormat(st.newsFormat),
      ctx = (this.measureCtx = this.measureCtx || document.createElement('canvas').getContext('2d'))
    return newsSlides(st.newsMode, this.newsItems(), st.newsWithText, (it) =>
      newsTextFlow(ctx, it, f.w, f.h, formatInset(f.w, f.h))
    )
  }
  newsRef(key, slide) {
    this.newsEls = this.newsEls || {}
    this.newsSpecs = this.newsSpecs || {}
    this.newsRefs = this.newsRefs || {}
    this.newsSpecs[key] = slide
    if ((slide.type === 'news' || slide.type === 'text') && slide.item.photo)
      this.loadImg(slide.item.photo.img)
    if (!this.newsRefs[key])
      this.newsRefs[key] = (el) => {
        if (el) {
          this.newsEls[key] = el
          el.dataset.key = ''
          this.schedule()
        } else delete this.newsEls[key]
      }
    return this.newsRefs[key]
  }
  drawNewsAll() {
    for (const k in this.newsEls || {}) {
      const el = this.newsEls[k],
        slide = this.newsSpecs[k]
      // Portfolio previews stay 4:5 whatever the tool is set to.
      if (el && slide) this.drawNewsEl(el, slide, false, k.startsWith('pf-') ? '45' : null)
    }
  }
  drawNewsEl(el, slide, force, format) {
    const st = this.state
    const ph = slide.item && slide.item.photo
    const key = JSON.stringify([
      slide,
      ph ? !!this.ready(this.imgs[ph.img]) : false,
      st.cell,
      st.autoCell,
      st.bright,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.colorMode,
      st.ocol,
      st.oalpha,
      st.winColor,
      st.rasterStyle,
      st.rasterSize,
      st.cutout,
      st.maskVer,
      this.fontKey
    ])
    const fmt = socialFormat(format || st.newsFormat)
    if (!force && el.dataset.key === key + fmt.id) return
    el.dataset.key = key + fmt.id
    el.width = fmt.w
    el.height = fmt.h
    const ctx = el.getContext('2d')
    drawNewsSlide(
      ctx,
      slide,
      {
        inset: formatInset(fmt.w, fmt.h),
        pal: { bg: st.paper, dark: st.ink1, accent: st.ink2 },
        bold: st.rasterStyle !== 'fein',
        photo: (item, x, y, w, h) => {
          const img = item.photo ? this.ready(this.imgs[item.photo.img]) : null
          if (!img) return false
          const p = { img: item.photo.img, full: true, regions: [] }
          const fr = this.frame(img, true),
            rect = this.cropRect(
              fr,
              item.photo.cx == null ? 0.5 : item.photo.cx,
              item.photo.cy == null ? 0.45 : item.photo.cy,
              // The slider goes up to three times; a crop is never wider than the photo.
              Math.min(1, fr.sw / fr.sh / (w / h)) / (1 + 2 * (item.photo.zoom || 0)),
              w / h
            )
          ctx.putImageData(
            this.rasterLayer(p, rect, Math.round(w), Math.round(h), 'weingart', [], 'collage', true, 'news', {
              social: true,
              noCut: st.rasterStyle === 'fein'
            }),
            Math.round(x),
            Math.round(y)
          )
          return true
        }
      },
      fmt.w,
      fmt.h
    )
  }
  async saveNews(only) {
    const st = this.state,
      slides = this.newsSlidesNow()
    const pngOf = (slide) =>
      new Promise((res, rej) => {
        const cv = document.createElement('canvas')
        this.drawNewsEl(cv, slide, true)
        cv.toBlob(
          (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error('png'))),
          'image/png'
        )
      })
    const download = (blob, name) => {
      const u = URL.createObjectURL(blob),
        link = document.createElement('a')
      link.href = u
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(u), 4000)
    }
    try {
      if (only != null) {
        download(
          new Blob([await pngOf(slides[only])], { type: 'image/png' }),
          newsFileName(st.newsMode, only).replace(/\.png$/, formatSuffix(st.newsFormat) + '.png')
        )
        return
      }
      const files = []
      for (let i = 0; i < slides.length; i++)
        files.push({
          name: newsFileName(st.newsMode, i).replace(/\.png$/, formatSuffix(st.newsFormat) + '.png'),
          data: await pngOf(slides[i])
        })
      download(new Blob([zipStore(files)], { type: 'application/zip' }), 'kurz-news-' + st.newsMode + '.zip')
      this.setState({ newsStatus: slides.length + ' Slides als ZIP geladen.' })
    } catch {
      this.setState({ newsStatus: 'Export fehlgeschlagen. Bitte nochmals versuchen.' })
    }
  }

  renderNewsTool(): ReactNode {
    const st = this.state
    const items = this.newsItems(),
      slides = this.newsSlidesNow()
    const LBL = 'font-size: 14px; font-weight: 500'
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const week = st.newsMode === 'woche'
    const full = week && st.newsPick.length >= NEWS_WEEK_MAX
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Kurz-News</div>
        <div
          role="radiogroup"
          aria-label="Art des Posts"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {[
            ['woche', 'Wochenrückblick'],
            ['einzel', 'Einzelne News']
          ].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={st.newsMode === id}
              className="btn"
              onClick={() => this.setState({ newsMode: id })}
              style={btn(st.newsMode === id)}
            >
              {name}
            </button>
          ))}
        </div>
        <div style={css(HINT)}>
          {week
            ? 'Titelslide mit dem Datum, eine Slide pro Meldung, Schluss mit «Link in Bio». Vorausgewählt sind die letzten sieben Tage, höchstens ' +
              NEWS_WEEK_MAX +
              '.'
            : 'Eine Meldung als Karte: Dachzeile, Titel und Lead, auf Wunsch dahinter der ganze Text, bei langen Meldungen auf mehreren Slides.'}
        </div>
        {!week ? (
          <label style={css('display: flex; gap: 8px; align-items: center; font-size: 14px')}>
            <input
              type="checkbox"
              checked={st.newsWithText}
              onChange={(e) => this.setState({ newsWithText: e.target.checked })}
            />
            Dahinter der ganze Text
          </label>
        ) : null}
        {this.renderRasterStyle()}
        <div style={css('display: flex; justify-content: space-between; align-items: center; gap: 8px')}>
          <span style={css(LBL + '; font-weight: 700')}>
            {week ? 'Meldungen (' + st.newsPick.length + ' gewählt)' : 'Meldung'}
          </span>
          <button
            type="button"
            className="btn"
            disabled={st.newsLoading}
            onClick={() => this.loadNews()}
            style={css(BTN_OUTLINE + '; min-height: 32px; padding: 0 10px')}
          >
            Neu laden
          </button>
        </div>
        <div
          role={week ? 'group' : 'radiogroup'}
          aria-label="Kurz-News"
          style={css('display: flex; flex-direction: column; gap: 4px; max-height: 620px; overflow-y: auto')}
        >
          {st.newsList.map((n) => {
            const on = week ? st.newsPick.includes(n.slug) : st.newsOne === n.slug
            const ph = n.slug in st.newsPhotos ? st.newsPhotos[n.slug] : n.photo
            return (
              <Fragment key={n.slug}>
                <label
                  style={css(
                    `display: flex; gap: 8px; align-items: flex-start; padding: 8px; border-radius: 8px; cursor: pointer; background: ${on ? '#f7e9ef' : '#ffffff'}; border: 1px solid ${on ? '#770A6A' : '#e6d8d2'}`
                  )}
                >
                  <input
                    type={week ? 'checkbox' : 'radio'}
                    name="news-one"
                    checked={on}
                    disabled={week && !on && full}
                    onChange={() =>
                      week
                        ? this.setState((s) => ({
                            newsPick: on
                              ? s.newsPick.filter((x) => x !== n.slug)
                              : s.newsPick.concat([n.slug])
                          }))
                        : this.setState({ newsOne: n.slug })
                    }
                    style={css('margin-top: 3px')}
                  />
                  <span style={css('display: flex; flex-direction: column; gap: 2px')}>
                    <span style={css('font-size: 12px; color: #3d3d3d')}>
                      {dayLabel(n.publishedAt)}
                      {n.pre ? ' · ' + n.pre : ''}
                      {ph ? (ph.own ? ' · mit eigenem Foto' : ' · mit Foto') : ''}
                    </span>
                    <span style={css('font-size: 14px; font-weight: 700; line-height: 1.3')}>{n.title}</span>
                  </span>
                </label>
                {on ? this.renderNewsPhoto(n) : null}
              </Fragment>
            )
          })}
        </div>
        {st.uploadStatus ? <div style={css(HINT)}>{st.uploadStatus}</div> : null}
        <div role="status" style={css(STATUS)}>
          {st.newsStatus}
        </div>
      </>
    )
    const caption = newsCaption(st.newsMode, items)
    const alts = slides.map((sl, i) => 'Slide ' + (i + 1) + ': ' + newsAlt(sl)).join('\n')
    const area =
      "width: 100%; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 8px; font: 400 15px 'Roboto', sans-serif; background: #ffffff; resize: vertical; line-height: 1.4"
    const nfmt = socialFormat(st.newsFormat)
    const right = slides.length ? (
      <>
        {this.formatPicker(SOCIAL_FORMATS, nfmt.id, (id) => this.setState({ newsFormat: id }))}
        <div style={css('font-size: 14px; color: #3d3d3d')}>
          {slides.length + (slides.length === 1 ? ' Slide' : ' Slides')}
          {slides.some((sl) => sl.pages > 1)
            ? ', der Text läuft über ' + slides.find((sl) => sl.pages > 1).pages + ' davon'
            : ''}
        </div>
        {this.renderNotes(deckNotes({ count: slides.length }))}
        <div style={css('display: flex; flex-wrap: wrap; gap: 16px')}>
          {slides.map((sl, i) => (
            <figure
              key={i + '-' + (sl.item ? sl.item.slug : sl.type)}
              style={css('margin: 0; display: flex; flex-direction: column; gap: 6px; width: 240px')}
            >
              <canvas
                ref={this.newsRef('tool-' + i, sl)}
                role="img"
                aria-label={newsAlt(sl)}
                style={css(
                  `display: block; width: 240px; aspect-ratio: ${nfmt.w} / ${nfmt.h}; height: auto; border-radius: 6px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
                )}
              />
              <button
                type="button"
                className="btn"
                onClick={() => this.saveNews(i)}
                style={css(BTN_OUTLINE + '; min-height: 34px')}
              >
                {'Slide ' + (i + 1) + ' als PNG'}
              </button>
            </figure>
          ))}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => this.saveNews()}
          style={css(BTN_MAIN + '; padding: 0 18px; align-self: flex-start')}
        >
          Alle Slides (ZIP)
        </button>
        <label htmlFor="news-caption" style={css(LBL)}>
          Caption
        </label>
        <textarea
          id="news-caption"
          readOnly
          value={caption}
          style={css(area + '; min-height: 180px; max-width: 640px')}
        />
        <button
          type="button"
          className="btn"
          onClick={() => navigator.clipboard && navigator.clipboard.writeText(caption)}
          style={css(BTN_OUTLINE + '; align-self: flex-start; padding: 0 14px')}
        >
          Caption kopieren
        </button>
        <label htmlFor="news-alt" style={css(LBL)}>
          Alt-Texte
        </label>
        <textarea
          id="news-alt"
          readOnly
          value={alts}
          style={css(area + '; min-height: 120px; max-width: 640px')}
        />
        <button
          type="button"
          className="btn"
          onClick={() => navigator.clipboard && navigator.clipboard.writeText(alts)}
          style={css(BTN_OUTLINE + '; align-self: flex-start; padding: 0 14px')}
        >
          Alt-Texte kopieren
        </button>
      </>
    ) : (
      <div style={css('font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px')}>
        {st.newsLoading ? 'Kurz-News werden geladen …' : 'Wähle links mindestens eine Meldung.'}
      </div>
    )
    return this.columns(left, right)
  }

  /** Reel cover, 9:16: title, roof line, picture, layout, Redzone, export. */
  renderReelTool(): ReactNode {
    const st = this.state,
      d = this.deck(),
      it = this.art()
    if (!d) {
      return this.columns(
        this.renderArticles(),
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px'
          )}
        >
          <div style={css('font-size: 18px; font-weight: 900; color: #1a1a1a')}>
            {st.loadingArt >= 0 ? 'Artikel wird geladen …' : 'Titelbild für ein Reel'}
          </div>
          <div>
            Wähle links einen Artikel oder starte einen leeren Post. Das Titelbild entsteht im Format 9:16
            (1080 × 1920 px). Die Redzone zeigt, was das Profilraster (3:4) oben und unten abschneidet. Titel
            und Dachzeile bleiben automatisch im 3:4-Bereich.
          </div>
        </div>
      )
    }
    const v = this.vals(),
      j = this.reelPhotoIndex(d),
      layout = d.reelLayout || 'bild',
      photo = j >= 0 ? d.photos[j] : null
    const choices = d.photos.map((p, k) => ({ p, k })).filter((x) => !x.p.portrait)
    const onFile = (e) =>
      this.takeUpload(e, (ph) => this.setDeck({ photos: d.photos.concat([ph]), reelPhoto: d.photos.length }))
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const field =
      "width: 100%; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 8px; font: 700 16px 'Roboto', sans-serif"
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Reel-Titelbild 9:16</div>
        <label htmlFor="sc-reelpre" style={css('font-size: 14px; font-weight: 500')}>
          Dachzeile
        </label>
        <input
          id="sc-reelpre"
          type="text"
          value={d.reelPre !== undefined ? d.reelPre : (it && it.pre) || ''}
          onChange={(e) => this.setDeck({ reelPre: e.target.value })}
          style={css(field + '; min-height: 40px')}
        />
        <label htmlFor="sc-reeltext" style={css('font-size: 14px; font-weight: 500')}>
          Titel
        </label>
        <textarea
          id="sc-reeltext"
          rows={3}
          value={d.reelText !== undefined ? d.reelText : d.cover}
          onChange={(e) => this.setDeck({ reelText: e.target.value })}
          style={css(field + '; resize: vertical')}
        />
        <div style={css('font-size: 14px; font-weight: 500')}>Aufbau</div>
        <div
          role="radiogroup"
          aria-label="Aufbau des Reel-Titelbilds"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {[
            ['bild', 'Titel aufs Bild'],
            ['balken', 'Mit Balken']
          ].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={layout === id}
              className="btn"
              onClick={() => this.setDeck({ reelLayout: id })}
              style={btn(layout === id)}
            >
              {name}
            </button>
          ))}
        </div>
        <div style={css('font-size: 14px; font-weight: 500')}>Foto</div>
        <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
          {choices.map(({ p, k }) => (
            <button
              key={k}
              type="button"
              className="btn"
              onClick={() => this.setDeck({ reelPhoto: k })}
              aria-pressed={j === k}
              aria-label={'Foto ' + (k + 1)}
              style={css(
                `padding: 0; border-radius: 6px; overflow: hidden; cursor: pointer; border: 3px solid ${j === k ? '#FF0D63' : '#c9b2aa'}; background: #ffffff`
              )}
            >
              <img
                src={p.img}
                alt=""
                style={css('display: block; width: 56px; height: 84px; object-fit: cover')}
              />
            </button>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => this.setDeck({ reelPhoto: -1 })}
            aria-pressed={j === -1}
            style={css(
              `width: 62px; min-height: 90px; border-radius: 6px; cursor: pointer; border: 3px solid ${j === -1 ? '#FF0D63' : '#c9b2aa'}; background: #FDDDD2; color: #770A6A; font: 700 12px 'Roboto', sans-serif`
            )}
          >
            Ohne Foto
          </button>
        </div>
        <label
          className="btn"
          style={css(
            "position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; border-radius: 8px; border: 2px dashed #770A6A; color: #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer"
          )}
        >
          Foto hochladen (z. B. Standbild aus dem Reel)
          <input
            type="file"
            accept="image/*,.heic,.heif"
            onChange={onFile}
            style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
          />
        </label>
        <div role="status" style={css(STATUS)}>
          {st.uploadStatus}
        </div>
        {photo ? (
          <>
            <label htmlFor="sc-reelcredit" style={css('font-size: 14px; font-weight: 500')}>
              Credit
            </label>
            <input
              id="sc-reelcredit"
              type="text"
              value={photo.credit || ''}
              onChange={(e) => this.setPhoto(j, { credit: e.target.value })}
              placeholder="Name Fotograf*in"
              style={css(
                "min-height: 40px; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 14px 'Roboto', sans-serif"
              )}
            />
            {st.canImages ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.detect(j)}
                disabled={st.detecting}
                style={css(BTN_OUTLINE)}
              >
                {st.detecting ? 'Claude sucht …' : 'Gesichter erkennen (fein gerastert)'}
              </button>
            ) : null}
            <div role="status" style={css(STATUS)}>
              {st.detectStatus}
            </div>
            {this.renderRasterStyle()}
            {this.renderLookControls(v, true)}
          </>
        ) : null}
        <details style={css('border-top: 1px solid #e6c7bb; padding-top: 12px')}>
          <summary style={css('cursor: pointer; font-size: 14px; font-weight: 700; color: #770A6A')}>
            Anderen Artikel wählen
          </summary>
          <div style={css('padding-top: 10px')}>{this.renderArticles()}</div>
        </details>
      </>
    )
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 12px; align-items: flex-start')}>
        <canvas
          ref={this.reelRef}
          role="img"
          aria-label={'Reel-Titelbild: ' + (d.reelText !== undefined ? d.reelText : d.cover)}
          style={css(
            `display: block; width: ${previewWidth(400, 9, 16)}; aspect-ratio: 9 / 16; height: auto; border-radius: 8px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <label
          style={css(
            'display: flex; gap: 8px; align-items: center; font-size: 14px; font-weight: 500; cursor: pointer'
          )}
        >
          <input
            type="checkbox"
            checked={st.reelRed}
            onChange={(e) => this.setState({ reelRed: e.target.checked })}
          />
          Redzone zeigen (nur Vorschau, nicht im Export)
        </label>
        <div style={css('display: flex; flex-wrap: wrap; gap: 8px; align-items: center')}>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveReel('jpg')}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            Als JPG laden
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveReel('png')}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            PNG
          </button>
        </div>
        <div style={css(HINT + '; max-width: 400px')}>
          1080 × 1920 px. Rot: wird im Profilraster abgeschnitten. Gestrichelt: der 3:4-Ausschnitt. Titel und
          Dachzeile stehen immer darin.
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  /** Animated lower third for reels and TikToks: name above, function below, a transparent video for Premiere. */
  // --- Untertitel: SRT/VTT from Premiere or Canva, drawn in the look, written as a transparent .mov ---

  subSize() {
    return this.state.subFormat === '169' ? [1920, 1080] : [1080, 1920]
  }

  subSpec() {
    const st = this.state,
      pr = LT_PRESETS.find((p) => p.id === st.subPreset) || LT_PRESETS[0]
    return { style: st.subStyle, place: st.subPlace, bg: pr.nameBg, fg: pr.nameFg }
  }

  /** Length of the export: the video's when one is loaded (so the clip lines up), else the last cue. */
  subDuration() {
    const v = this.subVideoEl
    const vd = v && Number.isFinite(v.duration) ? v.duration : 0
    return Math.max(vd, subtitleDuration(this.state.subCues))
  }

  subTake(text, source) {
    const cues = parseSubtitles(text)
    if (!cues.length) {
      this.setState({
        subStatus:
          'Keine Untertitel gefunden. Erwartet wird eine .srt- oder .vtt-Datei mit Zeiten wie «00:00:01,000 --> 00:00:03,500».'
      })
      return
    }
    this.subT = 0
    this.setState({
      subCues: cues,
      subStatus:
        cues.length + ' Untertitel aus ' + source + ' übernommen. Texte prüfen und bei Bedarf korrigieren.'
    })
  }

  subFile(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 5_000_000) {
      this.setState({ subStatus: 'Die Datei ist zu gross für Untertitel.' })
      return
    }
    f.text().then((t) => this.subTake(t, f.name))
    if (!this.state.subName.trim() || this.state.subName === 'untertitel')
      this.setState({ subName: f.name.replace(/\.(srt|vtt|txt)$/i, '') })
  }

  subVideoFile(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm)$/i.test(f.name)) {
      this.setState({ subStatus: 'Bitte eine Videodatei wählen (MP4 oder MOV).' })
      return
    }
    if (this.state.subVideo) URL.revokeObjectURL(this.state.subVideo)
    this.setState({ subVideo: URL.createObjectURL(f) })
  }

  setCue(i, patch) {
    this.setState({ subCues: this.state.subCues.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
  }

  subRef = (el) => {
    this.subEl = el
    if (this.subRaf) cancelAnimationFrame(this.subRaf)
    this.subRaf = 0
    if (!el) return
    const tick = () => {
      this.drawSubPreview()
      this.subRaf = requestAnimationFrame(tick)
    }
    this.subRaf = requestAnimationFrame(tick)
  }

  drawSubPreview() {
    const el = this.subEl
    if (!el) return
    const [W, H] = this.state.subFormat === '169' ? [960, 540] : [540, 960]
    if (el.width !== W) {
      el.width = W
      el.height = H
    }
    const v = this.subVideoEl
    const t = v && this.state.subVideo ? v.currentTime : this.subT || 0
    const cues = this.state.subCues
    const i = cueAt(cues, t)
    const key = [W, i, i >= 0 ? cues[i].text : '', JSON.stringify(this.subSpec())].join('|')
    if (key === this.subKey) return // nothing changed since the last frame
    this.subKey = key
    const ctx = el.getContext('2d')
    drawSubtitle(ctx, i >= 0 ? cues[i].text : '', this.subSpec(), W, H)
    if (this.subSlider && !(v && this.state.subVideo)) this.subSlider.value = String(t)
    const cur = i
    if (cur !== this.state.subCur) this.setState({ subCur: cur })
  }

  async saveSubMov() {
    const st = this.state
    if (st.subBusy || !st.subCues.length) return
    const dur = this.subDuration()
    const plan = subtitleFrames(st.subCues, SUB_FPS, 0, dur)
    const [W, H] = this.subSize()
    this.setState({ subBusy: true, subStatus: 'Bilder werden berechnet …' })
    try {
      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      const ctx = cv.getContext('2d')
      const png = () =>
        new Promise((res, rej) =>
          cv.toBlob(
            (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error('png'))),
            'image/png'
          )
        )
      // Every distinct picture is drawn and encoded once; the frames refer to it.
      const pics = new Map()
      const ids = [...new Set(plan)]
      for (let k = 0; k < ids.length; k++) {
        const id = ids[k]
        drawSubtitle(ctx, id >= 0 ? st.subCues[id].text : '', this.subSpec(), W, H)
        pics.set(id, await png())
        if (k % 5 === 4)
          this.setState({ subStatus: 'Bilder werden berechnet … ' + (k + 1) + ' / ' + ids.length })
      }
      // Repeated frames are the same array: the .mov stores each picture once.
      const frames = plan.map((id) => pics.get(id))
      this.setState({ subStatus: 'Video wird geschrieben …' })
      const blob = new Blob([movPng(frames, { width: W, height: H, fps: SUB_FPS })], {
        type: 'video/quicktime'
      })
      const size = blob.size
      this.download(
        blob,
        (st.subName.trim() || 'untertitel') + (st.subFormat === '169' ? '-16x9' : '') + '.mov'
      )
      this.setState({
        subBusy: false,
        subStatus:
          'Video geladen: ' +
          Math.round(dur) +
          ' Sekunden, ' +
          (size < 1_000_000 ? '< 1' : Math.round(size / 1_000_000)) +
          ' MB, transparent. In Premiere am Anfang des Clips auf die Spur darüber legen.'
      })
    } catch (err) {
      this.setState({ subBusy: false, subStatus: err.message || 'Export fehlgeschlagen.' })
    }
  }

  saveSrt() {
    const [W, H] = this.subSize()
    const blob = new Blob([toSrt(this.state.subCues, subMaxChars(W, H))], { type: 'application/x-subrip' })
    this.download(blob, (this.state.subName.trim() || 'untertitel') + '.srt')
  }

  download(blob, name) {
    const u = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = u
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(u), 4000)
  }

  renderSubtitleTool(): ReactNode {
    const st = this.state
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 500 16px 'Roboto', sans-serif"
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const [W, H] = this.subSize()
    const cues = st.subCues
    const warnings = cueWarnings(cues, subMaxChars(W, H))
    const fileBtn = (label, accept, onChange, main = false) => (
      <label
        className="btn"
        style={css(
          (main ? BTN_MAIN : BTN_OUTLINE) +
            '; position: relative; display: inline-flex; align-items: center; justify-content: center; padding: 0 14px'
        )}
      >
        {label}
        <input
          type="file"
          accept={accept}
          onChange={onChange}
          style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
        />
      </label>
    )
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Untertitel im Raster-Look</div>
        <div style={css(HINT)}>
          Das Transkript macht Premiere oder Canva, hier bekommt es den Bajour-Look. Premiere: im Fenster
          «Text» transkribieren, «Untertitel erstellen», dann «Untertitel exportieren» als .srt. Canva: die
          Untertitel als .srt- oder .vtt-Datei herunterladen. Schweizerdeutsch transkribiert Canva oft besser.
        </div>
        {fileBtn(
          'Untertitel-Datei laden (.srt, .vtt)',
          '.srt,.vtt,.txt,text/plain,text/vtt',
          (e) => this.subFile(e),
          true
        )}
        <textarea
          aria-label="Untertitel einfügen"
          placeholder={'oder hier einfügen:\n1\n00:00:01,000 --> 00:00:03,500\nGrüezi mitenand'}
          rows={3}
          onPaste={(e) => {
            const t = e.clipboardData.getData('text')
            if (parseSubtitles(t).length) {
              e.preventDefault()
              this.subTake(t, 'der Zwischenablage')
            }
          }}
          style={css(field + '; min-height: 70px; padding: 6px 8px; font-weight: 400; font-size: 14px')}
        />
        <div role="status" style={css(STATUS)}>
          {st.subStatus}
        </div>
        {cues.length ? (
          <>
            <div style={css('font-size: 14px; font-weight: 500')}>
              Texte ({cues.length} Untertitel, {shortTime(subtitleDuration(cues))})
            </div>
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 6px; max-height: 420px; overflow: auto; padding-right: 4px'
              )}
            >
              {cues.map((c, i) => (
                <div
                  key={i}
                  style={css(
                    `display: grid; grid-template-columns: 64px 1fr 26px; gap: 6px; align-items: start; padding: 4px; border-radius: 6px; background: ${i === st.subCur ? '#ffffff' : 'transparent'}`
                  )}
                >
                  <button
                    type="button"
                    className="btn"
                    aria-label={'Zu Untertitel ' + (i + 1) + ' springen'}
                    onClick={() => {
                      this.subT = c.start + 0.01
                      if (this.subVideoEl && st.subVideo) this.subVideoEl.currentTime = c.start + 0.01
                    }}
                    style={css(
                      "border: none; background: transparent; color: #770A6A; font: 500 12px 'Roboto', sans-serif; text-align: left; padding: 6px 0; cursor: pointer"
                    )}
                  >
                    {shortTime(c.start)}
                  </button>
                  <textarea
                    aria-label={'Text von Untertitel ' + (i + 1)}
                    value={c.text}
                    rows={2}
                    onChange={(e) => this.setCue(i, { text: e.target.value })}
                    style={css(
                      field + '; min-height: 52px; padding: 4px 6px; font-size: 14px; resize: vertical'
                    )}
                  />
                  <button
                    type="button"
                    className="btn"
                    aria-label={'Untertitel ' + (i + 1) + ' entfernen'}
                    onClick={() => this.setState({ subCues: cues.filter((_, j) => j !== i) })}
                    style={css(
                      "border: none; background: transparent; color: #770A6A; font: 700 18px 'Roboto', sans-serif; cursor: pointer; padding: 6px 0"
                    )}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            {warnings.length ? (
              <ul style={css(HINT + '; margin: 0; padding-left: 18px')}>
                {warnings.slice(0, 6).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        <div style={css('font-size: 14px; font-weight: 500')}>Darstellung</div>
        <div
          role="radiogroup"
          aria-label="Darstellung"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {SUB_STYLES.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={st.subStyle === v.id}
              className="btn"
              onClick={() => this.setState({ subStyle: v.id })}
              style={btn(st.subStyle === v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>
        <div style={css(HINT)}>{(SUB_STYLES.find((v) => v.id === st.subStyle) || SUB_STYLES[0]).hint}</div>
        <div style={css('font-size: 14px; font-weight: 500')}>Farben</div>
        <div
          role="radiogroup"
          aria-label="Farben"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {LT_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              role="radio"
              aria-checked={st.subPreset === pr.id}
              className="btn"
              onClick={() => this.setState({ subPreset: pr.id })}
              style={css(
                `display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 8px; border-radius: 8px; cursor: pointer; background: #ffffff; font: 500 13px 'Roboto', sans-serif; color: #1a1a1a; border: 3px solid ${st.subPreset === pr.id ? '#FF0D63' : '#e6c7bb'}`
              )}
            >
              <span
                aria-hidden="true"
                style={css(`width: 24px; height: 14px; background: ${pr.nameBg}; border: 1px solid #c9b2aa`)}
              />
              {pr.name.split(' / ')[0]}
            </button>
          ))}
        </div>
        <div style={css('font-size: 14px; font-weight: 500')}>Lage</div>
        <div
          role="radiogroup"
          aria-label="Lage"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {[
            ['unten', 'Unten'],
            ['mitte', 'Mitte']
          ].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={st.subPlace === id}
              className="btn"
              onClick={() => this.setState({ subPlace: id })}
              style={btn(st.subPlace === id)}
            >
              {name}
            </button>
          ))}
        </div>
        <div style={css('font-size: 14px; font-weight: 500')}>Format</div>
        {this.formatPicker(SUB_FORMATS, st.subFormat, (id) => this.setState({ subFormat: id }))}
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <button
            type="button"
            className="btn"
            disabled={st.subBusy || !cues.length}
            onClick={() => this.saveSubMov()}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            {st.subBusy ? 'Wird berechnet …' : 'Video laden (.mov, transparent)'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={!cues.length}
            onClick={() => this.saveSrt()}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            Korrigierte Untertitel (.srt)
          </button>
          <div style={css(HINT)}>
            Das Video ({W} × {H} px, {SUB_FPS} Bilder pro Sekunde, PNG mit Transparenz) ist so lang wie das
            geladene Video oder bis zum letzten Untertitel. In Premiere am Anfang des Clips auf die Spur
            darüber legen. Die .srt-Datei geht zurück in Premiere oder Canva, wenn dort gestaltet wird.
          </div>
        </div>
      </>
    )
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 10px; align-items: flex-start')}>
        <div
          style={css(
            `position: relative; width: ${st.subFormat === '169' ? previewWidth(560, 16, 9) : previewWidth(400, 9, 16)}; aspect-ratio: ${st.subFormat === '169' ? '16 / 9' : '9 / 16'}; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 6px rgba(0,0,0,0.18); background: repeating-conic-gradient(#e9e9e9 0% 25%, #ffffff 0% 50%) 0 0 / 40px 40px`
          )}
        >
          {st.subVideo ? (
            <video
              ref={(el) => (this.subVideoEl = el)}
              src={st.subVideo}
              controls
              playsInline
              style={css(
                'position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #000'
              )}
            />
          ) : null}
          <canvas
            ref={this.subRef}
            role="img"
            aria-label="Vorschau der Untertitel"
            style={css('position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none')}
          />
        </div>
        {!st.subVideo ? (
          <input
            ref={(el) => (this.subSlider = el)}
            type="range"
            aria-label="Zeitpunkt"
            min={0}
            max={Math.max(1, subtitleDuration(cues))}
            step={1 / SUB_FPS}
            defaultValue={0}
            onInput={(e) => (this.subT = Number(e.target.value))}
            style={css('width: min(100%, 400px)')}
          />
        ) : null}
        <div style={css('display: flex; gap: 6px; flex-wrap: wrap')}>
          {fileBtn(
            st.subVideo ? 'Anderes Video …' : 'Video zur Vorschau laden …',
            'video/*,.mp4,.mov,.m4v',
            (e) => this.subVideoFile(e)
          )}
        </div>
        <div style={css(HINT + '; max-width: 400px')}>
          Das Video bleibt im Browser und wird nirgends hochgeladen: Es dient nur der Vorschau und bestimmt
          die Länge des Exports. Die Untertitel stehen über Instagrams Bildtext und Knöpfen.
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  renderLowerThirdTool(): ReactNode {
    const st = this.state
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 700 16px 'Roboto', sans-serif"
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Bauchbinde für Reels und TikToks</div>
        <label htmlFor="sc-ltname" style={css('font-size: 14px; font-weight: 500')}>
          Name (oben)
        </label>
        <input
          id="sc-ltname"
          type="text"
          value={st.ltName}
          placeholder="Vorname Nachname"
          onChange={(e) => this.setState({ ltName: e.target.value })}
          style={css(field)}
        />
        <label htmlFor="sc-ltrole" style={css('font-size: 14px; font-weight: 500')}>
          Funktion (unten)
        </label>
        <input
          id="sc-ltrole"
          type="text"
          value={st.ltRole}
          placeholder="Funktion"
          onChange={(e) => this.setState({ ltRole: e.target.value })}
          style={css(field + '; font-weight: 400')}
        />
        <div style={css('font-size: 14px; font-weight: 500')}>Animation</div>
        <div
          role="radiogroup"
          aria-label="Animation der Bauchbinde"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {LT_STYLES.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={st.ltStyle === v.id}
              className="btn"
              onClick={() => {
                this.ltT = 0 // show the new variant from its start
                this.setState({ ltStyle: v.id, ltPlay: true })
              }}
              style={btn(st.ltStyle === v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>
        <div style={css(HINT)}>{(LT_STYLES.find((v) => v.id === st.ltStyle) || LT_STYLES[0]).hint}</div>
        <div style={css('font-size: 14px; font-weight: 500')}>Farben</div>
        <div
          role="radiogroup"
          aria-label="Farben der Bauchbinde"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {LT_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              role="radio"
              aria-checked={st.ltPreset === pr.id}
              className="btn"
              onClick={() => this.setState({ ltPreset: pr.id })}
              style={css(
                `display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 8px; border-radius: 8px; cursor: pointer; background: #ffffff; text-align: left; font: 500 13px 'Roboto', sans-serif; color: #1a1a1a; border: 3px solid ${st.ltPreset === pr.id ? '#FF0D63' : '#e6c7bb'}`
              )}
            >
              <span aria-hidden="true" style={css('display: flex; flex-direction: column; flex: 0 0 28px')}>
                <span style={css(`height: 14px; background: ${pr.nameBg}; border: 1px solid #c9b2aa`)} />
                <span
                  style={css(`height: 9px; width: 70%; background: ${pr.roleBg}; border: 1px solid #c9b2aa`)}
                />
              </span>
              {pr.name}
            </button>
          ))}
        </div>
        <div style={css('font-size: 14px; font-weight: 500')}>Format</div>
        {this.formatPicker(LT_FORMATS, st.ltFormat, (id) => this.setState({ ltFormat: id }))}
        <div style={css('font-size: 14px; font-weight: 500')}>Dauer (mit Ein- und Ausblenden)</div>
        <div
          role="radiogroup"
          aria-label="Dauer"
          style={css('display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px')}
        >
          {[3, 5, 8].map((sec) => (
            <button
              key={sec}
              type="button"
              role="radio"
              aria-checked={st.ltDur === sec}
              className="btn"
              onClick={() => {
                this.ltT = 0
                this.setState({ ltDur: sec })
              }}
              style={btn(st.ltDur === sec)}
            >
              {sec} Sekunden
            </button>
          ))}
        </div>
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <button
            type="button"
            className="btn"
            disabled={st.ltBusy}
            onClick={() => this.saveLtSequence('mov')}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            {st.ltBusy ? 'Wird berechnet …' : 'Video laden (.mov, transparent)'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={st.ltBusy}
            onClick={() => this.saveLtSequence('zip')}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            Einzelbilder (PNG-Sequenz, ZIP)
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveLtStill()}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            Standbild (PNG, transparent)
          </button>
          <div role="status" style={css(STATUS)}>
            {st.ltStatus}
          </div>
          <div style={css(HINT)}>
            Das Video ({st.ltFormat === '169' ? '1920 × 1080' : '1080 × 1920'} px, {LT_FPS} Bilder pro
            Sekunde, Codec PNG mit Transparenz) in Premiere oder After Effects importieren und auf eine Spur
            über das Video legen. QuickTime Player auf dem Mac spielt diesen Codec nicht ab, Premiere schon.
            Falls ein Programm das Video nicht liest: Einzelbilder laden, ZIP entpacken, das erste Bild
            importieren und «Bildsequenz» ankreuzen.
          </div>
        </div>
      </>
    )
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 10px; align-items: flex-start')}>
        <canvas
          ref={this.ltRef}
          role="img"
          aria-label={'Bauchbinde: ' + this.ltSpec().name + ', ' + this.ltSpec().role}
          style={css(
            st.ltFormat === '169'
              ? `display: block; width: ${previewWidth(560, 16, 9)}; aspect-ratio: 16 / 9; height: auto; border-radius: 8px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
              : `display: block; width: ${previewWidth(400, 9, 16)}; aspect-ratio: 9 / 16; height: auto; border-radius: 8px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <div style={css('display: flex; gap: 8px; align-items: center; width: min(100%, 400px)')}>
          <button
            type="button"
            className="btn"
            onClick={() => this.setState({ ltPlay: !st.ltPlay })}
            style={css(BTN_OUTLINE + '; padding: 0 12px; flex: 0 0 auto')}
          >
            {st.ltPlay ? 'Pause' : 'Abspielen'}
          </button>
          <input
            ref={(el) => (this.ltSlider = el)}
            type="range"
            aria-label="Zeitpunkt"
            min={0}
            max={st.ltDur}
            step={1 / LT_FPS}
            defaultValue={0}
            onInput={(e) => {
              this.ltT = Number(e.target.value)
              if (st.ltPlay) this.setState({ ltPlay: false })
            }}
            style={css('flex: 1 1 auto')}
          />
        </div>
        <div
          role="radiogroup"
          aria-label="Hintergrund der Vorschau"
          style={css('display: flex; flex-wrap: wrap; gap: 6px')}
        >
          {[
            ['karo', 'Transparent'],
            ['dunkel', 'Dunkel'],
            ['hell', 'Hell'],
            ...(this.ltBgImg ? [['bild', 'Standbild']] : [])
          ].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={st.ltBg === id}
              className="btn"
              onClick={() => this.setState({ ltBg: id })}
              style={btn(st.ltBg === id)}
            >
              {name}
            </button>
          ))}
          <label
            className="btn"
            style={css(
              BTN_OUTLINE +
                '; position: relative; display: inline-flex; align-items: center; padding: 0 10px; border-style: dashed'
            )}
          >
            Standbild aus dem Video …
            <input
              type="file"
              accept="image/*"
              onChange={(e) => this.ltBgFile(e)}
              style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
            />
          </label>
        </div>
        <div style={css(HINT + '; max-width: 400px')}>
          Hintergrund nur für die Vorschau – exportiert wird die Bauchbinde allein. Sie steht über dem unteren
          Rand des 3:4-Ausschnitts, frei von Untertiteln und App-Knöpfen.
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  /** Story-Overlay: a transparent 9:16 PNG for story reportages, with an uploaded coat of arms or logo. */
  renderOverlayTool(): ReactNode {
    const st = this.state,
      o = st.ov
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 500 16px 'Roboto', sans-serif"
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const radios = (label, items, value, pick, cols = 2) => (
      <>
        <div style={css('font-size: 14px; font-weight: 500')}>{label}</div>
        <div
          role="radiogroup"
          aria-label={label}
          style={css(`display: grid; grid-template-columns: repeat(${cols}, 1fr); gap: 6px`)}
        >
          {items.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={value === x.id}
              className="btn"
              onClick={() => pick(x.id)}
              style={btn(value === x.id)}
            >
              {x.name}
            </button>
          ))}
        </div>
      </>
    )
    const text = (id, label, value, key, placeholder) => (
      <>
        <label htmlFor={id} style={css('font-size: 14px; font-weight: 500')}>
          {label}
        </label>
        <input
          id={id}
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => this.setOv({ [key]: e.target.value })}
          style={css(field)}
        />
      </>
    )
    const sales = o.sender === 'sales'
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Story-Overlay für Story-Reportagen</div>
        {radios(
          'Absender',
          [
            { id: 'redaktion', name: 'Redaktion' },
            { id: 'sales', name: 'Sales (Partner)' }
          ],
          o.sender,
          // Sales stories carry the title in the lower third (as the sales team does it).
          (id) => this.setOv({ sender: id, place: id === 'sales' ? 'unten' : 'oben' })
        )}
        {sales ? text('ov-partner', 'Partner', o.partner, 'partner', 'z. B. Kaserne Basel') : null}
        {radios('Aufbau', OV_STYLES, o.style, (id) => this.setOv({ style: id }), 3)}
        <div style={css(HINT)}>{(OV_STYLES.find((x) => x.id === o.style) || OV_STYLES[0]).hint}</div>
        {radios(
          'Lage der Schrift',
          [
            { id: 'oben', name: 'Oben' },
            { id: 'unten', name: 'Unteres Drittel' }
          ],
          o.place || 'oben',
          (id) => this.setOv({ place: id })
        )}
        {text('ov-roof', 'Dachzeile', o.roof, 'roof', 'z. B. Live, Wahlsonntag, Story-Reportage')}
        {o.style !== 'ecke'
          ? text('ov-title', 'Ort oder Thema', o.title, 'title', 'z. B. Rathaus Basel')
          : null}
        {o.style === 'rahmen' && !(sales && o.partner.trim())
          ? text('ov-foot', 'Fusszeile', o.foot, 'foot', 'z. B. Mehr auf bajour.ch')
          : null}
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <div style={css('font-size: 14px; font-weight: 700')}>
            {sales ? 'Logo des Partners' : 'Wappen oder Logo'}
          </div>
          <div style={css(HINT)}>
            {sales
              ? 'Logo des Kunden oder des beworbenen Anlasses, damit klar ist, wo man ist.'
              : 'Zum Beispiel das Wappen von Basel-Stadt oder Basel-Landschaft, damit man sieht, von wo berichtet wird.'}{' '}
            Am besten ein PNG oder SVG mit transparentem Hintergrund. Die Datei bleibt im Browser.
          </div>
          <div style={css('display: flex; flex-wrap: wrap; gap: 6px; align-items: center')}>
            <label
              className="btn"
              style={css(
                BTN_MAIN_SM +
                  '; position: relative; display: inline-flex; align-items: center; justify-content: center; padding: 0 14px'
              )}
            >
              {st.ovEmblemName ? 'Anderes Bild wählen …' : 'Bild hochladen …'}
              <input
                type="file"
                accept="image/png,image/svg+xml,image/webp,image/jpeg,.svg"
                onChange={(e) => this.ovEmblemFile(e)}
                style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
              />
            </label>
            {st.ovEmblemName ? (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  this.ovEmblem = null
                  this.setState({ ovEmblemName: '' })
                }}
                style={css(BTN_OUTLINE + '; padding: 0 12px')}
              >
                Entfernen
              </button>
            ) : null}
          </div>
          {!sales ? (
            <div style={css('display: flex; flex-wrap: wrap; gap: 6px; align-items: center')}>
              <span style={css('font-size: 13px')}>oder:</span>
              {WAPPEN.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  className="btn"
                  aria-pressed={st.ovEmblemName === 'Wappen ' + w.name}
                  onClick={() => this.ovWappen(w.key)}
                  style={css(BTN_OUTLINE + '; padding: 0 10px; min-height: 36px')}
                >
                  {w.name}
                </button>
              ))}
            </div>
          ) : null}
          {st.ovEmblemName ? <div style={css(HINT)}>{'«' + st.ovEmblemName + '»'}</div> : null}
          {radios(
            'Wappen oder Logo',
            [
              { id: 'links', name: 'Links' },
              { id: 'rechts', name: 'Rechts' }
            ],
            o.side,
            (id) => this.setOv({ side: id })
          )}
          {!sales && o.style !== 'ecke' ? (
            <label
              style={css('display: flex; gap: 8px; align-items: center; font-size: 14px; cursor: pointer')}
            >
              <input
                type="checkbox"
                checked={o.logo}
                onChange={(e) => this.setOv({ logo: e.target.checked })}
              />
              Bajour-Logo
            </label>
          ) : null}
        </div>
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <button
            type="button"
            className="btn"
            onClick={() => this.saveOv()}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            Overlay laden (PNG, transparent)
          </button>
          <div role="status" style={css(STATUS)}>
            {st.ovStatus}
          </div>
          <div style={css(HINT)}>
            1080 × 1920 px. In Instagram: Story mit Foto oder Video anlegen, dann das PNG über «Sticker ›
            Foto» darüberlegen und auf volle Grösse ziehen. In Premiere oder CapCut: auf eine Spur über die
            Clips legen.
          </div>
        </div>
      </>
    )
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 10px; align-items: flex-start')}>
        <canvas
          ref={this.ovRef('main')}
          role="img"
          aria-label={'Story-Overlay: ' + [o.roof, o.title].filter(Boolean).join(', ')}
          style={css(
            `display: block; width: ${previewWidth(400, 9, 16)}; aspect-ratio: 9 / 16; height: auto; border-radius: 8px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <div
          role="radiogroup"
          aria-label="Hintergrund der Vorschau"
          style={css('display: flex; flex-wrap: wrap; gap: 6px')}
        >
          {[
            ['karo', 'Transparent'],
            ['dunkel', 'Dunkel'],
            ['hell', 'Hell'],
            ...(this.ovBgImg ? [['bild', 'Foto']] : [])
          ].map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={st.ovBg === id}
              className="btn"
              onClick={() => this.setState({ ovBg: id })}
              style={btn(st.ovBg === id)}
            >
              {name}
            </button>
          ))}
          <label
            className="btn"
            style={css(
              BTN_OUTLINE +
                '; position: relative; display: inline-flex; align-items: center; padding: 0 10px; border-style: dashed'
            )}
          >
            Foto aus der Story …
            <input
              type="file"
              accept="image/*"
              onChange={(e) => this.ovBgFile(e)}
              style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
            />
          </label>
        </div>
        <label style={css('display: flex; gap: 8px; align-items: center; font-size: 14px; cursor: pointer')}>
          <input
            type="checkbox"
            checked={st.ovSafe}
            onChange={(e) => this.setState({ ovSafe: e.target.checked })}
          />
          Redzone zeigen (nur Vorschau, nicht im Export)
        </label>
        <div style={css(HINT + '; max-width: 400px')}>
          Rot: dort legt Instagram Fortschrittsbalken, Profil und Antwortfeld über die Story. Das Overlay
          bleibt innerhalb der gestrichelten Linie. Hintergrund nur für die Vorschau, exportiert wird das
          Overlay allein.
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  /** Raster transitions, a matte for Track Matte Key, and glitches, as videos for Premiere. */
  renderTransitionTool(): ReactNode {
    const st = this.state,
      kind = TR_KINDS.find((k) => k.id === st.trKind) || TR_KINDS[0]
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const group = (label, items, value, onPick, colsN = 2) => (
      <>
        <div style={css('font-size: 14px; font-weight: 500')}>{label}</div>
        <div
          role="radiogroup"
          aria-label={label}
          style={css(`display: grid; grid-template-columns: repeat(${colsN}, 1fr); gap: 6px`)}
        >
          {items.map(([id, name]) => (
            <button
              key={String(id)}
              type="button"
              role="radio"
              aria-checked={value === id}
              className="btn"
              onClick={() => onPick(id)}
              style={btn(value === id)}
            >
              {name}
            </button>
          ))}
        </div>
      </>
    )
    const restart = (patch) => {
      this.trT = 0
      this.setState({ ...patch, trPlay: true })
    }
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Blenden & Glitches im Raster</div>
        {group(
          'Art',
          TR_KINDS.map((k) => [k.id, k.name]),
          st.trKind,
          (id) => restart({ trKind: id }),
          3
        )}
        {st.trKind !== 'glitch'
          ? group(
              'Richtung',
              TR_ORDERS.map((o) => [o.id, o.name]),
              st.trOrder,
              (id) => restart({ trOrder: id })
            )
          : null}
        {st.trKind !== 'maske'
          ? group(
              'Farbe',
              TR_COLORS.map((c) => [c.id, c.name]),
              st.trColor,
              (id) => this.setState({ trColor: id }),
              3
            )
          : null}
        {group(
          'Dauer',
          [
            [0.5, '0,5 s'],
            [1, '1 s'],
            [1.5, '1,5 s']
          ],
          st.trDur,
          (v) => restart({ trDur: v }),
          3
        )}
        {group(
          'Format',
          [
            ['9:16', 'Reel 9:16'],
            ['16:9', 'Quer 16:9']
          ],
          st.trFormat,
          (v) => this.setState({ trFormat: v })
        )}
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #e6c7bb; padding-top: 12px'
          )}
        >
          <button
            type="button"
            className="btn"
            disabled={st.trBusy}
            onClick={() => this.saveTrSequence('mov')}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            {st.trBusy ? 'Wird berechnet …' : 'Video laden (.mov)'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={st.trBusy}
            onClick={() => this.saveTrSequence('zip')}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            Einzelbilder (PNG-Sequenz, ZIP)
          </button>
          <div role="status" style={css(STATUS)}>
            {st.trStatus}
          </div>
          <div style={css(HINT)}>
            {kind.hint} Video mit {LT_FPS} Bildern pro Sekunde, Codec PNG
            {st.trKind === 'maske' ? ', schwarz-weiss' : ', transparenter Hintergrund'}: liest Premiere und
            After Effects, nicht QuickTime Player. Einzelbilder: ZIP entpacken, erstes Bild importieren,
            «Bildsequenz» ankreuzen.
          </div>
        </div>
      </>
    )
    const wide = st.trFormat === '16:9'
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 10px; align-items: flex-start')}>
        <canvas
          ref={this.trRef}
          role="img"
          aria-label={'Vorschau: ' + kind.name}
          style={css(
            `display: block; width: ${wide ? previewWidth(560, 16, 9) : previewWidth(400, 9, 16)}; aspect-ratio: ${wide ? '16 / 9' : '9 / 16'}; height: auto; border-radius: 8px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <div
          style={css(`display: flex; gap: 8px; align-items: center; width: min(100%, ${wide ? 560 : 400}px)`)}
        >
          <button
            type="button"
            className="btn"
            onClick={() => this.setState({ trPlay: !st.trPlay })}
            style={css(BTN_OUTLINE + '; padding: 0 12px; flex: 0 0 auto')}
          >
            {st.trPlay ? 'Pause' : 'Abspielen'}
          </button>
          <input
            ref={(el) => (this.trSlider = el)}
            type="range"
            aria-label="Zeitpunkt"
            min={0}
            max={st.trDur}
            step={1 / LT_FPS}
            defaultValue={0}
            onInput={(e) => {
              this.trT = Number(e.target.value)
              if (st.trPlay) this.setState({ trPlay: false })
            }}
            style={css('flex: 1 1 auto')}
          />
        </div>
        {st.trKind === 'maske' ? (
          <label
            style={css(
              'display: flex; gap: 8px; align-items: center; font-size: 14px; font-weight: 500; cursor: pointer'
            )}
          >
            <input
              type="checkbox"
              checked={st.trMatte}
              onChange={(e) => this.setState({ trMatte: e.target.checked })}
            />
            Maske selbst zeigen (so wird sie exportiert)
          </label>
        ) : null}
        <div style={css(HINT + `; max-width: ${wide ? 560 : 400}px`)}>
          Vorschau mit Platzhaltern «Clip A» und «Clip B». Exportiert wird nur die Blende.
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  /** The two channels: the carousel for social media, and the article's photos for the website. */
  /**
   * The portfolio: the look in every application, drawn live from an example article with the
   * default settings. Nothing here is a stored picture, so it follows every change to the tools.
   */
  renderPortfolio(): ReactNode {
    const st = this.state,
      d = this.deck(),
      it = this.art()
    const H2 = "margin: 0; font: 900 26px 'Roboto', sans-serif; color: #1a1a1a"
    const H3 = "margin: 0; font: 700 16px 'Roboto', sans-serif; color: #770A6A"
    const TXT = 'margin: 0; font-size: 15px; line-height: 1.5; color: #3d3d3d; max-width: 760px'
    const anchor = (title) => 'pf-' + title.toLowerCase().replace(/[^a-z0-9äöü]+/g, '-')
    const section = (title, intro, body) => (
      <section
        id={anchor(title)}
        style={css(
          'display: flex; flex-direction: column; gap: 16px; padding-top: 28px; border-top: 1px solid #e6d8d2'
        )}
      >
        <h2 style={css(H2)}>{title}</h2>
        {intro ? <p style={css(TXT)}>{intro}</p> : null}
        {body}
      </section>
    )
    const item = (title, note, child, width) => (
      <figure
        style={css(
          `margin: 0; display: flex; flex-direction: column; gap: 8px; width: ${width || 'auto'}; max-width: 100%`
        )}
      >
        {child}
        <figcaption style={css('display: flex; flex-direction: column; gap: 2px')}>
          <span style={css(H3)}>{title}</span>
          {note ? <span style={css(HINT)}>{note}</span> : null}
        </figcaption>
      </figure>
    )
    const row = (children) => (
      <div style={css('display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start')}>{children}</div>
    )
    const cv = (ref, aspect, width, label) => (
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        style={css(
          `display: block; width: ${width}; max-width: 100%; aspect-ratio: ${aspect}; height: auto; border-radius: 6px; background: #f2ece8; box-shadow: 0 1px 6px rgba(0,0,0,0.15)`
        )}
      />
    )
    const n = d ? d.photos.length : 0,
      j0 = 0,
      j1 = n > 1 ? 1 : 0,
      // Teaser and link preview crop hard: a picture that is not a portrait suits them better.
      // First photo with a person on it, for the cut-out examples (-1 while the search runs).
      jP = d ? d.photos.findIndex((p) => this.masks && this.masks[p.img]) : -1,
      pending = !!d && d.photos.some((p) => !this.masks || this.masks[p.img] === undefined),
      jWide = d
        ? Math.max(
            0,
            d.photos.findIndex((p, k) => k !== j0 && !p.portrait)
          )
        : 0
    // Animated examples: lower thirds over the example photo, transitions between two photos.
    const ltDur = 4
    const lowerThird = (style) =>
      this.loopRef('lt-' + style, (el, now) => {
        const W = 360,
          H = 640,
          ctx = this.pfSize(el, W, H),
          t = now % (ltDur + 0.8)
        ctx.clearRect(0, 0, W, H)
        this.pfPhoto(ctx, W, H, j0, 'A')
        const pr = LT_PRESETS[0]
        drawLowerThird(
          ctx,
          Math.min(t, ltDur),
          { ...pr, name: 'Vorname Nachname', role: 'Funktion', dur: ltDur, style },
          W,
          H
        )
      })
    const trDur = 1.2
    const transition = (key, tr) =>
      this.loopRef('tr-' + key, (el, now) => {
        const W = 360,
          H = 640,
          ctx = this.pfSize(el, W, H),
          t = now % (trDur + 1.2)
        ctx.clearRect(0, 0, W, H)
        const clip = (c, which) =>
          n > 1 || which === 'A'
            ? this.pfPhoto(c, W, H, which === 'A' ? j0 : j1, which)
            : this.drawDemoClip(c, W, H, which)
        this.composeTr(ctx, W, H, Math.min(t, trDur), { ...tr, dur: trDur }, clip, false)
      })
    // Subtitles: two cues taking turns over the example photo.
    const subtitle = (style) =>
      this.loopRef('sub-' + style, (el, now) => {
        const W = 360,
          H = 640,
          ctx = this.pfSize(el, W, H),
          t = now % 4
        ctx.clearRect(0, 0, W, H)
        this.pfPhoto(ctx, W, H, j0, 'A')
        const pr = LT_PRESETS[0]
        const c = (this.pfSubCv = this.pfSubCv || document.createElement('canvas'))
        c.width = W
        c.height = H
        drawSubtitle(
          c.getContext('2d'),
          t < 2 ? 'So sehen Untertitel im Raster-Look aus' : 'aus Premiere oder Canva übernommen',
          { style, place: 'unten', bg: pr.nameBg, fg: pr.nameFg },
          W,
          H
        )
        ctx.drawImage(c, 0, 0)
      })
    const v = d ? this.vals() : null
    const slides = v ? v.slides.slice(0, 6) : []
    return (
      <div className="bjc" style={css('display: flex; flex-direction: column; gap: 28px')}>
        <div style={css('display: flex; flex-direction: column; gap: 10px')}>
          <p style={css(TXT)}>
            «Basler Rasterfilm» nach Wolfgang Weingart: Fotos werden zu Punktrastern, Schrift steht klar in
            Roboto darauf. Alles auf dieser Seite wird live mit dem aktuellen Stand der Werkzeuge gezeichnet,
            mit den Standard-Einstellungen. Wird am Look etwas justiert, ist es hier sofort sichtbar.
          </p>
          <div style={css('display: flex; flex-wrap: wrap; gap: 10px; align-items: center')}>
            <span style={css('font-size: 14px; color: #3d3d3d')}>
              Beispiel:{' '}
              <b>
                {it && it.loaded ? (it.pre && it.pre !== it.title ? it.pre + ' · ' : '') + it.title : '…'}
              </b>
            </span>
            <button
              type="button"
              className="btn"
              disabled={!st.arts.length}
              onClick={() => this.portfolioPick(((st.pfIdx || 0) + 1) % Math.max(1, st.arts.length))}
              style={css(BTN_OUTLINE + '; padding: 0 14px')}
            >
              Anderes Beispiel
            </button>
            {this.props.publicView ? null : (
              <a
                href="/portfolio"
                target="_blank"
                rel="noopener"
                style={css('font-size: 14px; font-weight: 700')}
              >
                Öffentliche Ansicht (ohne Login) ↗
              </a>
            )}
            <span role="status" style={css(STATUS)}>
              {st.pfStatus || st.listStatus}
            </span>
          </div>
        </div>

        {(() => {
          // Status board: where to find what, what the tests showed, what is still to decide.
          // Plain text, kept by hand: update it when a question is settled.
          const go = (title, label) => (
            <a
              href={'#' + anchor(title)}
              onClick={(e) => {
                e.preventDefault()
                const el = document.getElementById(anchor(title))
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              style={css('color: #770A6A; font-weight: 700')}
            >
              {label || title}
            </a>
          )
          const box = (title, children) => (
            <div
              style={css(
                'flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 8px; background: #FDDDD2; border-radius: 12px; padding: 18px 20px; box-sizing: border-box'
              )}
            >
              <h3 style={css(H3 + '; font-size: 17px')}>{title}</h3>
              {children}
            </div>
          )
          const LI = 'margin: 0 0 6px; font-size: 14px; line-height: 1.45; color: #1a1a1a'
          const list = (items) => (
            <ul style={css('margin: 0; padding-left: 18px')}>
              {items.map((x, i) => (
                <li key={i} style={css(LI)}>
                  {x}
                </li>
              ))}
            </ul>
          )
          return (
            <section
              id="pf-uebersicht"
              style={css(
                'display: flex; flex-direction: column; gap: 16px; padding-top: 28px; border-top: 1px solid #e6d8d2'
              )}
            >
              <h2 style={css(H2)}>{this.props.publicView ? 'Inhalt' : 'Übersicht und offene Fragen'}</h2>
              <nav
                aria-label="Inhalt des Portfolios"
                style={css('display: flex; flex-wrap: wrap; gap: 8px 18px')}
              >
                {[
                  'Grundlagen',
                  'Personen freistellen',
                  'CI im Härtetest',
                  'Freistellen im Härtetest',
                  'Social',
                  'Wiederkehrende Posts',
                  'Sales',
                  'Kurz-News',
                  'Web',
                  'Grafik & Statistik',
                  'Präsentation'
                ].map((t) => (
                  <span key={t} style={css('font-size: 15px')}>
                    {go(t)}
                  </span>
                ))}
              </nav>
              {this.props.publicView ? null : (
                <div style={css('display: flex; flex-wrap: wrap; gap: 16px; align-items: stretch')}>
                  {box(
                    'Neu',
                    list([
                      <>
                        Raster-Stile: neben «Fein» fünf kräftige für alle Bildposts (Grosse Punkte, Plakat,
                        Stufen, Auflösung, Linien). {go('Kurz-News')}: eigenes Foto pro Meldung hochladen.
                      </>,
                      <>
                        {go('Präsentation')}: PowerPoint-Vorlage im Rasterfilm-Look zum Herunterladen, mit
                        Layouts für Titel, Kapitel, Text, Bild, Zahl, Grafik und Zitat.
                      </>,
                      <>
                        {go('Video')}: Foto in Bewegung. Ein Foto im Look als kurzes Video (H.264, .mov) für
                        Reels und Stories: Raster baut sich auf, langsamer Zoom oder wanderndes Fenster.
                      </>,
                      <>
                        {go('Web')}: Porträts für Teamseite, Autorenzeilen und Antworten. Mehrere Fotos auf
                        einmal, freigestellt, gleich zugeschnitten, rund, quadratisch oder 4:5, als ZIP.
                      </>,
                      <>
                        {go('Wiederkehrende Posts')}: Zitat-Kachel mit Porträt im Raster, «Basel in Zahlen»
                        mit aktuellen Werten von data.bs.ch (Rhein, Velos, Wetter, Bevölkerung) und eine
                        Kampagne mit Fortschritt in 100 Punkten («732 von 1000 Members»).
                      </>,
                      <>
                        {go('Wiederkehrende Posts')}: Abstimmungssonntag mit den Resultaten des BFS
                        (VoteInfo), am Abstimmungstag jede Minute aktualisiert; Ja-Anteile mit Komma, Balken
                        im Punktraster, Label frei (z. B. «Wahlsonntag»).
                      </>,
                      <>
                        Formate: Wiederkehrende Posts, Kurz-News und Grafiken auch als Post 3:4, Quadrat und
                        Story 9:16 (ohne Text in Instagrams Leisten); das Carousel auch in 3:4; die Bauchbinde
                        auch 16:9.
                      </>,
                      <>
                        {go('Social', 'Untertitel')}: Untertitel aus Premiere oder Canva (.srt, .vtt) im
                        Raster-Look, Texte korrigierbar, Vorschau über dem eigenen Video, Export als
                        transparentes Video oder als bereinigte .srt-Datei. Wahlsonntag: Majorzwahlen in
                        Basel-Stadt automatisch von data.bs.ch.
                      </>,
                      <>
                        Neue Reiter: Social (Posts, Story & Reel), Web und Video (Bauchbinde, Blenden &
                        Glitches für Premiere); Werkzeuge in Gruppen, unter den Knöpfen steht, was im
                        gewählten Werkzeug steckt.
                      </>,
                      <>
                        {go('Social')}: Story-Overlay 9:16 mit transparentem Hintergrund für Story-Reportagen,
                        mit hochgeladenem Wappen oder Logo, für Redaktion und Sales. Bauchbinden, Blenden und
                        Glitches als Video (.mov mit Transparenz) statt nur als Einzelbilder.
                      </>,
                      <>
                        {go('Grafik & Statistik')}: Excel, CSV, PDF und Bilder von Grafiken werden ohne KI im
                        Browser gelesen (Texterkennung). Mehrere Werte lassen sich hervorheben, je in Pink,
                        Schwarz oder Hell.
                      </>,
                      <>
                        {go('Kurz-News')}: Wochenrückblick als Carousel oder eine Meldung als Karte, Texte
                        direkt aus bajour.ch. Im Generator unter Social › Kurz-News.
                      </>,
                      <>
                        {go('Grafik & Statistik')}: Diagramme im Raster-Look (Balken, Säulen, Linie, Ring,
                        Punkteraster, grosse Zahl), fürs Web und dieselben Daten für Social. Zahlen eintippen,
                        aus Excel einfügen oder aus einem Bild oder PDF auslesen lassen.
                      </>,
                      <>
                        Slide-Editor: Das grobe Fenster lässt sich in der Vorschau verschieben, in der Grösse
                        ändern und auf «Ungerastert» stellen.
                      </>,
                      <>
                        {go('Wiederkehrende Posts')}: Abstimmungssonntag, Kulturtipp und «Bajour, was lauft?»
                        im neuen Look statt in Adobe Express. Im Generator unter Social › Wiederkehrende
                        Posts.
                      </>,
                      <>
                        {go('Sales')}: dieselben Formate im Partner-Grün, mit «präsentiert von …» auf jeder
                        Slide. Im Werkzeug unter «Absender».
                      </>,
                      <>
                        {go('Personen freistellen')}: fünf Varianten. «Person fein» hat jetzt einen weichen
                        Übergang: Der Raster wird vom Umriss nach aussen schrittweise gröber.
                      </>,
                      <>
                        {go('CI im Härtetest')} und {go('Freistellen im Härtetest')}: echte bajour-Fotos, wo
                        es trägt und wo es hakt.
                      </>,
                      <>Rasterfilm in echten Farben, Raster nach Einstellungsgrösse, Titel ohne Umrandung.</>
                    ])
                  )}
                  {box(
                    'Was der Härtetest zeigt',
                    list([
                      'Trägt: kräftige Farben, Muster, klare Silhouetten, Nahaufnahmen, Architektur.',
                      'Das grobe Fenster landet bei Porträts oft auf dem Gesicht und verdeckt es.',
                      'In «Rasterfilm (echte Farben)» kann ein Gesicht im Fenster doppelt erscheinen.',
                      'Nachtbilder saufen ab, nur die Palette hält sie zusammen. Helle Bilder wirken blass.',
                      'Grafiken mit Text im Bild werden unleserlich und sollten «Original behalten».',
                      'Freistellen: stark bei Porträts und Personen vor unruhigem Grund. Unsicher bei Masken und Kostümen, Gruppen, Totalen, Nahaufnahmen, einzelnen Händen und Grafiken.'
                    ])
                  )}
                  {box(
                    'Zu entscheiden',
                    list([
                      'Grobes Fenster bei Porträts automatisch von Gesichtern fernhalten?',
                      'Dunkle Bilder automatisch in der Palette zeigen?',
                      'Freistellen: «Person fein» als Standard, sobald ein Mensch erkannt wird? Bei Gruppen, Totalen und Nahaufnahmen weglassen? Welche der fünf Varianten bleiben?',
                      'Sales: eigene Formate (z. B. Event-Ankündigung, Jubiläum) oder reichen die drei Serien? Neben Grün eine zweite Farbe?',
                      'Bauchbinde als .mogrt mit anpassbarem Text: Gibt es After Effects im Team?',
                      'Soll das Portfolio auch ohne Login sichtbar sein?',
                      'Weitere Vorlagen nach Artikelarten (Auswertung der letzten 600 Artikel; Kurz-News ist gebaut): «Basler*in des Tages» als Porträt (täglich), «Das Nützliche zum Schluss» als Tipp-Karte, «Fan der Woche», Listen und Tipps (eine Slide pro Ort mit Adresse), Gastro-Eröffnungen, Kolumnen, «Stelle frei». Welche zuerst?'
                    ])
                  )}
                </div>
              )}
            </section>
          )
        })()}

        {section(
          'Grundlagen',
          'Fünf Farben, eine Schrift, ein Raster. Personen werden feiner gerastert als ihre Umgebung, damit sie erkennbar bleiben.',
          <>
            {row(
              PF_COLORS.map((c) => (
                <div key={c.c} style={css('display: flex; flex-direction: column; gap: 6px; width: 150px')}>
                  <div
                    style={css(
                      `height: 90px; border-radius: 6px; background: ${c.c}; border: 1px solid #e6d8d2`
                    )}
                  />
                  <span style={css(H3)}>{c.name}</span>
                  <span style={css(HINT)}>
                    {c.c} · {c.role}
                  </span>
                </div>
              ))
            )}
            {row(
              <>
                <div style={css('display: flex; flex-direction: column; gap: 4px; min-width: 260px')}>
                  <span style={css("font: 900 44px/1.05 'Roboto', sans-serif; color: #770A6A")}>
                    Roboto Black
                  </span>
                  <span style={css(HINT)}>Titel, Namen, Fragen – 900</span>
                </div>
                <div style={css('display: flex; flex-direction: column; gap: 4px; min-width: 260px')}>
                  <span style={css("font: 500 26px/1.3 'Roboto', sans-serif; color: #1a1a1a")}>
                    Roboto Medium für Text, Funktionen und Dachzeilen
                  </span>
                  <span style={css(HINT)}>Lauftext auf Slides, Bauchbinden – 500</span>
                </div>
              </>
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Ein Foto, sechs Raster-Stile</h3>
            {d && n
              ? row(
                  RASTER_STYLES.map((x) =>
                    item(
                      x.name,
                      x.hint,
                      cv(
                        this.simRef('pf-style-' + x.id, {
                          j: j0,
                          css: 540,
                          aspect: 4 / 5,
                          look: 'farbraster',
                          style: x.id
                        }),
                        '4 / 5',
                        '300px',
                        x.name
                      ),
                      '300px'
                    )
                  )
                )
              : null}
            <h3 style={css(H3 + '; font-size: 18px')}>Ein Foto, vier Bildfarben</h3>
            {d && n
              ? row(
                  [
                    ['aus', 'Original', 'zum Vergleich'],
                    ['farbraster', 'Farbraster', 'Standard: Punkte in den Farben des Fotos'],
                    ['film', 'Rasterfilm', 'Feines Raster, grobes Fenster, Moiré – in den echten Farben'],
                    ['palette', 'Rasterfilm (Palette)', 'Derselbe Film in den Bajour-Farben'],
                    ['overlay', 'Foto + Overlay', 'Punktraster in einer Farbe über dem Foto']
                  ].map(([look, name, note]) =>
                    item(
                      name,
                      note,
                      cv(
                        this.simRef('pf-' + look, { j: j0, css: 300, aspect: 4 / 5, look }),
                        '4 / 5',
                        '300px',
                        name
                      ),
                      '300px'
                    )
                  )
                )
              : null}
          </>
        )}

        {section(
          'Personen freistellen',
          'Das Tool erkennt Menschen im Foto und schneidet sie entlang ihres Umrisses aus. Dann kann der Raster Person und Hintergrund verschieden behandeln. Einzustellen unter «Gestaltung», bei den Raster-Einstellungen. Die Erkennung läuft im Browser, kein Bild verlässt den Rechner.',
          d && n ? (
            jP >= 0 ? (
              row(
                CUT_STYLES.map((c) =>
                  item(
                    c.name,
                    c.hint,
                    cv(
                      this.simRef('pf-cut-' + c.id, {
                        j: jP,
                        css: 240,
                        aspect: 4 / 5,
                        look: 'farbraster',
                        cut: c.id
                      }),
                      '4 / 5',
                      '240px',
                      'Freistellen: ' + c.name
                    ),
                    '240px'
                  )
                )
              )
            ) : (
              <p style={css(TXT)}>
                {pending
                  ? 'Personen werden gesucht …'
                  : 'In diesem Beispielartikel ist auf keinem Foto ein Mensch. Wähle oben «Anderes Beispiel».'}
              </p>
            )
          ) : null
        )}

        {this.lookCases().length
          ? section(
              'CI im Härtetest',
              'Echte Fotos aus bajour-Artikeln in den drei Bildfarben des Looks: Farbraster (Standard), Rasterfilm in echten Farben und Rasterfilm in der Palette. Wo der Look trägt und wo er an Grenzen kommt.',
              [
                ['gut', 'Trägt'],
                ['unklar', 'Hier wird es schwierig']
              ].map(([v, label]) => {
                const cases = this.lookCases().filter((c) => c.verdict === v && this.imgs[c.img] !== false)
                if (!cases.length) return null
                return (
                  <div key={v} style={css('display: flex; flex-direction: column; gap: 14px')}>
                    <h3 style={css(H3 + '; font-size: 18px')}>{label}</h3>
                    {row(
                      cases.map((c) => {
                        const ph = this.casePhoto(c)
                        const pic = (look, name) =>
                          cv(
                            this.simRef('pf-look-' + look + '-' + c.img, {
                              photo: ph,
                              css: 170,
                              aspect: 4 / 5,
                              look,
                              cut: 'aus',
                              full: true
                            }),
                            '4 / 5',
                            '170px',
                            name + ': ' + c.title
                          )
                        return (
                          <figure
                            key={c.img}
                            style={css(
                              'margin: 0; display: flex; flex-direction: column; gap: 8px; width: 534px; max-width: 100%'
                            )}
                          >
                            <div style={css('display: flex; gap: 12px')}>
                              {pic('farbraster', 'Farbraster')}
                              {pic('film', 'Rasterfilm echt')}
                              {pic('palette', 'Rasterfilm Palette')}
                            </div>
                            <figcaption style={css('display: flex; flex-direction: column; gap: 4px')}>
                              <span style={css(H3)}>{c.title}</span>
                              <span style={css(HINT)}>{c.note}</span>
                              <a
                                href={'https://bajour.ch/a/' + c.slug}
                                target="_blank"
                                rel="noreferrer"
                                style={css(HINT + '; color: #770A6A')}
                              >
                                Zum Artikel
                              </a>
                            </figcaption>
                          </figure>
                        )
                      })
                    )}
                  </div>
                )
              })
            )
          : null}

        {this.cutCases().length
          ? section(
              'Freistellen im Härtetest',
              'Echte Fotos aus bajour-Artikeln, links im normalen Look, rechts mit «Person fein». Wo es gut klappt und wo es noch hakt.',
              [
                ['gut', 'Klappt gut'],
                ['unklar', 'Noch unklar']
              ].map(([v, label]) => {
                // A photo that does not load (deleted, moved) drops out instead of leaving an empty card.
                const cases = this.cutCases().filter((c) => c.verdict === v && this.imgs[c.img] !== false)
                if (!cases.length) return null
                return (
                  <div key={v} style={css('display: flex; flex-direction: column; gap: 14px')}>
                    <h3 style={css(H3 + '; font-size: 18px')}>{label}</h3>
                    {row(
                      cases.map((c) => {
                        const ph = this.casePhoto(c),
                          m = this.masks ? this.masks[c.img] : undefined
                        const pic = (cut) =>
                          cv(
                            this.simRef('pf-case-' + cut + '-' + c.img, {
                              photo: ph,
                              css: 200,
                              aspect: 4 / 5,
                              look: 'farbraster',
                              cut
                            }),
                            '4 / 5',
                            '200px',
                            (cut === 'aus' ? 'Normaler Look: ' : 'Person fein: ') + c.title
                          )
                        return (
                          <figure
                            key={c.img}
                            style={css(
                              'margin: 0; display: flex; flex-direction: column; gap: 8px; width: 412px; max-width: 100%'
                            )}
                          >
                            <div style={css('display: flex; gap: 12px')}>
                              {pic('aus')}
                              {pic('fein')}
                            </div>
                            <figcaption style={css('display: flex; flex-direction: column; gap: 4px')}>
                              <span style={css(H3)}>{c.title}</span>
                              <span style={css(HINT)}>{c.note}</span>
                              <span style={css(HINT)}>
                                {m === undefined
                                  ? 'Personen werden gesucht …'
                                  : m === null
                                    ? 'Erkennung: kein Mensch gefunden.'
                                    : 'Erkennung: Mensch gefunden.'}{' '}
                                <a
                                  href={'https://bajour.ch/a/' + c.slug}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={css('color: #770A6A')}
                                >
                                  Zum Artikel
                                </a>
                              </span>
                            </figcaption>
                          </figure>
                        )
                      })
                    )}
                  </div>
                )
              })
            )
          : null}

        {section(
          'Social',
          'Carousels aus dem Artikel, Reel-Titelbilder im 3:4-sicheren Bereich und Story-Overlays. Dazu aus dem Reiter Video: animierte Bauchbinden, Blenden und Glitches und Untertitel für Reels, TikToks und Videos.',
          <>
            <h3 style={css(H3 + '; font-size: 18px')}>Instagram-Carousel</h3>
            {row(
              slides.map((s, i) => item('Slide ' + (i + 1), '', cv(s.ref, s.ratio, '220px', s.aria), '220px'))
            )}
            {row(
              <>
                {d
                  ? item(
                      'Reel-Titelbild 9:16',
                      'Titel und Dachzeile im 3:4-Ausschnitt des Profilrasters',
                      cv(this.reelRef, '9 / 16', '220px', 'Reel-Titelbild'),
                      '220px'
                    )
                  : null}
              </>
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Bauchbinden (animiert)</h3>
            {row(
              LT_STYLES.map((ls) =>
                item(
                  ls.name,
                  ls.hint,
                  cv(lowerThird(ls.id), '9 / 16', '200px', 'Bauchbinde ' + ls.name),
                  '200px'
                )
              )
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Story-Overlay (transparent)</h3>
            {row(
              OV_STYLES.map((os) =>
                item(
                  os.name,
                  os.hint,
                  cv(
                    this.ovRef('pf-' + os.id, {
                      ...newOverlay(),
                      style: os.id,
                      ...(os.id === 'rahmen'
                        ? { sender: 'sales', partner: 'Partner', title: 'Festival', place: 'unten' }
                        : {})
                    }),
                    '9 / 16',
                    '200px',
                    'Story-Overlay ' + os.name
                  ),
                  '200px'
                )
              )
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Blenden & Glitches</h3>
            {row(
              <>
                {item(
                  'Punktblende',
                  'Deckt zu, Schnitt in der Mitte, gibt frei',
                  cv(
                    transition('blende', { kind: 'blende', order: 'mitte', color: '#FF0D63' }),
                    '9 / 16',
                    '200px',
                    'Punktblende'
                  ),
                  '200px'
                )}
                {item(
                  'Raster-Maske',
                  'Das nächste Bild erscheint durch die Punkte',
                  cv(
                    transition('maske', { kind: 'maske', order: 'diagonal', color: '#FF0D63' }),
                    '9 / 16',
                    '200px',
                    'Raster-Maske'
                  ),
                  '200px'
                )}
                {item(
                  'Raster-Glitch',
                  'Kurze Störung aus Punkt- und Pixelbändern',
                  cv(
                    transition('glitch', { kind: 'glitch', order: 'links', color: 'mix' }),
                    '9 / 16',
                    '200px',
                    'Raster-Glitch'
                  ),
                  '200px'
                )}
              </>
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Untertitel</h3>
            {row(
              <>
                {SUB_STYLES.map((x) =>
                  item(
                    x.name,
                    x.hint,
                    cv(subtitle(x.id), '9 / 16', '200px', 'Untertitel: ' + x.name),
                    '200px'
                  )
                )}
              </>
            )}
            <h3 style={css(H3 + '; font-size: 18px')}>Foto in Bewegung</h3>
            {row(
              <>
                {MOTION_STYLES.filter((x) => x.id !== 'fenster').map((x) =>
                  item(
                    x.name,
                    x.hint,
                    cv(
                      this.loopRef('pf-motion-' + x.id, (el, now) => {
                        const ctx = this.pfSize(el, 216, 384)
                        const d2 = this.deck()
                        const ph = d2 && d2.photos[x.id === 'zoom' ? j1 : j0]
                        this.drawMotionFrame(
                          ctx,
                          216,
                          384,
                          (now % 4) / 3.4,
                          ph ? { ...ph, full: true } : null,
                          x.id
                        )
                      }),
                      '9 / 16',
                      '200px',
                      'Foto in Bewegung: ' + x.name
                    ),
                    '200px'
                  )
                )}
              </>
            )}
          </>
        )}

        {d && n
          ? (() => {
              // Example posts with placeholder content and the example article's photos.
              const ph = d.photos
              const ev = (title, day, photo, text) => ({
                title,
                day,
                photo,
                text,
                when: 'Samstag, 18 bis 20 Uhr',
                where: 'Ort, Adresse',
                price: 'Eintritt frei'
              })
              const posts = {
                abstimmung: {
                  ...newSeriesPost('abstimmung'),
                  sub: 'Beispielwerte',
                  photo: jWide,
                  votes: [
                    {
                      heading: 'Basel-Stadt',
                      rows: [
                        { title: '«Vorlage A»', yes: '38,4' },
                        { title: '«Vorlage B»', yes: '55,1' },
                        { title: '«Vorlage C»', yes: '61,7' }
                      ]
                    },
                    {
                      heading: 'Schweiz',
                      rows: [
                        { title: '«Vorlage D»', yes: '45,2' },
                        { title: '«Vorlage E»', yes: '70,9' }
                      ]
                    }
                  ]
                },
                // Placeholder names: no real candidates in an example.
                wahl: {
                  ...newSeriesPost('wahl'),
                  sub: 'Beispielwerte',
                  photo: jWide,
                  races: [
                    {
                      heading: 'Regierungsrat, 2. Wahlgang',
                      mode: 'duell',
                      unit: 'prozent',
                      note: 'Stimmbeteiligung 41 %',
                      candidates: [
                        { name: 'Kandidatin A', party: 'Partei X', value: '51,3', photo: -1 },
                        { name: 'Kandidat B', party: 'Partei Y', value: '48,7', photo: -1 }
                      ]
                    },
                    {
                      heading: 'Ersatzwahl Gemeinderat',
                      mode: 'gewaehlt',
                      unit: 'stimmen',
                      note: 'Absolutes Mehr: 4’210',
                      candidates: [
                        { name: 'Kandidatin C', party: 'Partei Z', value: '5’128', photo: -1 },
                        { name: 'Kandidat D', party: 'Partei X', value: '3’311', photo: -1 }
                      ]
                    }
                  ]
                },
                kulturtipp: {
                  ...newSeriesPost('kulturtipp'),
                  title: '«Name des Anlasses»',
                  sub: 'Heute',
                  photo: j1,
                  events: [
                    ev(
                      'Ausstellung im Kunstraum',
                      '',
                      j0,
                      'Zwei, drei Sätze zum Anlass: was es zu sehen gibt, für wen es sich lohnt und was man nicht verpassen sollte.'
                    )
                  ]
                },
                waslauft: {
                  ...newSeriesPost('waslauft'),
                  photo: j0,
                  events: [
                    ev('Konzert im Münster', 'Freitag', j1, 'Ein Satz, warum man hingehen sollte.'),
                    ev('Filmfestival', 'Ganzes Wochenende', jWide, 'Ein Satz, warum man hingehen sollte.'),
                    ev('Weihnachtsmarkt', 'Samstag', -1, 'Ein Anlass ohne Foto: der Text bekommt mehr Platz.')
                  ]
                },
                // Placeholder speakers: no real person is quoted in an example.
                zitat: {
                  ...newSeriesPost('zitat'),
                  quotes: [
                    {
                      text: 'Ein Zitat aus dem Artikel, das neugierig macht und für sich allein steht.',
                      name: 'Vorname Nachname',
                      role: 'Funktion oder Quartier',
                      photo: j1
                    },
                    {
                      text: 'Ohne Porträt steht das Zitat gross auf der Fläche, die Punkte wachsen am Rand.',
                      name: 'Vorname Nachname',
                      role: 'Funktion',
                      photo: -1
                    }
                  ]
                },
                zahlen: {
                  ...newSeriesPost('zahlen'),
                  sub: 'Beispielwerte',
                  photo: jWide,
                  facts: [
                    {
                      value: '7,9',
                      unit: '°C',
                      label: 'So warm ist der Rhein',
                      text: 'Gemessen am Montag um 15.30 Uhr.',
                      source: 'data.bs.ch, Amt für Umwelt und Energie'
                    },
                    {
                      value: '54’031',
                      unit: 'Velos',
                      label: 'Velos an der Zählstelle Wettsteinbrücke in einer Woche',
                      text: 'Die Zählstelle mit den meisten Velos, beide Richtungen.',
                      source: 'data.bs.ch'
                    },
                    {
                      value: '212’379',
                      unit: '',
                      label: 'So viele Menschen wohnen in Basel-Stadt',
                      text: 'Stand Ende Oktober.',
                      source: 'data.bs.ch, Statistisches Amt'
                    }
                  ]
                },
                kampagne: {
                  ...newSeriesPost('kampagne'),
                  photo: j0,
                  sub: 'Werde Member',
                  campaign: {
                    current: '732',
                    target: '1000',
                    unit: 'Members',
                    heading: 'Unser Ziel',
                    text: 'Beispieltext: wofür die Kampagne Geld sammelt und was mit dem Ziel möglich wird.'
                  }
                }
              }
              const strip = (key, post, count) =>
                row(
                  seriesSlides(post)
                    .slice(0, count)
                    .map((sl, i) =>
                      item(
                        i === 0 ? 'Titel' : sl.type === 'cta' ? 'Schluss' : 'Slide ' + (i + 1),
                        '',
                        cv(
                          this.seriesRef('pf-' + key + '-' + i, {
                            post,
                            photos: ph,
                            slide: sl,
                            format: '45'
                          }),
                          '4 / 5',
                          '220px',
                          'Serien-Post ' + key + ', Slide ' + (i + 1)
                        ),
                        '220px'
                      )
                    )
                )
              const sales = {
                ...posts.kulturtipp,
                sender: 'sales',
                partner: 'Name der Partnerin',
                title: 'Ein neues Zuhause für Basel-Fans',
                sub: 'Eröffnung am Samstag'
              }
              return (
                <>
                  {section(
                    'Wiederkehrende Posts',
                    'Wiederkehrende Grafik-Posts, bisher in Adobe Express: Abstimmungssonntag, Wahlsonntag, Kulturtipp und «Bajour, was lauft?», neu auch Zitat-Kacheln, «Basel in Zahlen» (aktuelle Werte von data.bs.ch) und der Fortschritt einer Member-Kampagne. Im Generator unter Social › Wiederkehrende Posts, Inhalte von Hand (beim Abstimmungssonntag vom BFS, beim Wahlsonntag für Basel-Stadt von data.bs.ch), Fotos zum Hochladen. Texte hier sind Platzhalter.',
                    SERIES.map((x) => (
                      <div key={x.id} style={css('display: flex; flex-direction: column; gap: 12px')}>
                        <h3 style={css(H3 + '; font-size: 18px')}>{x.name}</h3>
                        {strip(x.id, { ...posts[x.id], sender: 'redaktion', partner: '' }, 5)}
                      </div>
                    ))
                  )}
                  {section(
                    'Sales',
                    'Partner-Posts des Sales-Teams: dieselben Formate und derselbe Raster, aber im Partner-Grün statt in Aubergine und Pink, mit «präsentiert von …» auf jeder Slide. So ist bezahlter Inhalt auf einen Blick vom redaktionellen zu unterscheiden.',
                    strip('sales', sales, 3)
                  )}
                </>
              )
            })()
          : null}

        {section(
          'Web',
          'Auf bajour.ch: jedes Foto im Artikel im Look, Titelbilder für die «Frage des Tages», Porträts, Teaser und Linkvorschau.',
          d && n ? (
            <>
              {row(
                <>
                  {item(
                    'Foto im Artikel',
                    'Ganzes Bild, eigene Proportionen, Gesichter feiner',
                    cv(this.webRef(j0), 'auto', '460px', 'Artikelfoto im Look'),
                    '460px'
                  )}
                  {item(
                    'Titelbild «Frage des Tages»',
                    '3:2, Frage mittig auf dem gerasterten Foto',
                    cv(this.fdtRef, '3 / 2', '460px', 'Titelbild Frage des Tages'),
                    '460px'
                  )}
                </>
              )}
              {row(
                <>
                  {[0, 1, 2, 4]
                    .map((k) => this.cutCases()[k])
                    .filter(Boolean)
                    .map((c, k) =>
                      item(
                        k === 0 ? 'Porträts' : '',
                        k === 0 ? 'Freigestellt, auf Kopf und Schultern zugeschnitten, rund' : '',
                        cv(
                          this.portraitRef({ ...this.casePhoto(c), zoom: 1 }),
                          '1 / 1',
                          '200px',
                          'Porträt im Look'
                        ),
                        '200px'
                      )
                    )}
                </>
              )}
              {row(
                <>
                  {item(
                    'Teaser 3:2',
                    'Startseite und Übersichten',
                    cv(
                      this.simRef('pf-teaser', { j: jWide, css: 360, aspect: 1.5, look: 'farbraster' }),
                      '3 / 2',
                      '360px',
                      'Teaser'
                    ),
                    '360px'
                  )}
                  {item(
                    'Linkvorschau 1.91:1',
                    'Geteilte Links in Messengern und Social Media',
                    cv(
                      this.simRef('pf-og', { j: jWide, css: 460, aspect: 1.91, look: 'farbraster' }),
                      '1.91 / 1',
                      '460px',
                      'Linkvorschau'
                    ),
                    '460px'
                  )}
                </>
              )}
            </>
          ) : null
        )}
        {section(
          'Präsentation',
          'Eine PowerPoint-Vorlage im selben Look: Titel, Kapitel, Text, Bild und Text, grosse Zahl, Grafik, Zitat und Schluss, mit Logo und Punktraster in den Layouts und den Bajour-Farben als Designfarben. Schrift Roboto (gratis bei Google Fonts). Fotos vorher im Generator rastern und als PNG einfügen.',
          <a
            href="/vorlagen/bajour-praesentation.pptx"
            download
            className="btn"
            style={css(
              BTN_MAIN +
                '; display: inline-flex; align-items: center; padding: 0 18px; text-decoration: none; align-self: flex-start'
            )}
          >
            PowerPoint-Vorlage herunterladen (.pptx)
          </a>
        )}
        {section(
          'Kurz-News',
          'Die Kurz-News von bajour.ch (rund vier am Tag, meist ohne Bild) als Wochenrückblick: Titelslide mit dem Datum, eine Slide pro Meldung, Schluss mit «Link in Bio». Oder eine einzelne Meldung als Karte. Texte direkt aus dem Artikel, ohne KI. Im Generator unter Social › Kurz-News. Hier die aktuelle Woche.',
          st.newsList.length ? (
            <div style={css('display: flex; flex-wrap: wrap; gap: 16px')}>
              {newsSlides('woche', pickedNews(st.newsList, lastWeek(st.newsList, new Date())))
                .slice(0, 5)
                .map((sl, k) => (
                  <Fragment key={k}>
                    {cv(this.newsRef('pf-' + k, sl), '4 / 5', '220px', newsAlt(sl))}
                  </Fragment>
                ))}
            </div>
          ) : (
            <p style={css(TXT)}>{st.newsStatus || 'Kurz-News werden geladen …'}</p>
          )
        )}
        {section(
          'Grafik & Statistik',
          'Diagramme im Raster-Look, vor allem fürs Web und in denselben Daten für Social. Balken und Säulen aus Punkten, die zum Ende hin wachsen, Linien als Punktketten, Anteile als Ring oder 100er-Punkteraster. Daten eintippen, aus Excel einfügen oder aus einer bestehenden Grafik, Tabelle oder einem PDF von Claude auslesen und übertragen lassen. Im Generator unter Web oder Social › Grafik & Statistik. Die Zahlen hier sind Beispieldaten.',
          <div style={css('display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start')}>
            {CHART_EXAMPLES.map((x) => {
              const f = CHART_FORMATS.find((q) => q.id === x.format) || CHART_FORMATS[0]
              const w = f.w > f.h ? '460px' : '260px'
              return (
                <Fragment key={x.key}>
                  {item(
                    x.title,
                    chartAlt(x.chart),
                    cv(
                      this.chartRef('pf-' + x.key, {
                        chart: x.chart,
                        format: x.format,
                        bg: x.bg,
                        logo: true
                      }),
                      f.w + ' / ' + f.h,
                      w,
                      x.title
                    ),
                    w
                  )}
                </Fragment>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  renderChannels(): ReactNode {
    const tab = (id, name, sub) => {
      const on = (this.state.channel || 'social') === id
      return (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={on}
          className="btn"
          onClick={() => this.setState({ channel: id, editKey: null })}
          style={css(
            `flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 16px; border: none; border-bottom: 4px solid ${on ? '#FF0D63' : 'transparent'}; background: transparent; color: ${on ? '#770A6A' : '#6b5f5a'}; font: 900 18px 'Roboto', sans-serif; cursor: pointer; text-align: left`
          )}
        >
          {name}
          <span className="bjc-tabsub" style={css('font: 500 12px Roboto, sans-serif; color: #3d3d3d')}>
            {sub}
          </span>
        </button>
      )
    }
    return (
      <div
        role="tablist"
        aria-label="Kanal"
        className="bjc-channels"
        style={css('display: flex; gap: 8px; border-bottom: 1px solid #e6d8d2')}
      >
        {tab('social', 'Social', 'Posts, Stories und Reels')}
        {tab('web', 'Web', 'Bilder für bajour.ch')}
        {tab('video', 'Video', 'Bauchbinden, Blenden, Untertitel')}
        {tab('portfolio', 'Portfolio', 'So sieht der neue Look aus')}
      </div>
    )
  }

  /** «Foto in Bewegung»: the photos to choose from, the article's first, then uploads. */
  motionPhotos() {
    const d = this.deck()
    return [...(d ? d.photos.map((p) => ({ ...p, full: true })) : []), ...(this.state.motionUploads || [])]
  }
  motionPhoto() {
    const all = this.motionPhotos()
    return all.find((p) => p.img === this.state.motionPick) || all[0] || null
  }
  /**
   * One frame at time t (0 … 1) of the clip, W × H. The raster is the editor's look; its cell is
   * fixed in pixels of the frame, so zooming makes the raster finer, never coarser.
   */
  drawMotionFrame(ctx, W, H, t, photo, style) {
    const st = this.state
    ctx.fillStyle = st.paper
    ctx.fillRect(0, 0, W, H)
    const img = photo ? this.ready(this.imgs[photo.img]) : null
    if (!img) {
      if (photo) this.loadImg(photo.img)
      return
    }
    const fr = this.frame(img, true),
      on = this.onRegs(photo),
      f0 = on[0]
    const fx = f0 ? f0.x + f0.w / 2 : 0.5,
      fy = f0 ? f0.y + f0.h / 2 : 0.45
    const base = this.cropRect(fr, fx, fy, 1, W / H)
    const unit = Math.min(W, H) / 1080
    const cell0 = st.autoCell ? st.cell * this.shotFactor(photo) : st.cell
    const fixedCell = Math.max(1.5, Math.round(cell0 * unit * 100) / 100)
    const ph = { ...photo, full: true }
    const layer = (rect, o) => {
      const regs = this.mapRegions(on, rect)
      return this.rasterLayer(
        ph,
        rect,
        W,
        H,
        'weingart',
        regs,
        regs.length ? 'ort' : 'aus',
        false,
        'motion',
        {
          fixedCell,
          ...o
        }
      )
    }
    if (style === 'zoom') {
      const zr = zoomRect(base, t, (fx - base.x) / base.w, (fy - base.y) / base.h)
      ctx.putImageData(layer(zr, { noCache: true }), 0, 0)
    } else if (style === 'fenster') {
      // Exactly one window (no face windows), placed by hand on its path.
      const data = this.rasterLayer(ph, base, W, H, 'weingart', [], 'collage', false, 'motion', {
        fixedCell,
        noCache: true,
        win: windowAt(t, W / H)
      })
      ctx.putImageData(data, 0, 0)
    } else {
      // «aufbau»: the finished picture once, shown through dots that grow in a wave.
      const key = [
        photo.img,
        W,
        H,
        fixedCell,
        st.ink1,
        st.ink2,
        st.paper,
        st.seed,
        st.colorMode,
        st.ocol,
        st.oalpha
      ].join('|')
      if (!this.motionBase || this.motionBase.key !== key) {
        const cv = document.createElement('canvas')
        cv.width = W
        cv.height = H
        cv.getContext('2d').putImageData(layer(base, {}), 0, 0)
        this.motionBase = { key, cv }
      }
      const g = Math.max(fixedCell * 3, Math.min(W, H) / 22)
      const cols = Math.ceil(W / g),
        rows = Math.ceil(H / g)
      if (t >= 0.75) ctx.drawImage(this.motionBase.cv, 0, 0)
      else {
        ctx.save()
        ctx.beginPath()
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const r = revealRadius(i, j, cols, rows, t) * g * 0.72
            if (r < 0.5) continue
            ctx.moveTo((i + 0.5) * g + r, (j + 0.5) * g)
            ctx.arc((i + 0.5) * g, (j + 0.5) * g, r, 0, Math.PI * 2)
          }
        ctx.clip()
        ctx.drawImage(this.motionBase.cv, 0, 0)
        ctx.restore()
      }
    }
    if (photo.credit && st.motionCredit !== false)
      this.credit(ctx, photo, W, H - Math.round(40 * unit), Math.round(40 * unit))
  }
  motionRef = (el) => {
    this.motionEl = el
    if (this.motionRaf) cancelAnimationFrame(this.motionRaf)
    this.motionRaf = 0
    if (!el) return
    let last = 0
    const tick = (now) => {
      this.motionRaf = requestAnimationFrame(tick)
      if (now - last < 1000 / MOTION_FPS) return
      last = now
      const st = this.state,
        fmt = motionFormat(st.motionFormat || '916')
      // The preview at about a third of the size, the same picture as the export.
      const k = fmt.w > fmt.h ? 0.25 : 0.3
      const W = Math.round(fmt.w * k),
        H = Math.round(fmt.h * k)
      if (el.width !== W || el.height !== H) {
        el.width = W
        el.height = H
      }
      const dur = (st.motionSec || 5) * 1000
      this.drawMotionFrame(
        el.getContext('2d'),
        W,
        H,
        (now % (dur + 600)) / dur,
        this.motionPhoto(),
        st.motionStyle || 'aufbau'
      )
    }
    this.motionRaf = requestAnimationFrame(tick)
  }
  motionUpload(e) {
    this.takeUpload(e, (p) =>
      this.setState((s) => ({ motionUploads: (s.motionUploads || []).concat([p]), motionPick: p.img }))
    )
  }
  /** Encodes the clip with the browser's H.264 encoder (WebCodecs) into a QuickTime .mov. */
  async saveMotion() {
    const st = this.state,
      photo = this.motionPhoto()
    if (!photo || st.motionBusy) return
    if (typeof VideoEncoder === 'undefined') {
      this.setState({
        motionStatus:
          'Dieser Browser kann kein Video erzeugen. Nimm einen aktuellen Chrome, Edge oder Safari.'
      })
      return
    }
    const fmt = motionFormat(st.motionFormat || '916'),
      style = st.motionStyle || 'aufbau',
      n = motionFrames(st.motionSec || 5)
    const W = fmt.w,
      H = fmt.h
    const config = {
      codec: 'avc1.640028',
      width: W,
      height: H,
      bitrate: 10_000_000,
      framerate: MOTION_FPS,
      avc: { format: 'avc' }
    }
    const ok = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }))
    if (!ok.supported) {
      this.setState({
        motionStatus: 'Dieser Browser kann dieses Video nicht kodieren. Versuche Chrome oder Edge.'
      })
      return
    }
    this.setState({ motionBusy: true, motionStatus: 'Video wird gerechnet …' })
    const samples = []
    let avcC = null,
      failed = null
    const enc = new VideoEncoder({
      output: (chunk, meta) => {
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        samples.push({ data, key: chunk.type === 'key' })
        const desc = meta && meta.decoderConfig && meta.decoderConfig.description
        if (desc && !avcC)
          avcC = new Uint8Array(
            desc instanceof ArrayBuffer
              ? desc
              : desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength)
          )
      },
      error: (e) => (failed = e)
    })
    try {
      enc.configure(config)
      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      for (let i = 0; i < n; i++) {
        this.drawMotionFrame(ctx, W, H, i / (n - 1), photo, style)
        const frame = new VideoFrame(cv, {
          timestamp: Math.round((i * 1e6) / MOTION_FPS),
          duration: Math.round(1e6 / MOTION_FPS)
        })
        enc.encode(frame, { keyFrame: i % 50 === 0 })
        frame.close()
        if (failed) throw failed
        if (i % 5 === 4) {
          this.setState({ motionStatus: 'Video wird gerechnet … ' + Math.round(((i + 1) / n) * 100) + ' %' })
          await new Promise((r) => setTimeout(r, 0))
        }
        while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5))
      }
      await enc.flush()
      if (failed) throw failed
      if (!avcC) throw new Error('no avcC')
      const mov = movH264(samples, avcC, { width: W, height: H, fps: MOTION_FPS })
      this.download(new Blob([mov], { type: 'video/quicktime' }), motionFileName(style, fmt.id))
      this.setState({
        motionBusy: false,
        motionStatus:
          'Fertig: ' +
          n / MOTION_FPS +
          ' s, ' +
          (mov.length / 1e6).toFixed(1).replace('.', ',') +
          ' MB, H.264.'
      })
    } catch (err) {
      this.setState({
        motionBusy: false,
        motionStatus: 'Das Video konnte nicht erzeugt werden. Bitte nochmals versuchen.'
      })
    } finally {
      if (enc.state !== 'closed') enc.close()
    }
  }
  renderMotionTool(): ReactNode {
    const st = this.state,
      all = this.motionPhotos(),
      photo = this.motionPhoto(),
      fmt = motionFormat(st.motionFormat || '916'),
      style = st.motionStyle || 'aufbau',
      sec = st.motionSec || 5
    const field =
      "width: 100%; box-sizing: border-box; min-height: 40px; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 16px 'Roboto', sans-serif; background: #ffffff"
    const pills = (label, items, value, pick, cols) => (
      <>
        <div style={css('font-size: 14px; font-weight: 500')}>{label}</div>
        <div
          role="radiogroup"
          aria-label={label}
          style={css(`display: grid; grid-template-columns: repeat(${cols}, 1fr); gap: 6px`)}
        >
          {items.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={value === x.id}
              className="btn"
              onClick={() => pick(x.id)}
              style={css(
                `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${value === x.id ? '#770A6A' : 'transparent'}; color: ${value === x.id ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
              )}
            >
              {x.name}
            </button>
          ))}
        </div>
      </>
    )
    const own = photo && (photo.own || /^blob:/.test(photo.img))
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Foto in Bewegung</div>
        <div style={css(HINT)}>
          Ein Foto im Look als kurzes Video (H.264, .mov) für den Anfang eines Reels, als Story-Hintergrund
          oder als Schnittbild. Farben und Raster wie unter Gestaltung. Das Video entsteht im Browser.
        </div>
        <label htmlFor="mo-photo" style={css('font-size: 14px; font-weight: 500')}>
          Foto
        </label>
        <select
          id="mo-photo"
          value={photo ? photo.img : ''}
          onChange={(e) => this.setState({ motionPick: e.target.value })}
          style={css(field)}
        >
          {all.length ? null : <option value="">Noch kein Foto: Artikel wählen oder hochladen</option>}
          {all.map((p, j) => (
            <option key={p.img} value={p.img}>
              {(p.own || /^blob:/.test(p.img) ? 'Hochgeladen · ' : 'Artikel · ') +
                String(p.caption || 'Foto ' + (j + 1)).slice(0, 50)}
            </option>
          ))}
        </select>
        <label
          className="btn"
          style={css(
            BTN_OUTLINE +
              '; position: relative; display: inline-flex; align-items: center; justify-content: center; border-style: dashed'
          )}
        >
          Eigenes Foto hochladen …
          <input
            type="file"
            accept="image/*,.heic,.heif"
            onChange={(e) => this.motionUpload(e)}
            style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
          />
        </label>
        {st.uploadStatus ? <div style={css(HINT)}>{st.uploadStatus}</div> : null}
        {own ? (
          <input
            type="text"
            aria-label="Credit des Fotos"
            placeholder="Credit, z. B. Name / Agentur"
            value={photo.credit || ''}
            onChange={(e) => {
              const v = e.target.value
              this.setState((s) => ({
                motionUploads: s.motionUploads.map((q) => (q.img === photo.img ? { ...q, credit: v } : q))
              }))
            }}
            style={css(field)}
          />
        ) : null}
        {pills('Bewegung', MOTION_STYLES, style, (v) => this.setState({ motionStyle: v }), 1)}
        <div style={css(HINT)}>{MOTION_STYLES.find((x) => x.id === style).hint}</div>
        {pills('Format', MOTION_FORMATS, fmt.id, (v) => this.setState({ motionFormat: v }), 3)}
        {pills(
          'Dauer',
          MOTION_SECONDS.map((n) => ({ id: n, name: n + ' Sekunden' })),
          sec,
          (v) => this.setState({ motionSec: v }),
          3
        )}
        <label style={css('display: flex; gap: 8px; align-items: center; font-size: 14px')}>
          <input
            type="checkbox"
            checked={st.motionCredit !== false}
            onChange={(e) => this.setState({ motionCredit: e.target.checked })}
          />
          Credit im Bild
        </label>
        <button
          type="button"
          className="btn"
          disabled={!photo || st.motionBusy}
          onClick={() => this.saveMotion()}
          style={css(BTN_MAIN)}
        >
          {st.motionBusy ? 'Wird gerechnet …' : 'Video herunterladen (.mov)'}
        </button>
        <div role="status" style={css(STATUS)}>
          {st.motionStatus}
        </div>
      </>
    )
    const right = (
      <canvas
        ref={this.motionRef}
        role="img"
        aria-label={'Vorschau: ' + MOTION_STYLES.find((x) => x.id === style).name}
        style={css(
          `display: block; width: ${previewWidth(fmt.w > fmt.h ? 900 : 420, fmt.w, fmt.h)}; aspect-ratio: ${fmt.w} / ${fmt.h}; height: auto; border-radius: 6px; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
        )}
      />
    )
    return this.columns(left, right)
  }

  /** Video: animated elements for Premiere, exported as .mov with alpha or a PNG sequence. */
  renderVideo(): ReactNode {
    const st = this.state
    return (
      <>
        {this.renderToolSwitch('videoTool', [
          {
            label: 'Für Premiere und After Effects',
            tools: [
              [
                'bauchbinde',
                'Bauchbinde',
                'Animierter Name und Funktion als transparentes Video, 9:16 oder 16:9.'
              ],
              [
                'blenden',
                'Blenden & Glitches',
                'Übergänge, Masken und Glitches aus dem Punktraster als Video.'
              ],
              [
                'untertitel',
                'Untertitel',
                'Untertitel aus Premiere oder Canva (.srt) im Raster-Look, als transparentes Video.'
              ]
            ]
          },
          {
            label: 'Für Reels und Stories',
            tools: [
              [
                'foto',
                'Foto in Bewegung',
                'Ein Foto im Look als kurzes Video: Raster baut sich auf, langsamer Zoom oder wanderndes Fenster.'
              ]
            ]
          }
        ])}
        {st.videoTool === 'foto'
          ? this.renderMotionTool()
          : st.videoTool === 'blenden'
            ? this.renderTransitionTool()
            : st.videoTool === 'untertitel'
              ? this.renderSubtitleTool()
              : this.renderLowerThirdTool()}
      </>
    )
  }

  /** Web: the article's photos, the FdT title image, the builder simulation, charts. */
  renderWeb(): ReactNode {
    const st = this.state,
      d = this.deck()
    const pick = (id) => {
      if (id === 'fdt' && !(d && d.poll)) this.loadFdt()
      if (id === 'grafik' && !/^web/.test(st.chartFormat)) this.setState({ chartFormat: 'web' })
    }
    return (
      <>
        {this.renderToolSwitch(
          'webTool',
          [
            {
              label: 'Bilder für bajour.ch',
              tools: [
                [
                  'artikel',
                  'Fotos im Artikel',
                  'Der Artikel als Seite, jedes Foto im Look an seiner Stelle im Text.'
                ],
                [
                  'fdt',
                  'Titelbild Frage des Tages',
                  'Das 3:2-Titelbild einer «Frage des Tages» aus einem eigenen Foto.'
                ],
                [
                  'grafik',
                  'Grafik & Statistik',
                  'Dieselbe Grafik wie unter Social, hier in den Web-Formaten.'
                ],
                [
                  'portraets',
                  'Porträts',
                  'Einheitliche Porträts für Teamseite, Autorenzeilen und Antworten: freigestellt, gleich zugeschnitten, im Look.'
                ]
              ]
            },
            {
              label: 'Konzept',
              tools: [
                [
                  'baukasten',
                  'Baukasten-Simulation',
                  'So könnte der Look in einem Website-Baukasten wie WePublish funktionieren. Nur eine Simulation.'
                ]
              ]
            }
          ],
          pick
        )}
        {st.webTool === 'portraets'
          ? this.renderPortraitTool()
          : st.webTool === 'grafik'
            ? this.renderChartTool()
            : st.webTool === 'fdt'
              ? this.renderFdtTool()
              : st.webTool === 'baukasten'
                ? this.renderBaukasten()
                : this.renderWebArticle()}
      </>
    )
  }

  /** «Porträts»: pictures uploaded by hand (object URLs, never sent anywhere). */
  portraitUpload(e) {
    const files = Array.prototype.slice.call(e.target.files || [])
    e.target.value = ''
    const ok = files.filter(isImageFile)
    if (!ok.length) {
      this.setState({ portraitStatus: 'Das sind keine Bilder. Erlaubt sind JPG, PNG, WebP oder HEIC.' })
      return
    }
    const add = ok.map((file) => {
      const u = URL.createObjectURL(file)
      this.loadImg(u, () =>
        this.setState({
          portraitStatus: isHeic(file)
            ? '«' +
              file.name +
              '» ist ein iPhone-Foto (HEIC), das der Browser nicht lesen kann. Bitte als JPG exportieren.'
            : '«' + file.name + '» konnte nicht gelesen werden.'
        })
      )
      return { img: u, caption: file.name, full: true, regions: [], zoom: 1 }
    })
    this.setState((s) => ({
      portraits: (s.portraits || []).concat(add),
      portraitStatus:
        ok.length +
        (ok.length === 1 ? ' Foto' : ' Fotos') +
        ' geladen. Die Personen werden im Browser gesucht, das kann einen Moment dauern.'
    }))
  }
  /** Draws one portrait into `el` at export size: head-and-shoulders crop, look, shape. */
  drawPortrait(el, p) {
    const st = this.state
    this.loadImg(p.img)
    const img = this.ready(this.imgs[p.img])
    const shape = st.portraitShape || 'rund',
      look = st.portraitLook || 'flaeche',
      size = portraitSize(shape, st.portraitSize || 800)
    this.masks = this.masks || {}
    if (img && this.masks[p.img] === undefined) this.ensureMask(p)
    const mask = this.masks[p.img]
    const key = JSON.stringify([
      p.img,
      !!img,
      mask === undefined ? 'wait' : !!mask,
      shape,
      look,
      size,
      p.zoom,
      st.cell,
      st.ink1,
      st.ink2,
      st.paper,
      st.seed,
      st.maskVer
    ])
    if (el.dataset.key === key) return
    el.dataset.key = key
    el.width = size.w
    el.height = size.h
    const ctx = el.getContext('2d')
    ctx.clearRect(0, 0, size.w, size.h)
    if (!img) return
    const fr = this.frame(img, true)
    const c = headCrop(mask || null, fr.sw / fr.sh, p.zoom || 1)
    const rect = this.cropRect(fr, c.cx, c.cy, c.hN, size.w / size.h)
    // Wait for the mask: the person's outline decides the look.
    if (mask === undefined) {
      ctx.fillStyle = st.paper
      ctx.fillRect(0, 0, size.w, size.h)
      return
    }
    const data = this.rasterLayer(
      { ...p, full: true },
      rect,
      size.w,
      size.h,
      'weingart',
      [],
      'aus',
      false,
      'portrait',
      {
        cut: mask ? look : 'aus',
        // No coarse film window beside a face: shrunk to nothing in the corner.
        win: { x: 0, y: 0, w: 0, h: 0 },
        fixedCell: Math.max(3, Math.round(((st.cell || 6) * size.w) / 1080))
      }
    )
    ctx.putImageData(data, 0, 0)
    if (shape === 'rund') {
      ctx.globalCompositeOperation = 'destination-in'
      ctx.beginPath()
      ctx.arc(size.w / 2, size.h / 2, size.w / 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    }
  }
  drawPortraitAll() {
    const list = this.state.portraits || []
    for (const k in this.portraitEls || {}) {
      const el = this.portraitEls[k],
        p = list.find((x) => x.img === k)
      if (el && p) this.drawPortrait(el, p)
    }
  }
  portraitRef(p) {
    return (el) => {
      this.portraitEls = this.portraitEls || {}
      this.portraitEls[p.img] = el
      if (el) this.drawPortrait(el, p)
    }
  }
  async savePortraits(only) {
    const list = this.state.portraits || []
    const names = portraitFileNames(list.map((p) => p.caption))
    const png = (p) =>
      new Promise((res, rej) => {
        const cv = document.createElement('canvas')
        this.drawPortrait(cv, p)
        cv.toBlob(
          (b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error('png'))),
          'image/png'
        )
      })
    try {
      if (only != null) {
        this.download(new Blob([await png(list[only])], { type: 'image/png' }), names[only])
        return
      }
      const files = []
      for (let i = 0; i < list.length; i++) files.push({ name: names[i], data: await png(list[i]) })
      this.download(new Blob([zipStore(files)], { type: 'application/zip' }), 'portraets.zip')
      this.setState({ portraitStatus: list.length + ' Porträts als ZIP geladen.' })
    } catch (err) {
      this.setState({ portraitStatus: 'Export fehlgeschlagen. Bitte nochmals versuchen.' })
    }
  }
  renderPortraitTool(): ReactNode {
    const st = this.state,
      list = st.portraits || [],
      shape = st.portraitShape || 'rund',
      look = st.portraitLook || 'flaeche',
      sz = st.portraitSize || 800,
      dim = portraitSize(shape, sz)
    const pills = (label, items, value, pick, cols) => (
      <>
        <div style={css('font-size: 14px; font-weight: 500')}>{label}</div>
        <div
          role="radiogroup"
          aria-label={label}
          style={css(`display: grid; grid-template-columns: repeat(${cols}, 1fr); gap: 6px`)}
        >
          {items.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={value === x.id}
              className="btn"
              onClick={() => pick(x.id)}
              style={css(
                `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${value === x.id ? '#770A6A' : 'transparent'}; color: ${value === x.id ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
              )}
            >
              {x.name}
            </button>
          ))}
        </div>
      </>
    )
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Porträts</div>
        <div style={css(HINT)}>
          Fotos hochladen: Die Person wird im Browser freigestellt und auf Kopf und Schultern zugeschnitten,
          alle in derselben Form und im selben Look. Kein Bild verlässt den Rechner.
        </div>
        <label
          className="btn"
          style={css(
            BTN_MAIN +
              '; position: relative; display: inline-flex; align-items: center; justify-content: center'
          )}
        >
          Fotos hochladen …
          <input
            type="file"
            multiple
            accept="image/*,.heic,.heif"
            onChange={(e) => this.portraitUpload(e)}
            style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
          />
        </label>
        {pills('Form', PORTRAIT_SHAPES, shape, (v) => this.setState({ portraitShape: v }), 3)}
        <div style={css(HINT)}>{PORTRAIT_SHAPES.find((x) => x.id === shape).hint}</div>
        {pills('Look', PORTRAIT_LOOKS, look, (v) => this.setState({ portraitLook: v }), 3)}
        <div style={css(HINT)}>{PORTRAIT_LOOKS.find((x) => x.id === look).hint}</div>
        {pills(
          'Grösse',
          PORTRAIT_SIZES.map((n) => ({ id: n, name: n + ' px' })),
          sz,
          (v) => this.setState({ portraitSize: v }),
          3
        )}
        <div style={css(HINT)}>
          {dim.w + ' × ' + dim.h + ' px, PNG' + (shape === 'rund' ? ' mit transparentem Rand.' : '.')} Farben
          und Rastergrösse wie unter Gestaltung.
        </div>
        {list.length ? (
          <button
            type="button"
            className="btn"
            onClick={() => this.savePortraits(null)}
            style={css(BTN_MAIN)}
          >
            {'Alle ' + list.length + ' als ZIP herunterladen'}
          </button>
        ) : null}
        <div role="status" style={css(STATUS)}>
          {st.portraitStatus || st.cutStatus}
        </div>
      </>
    )
    const right = list.length ? (
      <div style={css('display: flex; flex-wrap: wrap; gap: 20px')}>
        {list.map((p, i) => (
          <figure
            key={p.img}
            style={css('margin: 0; display: flex; flex-direction: column; gap: 6px; width: 220px')}
          >
            <canvas
              ref={this.portraitRef(p)}
              role="img"
              aria-label={'Porträt ' + (i + 1) + ': ' + p.caption}
              style={css(
                `display: block; width: 220px; aspect-ratio: ${dim.w} / ${dim.h}; height: auto; background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0 / 16px 16px`
              )}
            />
            <figcaption style={css('font-size: 13px; color: #3d3d3d; overflow-wrap: anywhere')}>
              {p.caption}
            </figcaption>
            <label style={css('font-size: 13px; display: flex; flex-direction: column; gap: 2px')}>
              Ausschnitt
              <input
                type="range"
                min="0.6"
                max="1.8"
                step="0.05"
                value={p.zoom || 1}
                aria-label={'Ausschnitt ' + p.caption}
                onChange={(e) => {
                  const z = Number(e.target.value)
                  this.setState((s) => ({
                    portraits: s.portraits.map((q) => (q.img === p.img ? { ...q, zoom: z } : q))
                  }))
                }}
              />
            </label>
            <div style={css('display: flex; gap: 6px')}>
              <button
                type="button"
                className="btn"
                onClick={() => this.savePortraits(i)}
                style={css(BTN_OUTLINE + '; min-height: 34px; flex: 1')}
              >
                PNG
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  this.setState((s) => ({ portraits: s.portraits.filter((q) => q.img !== p.img) }))
                }
                style={css(BTN_OUTLINE + '; min-height: 34px; flex: 1')}
              >
                Entfernen
              </button>
            </div>
          </figure>
        ))}
      </div>
    ) : (
      <div style={css('font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 560px')}>
        Noch keine Fotos. Am besten eignen sich Fotos, auf denen eine Person von vorne zu sehen ist, mit etwas
        Platz über dem Kopf. Gruppenbilder gehen auch, zugeschnitten wird dann auf die oberste Person.
      </div>
    )
    return this.columns(left, right)
  }

  /**
   * Simulation of the look inside a website builder (WePublish, in the long run): a mock CMS
   * editor with a site-wide «Bildlook» and per-picture «Look / Original», next to the live
   * site at desktop and phone width and as teaser and link preview. Nothing is saved.
   */
  renderBaukasten(): ReactNode {
    const st = this.state,
      d = this.deck(),
      it = this.art()
    if (!d) {
      return this.columns(
        this.renderArticles(),
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px'
          )}
        >
          <div style={css('font-size: 18px; font-weight: 900; color: #1a1a1a')}>
            {st.loadingArt >= 0 ? 'Artikel wird geladen …' : 'Baukasten-Simulation'}
          </div>
          <div>
            Wähle links einen Artikel. Die Simulation zeigt, wie der Rasterfilm-Look in einem
            Website-Baukasten wie WePublish funktionieren könnte: eine Einstellung für die ganze Website, pro
            Bild ein Schalter, und ein Bild-Server, der jedes Bild passend zur Grösse rastert. Es wird nichts
            gespeichert.
          </div>
        </div>
      )
    }
    const photos = d.photos || [],
      hero = photos.length && !photos[0].portrait ? 0 : -1
    const items = webItems(it.flow, d.body || it.body || '', photos, hero)
    const imgs = (hero >= 0 ? [hero] : []).concat(items.filter((x) => x.kind === 'photo').map((x) => x.photo))
    const looks = [
      ['farbraster', 'Farbraster'],
      ['film', 'Rasterfilm (echte Farben)'],
      ['overlay', 'Foto + Overlay'],
      ['palette', 'Rasterfilm (Palette)'],
      ['aus', 'Aus (Originale)']
    ]
    const lookName = (l) => (looks.filter((x) => x[0] === l)[0] || ['', 'Original'])[1]
    const mobile = st.bkView === 'mobile',
      cssW = mobile ? 358 : 680
    const sel = st.bkSel
    const cms = "font: 400 13px 'Roboto', sans-serif; color: #1f2933"
    const box = 'background: #ffffff; border: 1px solid #d5dbe1; border-radius: 6px; padding: 10px 12px'
    const pill = (on) =>
      css(
        `min-height: 32px; padding: 0 10px; border-radius: 4px; border: 1px solid ${on ? '#1f2933' : '#c3cbd3'}; background: ${on ? '#1f2933' : '#ffffff'}; color: ${on ? '#ffffff' : '#1f2933'}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
      )
    const fig = (j, cap, k, w) => {
      const p = photos[j]
      if (!p) return null
      return (
        <figure
          key={'f' + k}
          onClick={() => this.setState({ bkSel: j })}
          style={css(
            `margin: 6px 0; display: flex; flex-direction: column; gap: 4px; cursor: pointer; outline: ${sel === j ? '3px solid #3b82f6' : 'none'}; outline-offset: 3px`
          )}
        >
          <canvas
            ref={this.simRef('a' + (mobile ? 'm' : 'd') + j, { j, css: w })}
            role="img"
            aria-label={'Bild ' + (j + 1)}
            style={css('display: block; width: 100%; height: auto; background: #eee')}
          />
          <figcaption style={css('font-size: 12px; line-height: 1.4; color: #555')}>
            {String(cap || p.caption || '').trim()}
            {p.credit ? ' · ' + creditText(p.credit) : ''}
          </figcaption>
        </figure>
      )
    }
    const page = (w) => (
      <article
        style={css(
          `width: 100%; display: flex; flex-direction: column; gap: 10px; color: #1a1a1a; font-family: Roboto, sans-serif`
        )}
      >
        {it.pre ? (
          <div style={css('font-size: 13px; font-weight: 700; text-transform: uppercase; color: #FF0D63')}>
            {it.pre}
          </div>
        ) : null}
        <h2 style={css(`margin: 0; font-size: ${mobile ? 26 : 38}px; line-height: 1.1; font-weight: 900`)}>
          {d.cover || it.title}
        </h2>
        {it.lead ? (
          <p style={css(`margin: 0; font-size: ${mobile ? 16 : 19}px; line-height: 1.45; font-weight: 700`)}>
            {it.lead}
          </p>
        ) : null}
        {hero >= 0 ? fig(hero, '', 'h', w) : null}
        {items.slice(0, mobile ? 14 : 24).map((x, k) => {
          if (x.kind === 'photo') return fig(x.photo, x.caption, k, w)
          if (x.kind === 'heading')
            return (
              <h3 key={k} style={css(`margin: 8px 0 0; font-size: ${mobile ? 20 : 23}px; font-weight: 900`)}>
                {x.text}
              </h3>
            )
          if (x.kind === 'quote')
            return (
              <blockquote
                key={k}
                style={css(
                  'margin: 6px 0; padding-left: 16px; border-left: 5px solid #FF0D63; font-size: 20px; font-weight: 900; color: #770A6A'
                )}
              >
                {x.text}
              </blockquote>
            )
          return (
            <p
              key={k}
              style={css(
                `margin: 0; font-size: ${mobile ? 15 : 17}px; line-height: 1.6; white-space: pre-line`
              )}
            >
              {x.text}
            </p>
          )
        })}
      </article>
    )
    const selP = sel >= 0 ? photos[sel] : null
    const editor = (
      <div style={css(cms + '; display: flex; flex-direction: column; gap: 12px')}>
        <div
          style={css(
            'display: flex; align-items: center; gap: 8px; font: 700 12px Roboto, sans-serif; letter-spacing: 0.05em; text-transform: uppercase; color: #52606d'
          )}
        >
          <span
            style={css(
              'display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #3b82f6'
            )}
          />{' '}
          Simulation · Website-Baukasten
        </div>
        <section style={css(box + '; display: flex; flex-direction: column; gap: 8px')}>
          <div style={css('font-weight: 700')}>Website-Einstellungen → Bilder</div>
          <div style={css('color: #52606d')}>Bildlook für alle Bilder auf der Website</div>
          <div
            role="radiogroup"
            aria-label="Bildlook der Website"
            style={css('display: flex; flex-wrap: wrap; gap: 6px')}
          >
            {looks.map(([id, name]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={st.bkLook === id}
                className="btn"
                onClick={() => this.setState({ bkLook: id })}
                style={pill(st.bkLook === id)}
              >
                {name}
              </button>
            ))}
          </div>
          <div style={css('color: #52606d; font-size: 12px')}>
            Gesichter werden beim Hochladen erkannt und fein gerastert. Rasterweite und Farben kommen aus der
            Markenvorgabe (hier: Einstellungen unter «Social»).
          </div>
        </section>
        <section style={css(box + '; display: flex; flex-direction: column; gap: 6px')}>
          <div style={css('font-weight: 700')}>Artikel · Blöcke</div>
          <div style={css('padding: 6px 8px; background: #f5f7fa; border-radius: 4px')}>
            <span style={css('color: #52606d')}>Titel</span> · {d.cover || it.title}
          </div>
          {[hero >= 0 ? { kind: 'photo', photo: hero, caption: 'Titelbild' } : null]
            .concat(items)
            .filter(Boolean)
            .reduce((acc, x) => {
              // Runs of text, headings and quotes fold into one line between the picture blocks.
              const last = acc[acc.length - 1]
              if (x.kind === 'photo') acc.push(x)
              else if (last && last.kind === 'run') {
                last.n++
                if (x.kind === 'heading') last.h++
              } else acc.push({ kind: 'run', n: 1, h: x.kind === 'heading' ? 1 : 0, first: x.text })
              return acc
            }, [])
            .map((x, k) => {
              if (x.kind === 'run')
                return (
                  <div
                    key={k}
                    className="clamp2"
                    style={css('padding: 4px 8px; color: #52606d; border-left: 2px solid #e4e7eb')}
                  >
                    {x.n === 1
                      ? 'Text · ' + x.first
                      : x.n +
                        ' Textblöcke' +
                        (x.h ? ' (davon ' + x.h + ' Zwischentitel)' : '') +
                        ' · ' +
                        x.first}
                  </div>
                )
              const p = photos[x.photo]
              if (!p) return null
              const on = sel === x.photo
              return (
                <div
                  key={k}
                  style={css(
                    `display: flex; gap: 8px; align-items: center; padding: 6px; border-radius: 4px; border: 1px solid ${on ? '#3b82f6' : '#e4e7eb'}; background: ${on ? '#eff6ff' : '#ffffff'}`
                  )}
                >
                  <button
                    type="button"
                    className="btn"
                    onClick={() => this.setState({ bkSel: x.photo })}
                    aria-label={'Bildblock ' + (x.photo + 1) + ' wählen'}
                    style={css('padding: 0; border: none; background: none; cursor: pointer')}
                  >
                    <img
                      src={p.img}
                      alt=""
                      style={css(
                        'display: block; width: 64px; height: 44px; object-fit: cover; border-radius: 3px'
                      )}
                    />
                  </button>
                  <div style={css('flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px')}>
                    <div style={css('font-weight: 700')}>
                      Bildblock {x.photo + 1}
                      {(p.regions || []).some((r) => r.on && r.kind === 'gesicht')
                        ? ' · Gesicht erkannt'
                        : ''}
                    </div>
                    <div style={css('display: flex; gap: 4px')}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => this.setPhoto(x.photo, { bkOff: false })}
                        aria-pressed={!p.bkOff}
                        style={pill(!p.bkOff)}
                      >
                        Look
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => this.setPhoto(x.photo, { bkOff: true })}
                        aria-pressed={!!p.bkOff}
                        style={pill(!!p.bkOff)}
                      >
                        Original behalten
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
        </section>
        {selP ? (
          <section style={css(box + '; display: flex; flex-direction: column; gap: 6px')}>
            <div style={css('font-weight: 700')}>Bildblock {sel + 1} · Auslieferung</div>
            <div style={css('color: #52606d')}>
              {selP.bkOff
                ? 'Dieses Bild bleibt im Original (z. B. Grafik, Inserat, heikles Bild).'
                : 'Look: ' +
                  lookName(st.bkLook) +
                  '. Der Bild-Server rechnet jede Breite eigens, die Punkte bleiben auf dem Bildschirm gleich gross.'}
            </div>
            {[
              [1440, 'Desktop'],
              [716, 'Handy'],
              [720, 'Teaser']
            ].map(([w, name]) => (
              <code
                key={name}
                style={css(
                  'display: block; font: 400 11px ui-monospace, Menlo, monospace; color: #1f2933; background: #f5f7fa; padding: 4px 6px; border-radius: 3px; overflow-wrap: anywhere'
                )}
              >
                {name}: {lookImageUrl(selP.img, selP.bkOff ? 'original' : st.bkLook, w)}
              </code>
            ))}
            {st.canImages ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.detect(sel)}
                disabled={st.detecting}
                style={pill(false)}
              >
                {st.detecting ? 'Claude sucht …' : 'Gesichter erkennen'}
              </button>
            ) : null}
          </section>
        ) : (
          <div style={css('color: #52606d; font-size: 12px')}>
            Tipp: Klicke ein Bild an, um seine Einstellungen und Bild-Adressen zu sehen.
          </div>
        )}
        <details style={css('border-top: 1px solid #d5dbe1; padding-top: 10px')}>
          <summary style={css('cursor: pointer; font-weight: 700')}>Anderen Artikel wählen</summary>
          <div style={css('padding-top: 10px')}>{this.renderArticles()}</div>
        </details>
      </div>
    )
    const views = [
      ['desktop', 'Desktop'],
      ['mobile', 'Handy'],
      ['teaser', 'Teaser & Teilen']
    ]
    const preview = (
      <div style={css('display: flex; flex-direction: column; gap: 12px; min-width: 0')}>
        <div role="radiogroup" aria-label="Vorschau" style={css('display: flex; gap: 6px')}>
          {views.map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={st.bkView === id}
              className="btn"
              onClick={() => this.setState({ bkView: id })}
              style={pill(st.bkView === id)}
            >
              {name}
            </button>
          ))}
        </div>
        {st.bkView === 'teaser' ? (
          <div style={css('display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start')}>
            <div
              style={css('width: 360px; max-width: 100%; display: flex; flex-direction: column; gap: 6px')}
            >
              <div style={css(cms + '; font-weight: 700; color: #52606d')}>
                Teaser auf der Startseite (3:2)
              </div>
              <div
                style={css(
                  'border: 1px solid #e4e7eb; border-radius: 8px; overflow: hidden; background: #fff'
                )}
              >
                {imgs[0] !== undefined ? (
                  <canvas
                    ref={this.simRef('t' + imgs[0], { j: imgs[0], css: 360, aspect: 1.5 })}
                    role="img"
                    aria-label="Teaserbild"
                    style={css('display: block; width: 100%; height: auto')}
                  />
                ) : null}
                <div style={css('padding: 10px 12px; display: flex; flex-direction: column; gap: 4px')}>
                  <div
                    style={css(
                      'font-size: 12px; font-weight: 700; text-transform: uppercase; color: #FF0D63'
                    )}
                  >
                    {it.pre}
                  </div>
                  <div style={css('font-size: 19px; line-height: 1.15; font-weight: 900')}>
                    {d.cover || it.title}
                  </div>
                </div>
              </div>
            </div>
            <div
              style={css('width: 500px; max-width: 100%; display: flex; flex-direction: column; gap: 6px')}
            >
              <div style={css(cms + '; font-weight: 700; color: #52606d')}>
                Link-Vorschau beim Teilen (og:image, 1.91:1)
              </div>
              <div
                style={css(
                  'border: 1px solid #d5dbe1; border-radius: 10px; overflow: hidden; background: #f0f2f5'
                )}
              >
                {imgs[0] !== undefined ? (
                  <canvas
                    ref={this.simRef('o' + imgs[0], { j: imgs[0], css: 500, aspect: 1.91 })}
                    role="img"
                    aria-label="Vorschaubild beim Teilen"
                    style={css('display: block; width: 100%; height: auto')}
                  />
                ) : null}
                <div style={css('padding: 8px 12px; display: flex; flex-direction: column; gap: 2px')}>
                  <div style={css('font-size: 12px; color: #65676b; text-transform: uppercase')}>
                    bajour.ch
                  </div>
                  <div style={css('font-size: 16px; font-weight: 700; color: #050505')}>
                    {d.cover || it.title}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : mobile ? (
          <div
            style={css(
              'width: 390px; max-width: 100%; height: 760px; border: 12px solid #1a1a1a; border-radius: 40px; overflow-y: auto; background: #ffffff; box-sizing: border-box; padding: 16px'
            )}
          >
            {page(cssW)}
          </div>
        ) : (
          <div
            style={css(
              'border: 1px solid #d5dbe1; border-radius: 8px; overflow: hidden; background: #ffffff'
            )}
          >
            <div
              style={css(
                'display: flex; gap: 6px; align-items: center; padding: 8px 12px; background: #f0f2f5; border-bottom: 1px solid #d5dbe1'
              )}
            >
              <span style={css('width: 10px; height: 10px; border-radius: 50%; background: #ff5f57')} />
              <span style={css('width: 10px; height: 10px; border-radius: 50%; background: #febc2e')} />
              <span style={css('width: 10px; height: 10px; border-radius: 50%; background: #28c840')} />
              <span style={css('margin-left: 10px; font: 400 12px Roboto, sans-serif; color: #52606d')}>
                bajour.ch/a/{it.slug || 'artikel'}
              </span>
            </div>
            <div style={css('max-width: 680px; margin: 0 auto; padding: 24px 20px')}>{page(cssW)}</div>
          </div>
        )}
      </div>
    )
    return (
      <section style={css('display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start')}>
        <div
          className="bjc-panel"
          style={css(
            'flex: 1 1 340px; max-width: 420px; min-width: 0; background: #eef1f4; border-radius: 10px; padding: 16px; box-sizing: border-box'
          )}
        >
          {editor}
        </div>
        <div style={css('flex: 999 1 560px; min-width: 0')}>{preview}</div>
      </section>
    )
  }

  /** The title image of a «Frage des Tages»: question, picture, layout, export. */
  renderFdtTool(): ReactNode {
    const st = this.state,
      d = this.deck()
    if (!d || !(d.poll || d.fdtManual)) {
      const fresh = () =>
        this.newPost({
          art: { pre: 'Frage des Tages', title: 'Neue Frage des Tages' },
          deck: { fdtManual: true, cover: 'Frage hier eingeben?' }
        })
      return this.columns(
        this.renderArticles(),
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 12px; font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px'
          )}
        >
          <div style={css('font-size: 18px; font-weight: 900; color: #1a1a1a')}>
            {st.loadingArt >= 0 ? 'Frage wird geladen …' : 'Titelbild für die Frage des Tages'}
          </div>
          <button
            type="button"
            className="btn"
            onClick={fresh}
            style={css(BTN_MAIN + '; align-self: flex-start; padding: 0 18px')}
          >
            + Neue Frage (noch nicht veröffentlicht)
          </button>
          <div>
            Für eine neue Frage: Frage eintippen, Originalfoto hochladen, Titelbild herunterladen. Oder wähle
            links unter «Frage des Tages» eine bestehende Frage. Das Titelbild ist 3:2 wie bisher.
          </div>
        </div>
      )
    }
    const v = this.vals(),
      j = fdtPhotoIndex(this.ownPhotos(d), d.fdtPhoto),
      layout = d.fdtLayout || (j >= 0 ? 'bild' : 'fuellen')
    const choices = d.photos.map((p, k) => ({ p, k })).filter((x) => !x.p.portrait)
    const onFile = (e) =>
      this.takeUpload(e, (ph) =>
        this.setDeck({
          photos: d.photos.concat([ph]),
          fdtPhoto: d.photos.length,
          fdtLayout: d.fdtLayout || 'bild'
        })
      )
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    const photo = j >= 0 ? d.photos[j] : null
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Titelbild Frage des Tages</div>
        <label htmlFor="sc-fdtq" style={css('font-size: 14px; font-weight: 500')}>
          Frage
        </label>
        <textarea
          id="sc-fdtq"
          rows={3}
          value={d.fdtQ !== undefined ? d.fdtQ : d.cover}
          onChange={(e) => this.setDeck({ fdtQ: e.target.value })}
          style={css(
            "width: 100%; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 8px; font: 700 16px 'Roboto', sans-serif; resize: vertical"
          )}
        />
        <div style={css('font-size: 14px; font-weight: 500')}>Aufbau</div>
        <div
          role="radiogroup"
          aria-label="Aufbau des Titelbilds"
          style={css('display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px')}
        >
          {FDT_LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={layout === l.id}
              className="btn"
              onClick={() => this.setDeck({ fdtLayout: l.id })}
              style={btn(layout === l.id)}
            >
              {l.name}
            </button>
          ))}
        </div>
        <div style={css('font-size: 14px; font-weight: 500')}>Foto</div>
        <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
          {choices.map(({ p, k }) => (
            <button
              key={k}
              type="button"
              className="btn"
              onClick={() => this.setDeck({ fdtPhoto: k })}
              aria-pressed={j === k}
              aria-label={'Foto ' + (k + 1)}
              style={css(
                `padding: 0; border-radius: 6px; overflow: hidden; cursor: pointer; border: 3px solid ${j === k ? '#FF0D63' : '#c9b2aa'}; background: #ffffff`
              )}
            >
              <img
                src={p.img}
                alt=""
                style={css('display: block; width: 84px; height: 56px; object-fit: cover')}
              />
            </button>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => this.setDeck({ fdtPhoto: -1 })}
            aria-pressed={j === -1}
            style={css(
              `width: 90px; min-height: 62px; border-radius: 6px; cursor: pointer; border: 3px solid ${j === -1 ? '#FF0D63' : '#c9b2aa'}; background: #FDDDD2; color: #770A6A; font: 700 12px 'Roboto', sans-serif`
            )}
          >
            Ohne Foto
          </button>
        </div>
        <div style={css(HINT)}>
          Das Titelbild im Artikel ist meist eine fertige Grafik mit Schrift darauf. Lade für den neuen Look
          das Originalfoto hoch.
        </div>
        <label
          className="btn"
          style={css(
            "position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; border-radius: 8px; border: 2px dashed #770A6A; color: #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer"
          )}
        >
          Originalfoto hochladen
          <input
            type="file"
            accept="image/*,.heic,.heif"
            onChange={onFile}
            style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
          />
        </label>
        <div role="status" style={css(STATUS)}>
          {st.uploadStatus}
        </div>
        {photo ? (
          <>
            <label htmlFor="sc-fdtcredit" style={css('font-size: 14px; font-weight: 500')}>
              Credit
            </label>
            <input
              id="sc-fdtcredit"
              type="text"
              value={photo.credit || ''}
              onChange={(e) => this.setPhoto(j, { credit: e.target.value })}
              placeholder="Name Fotograf*in"
              style={css(
                "min-height: 40px; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 14px 'Roboto', sans-serif"
              )}
            />
            {st.canImages ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.detect(j)}
                disabled={st.detecting}
                style={css(BTN_OUTLINE)}
              >
                {st.detecting ? 'Claude sucht …' : 'Gesichter erkennen (fein gerastert)'}
              </button>
            ) : null}
            <div role="status" style={css(STATUS)}>
              {st.detectStatus}
            </div>
          </>
        ) : null}
        {photo ? this.renderLookControls(v, true) : null}
        <details style={css('border-top: 1px solid #e6c7bb; padding-top: 12px')}>
          <summary style={css('cursor: pointer; font-size: 14px; font-weight: 700; color: #770A6A')}>
            Andere Frage wählen
          </summary>
          <div style={css('padding-top: 10px')}>{this.renderArticles()}</div>
        </details>
      </>
    )
    const right = (
      <div style={css('display: flex; flex-direction: column; gap: 12px; max-width: 900px')}>
        <canvas
          ref={this.fdtRef}
          role="img"
          aria-label={'Titelbild: ' + (d.fdtQ !== undefined ? d.fdtQ : d.cover)}
          style={css(
            `display: block; width: 100%; aspect-ratio: ${FDT_W} / ${FDT_H}; height: auto; box-shadow: 0 1px 6px rgba(0,0,0,0.18)`
          )}
        />
        <div style={css('display: flex; flex-wrap: wrap; gap: 8px; align-items: center')}>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveFdt('jpg')}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            Als JPG laden
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => this.saveFdt('png')}
            style={css(BTN_OUTLINE + '; padding: 0 14px')}
          >
            PNG
          </button>
          <span style={css(HINT)}>
            {FDT_W} × {FDT_H} px, 3:2 wie die bisherigen Titelbilder.
          </span>
        </div>
      </div>
    )
    return this.columns(left, right)
  }

  /** Web: the article as a page, every photo in the raster look where it stands, ready to download. */
  renderWebArticle(): ReactNode {
    const st = this.state,
      d = this.deck(),
      it = this.art()
    if (!d) {
      return this.columns(
        this.renderArticles(),
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px'
          )}
        >
          <div style={css('font-size: 18px; font-weight: 900; color: #1a1a1a')}>
            {st.loadingArt >= 0 ? 'Artikel wird geladen …' : 'Fotos für den Artikel'}
          </div>
          <div>
            Wähle links einen Artikel. Hier erscheint er so, wie er auf der Website steht, nur mit allen Fotos
            im Rasterfilm-Look. Die Bilder kannst du einzeln oder alle zusammen als JPG herunterladen und im
            CMS ersetzen.
          </div>
        </div>
      )
    }
    const v = this.vals(),
      photos = d.photos || []
    const hero = photos.length && !photos[0].portrait ? 0 : -1
    const items = webItems(it.flow, d.body || it.body || '', photos, hero)
    const look = WEB_LOOKS.filter((l) => l.id === st.webLook)[0] || WEB_LOOKS[0]
    const figure = (j, caption) => {
      const p = photos[j]
      if (!p) return null
      const cap = String(caption || p.caption || '').trim()
      return (
        <figure key={'f' + j} style={css('margin: 8px 0; display: flex; flex-direction: column; gap: 6px')}>
          <canvas
            ref={this.webRef(j)}
            role="img"
            aria-label={'Foto ' + (j + 1) + (cap ? ': ' + cap : '')}
            style={css('display: block; width: 100%; height: auto; background: #f2ebe8')}
          />
          <figcaption
            style={css(
              'display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: space-between; align-items: baseline; font-size: 13px; line-height: 1.4; color: #3d3d3d'
            )}
          >
            <span style={css('flex: 1 1 260px; min-width: 0')}>
              {cap}
              {p.credit ? (
                <span style={css('color: #6b5f5a')}>{(cap ? ' · ' : '') + 'Foto: ' + p.credit}</span>
              ) : null}
            </span>
            <span style={css('display: flex; gap: 6px')}>
              {st.canImages && st.webLook === 'fenster' ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => this.detect(j)}
                  disabled={st.detecting}
                  style={css(BTN_OUTLINE + '; min-height: 32px; padding: 0 10px; font-size: 12px')}
                >
                  {(p.regions || []).length ? 'Motive neu erkennen' : 'Gesichter erkennen'}
                </button>
              ) : null}
              <button
                type="button"
                className="btn"
                onClick={() => this.saveWeb(j)}
                style={css(BTN_OUTLINE + '; min-height: 32px; padding: 0 10px; font-size: 12px')}
              >
                JPG laden
              </button>
            </span>
          </figcaption>
        </figure>
      )
    }
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Bildlook fürs Web</div>
        <div
          role="radiogroup"
          aria-label="Bildlook"
          style={css('display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px')}
        >
          {WEB_LOOKS.map((l) => {
            const on = st.webLook === l.id
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={on}
                className="btn"
                onClick={() => this.setState({ webLook: l.id })}
                style={css(
                  `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                )}
              >
                {l.name}
              </button>
            )
          })}
        </div>
        <div style={css(HINT)}>
          {look.hint} Die Fotos behalten ihr Format und werden {WEB_WIDTH} px breit.
        </div>
        {st.webLook !== 'original' ? this.renderLookControls(v, true) : null}
        <div role="status" style={css(STATUS)}>
          {st.detecting || st.detectStatus ? st.detectStatus : ''}
        </div>
        <button type="button" className="btn" onClick={() => this.saveAllWeb()} style={css(BTN_MAIN)}>
          Alle Bilder als JPG laden
        </button>
        <div role="status" style={css(STATUS)}>
          {st.webStatus}
        </div>
        <div style={css(HINT)}>Farben und Rasterweite gelten auch für das Carousel unter «Social».</div>
        <details style={css('border-top: 1px solid #e6c7bb; padding-top: 12px')}>
          <summary style={css('cursor: pointer; font-size: 14px; font-weight: 700; color: #770A6A')}>
            Anderen Artikel wählen
          </summary>
          <div style={css('padding-top: 10px')}>{this.renderArticles()}</div>
        </details>
      </>
    )
    const right = (
      <article
        aria-label="Artikel mit gerasterten Fotos"
        style={css(
          'width: 100%; max-width: 760px; display: flex; flex-direction: column; gap: 14px; color: #1a1a1a'
        )}
      >
        {it.pre ? (
          <div
            style={css(
              'font-size: 14px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: #FF0D63'
            )}
          >
            {it.pre}
          </div>
        ) : null}
        <h2
          style={css('margin: 0; font-size: clamp(28px, 4.4vw, 44px); line-height: 1.08; font-weight: 900')}
        >
          {d.cover || it.title}
        </h2>
        {it.lead ? (
          <p
            style={css('margin: 0; font-size: clamp(17px, 2.2vw, 20px); line-height: 1.45; font-weight: 700')}
          >
            {it.lead}
          </p>
        ) : null}
        {it.author || it.date ? (
          <div style={css('font-size: 14px; color: #6b5f5a')}>
            {[it.author, it.date].filter(Boolean).join(' · ')}
          </div>
        ) : null}
        {hero >= 0 ? figure(hero, '') : null}
        {items.map((x, k) => {
          if (x.kind === 'photo') return figure(x.photo, x.caption)
          if (x.kind === 'heading')
            return (
              <h3
                key={k}
                style={css('margin: 14px 0 0; font-size: 24px; line-height: 1.2; font-weight: 900')}
              >
                {x.text}
              </h3>
            )
          if (x.kind === 'quote')
            return (
              <blockquote
                key={k}
                style={css(
                  'margin: 10px 0; padding: 0 0 0 20px; border-left: 6px solid #FF0D63; display: flex; flex-direction: column; gap: 6px'
                )}
              >
                <div style={css('font-size: 24px; line-height: 1.3; font-weight: 900; color: #770A6A')}>
                  {x.text}
                </div>
                {x.author ? <div style={css('font-size: 14px; color: #3d3d3d')}>{x.author}</div> : null}
              </blockquote>
            )
          return (
            <p key={k} style={css('margin: 0; font-size: 18px; line-height: 1.6; white-space: pre-line')}>
              {x.text}
            </p>
          )
        })}
        {!photos.length ? <div style={css(STATUS)}>Dieser Artikel hat keine Fotos.</div> : null}
      </article>
    )
    return this.columns(left, right)
  }

  renderStepBar(step, hasDeck): ReactNode {
    return (
      <nav aria-label="Schritte" className="bjc-steps">
        <ol
          style={css(
            'list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px'
          )}
        >
          {STEPS.map(([n, name]) => {
            const on = step === n,
              done = hasDeck && n < step,
              off = !hasDeck && n > 1
            return (
              <li key={n}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => this.setState({ step: n })}
                  disabled={off}
                  aria-current={on ? 'step' : undefined}
                  style={css(
                    `width: 100%; display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 14px; border-radius: 10px; border: 2px solid ${on ? '#770A6A' : off ? '#e6d8d2' : '#c9b2aa'}; background: ${on ? '#770A6A' : '#ffffff'}; color: ${on ? '#ffffff' : off ? '#9b8f8a' : '#1a1a1a'}; font: 700 15px 'Roboto', sans-serif; cursor: ${off ? 'not-allowed' : 'pointer'}; text-align: left`
                  )}
                >
                  <span
                    aria-hidden="true"
                    style={css(
                      `flex: 0 0 28px; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font: 900 14px 'Roboto', sans-serif; background: ${on ? '#FF0D63' : done ? '#770A6A' : '#FDDDD2'}; color: ${on || done ? '#ffffff' : '#770A6A'}`
                    )}
                  >
                    {done ? '✓' : n}
                  </span>
                  {name}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>
    )
  }

  renderNav(step): ReactNode {
    const prev = STEPS[step - 2],
      next = STEPS[step]
    const go = (n) => {
      this.setState({ step: n })
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    return (
      <div
        className="bjc-navbar"
        style={css(
          'display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-top: 1px solid #e6d8d2; padding-top: 18px'
        )}
      >
        {prev ? (
          <button
            type="button"
            className="btn"
            onClick={() => go(prev[0])}
            style={css(BTN_OUTLINE + '; padding: 0 16px; font-size: 14px')}
          >
            ← Zurück: {prev[1]}
          </button>
        ) : (
          <span />
        )}
        {next ? (
          <button
            type="button"
            className="btn"
            onClick={() => go(next[0])}
            style={css(BTN_MAIN + '; padding: 0 20px')}
          >
            Weiter: {next[1]} →
          </button>
        ) : null}
      </div>
    )
  }

  /** Two columns: a settings panel on the left, the slides on the right. */
  columns(left, right): ReactNode {
    return (
      <section style={css('display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start')}>
        <div
          className="bjc-panel"
          style={css(
            'flex: 1 1 320px; max-width: 400px; min-width: 0; display: flex; flex-direction: column; gap: 16px; background: #FDDDD2; border-radius: 12px; padding: 20px; box-sizing: border-box'
          )}
        >
          {left}
        </div>
        {/* The preview stays in view while the settings beside it scroll; taller than the window, it scrolls itself. */}
        <div
          className="bjc-stick"
          style={css(
            'flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 16px; position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 4px; margin: -4px; box-sizing: border-box'
          )}
        >
          {right}
        </div>
      </section>
    )
  }

  renderStep1(): ReactNode {
    const st = this.state,
      d = this.deck()
    return (
      <section style={css('display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start')}>
        <div
          className="bjc-panel"
          style={css(
            'flex: 1 1 360px; max-width: 560px; min-width: 0; background: #FDDDD2; border-radius: 12px; padding: 24px; box-sizing: border-box'
          )}
        >
          {this.renderArticles()}
        </div>
        <div style={css('flex: 999 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px')}>
          {d ? (
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 10px; border: 2px solid #770A6A; border-radius: 12px; padding: 18px'
              )}
            >
              <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Offen</div>
              <div style={css('font-size: 18px; font-weight: 900; line-height: 1.25')}>{d.cover}</div>
              <button
                type="button"
                className="btn"
                onClick={() => this.setState({ step: 2 })}
                style={css(BTN_MAIN + '; align-self: flex-start; padding: 0 18px')}
              >
                Weiter bearbeiten →
              </button>
            </div>
          ) : null}
          <div
            style={css(
              'display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.5; color: #3d3d3d; max-width: 640px'
            )}
          >
            <div style={css('font-size: 18px; font-weight: 900; color: #1a1a1a')}>
              {st.loadingArt >= 0 ? 'Artikel wird geladen …' : 'So entsteht ein Post'}
            </div>
            <div>
              <strong>1 · Artikel:</strong> Wähle links einen Artikel oder eine Frage des Tages, füge einen
              Link ein oder starte einen leeren Post.
            </div>
            <div>
              <strong>2 · Inhalt:</strong> Texte, Fotos mit Credits und Zitate oder Antworten auswählen.
            </div>
            <div>
              <strong>3 · Gestaltung:</strong> Format, Raster, Farben und Logo für alle Slides. Ein Klick auf
              eine Slide öffnet ihre eigenen Einstellungen.
            </div>
            <div>
              <strong>4 · Vorschau & Export:</strong> So sieht der Post auf Instagram aus. Dort holst du PNGs,
              Caption und Alt-Texte.
            </div>
          </div>
        </div>
      </section>
    )
  }

  renderStep2(): ReactNode {
    const v = this.vals(),
      st = this.state
    const tabs = [
      ['text', 'Texte'],
      ['fotos', 'Fotos & Motive'],
      ['zitate', v.isPoll ? 'Antworten' : 'Zitate']
    ]
    const left = (
      <>
        <div
          role="tablist"
          aria-label="Inhalt"
          style={css(
            'display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; background: #ffffff; border-radius: 10px; padding: 4px'
          )}
        >
          {tabs.map(([id, name]) => {
            const on = st.ctab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                className="btn"
                onClick={() => this.setState({ ctab: id })}
                style={css(
                  `min-height: 40px; padding: 0 4px; border-radius: 8px; border: 0; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 700 13px 'Roboto', sans-serif; cursor: pointer`
                )}
              >
                {name}
              </button>
            )
          })}
        </div>
        <div role="tabpanel" style={css('display: flex; flex-direction: column; gap: 16px')}>
          {this.renderControls(st.ctab)}
        </div>
      </>
    )
    const right = (
      <>
        {this.deckHead(v, false)}
        <div
          style={css(
            'display: flex; gap: 18px; overflow-x: auto; padding-bottom: 12px; scroll-snap-type: x mandatory'
          )}
        >
          {v.slides.map((s) => (
            <div
              key={s.key}
              style={css(
                'flex: 0 0 260px; display: flex; flex-direction: column; gap: 8px; scroll-snap-align: start'
              )}
            >
              <canvas
                ref={s.ref}
                role="img"
                aria-label={s.aria}
                style={css(
                  `display: block; width: 260px; aspect-ratio: ${s.ratio}; border-radius: 6px; background: #f5f5f5; box-shadow: 0 1px 4px rgba(0,0,0,0.15)`
                )}
              />
              <span
                style={css(
                  'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #770A6A'
                )}
              >
                {s.label}
              </span>
              {s.factable ? (
                <input
                  type="text"
                  value={s.fact}
                  onChange={s.onFact}
                  placeholder="Grosser Fakt (leer = keiner)"
                  aria-label={'Grosser Fakt auf Slide ' + s.num}
                  style={css(
                    "min-height: 32px; box-sizing: border-box; border: 1px solid #c9b2aa; border-radius: 6px; padding: 0 8px; font: 700 12px 'Roboto', sans-serif"
                  )}
                />
              ) : null}
              {s.headable ? (
                <input
                  type="text"
                  value={s.head}
                  onChange={s.onHead}
                  placeholder="Zwischentitel (optional)"
                  aria-label={'Zwischentitel von Slide ' + s.num}
                  style={css(
                    "min-height: 32px; box-sizing: border-box; border: 1px solid #c9b2aa; border-radius: 6px; padding: 0 8px; font: 700 12px 'Roboto', sans-serif"
                  )}
                />
              ) : null}
              {s.cont ? (
                <div style={css(HINT)}>
                  Fortsetzung. Den Text änderst du auf der ersten Slide dieses Zitats.
                </div>
              ) : (
                <textarea
                  value={s.text}
                  onChange={s.onText}
                  rows={5}
                  aria-label={s.textAria}
                  style={css(
                    "resize: vertical; border: 1px solid #c9b2aa; border-radius: 6px; padding: 8px; font: 400 13px/1.4 'Roboto', sans-serif"
                  )}
                />
              )}
            </div>
          ))}
        </div>
        <div style={css(`display: ${st.single ? 'none' : 'flex'}; gap: 8px; flex-wrap: wrap`)}>
          <button
            type="button"
            className="btn"
            onClick={v.addSlide}
            style={css(BTN_OUTLINE + '; padding: 0 14px; font-size: 14px')}
          >
            Textslide hinzufügen
          </button>
          <button
            type="button"
            className="btn"
            onClick={v.removeSlide}
            style={css(
              "min-height: 40px; padding: 0 14px; border-radius: 8px; border: 2px solid #c9b2aa; background: transparent; color: #3d3d3d; font: 500 14px 'Roboto', sans-serif; cursor: pointer"
            )}
          >
            Letzte Textslide entfernen
          </button>
        </div>
      </>
    )
    return this.columns(left, right)
  }

  /** Hints before the export (`deckNotes`): too many slides, missing, shortened or changed words. */
  renderNotes(notes): ReactNode {
    return notes.map((n) => (
      <div
        key={n.text}
        style={css(
          `font-size: 13px; line-height: 1.4; font-weight: ${n.warn ? 700 : 400}; color: ${n.warn ? '#c4004a' : '#3d3d3d'}`
        )}
      >
        {n.text}
      </div>
    ))
  }

  deckHead(v, withSave): ReactNode {
    const st = this.state
    return (
      <div
        style={css(
          'display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between'
        )}
      >
        <div style={css('display: flex; flex-direction: column; gap: 2px')}>
          <div style={css('font-size: 14px; color: #3d3d3d')}>{v.deckInfo}</div>
          {this.renderNotes(v.notes)}
          {withSave ? (
            <div role="status" style={css('font-size: 13px; color: #3d3d3d')}>
              {st.saveStatus}
            </div>
          ) : null}
        </div>
        {withSave ? (
          <button
            type="button"
            className="btn"
            onClick={v.saveAll}
            style={css(BTN_MAIN + '; padding: 0 18px')}
          >
            Alle Slides als PNG speichern
          </button>
        ) : null}
      </div>
    )
  }

  renderStep3(): ReactNode {
    const v = this.vals()
    const left = (
      <>
        <div style={css(SECTION_HEAD)}>Für alle Slides</div>
        {this.renderControls('design')}
      </>
    )
    const right = (
      <>
        {this.deckHead(v, false)}
        <div style={css(HINT + '; font-size: 14px')}>
          Klick auf eine Slide öffnet darunter ihre eigenen Einstellungen: Foto, Ausschnitt, Text auf dem Bild
          und Raster.
        </div>
        <div
          style={css(
            'display: flex; gap: 14px; overflow-x: auto; padding: 4px 4px 12px; scroll-snap-type: x mandatory'
          )}
        >
          {v.slides.map((s) => (
            <div
              key={s.key}
              style={css(
                'flex: 0 0 200px; display: flex; flex-direction: column; gap: 6px; scroll-snap-align: start'
              )}
            >
              {s.editable ? (
                <button
                  type="button"
                  className="btn"
                  onClick={s.openEdit}
                  aria-pressed={s.editPressed}
                  aria-label={'Slide ' + s.num + ' einzeln bearbeiten'}
                  style={css(
                    `display: block; padding: 0; border-radius: 8px; border: 3px solid ${s.editPressed ? '#FF0D63' : 'transparent'}; background: transparent; cursor: pointer`
                  )}
                >
                  <canvas
                    ref={s.ref}
                    role="img"
                    aria-label={s.aria}
                    style={css(
                      `display: block; width: 188px; aspect-ratio: ${s.ratio}; border-radius: 5px; background: #f5f5f5; box-shadow: 0 1px 4px rgba(0,0,0,0.15)`
                    )}
                  />
                </button>
              ) : (
                <div style={css('border: 3px solid transparent')}>
                  <canvas
                    ref={s.ref}
                    role="img"
                    aria-label={s.aria}
                    style={css(
                      `display: block; width: 188px; aspect-ratio: ${s.ratio}; border-radius: 5px; background: #f5f5f5; box-shadow: 0 1px 4px rgba(0,0,0,0.15)`
                    )}
                  />
                </div>
              )}
              <span
                style={css(
                  `font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: ${s.editPressed ? '#FF0D63' : '#770A6A'}`
                )}
              >
                {s.label}
              </span>
            </div>
          ))}
        </div>
        {v.es ? this.renderEditor(v) : null}
      </>
    )
    return this.columns(left, right)
  }

  renderStep4(): ReactNode {
    const v = this.vals(),
      st = this.state
    return (
      <section style={css('display: flex; flex-wrap: wrap; gap: 40px; align-items: flex-start')}>
        <div
          style={css(
            'flex: 0 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 10px; align-items: center'
          )}
        >
          {this.renderInstagram(v)}
          <div style={css(HINT + '; text-align: center')}>
            Vorschau im Instagram-Feed. Wische oder nutze die Pfeile.
          </div>
        </div>
        <div style={css('flex: 999 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 18px')}>
          <div style={css('display: flex; flex-direction: column; gap: 10px')}>
            <div style={css(SECTION_HEAD)}>Bilder</div>
            {this.deckHead(v, true)}
            <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
              {v.slides.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className="btn"
                  onClick={s.save}
                  title={s.label}
                  style={css(
                    "min-height: 34px; padding: 0 10px; border-radius: 6px; border: 2px solid #770A6A; background: transparent; color: #770A6A; font: 500 12px 'Roboto', sans-serif; cursor: pointer"
                  )}
                >
                  Slide {s.num} PNG
                </button>
              ))}
            </div>
          </div>
          <div
            style={css(
              'display: flex; flex-direction: column; gap: 8px; background: #f7f3f1; border-radius: 12px; padding: 18px'
            )}
          >
            <div
              style={css(
                'display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap'
              )}
            >
              <label htmlFor="sc-caption" style={css(SECTION_HEAD)}>
                Caption
              </label>
              <button
                type="button"
                className="btn"
                onClick={v.copyCaption}
                style={css(BTN_OUTLINE + '; padding: 0 12px')}
              >
                {st.copied ? 'Kopiert' : 'Caption mit Bildnachweis kopieren'}
              </button>
            </div>
            <textarea
              id="sc-caption"
              ref={(el) => {
                this.captionEl = el
              }}
              value={v.caption}
              onChange={v.onCaption}
              rows={7}
              style={css(
                "resize: vertical; border: 1px solid #c9b2aa; border-radius: 6px; padding: 10px; font: 400 14px/1.5 'Roboto', sans-serif"
              )}
            />
            <div style={css('font-size: 13px; line-height: 1.4')}>
              <strong>Bildnachweis</strong>, wird beim Kopieren angehängt: {v.credits}
            </div>
          </div>
          <div
            style={css(
              'display: flex; flex-direction: column; gap: 8px; background: #f7f3f1; border-radius: 12px; padding: 18px'
            )}
          >
            <div
              style={css(
                'display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap'
              )}
            >
              <div style={css(SECTION_HEAD)}>Alt-Texte</div>
              <button
                type="button"
                className="btn"
                onClick={v.copyAllAlt}
                style={css(BTN_OUTLINE + '; padding: 0 12px')}
              >
                {st.altCopied === 'all' ? 'Kopiert' : 'Alle Alt-Texte kopieren'}
              </button>
            </div>
            <div style={css(HINT)}>
              Beim Hochladen pro Bild unter «Barrierefreiheit» bzw. «Alternativtext» einfügen.
            </div>
            {v.slides.map((s) => (
              <div
                key={s.key}
                style={css(
                  'display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.4; padding: 8px 0; border-top: 1px solid #e6d8d2'
                )}
              >
                <strong style={css('flex: 0 0 64px; color: #770A6A')}>Slide {s.num}</strong>
                <span style={css('flex: 1; min-width: 0')}>{s.alt}</span>
                <button
                  type="button"
                  className="btn"
                  onClick={s.copyAlt}
                  style={css(
                    "flex: 0 0 auto; min-height: 30px; padding: 0 10px; border-radius: 6px; border: 2px solid #770A6A; background: transparent; color: #770A6A; font: 500 12px 'Roboto', sans-serif; cursor: pointer"
                  )}
                >
                  {st.altCopied === s.num ? 'Kopiert' : 'Kopieren'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    )
  }

  /** The post as it appears in the Instagram feed: profile row, swipeable slides, dots, caption. */
  renderInstagram(v): ReactNode {
    const st = this.state,
      n = v.slides.length,
      idx = Math.min(st.igIdx, Math.max(0, n - 1))
    const go = (k) => {
      const el = this.igTrack
      if (!el) return
      const t = Math.max(0, Math.min(n - 1, k))
      el.scrollTo({ left: t * el.clientWidth, behavior: 'smooth' })
    }
    const onScroll = (e) => {
      const el = e.currentTarget,
        k = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
      if (k !== this.state.igIdx) this.setState({ igIdx: k })
    }
    const icon = (d, label) => (
      <svg
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#000000"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <title>{label}</title>
        <path d={d} />
      </svg>
    )
    const capText =
      v.caption + (v.creditsRaw && v.caption.indexOf(v.creditsRaw) < 0 ? '\n\n' + v.creditsRaw : '')
    // Instagram shows about the first 90 characters, then «… mehr».
    const oneLine = capText.replace(/\s+/g, ' ').trim(),
      capShort =
        oneLine.length > 90
          ? oneLine
              .slice(0, 90)
              .replace(/\s+\S*$/, '')
              .replace(/[.,;:!?]+$/, '')
          : ''
    const arrow = (dir) => (
      <button
        type="button"
        className="btn"
        onClick={() => go(idx + dir)}
        aria-label={dir < 0 ? 'Vorherige Slide' : 'Nächste Slide'}
        style={css(
          `position: absolute; top: 50%; ${dir < 0 ? 'left' : 'right'}: 8px; transform: translateY(-50%); width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; background: rgba(255,255,255,0.85); color: #262626; font: 700 16px sans-serif; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.25)`
        )}
      >
        {dir < 0 ? '‹' : '›'}
      </button>
    )
    return (
      <article
        aria-label="Instagram-Vorschau"
        style={css(
          "width: 100%; max-width: 400px; background: #ffffff; border: 1px solid #dbdbdb; border-radius: 10px; overflow: hidden; color: #000000; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
        )}
      >
        <div style={css('display: flex; align-items: center; gap: 10px; padding: 10px 12px')}>
          <span
            aria-hidden="true"
            style={css(
              'flex: 0 0 34px; width: 34px; height: 34px; border-radius: 50%; padding: 2px; box-sizing: border-box; background: conic-gradient(#FF0D63, #770A6A, #FF0D63)'
            )}
          >
            <span
              style={css(
                "display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; border-radius: 50%; border: 2px solid #ffffff; box-sizing: border-box; background: #000000; color: #ffffff; font: 900 15px 'Roboto', sans-serif"
              )}
            >
              b
            </span>
          </span>
          <span style={css('display: flex; flex-direction: column; line-height: 1.2; flex: 1')}>
            <strong style={css('font-size: 14px')}>bajour</strong>
            <span style={css('font-size: 12px; color: #262626')}>Basel</span>
          </span>
          <span aria-hidden="true" style={css('font-size: 18px; letter-spacing: 1px')}>
            ···
          </span>
        </div>
        <div style={css('position: relative')}>
          <div
            ref={(el) => {
              this.igTrack = el
            }}
            onScroll={onScroll}
            className="igtrack"
            style={css(
              'display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none'
            )}
          >
            {v.slides.map((s) => (
              <canvas
                key={s.key}
                ref={s.ref}
                role="img"
                aria-label={s.aria}
                style={css(
                  `flex: 0 0 100%; display: block; width: 100%; aspect-ratio: ${s.ratio}; scroll-snap-align: start; background: #f5f5f5`
                )}
              />
            ))}
          </div>
          {n > 1 ? (
            <span
              style={css(
                'position: absolute; top: 10px; right: 10px; padding: 3px 8px; border-radius: 12px; background: rgba(26,26,26,0.7); color: #ffffff; font-size: 12px; font-weight: 600'
              )}
            >
              {idx + 1}/{n}
            </span>
          ) : null}
          {idx > 0 ? arrow(-1) : null}
          {idx < n - 1 ? arrow(1) : null}
        </div>
        <div style={css('display: flex; align-items: center; padding: 8px 12px 4px; gap: 14px')}>
          {icon(
            'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z',
            'Gefällt mir'
          )}
          {icon(
            'M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6A8.4 8.4 0 1 1 20.5 11.6z',
            'Kommentieren'
          )}
          {icon('M21.5 3.5 10.6 13.4M21.5 3.5l-6.9 17-4-7.1-7.1-4z', 'Teilen')}
          <span style={css('flex: 1; display: flex; justify-content: center; gap: 4px')}>
            {n > 1
              ? v.slides.map((s, k) => (
                  <span
                    key={s.key}
                    aria-hidden="true"
                    style={css(
                      `width: 6px; height: 6px; border-radius: 50%; background: ${k === idx ? '#0095f6' : '#c7c7c7'}`
                    )}
                  />
                ))
              : null}
          </span>
          {icon('M18.5 21 12 15.5 5.5 21V4.5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1z', 'Speichern')}
        </div>
        <div
          style={css(
            'padding: 4px 12px 14px; font-size: 14px; line-height: 1.4; display: flex; flex-direction: column; gap: 6px'
          )}
        >
          {st.igMore || !capShort ? (
            <div style={css('white-space: pre-line')}>
              <strong>bajour</strong> {capText}
            </div>
          ) : null}
          {!st.igMore && capShort ? (
            <div>
              <strong>bajour</strong> {capShort}
              <span style={css('color: #737373')}>… </span>
              <button
                type="button"
                className="btn"
                onClick={() => this.setState({ igMore: true })}
                style={css(
                  'display: inline; padding: 0; border: 0; background: transparent; color: #737373; font: inherit; cursor: pointer'
                )}
              >
                mehr
              </button>
            </div>
          ) : null}
          {st.igMore && capShort ? (
            <button
              type="button"
              className="btn"
              onClick={() => this.setState({ igMore: false })}
              style={css(
                'align-self: flex-start; padding: 0; border: 0; background: transparent; color: #737373; font: inherit; cursor: pointer'
              )}
            >
              weniger
            </button>
          ) : null}
          <span
            style={css('font-size: 11px; color: #737373; text-transform: uppercase; letter-spacing: 0.02em')}
          >
            Gerade eben
          </span>
        </div>
      </article>
    )
  }

  renderControls(part): ReactNode {
    const v = this.vals()
    const st = this.state
    return (
      <>
        {part === 'text' ? (
          <div style={css('display: flex; flex-direction: column; gap: 8px')}>
            {this.art() && this.art().manual ? (
              <div style={css('display: flex; flex-direction: column; gap: 4px')}>
                <label htmlFor="sc-pre" style={css('font-size: 13px; font-weight: 500')}>
                  Dachzeile über dem Titel
                </label>
                <input
                  id="sc-pre"
                  type="text"
                  value={this.art().pre}
                  onChange={(e) => this.setPre(e.target.value)}
                  placeholder="z.B. Basel"
                  style={css(
                    "min-height: 40px; box-sizing: border-box; border: 1px solid #770A6A; border-radius: 6px; padding: 0 8px; font: 400 13px 'Roboto', sans-serif"
                  )}
                />
              </div>
            ) : null}
            <label
              style={css(
                'display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 500'
              )}
            >
              Artikeltext
              <textarea
                value={v.bodyText}
                onChange={v.onBody}
                rows={5}
                placeholder="Ganzen Artikeltext hier einfügen."
                style={css(
                  "resize: vertical; border: 1px solid #770A6A; border-radius: 6px; padding: 8px; font: 400 13px/1.4 'Roboto', sans-serif"
                )}
              />
            </label>
            {st.canSample ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.generate()}
                disabled={st.generating}
                style={css(BTN_MAIN)}
              >
                {st.generating ? 'Claude schreibt …' : 'Slides mit Claude schreiben'}
              </button>
            ) : null}
            <button
              type="button"
              className="btn"
              onClick={v.onFallback}
              style={css(
                "min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: transparent; color: #770A6A; font: 500 14px 'Roboto', sans-serif; cursor: pointer"
              )}
            >
              Ohne KI aus dem Artikel erstellen
            </button>
            <div role="status" style={css(STATUS)}>
              {st.genStatus}
            </div>
            {v.passages.length && !st.single ? (
              <details style={css('display: flex; flex-direction: column; gap: 6px')}>
                <summary style={css('cursor: pointer; font-size: 13px; font-weight: 700; color: #770A6A')}>
                  Textstellen aus dem Artikel ({v.passages.length}) als Slide übernehmen
                </summary>
                <div
                  style={css(
                    'display: flex; flex-direction: column; gap: 6px; max-height: 420px; overflow: auto; padding: 6px 4px 0 0'
                  )}
                >
                  {v.passages.map((ps, k) => (
                    <div
                      key={k}
                      style={css(
                        'display: flex; gap: 6px; align-items: flex-start; padding: 8px; border-radius: 8px; background: #ffffff'
                      )}
                    >
                      <span className="clamp4" style={css('flex: 1; font-size: 12px; line-height: 1.35')}>
                        {ps.text}
                      </span>
                      <button
                        type="button"
                        className="btn"
                        onClick={ps.add}
                        aria-label="Als Slide übernehmen"
                        title="Als Slide übernehmen"
                        style={css(
                          "flex: 0 0 auto; min-height: 32px; padding: 0 10px; border-radius: 16px; border: 2px solid #770A6A; background: #770A6A; color: #ffffff; font: 700 12px 'Roboto', sans-serif; cursor: pointer"
                        )}
                      >
                        + Slide
                      </button>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}
          </div>
        ) : null}

        {part === 'fotos' ? (
          <div style={css('display: flex; flex-direction: column; gap: 8px')}>
            <div
              role="radiogroup"
              aria-label="Fotos im Post"
              style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
            >
              {[
                [false, 'Mit Fotos'],
                [true, 'Ganz ohne Fotos']
              ].map(([none, name]) => {
                const on = !!(this.deck() && this.deck().noPhotos) === none
                return (
                  <button
                    key={name}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="btn"
                    onClick={() => this.setDeck({ noPhotos: none, coverNone: false }, { editKey: null })}
                    style={css(
                      `min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 14px 'Roboto', sans-serif; cursor: pointer`
                    )}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
            {this.deck() && this.deck().noPhotos ? (
              <div style={css(HINT)}>
                Alle Slides zeigen nur Schrift auf Farbe, ohne Bildslides und ohne Bildstreifen. Die Fotos
                bleiben hier gespeichert, falls du zurückwechselst. Einzelne Slides kannst du in «Gestaltung»
                trotzdem mit einem Foto versehen.
              </div>
            ) : null}
            <div style={css(HINT)}>
              {v.photoCount} Das Titelbild bekommt die Lupe, die übrigen Fotos werden eigene Bildslides.
            </div>
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 8px; max-height: 520px; overflow: auto; padding-right: 4px'
              )}
            >
              {v.photos.map((ph) => (
                <div
                  key={ph.creditId}
                  style={css(
                    `display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 8px; border: 2px solid ${ph.border}; background: #ffffff`
                  )}
                >
                  <div style={css('display: flex; gap: 8px; align-items: flex-start')}>
                    <img
                      src={ph.img}
                      alt={ph.caption}
                      style={css(
                        'flex: 0 0 84px; width: 84px; height: 56px; object-fit: cover; border-radius: 4px'
                      )}
                    />
                    <div style={css('display: flex; flex-direction: column; gap: 2px; min-width: 0')}>
                      <span style={css('font-size: 12px; font-weight: 700; color: #770A6A')}>{ph.num}</span>
                      <span
                        className="clamp2"
                        style={css('font-size: 12px; line-height: 1.3; color: #3d3d3d')}
                      >
                        {ph.caption}
                      </span>
                    </div>
                  </div>
                  <label htmlFor={ph.creditId} style={css('font-size: 12px; font-weight: 500')}>
                    Credit
                  </label>
                  <input
                    id={ph.creditId}
                    type="text"
                    value={ph.credit}
                    onChange={ph.onCredit}
                    placeholder="Name Fotograf*in oder Quelle"
                    style={css(
                      `min-height: 34px; box-sizing: border-box; border: 2px solid ${ph.creditBorder}; border-radius: 6px; padding: 0 8px; font: 400 13px 'Roboto', sans-serif`
                    )}
                  />
                  <div style={css('font-size: 12px; font-weight: 700; color: #c4004a')}>{ph.creditHint}</div>
                  <div style={css('display: flex; flex-wrap: wrap; gap: 4px')}>
                    <button
                      type="button"
                      className="btn"
                      onClick={ph.setCover}
                      aria-pressed={ph.coverPressed}
                      style={css(
                        `min-height: 32px; padding: 0 8px; border-radius: 16px; border: 2px solid #770A6A; background: ${ph.coverBg}; color: ${ph.coverFg}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      {ph.coverLabel}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={ph.toggleUse}
                      aria-pressed={ph.usePressed}
                      style={css(
                        `min-height: 32px; padding: 0 8px; border-radius: 16px; border: 2px solid ${ph.useBorder}; background: ${ph.useBg}; color: ${ph.useFg}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      {ph.useLabel}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={ph.setEdit}
                      aria-pressed={ph.editPressed}
                      style={css(
                        "min-height: 32px; padding: 0 8px; border-radius: 16px; border: 2px solid #770A6A; background: #ffffff; color: #770A6A; font: 500 12px 'Roboto', sans-serif; cursor: pointer"
                      )}
                    >
                      {ph.editLabel}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={ph.remove}
                      aria-label="Foto entfernen"
                      title="Foto entfernen"
                      style={css(
                        "width: 32px; min-height: 32px; padding: 0; border-radius: 16px; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d; font: 700 14px 'Roboto', sans-serif; cursor: pointer"
                      )}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <label
              className="btn"
              style={css(
                "position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; border-radius: 8px; border: 2px dashed #770A6A; color: #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer"
              )}
            >
              {v.uploadLabel}
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={v.onUpload}
                style={css('position: absolute; width: 1px; height: 1px; opacity: 0')}
              />
            </label>
            <div
              role="status"
              style={css('font-size: 12px; font-weight: 700; line-height: 1.4; color: #c4004a')}
            >
              {v.creditWarn}
            </div>
            <div style={css('font-size: 13px; font-weight: 700; margin-top: 4px')}>
              Motive in {v.editName}
            </div>
            {st.canImages && v.hasEditPhoto ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.detect()}
                disabled={st.detecting}
                style={css(BTN_MAIN_SM)}
              >
                {st.detecting ? 'Claude sucht …' : 'Gesichter & Motive erkennen (Claude)'}
              </button>
            ) : null}
            {v.hasEditPhoto ? (
              <button type="button" className="btn" onClick={v.onSalient} style={css(BTN_OUTLINE)}>
                Ausschnitte suchen ohne KI
              </button>
            ) : null}
            <div role="status" style={css(STATUS)}>
              {st.detectStatus}
            </div>
            {v.regionChips.map((rc, k) => (
              <div key={k} style={css('display: flex; gap: 6px; align-items: stretch')}>
                <button
                  type="button"
                  className="btn"
                  onClick={rc.toggle}
                  aria-pressed={rc.pressed}
                  title="An- oder abschalten"
                  style={css(
                    `flex: 1; min-height: 36px; padding: 0 10px; text-align: left; border-radius: 18px; border: 2px solid ${rc.color}; background: ${rc.bg}; color: ${rc.fg}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                  )}
                >
                  {rc.text}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={rc.up}
                  aria-label="Nach vorne"
                  title="Nach vorne"
                  style={css(
                    "width: 36px; min-height: 36px; padding: 0; border-radius: 18px; border: 2px solid #770A6A; background: #ffffff; color: #770A6A; font: 700 15px 'Roboto', sans-serif; cursor: pointer"
                  )}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={rc.remove}
                  aria-label="Bereich entfernen"
                  title="Entfernen"
                  style={css(
                    "width: 36px; min-height: 36px; padding: 0; border-radius: 18px; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d; font: 700 15px 'Roboto', sans-serif; cursor: pointer"
                  )}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {part === 'zitate' ? (
          <div style={css('display: flex; flex-direction: column; gap: 8px')}>
            {v.isPoll && !(this.art() && this.art().manual) ? (
              <div
                style={css(
                  'display: flex; flex-direction: column; gap: 4px; padding: 10px; border-radius: 8px; background: #ffffff'
                )}
              >
                <button
                  type="button"
                  className="btn"
                  onClick={() => this.refreshAnswers()}
                  disabled={st.refreshing}
                  style={css(BTN_MAIN_SM)}
                >
                  {st.refreshing ? 'Lädt …' : 'Antworten aktualisieren'}
                </button>
                <div role="status" style={css(STATUS)}>
                  {st.refreshStatus ||
                    'Holt Antworten, die seit dem Öffnen dazugekommen sind. Deine Auswahl und Positionen bleiben.'}
                </div>
              </div>
            ) : null}
            <div style={css(HINT)}>
              {v.isPoll
                ? v.quoteCount +
                  ' Eingeladene Stimmen stehen zuoberst, dann die Antworten nach Bewertung der Leser*innen. Jede eingeschaltete Antwort wird eine eigene Slide. Achte auf eine ausgewogene Auswahl.'
                : v.quoteCount +
                  ' Jedes eingeschaltete Zitat wird eine eigene Slide, mit Porträt, wenn der Artikel eines hat.'}
            </div>
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 8px; max-height: 520px; overflow: auto; padding-right: 4px'
              )}
            >
              {v.quotes.map((q) => (
                <div
                  key={q.authorId}
                  style={css(
                    'display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 8px; background: #ffffff'
                  )}
                >
                  {q.meta ? (
                    <div style={css('font-size: 12px; font-weight: 500; color: #770A6A')}>{q.meta}</div>
                  ) : null}
                  {q.stances.length ? (
                    <div style={css('display: flex; flex-wrap: wrap; gap: 4px; align-items: center')}>
                      <span style={css('font-size: 12px; font-weight: 500')}>Position</span>
                      {q.stances.map((sn) => (
                        <button
                          key={sn.name}
                          type="button"
                          className="btn"
                          onClick={sn.pick}
                          aria-pressed={sn.on}
                          style={css(
                            `min-height: 30px; padding: 0 10px; border-radius: 15px; border: 2px solid ${sn.on ? '#770A6A' : '#c9b2aa'}; background: ${sn.on ? '#770A6A' : '#ffffff'}; color: ${sn.on ? '#ffffff' : '#3d3d3d'}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
                          )}
                        >
                          {sn.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {q.state && q.canCut ? (
                    <div
                      role="group"
                      aria-label="Länge der Antwort"
                      style={css('display: flex; flex-wrap: wrap; gap: 4px; align-items: center')}
                    >
                      <span style={css('font-size: 12px; font-weight: 500')}>Antwort</span>
                      {[
                        ['Ganz', q.state === 'ganz', q.whole],
                        ['Ausschnitt', !!q.sentences && q.state !== 'ganz', q.part]
                      ].map(([name, on, pick]) => (
                        <button
                          key={name}
                          type="button"
                          className="btn"
                          onClick={pick}
                          aria-pressed={on}
                          style={css(
                            `min-height: 30px; padding: 0 10px; border-radius: 15px; border: 2px solid ${on ? '#770A6A' : '#c9b2aa'}; background: ${on ? '#770A6A' : '#ffffff'}; color: ${on ? '#ffffff' : '#3d3d3d'}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
                          )}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {q.sentences ? (
                    <div style={css('display: flex; flex-direction: column; gap: 4px')}>
                      <div style={css(HINT)}>
                        Klicke die Sätze an, die bleiben. Was fehlt, steht als «[…]» auf der Slide.
                      </div>
                      {q.sentences.map((sn, i) => (
                        <button
                          key={i}
                          type="button"
                          className="btn"
                          onClick={sn.toggle}
                          aria-pressed={sn.on}
                          style={css(
                            `text-align: left; padding: 6px 8px; border-radius: 6px; border: 1px solid ${sn.on ? '#770A6A' : '#e6d8d2'}; background: ${sn.on ? '#f7e9ef' : '#ffffff'}; color: ${sn.on ? '#1a1a1a' : '#6b6b6b'}; font: ${sn.on ? 700 : 400} 13px/1.35 'Roboto', sans-serif; cursor: pointer`
                          )}
                        >
                          {sn.text}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="clamp4"
                      style={css('font-size: 13px; font-weight: 700; line-height: 1.35')}
                    >
                      {q.text}
                    </div>
                  )}
                  {q.state === 'geaendert' ? (
                    <div style={css('font-size: 12px; font-weight: 700; color: #c4004a')}>
                      Von Hand geändert: Der Wortlaut stimmt nicht mehr mit der Antwort überein.
                      {q.canCut ? ' «Ganz» stellt sie wieder her.' : ''}
                    </div>
                  ) : null}
                  <label htmlFor={q.authorId} style={css('font-size: 12px; font-weight: 500')}>
                    Wer spricht
                  </label>
                  <input
                    id={q.authorId}
                    type="text"
                    value={q.author}
                    onChange={q.onAuthor}
                    placeholder="Name, Funktion"
                    style={css(
                      `min-height: 34px; box-sizing: border-box; border: 2px solid ${q.authorBorder}; border-radius: 6px; padding: 0 8px; font: 400 13px 'Roboto', sans-serif`
                    )}
                  />
                  <div style={css('font-size: 12px; font-weight: 700; color: #c4004a')}>{q.authorHint}</div>
                  <div style={css('display: flex; flex-wrap: wrap; gap: 4px; align-items: center')}>
                    <button
                      type="button"
                      className="btn"
                      onClick={q.toggle}
                      aria-pressed={q.usePressed}
                      style={css(
                        `min-height: 32px; padding: 0 8px; border-radius: 16px; border: 2px solid ${q.useBorder}; background: ${q.useBg}; color: ${q.useFg}; font: 500 12px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      {q.useLabel}
                    </button>
                    <span style={css('font-size: 12px; color: #3d3d3d; flex: 1')}>{q.photoInfo}</span>
                    <button
                      type="button"
                      className="btn"
                      onClick={q.remove}
                      aria-label="Zitat entfernen"
                      title="Zitat entfernen"
                      style={css(
                        "width: 32px; min-height: 32px; padding: 0; border-radius: 16px; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d; font: 700 14px 'Roboto', sans-serif; cursor: pointer"
                      )}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {st.canSample ? (
              <button
                type="button"
                className="btn"
                onClick={() => this.findQuotesAi()}
                disabled={st.quoting}
                style={css(BTN_MAIN_SM)}
              >
                {st.quoting ? 'Claude sucht …' : 'Zitate im Text finden (Claude)'}
              </button>
            ) : null}
            <button type="button" className="btn" onClick={v.onFindQuotesPlain} style={css(BTN_OUTLINE)}>
              Stellen in «» suchen ohne KI
            </button>
            <div role="status" style={css(STATUS)}>
              {st.quoteStatus}
            </div>
          </div>
        ) : null}

        {part === 'design' ? (
          <div style={css('display: flex; flex-direction: column; gap: 12px')}>
            <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 8px')}>
              {[
                [false, 'Carousel'],
                [true, 'Einzelbild (1 Slide)']
              ].map(([one, name]) => (
                <button
                  key={name}
                  type="button"
                  className="btn"
                  onClick={() => this.setState({ single: one, editKey: null })}
                  aria-pressed={st.single === one}
                  style={css(
                    `min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: ${st.single === one ? '#770A6A' : 'transparent'}; color: ${st.single === one ? '#ffffff' : '#770A6A'}; font: 500 14px 'Roboto', sans-serif; cursor: pointer`
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
            <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 8px')}>
              {v.formats.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  className="btn"
                  onClick={f.pick}
                  aria-pressed={f.pressed}
                  style={css(
                    `min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; background: ${f.bg}; color: ${f.fg}; font: 500 14px 'Roboto', sans-serif; cursor: pointer`
                  )}
                >
                  {f.name}
                </button>
              ))}
            </div>
            {this.renderRasterStyle()}
            {st.rasterStyle !== 'fein' ? (
              <div style={css(HINT)}>
                Bildfarbe, Rasterweite und Fenster gelten nur für den Stil «Fein». Der gewählte Stil bringt
                seine Farben mit.
              </div>
            ) : null}
            {this.renderLookControls(v)}
            <div style={css('display: flex; flex-direction: column; gap: 8px')}>
              <button
                type="button"
                className="btn"
                onClick={() => this.setState({ logoOn: !st.logoOn })}
                aria-pressed={st.logoOn}
                style={css(
                  `min-height: 40px; border-radius: 8px; border: 2px solid #1a1a1a; background: ${st.logoOn ? '#1a1a1a' : 'transparent'}; color: ${st.logoOn ? '#ffffff' : '#1a1a1a'}; font: 700 14px 'Roboto', sans-serif; cursor: pointer`
                )}
              >
                {st.logoOn ? '«b»-Logo eingeblendet ✓' : '«b»-Logo ausgeblendet'}
              </button>
              {st.logoOn ? (
                <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                  <div style={css('font-size: 13px; font-weight: 500')}>Ecke</div>
                  <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
                    {v.logoPositions.map((lp) => (
                      <button
                        key={lp.name}
                        type="button"
                        className="btn"
                        onClick={lp.pick}
                        aria-pressed={lp.pressed}
                        style={css(
                          `min-height: 36px; border-radius: 8px; border: 2px solid #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer; background: ${lp.bg}; color: ${lp.fg}`
                        )}
                      >
                        {lp.name}
                      </button>
                    ))}
                  </div>
                  <div style={css('font-size: 13px; font-weight: 500')}>Auf welchen Slides</div>
                  <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
                    {v.logoWheres.map((lw) => (
                      <button
                        key={lw.name}
                        type="button"
                        className="btn"
                        onClick={lw.pick}
                        aria-pressed={lw.pressed}
                        style={css(
                          `min-height: 36px; border-radius: 8px; border: 2px solid #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer; padding: 0 10px; background: ${lw.bg}; color: ${lw.fg}`
                        )}
                      >
                        {lw.name}
                      </button>
                    ))}
                  </div>
                  <div style={css('font-size: 13px; font-weight: 500')}>Farbe</div>
                  <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                    {v.logoColors.map((lc) => (
                      <button
                        key={lc.name}
                        type="button"
                        className="btn"
                        onClick={lc.pick}
                        aria-pressed={lc.pressed}
                        aria-label={'Logo ' + lc.name}
                        title={lc.name}
                        style={css(
                          `display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border-radius: 50%; border: 3px solid ${lc.border}; background: ${lc.c}; color: ${lc.b}; font: 900 22px 'Roboto', sans-serif; cursor: pointer`
                        )}
                      >
                        b
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => this.setState({ seed: st.seed + 1 })}
              style={css(
                "min-height: 40px; border-radius: 8px; border: 2px solid #FF0D63; background: #FF0D63; color: #ffffff; font: 700 14px 'Roboto', sans-serif; cursor: pointer"
              )}
            >
              Raster neu würfeln
            </button>
          </div>
        ) : null}
      </>
    )
  }

  /** Raster width, brightness, colour mode and palette: shared by Social (step 3) and Web. */
  /** The raster of the picture posts: fine or one of the bold styles, dot size, person on top. */
  renderRasterStyle(): ReactNode {
    const st = this.state,
      cur = RASTER_STYLES.find((x) => x.id === st.rasterStyle) || RASTER_STYLES[0],
      bold = cur.id !== 'fein'
    const btn = (on) =>
      css(
        `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
      )
    return (
      <div style={css('display: flex; flex-direction: column; gap: 6px')}>
        <div style={css('font-size: 14px; font-weight: 500')}>Raster-Stil</div>
        <div
          role="radiogroup"
          aria-label="Raster-Stil"
          style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
        >
          {RASTER_STYLES.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={cur.id === x.id}
              className="btn"
              onClick={() => this.setState({ rasterStyle: x.id })}
              style={btn(cur.id === x.id)}
            >
              {x.name}
            </button>
          ))}
        </div>
        <div style={css(HINT)}>{cur.hint}</div>
        {bold ? (
          <>
            <div
              role="radiogroup"
              aria-label="Grösse des Rasters"
              style={css('display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px')}
            >
              {RASTER_SIZES.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  role="radio"
                  aria-checked={st.rasterSize === z.id}
                  className="btn"
                  onClick={() => this.setState({ rasterSize: z.id })}
                  style={btn(st.rasterSize === z.id)}
                >
                  {z.name}
                </button>
              ))}
            </div>
            <label
              style={css(
                'display: flex; gap: 8px; align-items: flex-start; font-size: 13px; cursor: pointer'
              )}
            >
              <input
                type="checkbox"
                checked={(st.cutout || 'aus') !== 'aus'}
                onChange={(e) => this.setState({ cutout: e.target.checked ? 'fein' : 'aus' })}
              />
              <span>
                Personen freistellen: fein gerastert vor dem groben Hintergrund, damit man sie erkennt.
              </span>
            </label>
            {st.cutStatus ? (
              <div role="status" style={css(STATUS)}>
                {st.cutStatus}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    )
  }

  renderLookControls(v, web): ReactNode {
    const st = this.state
    return (
      <>
        <div style={css('display: flex; flex-direction: column; gap: 4px')}>
          <div
            style={css('display: flex; justify-content: space-between; font-size: 14px; font-weight: 500')}
          >
            <label htmlFor="sc-cell">Rasterweite</label>
            <span>{st.cell}</span>
          </div>
          <input
            id="sc-cell"
            type="range"
            min="3"
            max="14"
            step="0.5"
            value={st.cell}
            onChange={(e) => this.setState({ cell: Number(e.target.value) })}
          />
          <label
            style={css('display: flex; gap: 8px; align-items: flex-start; font-size: 13px; cursor: pointer')}
          >
            <input
              type="checkbox"
              checked={st.autoCell}
              onChange={(e) => this.setState({ autoCell: e.target.checked })}
            />
            <span>
              Passt sich der Einstellung an: Nahaufnahmen gröber, Totalen feiner, damit Kleines erkennbar
              bleibt.
            </span>
          </label>
        </div>
        <div style={css('display: flex; flex-direction: column; gap: 6px')}>
          <div style={css('font-size: 14px; font-weight: 500')}>Personen freistellen (Test)</div>
          <div
            role="radiogroup"
            aria-label="Personen freistellen"
            style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
          >
            {CUT_STYLES.map((c) => {
              const on = (st.cutout || 'aus') === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="btn"
                  onClick={() => this.setState({ cutout: c.id })}
                  style={css(
                    `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                  )}
                >
                  {c.name}
                </button>
              )
            })}
          </div>
          <div style={css(HINT)}>
            {(CUT_STYLES.find((c) => c.id === (st.cutout || 'aus')) || CUT_STYLES[0]).hint} Erkennung im
            Browser, kein Bild verlässt den Rechner.
          </div>
          <div role="status" style={css(STATUS)}>
            {st.cutStatus}
          </div>
        </div>
        <div style={css('display: flex; flex-direction: column; gap: 4px')}>
          <div
            style={css('display: flex; justify-content: space-between; font-size: 14px; font-weight: 500')}
          >
            <label htmlFor="sc-bright">Helligkeit</label>
            <span>{(st.bright > 0 ? '+' : '') + st.bright}</span>
          </div>
          <input
            id="sc-bright"
            type="range"
            min="-50"
            max="50"
            step="1"
            value={st.bright}
            onChange={(e) => this.setState({ bright: Number(e.target.value) })}
          />
        </div>
        <div style={css('display: flex; flex-direction: column; gap: 6px')}>
          <div style={css('font-size: 14px; font-weight: 500')}>Bildfarbe</div>
          <div
            role="radiogroup"
            aria-label="Bildfarbe"
            style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
          >
            {COLOR_MODES.map((m) => {
              const on = st.colorMode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="btn"
                  onClick={() => this.setState({ colorMode: m.id })}
                  style={css(
                    `min-height: 40px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : 'transparent'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                  )}
                >
                  {m.name}
                </button>
              )
            })}
          </div>
          {st.colorMode === 'film' ? (
            <div style={css(HINT)}>
              Der Basler Rasterfilm – feines Raster, Fenster mit grobem Film, Moiré – gedruckt mit den echten
              Farben des Fotos statt mit der Palette.
            </div>
          ) : st.colorMode !== 'palette' ? (
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 8px; background: #FDDDD2'
              )}
            >
              <div style={css(HINT)}>
                {st.colorMode === 'farbraster'
                  ? 'Das Foto wird ganz aus Punkten in seinen eigenen Farben aufgebaut.'
                  : 'Das Foto bleibt, darüber liegt ein Punktraster in der Overlay-Farbe.'}{' '}
                Gesichter werden feiner gerastert, damit man sie erkennt, andere Motive im Fenster gröber.
              </div>
              <div style={css('font-size: 13px; font-weight: 500')}>Overlay-Farbe</div>
              <div style={css('display: flex; flex-wrap: wrap; gap: 6px; align-items: center')}>
                {OVERLAYS.map((oc) => {
                  const on = st.ocol.toUpperCase() === oc.c
                  return (
                    <button
                      key={oc.c}
                      type="button"
                      className="btn"
                      onClick={() => this.setState({ ocol: oc.c })}
                      aria-pressed={on}
                      aria-label={'Overlay ' + oc.name}
                      title={oc.name}
                      style={css(
                        `width: 38px; height: 38px; padding: 0; border-radius: 8px; cursor: pointer; border: 3px solid ${on ? '#FF0D63' : '#c9b2aa'}; background: ${oc.c}`
                      )}
                    />
                  )
                })}
                <label
                  className="btn"
                  style={css(
                    "position: relative; display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 10px; border-radius: 8px; border: 2px solid #770A6A; background: #ffffff; color: #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer"
                  )}
                >
                  <span
                    style={css(
                      `width: 16px; height: 16px; border-radius: 4px; border: 1px solid #c9b2aa; background: ${st.ocol}`
                    )}
                  />
                  Eigene
                  <input
                    type="color"
                    value={st.ocol}
                    onChange={(e) => this.setState({ ocol: e.target.value })}
                    aria-label="Eigene Overlay-Farbe"
                    style={css(
                      'position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer'
                    )}
                  />
                </label>
              </div>
              {st.colorMode === 'overlay' ? (
                <div style={css('display: flex; flex-direction: column; gap: 4px')}>
                  <div
                    style={css(
                      'display: flex; justify-content: space-between; font-size: 13px; font-weight: 500'
                    )}
                  >
                    <label htmlFor="sc-oalpha">Deckkraft des Overlays</label>
                    <span>{st.oalpha} %</span>
                  </div>
                  <input
                    id="sc-oalpha"
                    type="range"
                    min="10"
                    max="100"
                    step="1"
                    value={st.oalpha}
                    onChange={(e) => this.setState({ oalpha: Number(e.target.value) })}
                  />
                </div>
              ) : null}
              <div style={css('font-size: 13px; font-weight: 500')}>Farbe im Fenster</div>
              <div
                role="radiogroup"
                aria-label="Farbe im Fenster"
                style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
              >
                {[
                  ['same', 'Gleiche Farben'],
                  ['overlay', 'Overlay-Farbe']
                ].map(([id, name]) => {
                  const on = st.winColor === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className="btn"
                      onClick={() => this.setState({ winColor: id })}
                      style={css(
                        `min-height: 38px; padding: 0 6px; border-radius: 8px; border: 2px solid #770A6A; background: ${on ? '#770A6A' : '#ffffff'}; color: ${on ? '#ffffff' : '#770A6A'}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                      )}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
        {(web && st.colorMode !== 'palette') || st.colorMode === 'film' ? null : (
          <div style={css('display: flex; flex-direction: column; gap: 6px')}>
            <div style={css('font-size: 14px; font-weight: 500')}>Farben: {v.comboName}</div>
            <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
              {v.combos.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className="btn"
                  onClick={c.pick}
                  aria-label={c.name}
                  title={c.name}
                  aria-pressed={c.pressed}
                  style={css(
                    `display: flex; width: 40px; height: 38px; padding: 0; border-radius: 8px; overflow: hidden; cursor: pointer; border: 3px solid ${c.border}; background: ${c.c3}`
                  )}
                >
                  <span style={css(`flex: 1; background: ${c.c1}`)} />
                  <span style={css(`flex: 1; background: ${c.c2}`)} />
                  <span style={css(`flex: 1; background: ${c.c3}`)} />
                </button>
              ))}
            </div>
          </div>
        )}
      </>
    )
  }

  renderEditor(v): ReactNode {
    const smallBtn = (on) =>
      css(
        `min-height: 40px; border-radius: 8px; border: 2px solid #770A6A; font: 500 13px 'Roboto', sans-serif; cursor: pointer; background: ${on ? '#770A6A' : '#ffffff'}; color: ${on ? '#ffffff' : '#770A6A'}`
      )
    const slider = (id, label, valueLabel, min, max, step, value, onChange) => (
      <div style={css('display: flex; flex-direction: column; gap: 2px')}>
        <div style={css('display: flex; justify-content: space-between; font-size: 14px; font-weight: 500')}>
          <label htmlFor={id}>{label}</label>
          <span>{valueLabel}</span>
        </div>
        <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={onChange} />
      </div>
    )
    return (
      <section
        ref={(el) => {
          this.editorEl = el
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') this.setState({ editKey: null })
        }}
        aria-label="Slide bearbeiten"
        className="bjc-editor"
        style={css(
          'display: flex; flex-direction: column; gap: 16px; border: 3px solid #FF0D63; border-radius: 12px; padding: 20px; scroll-margin-top: 16px'
        )}
      >
        <div
          style={css(
            'display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap'
          )}
        >
          <h2 style={css('margin: 0; font-size: 22px; font-weight: 900')}>{v.editTitle} bearbeiten</h2>
          <div style={css('display: flex; gap: 8px')}>
            <button
              type="button"
              className="btn"
              onClick={v.resetSlide}
              style={css(
                "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 500 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d"
              )}
            >
              Automatik wiederherstellen
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => this.setState({ editKey: null })}
              style={css(
                "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 700 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #770A6A; background: #770A6A; color: #ffffff"
              )}
            >
              Fertig
            </button>
          </div>
        </div>
        <div style={css('display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start')}>
          <div
            className="bjc-eprev"
            style={css(
              'flex: 0 1 340px; min-width: 240px; position: sticky; top: 12px; display: flex; flex-direction: column; gap: 6px'
            )}
          >
            <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Vorschau</div>
            <canvas
              ref={v.editPrevRef}
              role="img"
              aria-label="Vorschau der Slide, hier lässt sich ebenfalls ein Ausschnitt aufziehen"
              style={css(
                `display: block; cursor: crosshair; touch-action: none; width: 100%; aspect-ratio: ${v.editRatio}; border-radius: 6px; box-shadow: 0 1px 4px rgba(0,0,0,0.15)`
              )}
            />
            <div className="bjc-ehint" style={css('font-size: 12px; color: #3d3d3d')}>
              Zeigt jede Änderung sofort.{v.editImg ? ' Auch hier kannst du einen Ausschnitt aufziehen.' : ''}
            </div>
          </div>
          <div style={css('flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px')}>
            <div style={css('display: flex; flex-direction: column; gap: 6px')}>
              <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Foto für diese Slide</div>
              <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                {v.editPhotos.map((ep) => (
                  <button
                    key={ep.name}
                    type="button"
                    className="btn"
                    onClick={ep.pick}
                    aria-pressed={ep.pressed}
                    aria-label={ep.name}
                    title={ep.name}
                    style={css(
                      `padding: 0; border-radius: 6px; border: 3px solid ${ep.border}; background: #ffffff; cursor: pointer; overflow: hidden; display: flex; flex-direction: column`
                    )}
                  >
                    <img
                      src={ep.img}
                      alt=""
                      style={css('display: block; width: 96px; height: 64px; object-fit: cover')}
                    />
                    <span style={css("font: 500 12px 'Roboto', sans-serif; padding: 2px 0; color: #1a1a1a")}>
                      {ep.name}
                    </span>
                  </button>
                ))}
                {v.textOnlyShow ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={v.setTextOnly}
                    aria-pressed={v.textOnlyPressed}
                    style={css(
                      `width: 102px; min-height: 88px; border-radius: 6px; border: 3px solid ${v.textOnlyBorder}; background: #770A6A; color: #FDDDD2; font: 700 13px 'Roboto', sans-serif; cursor: pointer`
                    )}
                  >
                    Text mit Bildstreifen
                  </button>
                ) : null}
                {v.noPhotoShow ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={v.setNoPhoto}
                    aria-pressed={v.noPhotoPressed}
                    style={css(
                      `width: 102px; min-height: 88px; border-radius: 6px; border: 3px solid ${v.noPhotoPressed ? '#FF0D63' : '#c9b2aa'}; background: #FDDDD2; color: #770A6A; font: 700 13px 'Roboto', sans-serif; cursor: pointer`
                    )}
                  >
                    Ohne Foto
                  </button>
                ) : null}
              </div>
            </div>
            {v.editTextNote ? (
              <div style={css('font-size: 14px; line-height: 1.5; color: #3d3d3d')}>{v.editTextNote}</div>
            ) : null}
            {v.layoutShow ? (
              <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Aufbau</div>
                <div
                  style={css(
                    'display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 6px'
                  )}
                >
                  {v.layouts.map((l) => (
                    <button
                      key={l.name}
                      type="button"
                      className="btn"
                      onClick={l.pick}
                      aria-pressed={l.on}
                      style={smallBtn(l.on)}
                    >
                      {l.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {v.editImg ? (
              <div style={css('display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start')}>
                <div
                  style={css('flex: 1 1 100%; min-width: 0; display: flex; flex-direction: column; gap: 6px')}
                >
                  <canvas
                    ref={v.editSrcRef}
                    role="img"
                    aria-label="Ganzes Foto mit Slide-Ausschnitt und markierten Bereichen"
                    style={css(
                      'display: block; width: 100%; height: auto; border-radius: 6px; cursor: crosshair; touch-action: none; background: #f2ebe8'
                    )}
                  />
                  <div style={css('font-size: 13px; line-height: 1.4; color: #3d3d3d')}>
                    Rechteck aufziehen: neuer Ausschnitt, der gerastert wird (Lupe). Liegt er ausserhalb des
                    gestrichelten Rahmens, rückt der Bildausschnitt der Slide mit. Kurz klicken: Die Slide
                    zeigt diese Stelle.
                  </div>
                </div>
                <div
                  style={css(
                    'flex: 1 1 100%; min-width: 0; display: flex; flex-direction: column; gap: 14px'
                  )}
                >
                  {v.qModeShow ? (
                    <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                      <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Fragezeichen</div>
                      <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
                        {v.qModes.map((qm) => (
                          <button
                            key={qm.name}
                            type="button"
                            className="btn"
                            onClick={qm.pick}
                            aria-pressed={qm.on}
                            style={smallBtn(qm.on)}
                          >
                            {qm.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {v.textStyleShow ? (
                    <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                      <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Text</div>
                      <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
                        {v.textModes.map((tm) => (
                          <button
                            key={tm.name}
                            type="button"
                            className="btn"
                            onClick={tm.pick}
                            aria-pressed={tm.on}
                            style={smallBtn(tm.on)}
                          >
                            {tm.name}
                          </button>
                        ))}
                      </div>
                      {v.textPosShow ? (
                        <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
                          {v.textPositions.map((tp) => (
                            <button
                              key={tp.name}
                              type="button"
                              className="btn"
                              onClick={tp.pick}
                              aria-pressed={tp.on}
                              style={smallBtn(tp.on)}
                            >
                              {tp.name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {v.textColorShow ? (
                        <div style={css('display: flex; flex-wrap: wrap; gap: 8px; align-items: center')}>
                          <span style={css('font-size: 13px; font-weight: 500')}>Textfarbe</span>
                          {v.textColors.map((tcl) => (
                            <button
                              key={tcl.name}
                              type="button"
                              className="btn"
                              onClick={tcl.pick}
                              aria-pressed={tcl.pressed}
                              aria-label={'Textfarbe ' + tcl.name}
                              title={tcl.name}
                              style={css(
                                tcl.v === 'auto'
                                  ? `height: 40px; padding: 0 10px; border-radius: 8px; border: 3px solid ${tcl.border}; background: #ffffff; color: #770A6A; font: 700 13px 'Roboto', sans-serif; cursor: pointer`
                                  : `width: 40px; height: 40px; padding: 0; border-radius: 8px; border: 3px solid ${tcl.border}; background: #8a8a8a; color: ${tcl.v}; font: 900 20px 'Roboto', sans-serif; cursor: pointer`
                              )}
                            >
                              {tcl.v === 'auto' ? 'Auto' : 'A'}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                    <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Raster</div>
                    <div style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}>
                      {v.editModes.map((m) => (
                        <button
                          key={m.name}
                          type="button"
                          className="btn"
                          onClick={m.pick}
                          aria-pressed={m.on}
                          title={m.hint}
                          style={smallBtn(m.on)}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                    <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Fenster</div>
                    <div
                      role="radiogroup"
                      aria-label="Was das Fenster zeigt"
                      style={css('display: grid; grid-template-columns: 1fr 1fr; gap: 6px')}
                    >
                      {v.winKinds.map((wk) => (
                        <button
                          key={wk.name}
                          type="button"
                          role="radio"
                          aria-checked={wk.on}
                          className="btn"
                          onClick={wk.pick}
                          style={smallBtn(wk.on)}
                        >
                          {wk.name}
                        </button>
                      ))}
                    </div>
                    <div style={css('font-size: 13px; line-height: 1.4; color: #3d3d3d')}>
                      In der Vorschau ziehen: Das Fenster (weiss gestrichelt) wandert mit, am Eckpunkt unten
                      rechts änderst du die Grösse.
                    </div>
                    {v.winSet ? (
                      <button type="button" className="btn" onClick={v.onWinReset} style={smallBtn(false)}>
                        Fenster wieder automatisch setzen
                      </button>
                    ) : null}
                  </div>
                  <div
                    style={css(
                      'display: flex; flex-direction: column; gap: 8px; background: #f7f3f1; border-radius: 8px; padding: 12px'
                    )}
                  >
                    <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>
                      Rasterung dieser Slide
                    </div>
                    <div style={css('font-size: 12px; color: #3d3d3d')}>{v.rasterOwn}</div>
                    {slider('sc-scell', 'Rasterweite', v.sCell, 3, 14, 0.5, v.sCell, v.onSCell)}
                    {slider('sc-sbright', 'Helligkeit', v.sBrightLabel, -50, 50, 1, v.sBright, v.onSBright)}
                    {slider('sc-scoarse', 'Grobraster', v.sCoarseLabel, 2.5, 8, 0.5, v.sCoarse, v.onSCoarse)}
                    {v.sZoomShow
                      ? slider('sc-szoom', 'Lupe vergrössert', v.sZoomLabel, 1.4, 4, 0.1, v.sZoom, v.onSZoom)
                      : null}
                    {v.sBandShow ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={v.toggleSBand}
                        aria-pressed={v.sBandPressed}
                        style={css(
                          "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 500 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #770A6A; background: #ffffff; color: #770A6A"
                        )}
                      >
                        {v.sBandLabel}
                      </button>
                    ) : null}
                    <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
                      <button
                        type="button"
                        className="btn"
                        onClick={v.rerollSlide}
                        style={css(
                          "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 700 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #FF0D63; background: #FF0D63; color: #ffffff"
                        )}
                      >
                        Neu würfeln
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={v.resetRaster}
                        style={css(
                          "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 500 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d"
                        )}
                      >
                        Wie alle Slides
                      </button>
                    </div>
                  </div>
                  <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                    <div style={css('font-size: 13px; font-weight: 700; color: #770A6A')}>Ausschnitte</div>
                    <div style={css(HINT)}>
                      Antippen schaltet sie für diese Slide an oder aus. Der erste aktive gerasterte
                      Ausschnitt kommt in die Lupe, «Ungerastert» zeigt das Foto ohne Raster.
                    </div>
                    {v.editChips.map((ec, k) => (
                      <div key={k} style={css('display: flex; gap: 6px')}>
                        <button
                          type="button"
                          className="btn"
                          onClick={ec.toggle}
                          aria-pressed={ec.pressed}
                          style={css(
                            `flex: 1; min-height: 36px; padding: 0 10px; text-align: left; border-radius: 18px; border: 2px solid ${ec.color}; background: ${ec.bg}; color: ${ec.fg}; font: 500 13px 'Roboto', sans-serif; cursor: pointer`
                          )}
                        >
                          {ec.text}
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={ec.up}
                          aria-label="Nach vorne"
                          title="Nach vorne"
                          style={css(
                            "width: 36px; min-height: 36px; padding: 0; border-radius: 18px; border: 2px solid #770A6A; background: #ffffff; color: #770A6A; font: 700 15px 'Roboto', sans-serif; cursor: pointer"
                          )}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={ec.remove}
                          aria-label="Ausschnitt entfernen"
                          title="Entfernen"
                          style={css(
                            "width: 36px; min-height: 36px; padding: 0; border-radius: 18px; border: 2px solid #c9b2aa; background: #ffffff; color: #3d3d3d; font: 700 15px 'Roboto', sans-serif; cursor: pointer"
                          )}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {v.editNoRegions ? (
                      <div style={css('font-size: 13px; color: #3d3d3d')}>{v.editNoRegions}</div>
                    ) : null}
                    <button
                      type="button"
                      className="btn"
                      onClick={v.takeMotifs}
                      style={css(
                        "min-height: 36px; padding: 0 12px; border-radius: 6px; font: 500 13px 'Roboto', sans-serif; cursor: pointer; border: 2px solid #770A6A; background: transparent; color: #770A6A"
                      )}
                    >
                      Erkannte Motive des Fotos übernehmen
                    </button>
                  </div>
                  <div style={css('display: flex; flex-direction: column; gap: 4px')}>
                    <div
                      style={css(
                        'display: flex; justify-content: space-between; font-size: 14px; font-weight: 500'
                      )}
                    >
                      <label htmlFor="sc-zoom">Bildausschnitt: Zoom</label>
                      <span>{v.zoomLabel}</span>
                    </div>
                    <input
                      id="sc-zoom"
                      type="range"
                      min="1"
                      max="4"
                      step="0.1"
                      value={v.zoom}
                      onChange={v.onZoom}
                    />
                    <label htmlFor="sc-posx" style={css('font-size: 14px; font-weight: 500')}>
                      Horizontal
                    </label>
                    <input
                      id="sc-posx"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={v.posX}
                      onChange={v.onPosX}
                    />
                    <label htmlFor="sc-posy" style={css('font-size: 14px; font-weight: 500')}>
                      Vertikal
                    </label>
                    <input
                      id="sc-posy"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={v.posY}
                      onChange={v.onPosY}
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    )
  }

  // View values for the controls, the slide strip and the editor (the prototype's renderVals).
  vals() {
    const self = this,
      st = this.state,
      d = this.deck(),
      it = this.art(),
      plan = this.plan(),
      f = this.fmt()
    const match = COMBOS.filter((c) => c.c[0] === st.ink1 && c.c[1] === st.ink2 && c.c[2] === st.paper)[0]
    // Alt text per slide, from what is drawn on it.
    const alts = plan.map((s) =>
      altText({
        kind: s.kind,
        text: s.text || '',
        head: s.head,
        author: s.author,
        pre: it ? it.pre : '',
        photo:
          s.photoObj && (s.kind !== 'text' || s.photoObj)
            ? { caption: s.photoObj.caption, portrait: s.photoObj.portrait }
            : null,
        frage: !!s.frage,
        fact: s.fact ? s.fact.big : '',
        factSentence: s.fact ? s.fact.sentence : '',
        rating: s.rating,
        ratings: s.ratings,
        answers: s.answers || undefined,
        stance: s.answers && s.stance >= 0 && s.answers[s.stance] ? s.answers[s.stance].answer : '',
        part: (s.page || 0) + 1,
        parts: s.pages,
        cut: !!s.cut && s.page === s.pages - 1
      })
    )
    const kinds = {
      cover: 'Titel',
      detail: 'Bild-Detail',
      foto: 'Foto',
      text: 'Text',
      zitat: 'Zitat',
      umfrage: 'Resultat',
      end: 'Schluss'
    }
    const ep = d.photos[d.editPhoto]
    const credits = creditLine(plan.filter((s) => s.photoObj).map((s) => s.photoObj.credit))
    const missing = d.photos.some((p) => p.use && !String(p.credit || '').trim())
    const srcName = {
      claude: 'von Claude',
      lead: 'aus dem Lead',
      artikel: 'aus dem Artikel',
      liste: 'pro Abschnitt',
      eigen: 'eigene'
    }
    const es = this.editSlide(plan)
    const spec = es && es.s.spec
    const pressedBtn = (on) => ({
      on,
      pressed: on,
      bg: on ? '#770A6A' : 'transparent',
      fg: on ? '#ffffff' : '#770A6A'
    })
    const numbers = (test) => plan.map((s, i) => (test(s) ? i + 1 : 0)).filter(Boolean)
    const perQuote = {}
    plan.forEach((s) => {
      if (s.kind === 'zitat') perQuote[s.qi] = s.pages
    })
    return {
      es,
      notes: deckNotes({
        count: plan.length,
        cut: st.cutSlides.filter((n) => n <= plan.length),
        shortened: numbers((s) => s.cut),
        changed: numbers((s) => s.changed)
      }),
      bodyText: d.body,
      onBody: (e) => self.setDeck({ body: e.target.value }),
      onFallback: () => {
        if (!it.lead && !d.body) {
          self.setState({ genStatus: 'Füge zuerst den Artikeltext ein.' })
          return
        }
        const auto = slidesFromArticle({
          lead: it.lead || '',
          body: d.body,
          sections: it.sections,
          listicle: it.listicle
        })
        self.setDeck(
          {
            texts: auto.texts,
            heads: auto.heads,
            pick: auto.pick,
            cfg: d.cfg && d.cfg.cover ? { cover: d.cfg.cover } : {},
            caption: fallbackCaption({ title: d.cover, lead: it.lead || '', pre: it.pre }),
            source: it.listicle ? 'liste' : 'artikel'
          },
          {
            genStatus: it.listicle
              ? 'Eine Slide pro Abschnitt erstellt, ohne KI.'
              : 'Slides aus Lead und Absätzen erstellt, ohne KI.'
          }
        )
      },
      passages: paragraphs(d.body).map((text) => ({
        text,
        add: () =>
          self.setDeck(
            {
              texts: d.texts.concat([shortenTo(text, 200)]),
              heads: (d.heads || d.texts.map(() => '')).concat([''])
            },
            { genStatus: 'Textstelle als Slide angefügt. Du findest sie am Ende der Slides.' }
          )
      })),
      quotes: d.quotes.map((q, k) => {
        const hasAuthor = !!String(q.author || '').trim()
        const setKeep = (keep) =>
          self.setQuote(k, { keep, text: '«' + (keep ? excerpt(q.full, keep) : q.full) + '»' })
        return {
          ...(q.full
            ? {
                state: quoteState(q.text, q.full),
                whole: () => setKeep(null),
                part: () => setKeep(q.keep || firstSentences(q.full)),
                // One sentence cannot be shortened by leaving sentences out.
                canCut: sentences(q.full).length > 1,
                sentences: q.keep
                  ? sentences(q.full).map((text, i) => ({
                      text,
                      on: q.keep.includes(i),
                      toggle: () => setKeep(toggleSentence(q.keep, i))
                    }))
                  : null
              }
            : {}),
          text: q.text,
          author: q.author,
          authorId: 'sc-qa-' + k,
          meta: q.meta || '',
          stances: d.poll
            ? [{ answer: 'Offen' }].concat(d.poll.answers).map((a, i) => ({
                name: a.answer,
                on: (q.stance >= 0 ? q.stance : -1) === i - 1,
                pick: () => self.setQuote(k, { stance: i - 1 })
              }))
            : [],
          onAuthor: (e) => self.setQuote(k, { author: e.target.value }),
          authorBorder: hasAuthor ? '#c9b2aa' : '#FF0D63',
          authorHint: hasAuthor ? '' : 'Wer spricht? Bitte eintragen.',
          photoInfo: q.photo >= 0 && d.photos[q.photo] ? 'Mit Foto ' + (q.photo + 1) : 'Ohne Foto',
          useLabel: q.on
            ? perQuote[k] > 1
              ? 'Auf ' + perQuote[k] + ' Slides ✓'
              : 'In Slides ✓'
            : 'Nicht in Slides',
          usePressed: q.on,
          useBg: q.on ? '#FF0D63' : 'transparent',
          useFg: q.on ? '#ffffff' : '#3d3d3d',
          useBorder: q.on ? '#FF0D63' : '#c9b2aa',
          toggle: () => self.setQuote(k, { on: !q.on }),
          remove: () => {
            const cfg = {}
            for (const key in d.cfg) if (key.charAt(0) !== 'q') cfg[key] = d.cfg[key]
            self.setDeck({ quotes: d.quotes.filter((x, j) => j !== k), cfg }, { editKey: null })
          }
        }
      }),
      isPoll: !!d.poll,
      quoteCount: d.poll
        ? d.quotes.length
          ? d.quotes.length + (d.quotes.length === 1 ? ' Antwort.' : ' Antworten.')
          : 'Noch keine Antworten.'
        : d.quotes.length
          ? d.quotes.length + (d.quotes.length === 1 ? ' Zitat.' : ' Zitate.')
          : 'Noch keine Zitate.',
      onFindQuotesPlain: () => {
        if (!d.body) {
          self.setState({ quoteStatus: 'Füge zuerst den Artikeltext unter 2 ein.' })
          return
        }
        const have = d.quotes.map((q) => normText(q.text))
        const found = findQuotes(d.body)
          .filter((q) => !have.includes(normText(q.text)))
          .map((q) => ({ ...q, photo: -1, on: false }))
        self.setDeck(
          { quotes: d.quotes.concat(found) },
          {
            quoteStatus: found.length
              ? found.length +
                ' Stellen in «» gefunden, vorerst nicht in den Slides. Trage ein, wer spricht, und schalte sie ein.'
              : 'Keine weiteren Stellen in «» gefunden.'
          }
        )
      },
      photos: d.photos.map((p, j) => {
        const isCover = d.coverPhoto === j,
          isEdit = d.editPhoto === j,
          hasCredit = !!String(p.credit || '').trim()
        return {
          img: p.img,
          caption: p.caption || 'Ohne Bildlegende',
          num: 'Foto ' + (j + 1) + (p.portrait ? ' · Porträt' : ''),
          creditId: 'sc-credit-' + j,
          credit: p.credit,
          onCredit: (e) => self.setPhoto(j, { credit: e.target.value }),
          creditBorder: hasCredit ? '#c9b2aa' : '#FF0D63',
          creditHint: hasCredit ? '' : 'Credit fehlt. Ohne Credit nicht posten.',
          border: isEdit ? '#FF0D63' : '#ffffff',
          coverLabel: isCover ? 'Titelbild ✓' : 'Als Titelbild',
          coverBg: isCover ? '#770A6A' : 'transparent',
          coverFg: isCover ? '#ffffff' : '#770A6A',
          coverPressed: isCover,
          setCover: () => self.setDeck({ coverPhoto: j, editPhoto: j }),
          useLabel: p.use ? 'In Slides ✓' : 'Nicht in Slides',
          usePressed: p.use,
          useBg: p.use ? '#FF0D63' : 'transparent',
          useFg: p.use ? '#ffffff' : '#3d3d3d',
          useBorder: p.use ? '#FF0D63' : '#c9b2aa',
          toggleUse: () => self.setPhoto(j, { use: !p.use }),
          editLabel: isEdit ? 'Motive: hier' : 'Motive bearbeiten',
          editPressed: isEdit,
          setEdit: () => self.setDeck({ editPhoto: j }, { detectStatus: '' }),
          remove: () => {
            const ph = d.photos.filter((q, k) => k !== j)
            const fix = (v) => (v === j ? 0 : v > j ? v - 1 : v)
            const pick = {}
            for (const k in d.pick) {
              const v = d.pick[k]
              if (v === j) continue
              pick[k] = typeof v === 'number' ? fix(v) : v
            }
            self.setDeck(
              {
                photos: ph,
                coverPhoto: Math.min(fix(d.coverPhoto), Math.max(0, ph.length - 1)),
                editPhoto: Math.min(fix(d.editPhoto), Math.max(0, ph.length - 1)),
                pick,
                cfg: {},
                quotes: d.quotes.map((q) => ({
                  ...q,
                  photo: q.photo === j ? -1 : q.photo > j ? q.photo - 1 : q.photo
                }))
              },
              { editKey: null }
            )
          }
        }
      }),
      photoCount: d.photos.length
        ? d.photos.length +
          (d.photos.length === 1 ? ' Foto' : ' Fotos') +
          ' aus dem Artikel, mit den Credits aus dem CMS.'
        : 'Noch keine Fotos. Lade Fotos hoch.',
      creditWarn: missing
        ? 'Mindestens einem Foto fehlt der Credit. Die Slide zeigt dann «Credit fehlt» in Pink.'
        : '',
      uploadLabel: d.poll ? 'Eigenes Bild für die Frage hochladen' : 'Foto hochladen',
      qModeShow: !!(es && es.s.kind === 'cover' && es.s.frage),
      qModes: [
        ['fuellen', '? aus dem Foto'],
        ['raster', '?-Raster über Foto']
      ].map((m) => ({
        name: m[1],
        on: (d.qMode || 'fuellen') === m[0],
        pick: () => self.setDeck({ qMode: m[0] })
      })),
      onUpload: (e) => {
        const files = Array.prototype.slice
          .call(e.target.files || [])
          .filter((fl) => /^image\//.test(fl.type))
        if (!files.length) return
        const add = files.map((fl) => {
          const u = URL.createObjectURL(fl)
          self.loadImg(u)
          return { img: u, credit: '', caption: fl.name, full: true, use: !d.poll, regions: [] }
        })
        const ph = d.photos.concat(add)
        // Frage des Tages: an uploaded picture is meant for the question, as background.
        const pollCover = d.poll
          ? { coverPhoto: d.photos.length, qMode: 'raster', cfg: { ...d.cfg, cover: undefined } }
          : {}
        self.setDeck(
          { photos: ph, editPhoto: ph.length - 1, ...pollCover },
          {
            detectStatus:
              add.length +
              (add.length === 1 ? ' Foto' : ' Fotos') +
              ' hinzugefügt' +
              (d.poll ? ', als Hintergrund der Frage. ' : '. ') +
              'Trage jetzt den Credit ein.'
          }
        )
        e.target.value = ''
      },
      editName: ep
        ? 'Foto ' + (d.editPhoto + 1) + (d.editPhoto === d.coverPhoto ? ' (Titelbild)' : '')
        : 'kein Foto',
      hasEditPhoto: !!ep,
      onSalient: () => {
        const cv = self.editCanvas(600)
        if (!cv) return
        let found
        try {
          found = findSalient(
            cv.getContext('2d').getImageData(0, 0, cv.width, cv.height),
            cv.width,
            cv.height
          ).map((r) => ({ on: true, ...r }))
        } catch {
          self.setState({ detectStatus: 'Dieses Foto lässt sich nicht auswerten.' })
          return
        }
        const keep = ep.regions.filter((r) => r.kind === 'gesicht')
        self.setPhoto(
          d.editPhoto,
          { regions: keep.concat(found) },
          { detectStatus: found.length + ' Ausschnitte nach Kontrast und Farbe gefunden.' }
        )
      },
      regionChips: (ep ? ep.regions : []).map((r, k) => {
        const col = r.kind === 'gesicht' ? '#FF0D63' : '#770A6A',
          regs = ep.regions
        return {
          text: r.label || (r.kind === 'gesicht' ? 'Gesicht ' : 'Motiv ') + (k + 1),
          color: col,
          bg: r.on ? col : 'transparent',
          fg: r.on ? '#ffffff' : col,
          pressed: r.on,
          toggle: () =>
            self.setPhoto(d.editPhoto, { regions: regs.map((q, j) => (j === k ? { ...q, on: !q.on } : q)) }),
          up: () => {
            if (k === 0) return
            const l = regs.slice()
            const t = l[k - 1]
            l[k - 1] = l[k]
            l[k] = t
            self.setPhoto(d.editPhoto, { regions: l })
          },
          remove: () => self.setPhoto(d.editPhoto, { regions: regs.filter((q, j) => j !== k) })
        }
      }),
      formats: FORMATS.map((fm) => ({
        name: fm.name,
        ...pressedBtn(st.format === fm.id),
        pick: () => self.setState({ format: fm.id })
      })),
      comboName: match ? match.name : 'eigene',
      combos: COMBOS.map((c) => {
        const on = match === c
        return {
          name: c.name,
          c1: c.c[0],
          c2: c.c[1],
          c3: c.c[2],
          border: on ? '#FF0D63' : '#c9b2aa',
          pressed: on,
          pick: () => self.setState({ ink1: c.c[0], ink2: c.c[1], paper: c.c[2] })
        }
      }),
      logoPositions: LOGO_POS.map((o) => ({
        name: o.name,
        ...pressedBtn(st.logoPos === o.id),
        pick: () => self.setState({ logoPos: o.id })
      })),
      logoWheres: LOGO_WHERE.map((o) => ({
        name: o.name,
        ...pressedBtn(st.logoWhere === o.id),
        pick: () => self.setState({ logoWhere: o.id })
      })),
      logoColors: LOGO_COLORS.map((o) => {
        const on = st.logoColor === o.id,
          col = (v) => (v === 'ink1' ? st.ink1 : v === 'ink2' ? st.ink2 : v === 'paper' ? st.paper : v)
        return {
          name: o.name,
          c: col(o.circle),
          b: col(o.b),
          border: on ? '#FF0D63' : '#c9b2aa',
          pressed: on,
          pick: () => self.setState({ logoColor: o.id })
        }
      }),
      deckTitle: d.cover,
      deckInfo:
        plan.length +
        ' Slides · ' +
        f.name +
        ' · ' +
        f.w +
        ' × ' +
        f.h +
        ' px · Texte ' +
        (srcName[d.source] || ''),
      saveAll: () => {
        let i = 0
        const total = plan.length
        self.setState({ saveStatus: 'Speichere ' + total + ' Slides …' })
        const next = () => {
          if (i >= total) {
            self.setState({
              saveStatus:
                total +
                ' Slides gespeichert. Erlaubt der Browser mehrere Downloads nicht, speichere die Slides einzeln mit «PNG».'
            })
            return
          }
          self.saveCanvas(i++).then(next)
        }
        next()
      },
      editSrcRef: (el) => {
        self.editSrcEl = el
        if (el) {
          self.bindEditDrag(el)
          el.dataset.key = ''
          self.schedule()
        }
      },
      editPrevRef: (el) => {
        self.editPrevEl = el
        if (el) {
          self.bindEditDrag(el, true)
          el.dataset.key = ''
          self.schedule()
        }
      },
      editTitle: es ? 'Slide ' + (es.i + 1) + ' · ' + kinds[es.s.kind] : '',
      editRatio: f.w + ' / ' + f.h,
      editImg: !!spec,
      editTextNote:
        !es || spec
          ? ''
          : !d.photos.length
            ? 'Dieser Artikel hat noch keine Fotos. Lade in Schritt 2 unter «Fotos & Motive» Fotos hoch.'
            : es.s.kind === 'zitat'
              ? 'Dieses Zitat steht ohne Foto auf Farbe. Wähle oben ein Porträt oder Foto, dann erscheint es gerastert über dem Zitat.'
              : es.s.photoObj
                ? 'Textslide mit einem Ausschnitt des Titelfotos. Unter «Aufbau» legst du fest, wo das Bild steht; wählst du oben ein Foto, wird daraus eine Bildslide.'
                : 'Textslide ohne Foto, Text auf Farbe.',
      editPhotos: (es ? d.photos : []).map((p, j) => {
        const on = es.s.photo === j && es.s.kind !== 'text' && !(es.s.kind === 'zitat' && es.s.photo < 0)
        return {
          img: p.img,
          name: 'Foto ' + (j + 1),
          border: on ? '#FF0D63' : '#c9b2aa',
          pressed: on,
          pick: () => {
            if (es.s.kind === 'cover') {
              self.setDeck({ coverPhoto: j, coverNone: false, noPhotos: false })
              return
            }
            // Choosing a photo for one slide ends «Ganz ohne Fotos».
            if (es.s.kind === 'zitat') {
              self.setDeck({
                noPhotos: false,
                quotes: d.quotes.map((q, k) => (k === es.s.qi ? { ...q, photo: j } : q))
              })
              return
            }
            const pick = { ...d.pick }
            pick[es.s.field] = j
            self.setDeck({ pick, noPhotos: false })
          }
        }
      }),
      // Text slides can keep a strip of the title photo; «Ohne Foto» takes every picture off the slide.
      textOnlyShow: !!es && typeof es.s.field === 'number' && d.photos[d.coverPhoto] && !d.noPhotos,
      textOnlyBorder: es && es.s.kind === 'text' && es.s.photo >= 0 ? '#FF0D63' : '#c9b2aa',
      textOnlyPressed: !!(es && es.s.kind === 'text' && es.s.photo >= 0),
      setTextOnly: () => {
        const pick = { ...d.pick }
        pick[es.s.field] = 'none'
        self.setDeck({ pick })
      },
      noPhotoShow: !!es,
      noPhotoPressed: !!(es && es.s.photo < 0),
      setNoPhoto: () => {
        if (es.s.kind === 'cover') {
          self.setDeck({ coverNone: true })
          return
        }
        if (es.s.kind === 'zitat') {
          self.setQuote(es.s.qi, { photo: -1 })
          return
        }
        if (es.s.kind === 'end') return
        const pick = { ...d.pick }
        pick[es.s.field] = 'ohne'
        self.setDeck({ pick })
      },
      layoutShow: !!(es && es.s.kind === 'text' && !es.s.fact && es.s.photoObj),
      layouts: [
        ['', 'Automatisch'],
        ['oben', 'Bild oben'],
        ['seite', 'Bild seitlich'],
        ['unten', 'Bild unten'],
        ['farbe', 'Nur Farbe']
      ].map((l) => {
        const cur = (es && es.s.tstyle && es.s.tstyle.layout) || ''
        return { name: l[1], on: cur === l[0], pick: () => self.setTStyle({ layout: l[0] || undefined }) }
      }),
      textStyleShow: !!(spec && es.s.kind !== 'zitat'),
      textModes: [
        ['balken', 'Mit Balken'],
        ['frei', 'Direkt aufs Bild']
      ].map((m) => {
        const cur = es && es.s.tstyle && es.s.tstyle.mode === 'frei' ? 'frei' : 'balken'
        return { name: m[1], on: cur === m[0], pick: () => self.setTStyle({ mode: m[0] }) }
      }),
      textPosShow: !(es && es.s.kind === 'cover' && !(es.s.tstyle && es.s.tstyle.mode === 'frei')),
      textPositions: [
        ['unten', 'Unten'],
        ['oben', 'Oben']
      ].map((m) => {
        const cur = es && es.s.tstyle && es.s.tstyle.pos === 'oben' ? 'oben' : 'unten'
        return { name: m[1], on: cur === m[0], pick: () => self.setTStyle({ pos: m[0] }) }
      }),
      textColorShow: !!(es && es.s.tstyle && es.s.tstyle.mode === 'frei'),
      textColors: [{ id: 'auto', name: 'Auto (bester Kontrast)', v: 'auto' }].concat(TEXT_COLORS).map((c) => {
        const cur = (es && es.s.tstyle && es.s.tstyle.color) || 'auto',
          on = cur === c.id
        const v = c.v === 'paper' ? st.paper : c.v === 'ink1' ? st.ink1 : c.v === 'ink2' ? st.ink2 : c.v
        return {
          name: c.name,
          v,
          border: on ? '#FF0D63' : '#c9b2aa',
          pressed: on,
          pick: () => self.setTStyle({ color: c.id })
        }
      }),
      rasterOwn:
        spec &&
        (spec.cell != null ||
          spec.bright != null ||
          spec.coarse ||
          spec.lzoom ||
          spec.band === false ||
          spec.seedOff)
          ? 'Diese Slide hat eigene Rasterwerte.'
          : 'Diese Slide folgt den Werten für alle Slides links.',
      sCell: spec && spec.cell != null ? spec.cell : st.cell,
      onSCell: (e) => self.updSlide({ cell: Number(e.target.value) }),
      sBright: spec && spec.bright != null ? spec.bright : st.bright,
      sBrightLabel: ((b) => (b > 0 ? '+' : '') + b)(spec && spec.bright != null ? spec.bright : st.bright),
      onSBright: (e) => self.updSlide({ bright: Number(e.target.value) }),
      sCoarse: spec && spec.coarse ? spec.coarse : 4.5,
      sCoarseLabel: spec && spec.coarse ? String(spec.coarse).replace('.', ',') + '×' : 'zufällig',
      onSCoarse: (e) => self.updSlide({ coarse: Number(e.target.value) }),
      sZoomShow: !!(spec && spec.mode === 'lupe'),
      sZoom: spec && spec.lzoom ? spec.lzoom : 2.2,
      sZoomLabel: spec && spec.lzoom ? String(spec.lzoom).replace('.', ',') + '×' : 'zufällig',
      onSZoom: (e) => self.updSlide({ lzoom: Number(e.target.value) }),
      sBandShow: !!(spec && (spec.mode === 'lupe' || spec.mode === 'collage')),
      sBandLabel: spec && spec.band === false ? 'Moiré-Band: aus' : 'Moiré-Band: an',
      sBandPressed: !(spec && spec.band === false),
      toggleSBand: () => self.updSlide({ band: spec.band === false }),
      rerollSlide: () => self.updSlide({ seedOff: (spec.seedOff || 0) + 1 }),
      resetRaster: () =>
        self.updSlide({ cell: null, bright: null, coarse: null, lzoom: null, band: null, seedOff: 0 }),
      editModes: [
        ['lupe', 'Lupe', 'Ausschnitt 1 vergrössert im Fenster'],
        ['ort', 'Am Ort', 'Grobraster direkt über den Ausschnitten'],
        ['ganz', 'Ganze Slide', 'Grobraster über die ganze Slide'],
        ['collage', 'Collage', 'versetztes Bildfenster, ohne Ausschnitte']
      ].map((m) => ({
        name: m[1],
        hint: m[2],
        on: !!(spec && spec.mode === m[0]),
        pick: () => self.updSlide({ mode: m[0] })
      })),
      winKinds: [
        ['grob', 'Grob gerastert'],
        ['klar', 'Ungerastert']
      ].map((m) => ({
        name: m[1],
        on: (spec && spec.winKind === 'klar' ? 'klar' : 'grob') === m[0],
        pick: () => self.updSlide({ winKind: m[0] })
      })),
      winSet: !!(spec && spec.win),
      onWinReset: () => self.updSlide({ win: null }),
      editChips: (spec ? spec.regions : []).map((r, k) => {
        const col = r.kind === 'gesicht' ? '#FF0D63' : '#770A6A',
          regs = spec.regions
        const firstOn = regs.findIndex((q) => q.on)
        return {
          text:
            k +
            1 +
            ' · ' +
            (r.label || (r.kind === 'gesicht' ? 'Gesicht' : 'Motiv')) +
            (spec.mode === 'lupe' && k === firstOn ? ' (Lupe)' : ''),
          color: col,
          bg: r.on ? col : 'transparent',
          fg: r.on ? '#ffffff' : col,
          pressed: r.on,
          toggle: () => self.updSlide({ regions: regs.map((q, j) => (j === k ? { ...q, on: !q.on } : q)) }),
          up: () => {
            if (k === 0) return
            const l = regs.slice()
            const t = l[k - 1]
            l[k - 1] = l[k]
            l[k] = t
            self.updSlide({ regions: l })
          },
          remove: () => self.updSlide({ regions: regs.filter((q, j) => j !== k) })
        }
      }),
      editNoRegions:
        spec && !spec.regions.length
          ? 'Noch keine Ausschnitte für diese Slide. Ziehe einen im Foto auf oder übernimm die erkannten Motive.'
          : '',
      takeMotifs: () => {
        const regs = self.onRegs(es.s.photoObj).map((r) => ({ ...r }))
        self.updSlide({ regions: regs, mode: regs.length && spec.mode === 'collage' ? 'lupe' : spec.mode })
      },
      zoom: spec ? Math.round(10 / spec.hN) / 10 : 1,
      zoomLabel: spec ? (Math.round(10 / spec.hN) / 10).toFixed(1).replace('.', ',') + '×' : '',
      onZoom: (e) => self.updSlide({ hN: 1 / Number(e.target.value) }),
      posX: spec ? Math.round(spec.cx * 100) : 50,
      onPosX: (e) => self.updSlide({ cx: Number(e.target.value) / 100 }),
      posY: spec ? Math.round(spec.cy * 100) : 50,
      onPosY: (e) => self.updSlide({ cy: Number(e.target.value) / 100 }),
      resetSlide: () => {
        const cfg = { ...d.cfg },
          ts = { ...(d.tstyle || {}) }
        delete cfg[st.editKey]
        delete ts[st.editKey]
        self.setDeck({ cfg, tstyle: ts })
      },
      slides: plan.map((s, i) => {
        const isOpen = st.editKey === String(s.field)
        return {
          key: st.sel + ':' + i,
          label:
            i +
            1 +
            ' · ' +
            kinds[s.kind] +
            (s.kind === 'detail' && s.region && s.region.label ? ': ' + s.region.label : '') +
            (s.kind === 'foto' ? ' ' + (s.photo + 1) : '') +
            (s.kind === 'zitat' && s.author ? ': ' + s.author.split(',')[0] : '') +
            (s.pages > 1 ? ' ' + (s.page + 1) + '/' + s.pages : '') +
            (s.cut ? ' · gekürzt' : s.changed ? ' · geändert' : '') +
            (st.cutSlides.includes(i + 1) ? ' · Text passt nicht' : '') +
            (s.custom || s.tstyle ? ' · angepasst' : ''),
          aria: 'Slide ' + (i + 1) + ': ' + s.text,
          textAria: 'Text von Slide ' + (i + 1),
          alt: alts[i],
          copyAlt: () => self.copyText(alts[i], i + 1),
          ratio: f.w + ' / ' + f.h,
          // A quote over several slides is edited as a whole on its first one.
          text: s.whole || s.text,
          cont: s.page > 0,
          num: i + 1,
          head: s.head || '',
          headable: typeof s.field === 'number',
          factable: !!(d.poll && s.field === 0),
          fact: d.fact ? d.fact.big : '',
          onFact: (e) => {
            const v = e.target.value
            self.setDeck({ fact: v.trim() ? { big: v, sentence: d.fact ? d.fact.sentence : '' } : null })
          },
          onHead: (e) => {
            const h = d.texts.map((_, k) => (d.heads || [])[k] || '')
            h[s.field] = e.target.value
            self.setDeck({ heads: h })
          },
          editable: s.kind !== 'end' && s.kind !== 'umfrage' && !s.page,
          editLabel: isOpen ? 'Wird bearbeitet' : 'Bild & Ausschnitte bearbeiten',
          editBg: isOpen ? '#FF0D63' : '#ffffff',
          editFg: isOpen ? '#ffffff' : '#770A6A',
          editPressed: isOpen,
          openEdit: () => {
            self.setState({ editKey: isOpen ? null : String(s.field) })
            if (!isOpen)
              setTimeout(() => {
                if (self.editorEl && self.editorEl.scrollIntoView)
                  self.editorEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }, 60)
          },
          onText: (e) => {
            const v = e.target.value,
              patch = {}
            if (s.kind === 'zitat') {
              self.setQuote(s.qi, { text: v })
              return
            }
            if (s.field === 'cover') patch.cover = v
            else if (s.field === 'end') patch.end = v
            else if (s.field === 'poll') patch.poll = { ...d.poll, head: v }
            else {
              const t = d.texts.slice()
              t[s.field] = v
              patch.texts = t
            }
            self.setDeck(patch)
          },
          save: () => self.saveCanvas(i),
          ref: (el) => {
            self.slideEls[i] = el
            if (el) self.schedule()
          }
        }
      }),
      addSlide: () =>
        self.setDeck({
          texts: d.texts.concat(['Neue Slide: Text hier eingeben.']),
          heads: d.texts.map((_, k) => (d.heads || [])[k] || '').concat([''])
        }),
      removeSlide: () => {
        if (d.texts.length <= 1) return
        const pick = { ...d.pick },
          cfg = { ...d.cfg }
        delete pick[d.texts.length - 1]
        delete cfg[String(d.texts.length - 1)]
        self.setDeck(
          { texts: d.texts.slice(0, -1), heads: (d.heads || []).slice(0, d.texts.length - 1), pick, cfg },
          st.editKey === String(d.texts.length - 1) ? { editKey: null } : null
        )
      },
      caption: d.caption,
      onCaption: (e) => self.setDeck({ caption: e.target.value }, { copied: false }),
      credits: credits || 'Keine Fotos in den Slides.',
      creditsRaw: credits || '',
      copyAllAlt: () => self.copyText(alts.map((a, k) => 'Slide ' + (k + 1) + ': ' + a).join('\n\n'), 'all'),
      copyCaption: () => {
        const full = d.caption + (credits && d.caption.indexOf(credits) < 0 ? '\n\n' + credits : '')
        const done = () => self.setState({ copied: true })
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(full).then(done, () => {
            if (self.captionEl) self.captionEl.select()
          })
        else if (self.captionEl) self.captionEl.select()
      }
    }
  }
}
