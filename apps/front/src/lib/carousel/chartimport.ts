// Browser glue for reading a chart or table without AI («Grafik & Statistik»): Excel and CSV are
// parsed, PDFs read with pdf.js (their text, or OCR when a page is only a scan), pictures with
// Tesseract (OCR, German model). Everything runs in the browser on the CPU; no file leaves it.
// The runtimes are served by the app (`scripts/copy-assets.mts`), never from a CDN. The rules —
// which word is a value, label, title or axis — are in `chartread.ts` and tested there.

import { parseTable, type ChartTable, type ChartType } from './chart'
import { csvRows, readChartWords, readStatus, rowsToImport, type ColorAt, type OcrWord } from './chartread'
import { readXlsxRows } from './xlsx'

export interface ChartImport {
  title: string
  unit: string
  source: string
  type: ChartType | null
  table: ChartTable
  status: string
}

export type ImportKind = 'tabelle' | 'pdf' | 'bild'

export function importKind(file: { name: string; type: string }): ImportKind | null {
  const name = file.name.toLowerCase()
  if (/\.(xlsx|csv|tsv|txt)$/.test(name) || /spreadsheetml|text\/(csv|plain|tab)/.test(file.type))
    return 'tabelle'
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/.test(name)) return 'bild'
  return null
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function fromRows(rows: string[][], name: string): ChartImport {
  const { title, text, unit } = rowsToImport(rows)
  const table = parseTable(text)
  if (!table.labels.length) throw new Error('In «' + name + '» wurden keine Zahlen gefunden.')
  return {
    title,
    unit,
    source: '',
    type: null,
    table,
    status:
      table.labels.length +
      ' Zeilen aus «' +
      name +
      '» übernommen. Prüfe, ob die richtige Spalte die Beschriftung ist.'
  }
}

/** Colour lookup on a canvas, in its own pixels. */
function colorsOf(cv: HTMLCanvasElement): ColorAt {
  const ctx = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  const { data, width, height } = ctx.getImageData(0, 0, cv.width, cv.height)
  return (x, y) => {
    const xi = Math.round(x),
      yi = Math.round(y)
    if (xi < 0 || yi < 0 || xi >= width || yi >= height) return null
    const i = (yi * width + xi) * 4
    return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]
  }
}

// One Tesseract worker per page visit: loading the model takes a few seconds the first time.
let ocrWorker: Promise<import('tesseract.js').Worker> | null = null
let ocrProgress: ((p: number) => void) | null = null

async function ocr(cv: HTMLCanvasElement, onProgress: (p: number) => void): Promise<OcrWord[]> {
  ocrProgress = onProgress
  if (!ocrWorker)
    ocrWorker = import('tesseract.js').then(({ createWorker }) =>
      createWorker('deu', 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/core',
        langPath: '/ocr/lang',
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text' && ocrProgress) ocrProgress(m.progress)
        }
      })
    )
  let worker
  try {
    worker = await ocrWorker
  } catch (e) {
    ocrWorker = null
    throw e
  }
  const res = await worker.recognize(cv, {}, { blocks: true })
  const words: OcrWord[] = []
  for (const b of res.data.blocks || [])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        for (const w of l.words)
          words.push({
            text: w.text,
            x0: w.bbox.x0,
            y0: w.bbox.y0,
            x1: w.bbox.x1,
            y1: w.bbox.y1,
            conf: w.confidence
          })
  return words
}

/**
 * A picture on a white canvas. Kept at its own size: enlarging a chart of 900 px made Tesseract
 * read worse (tested on a real chart); only tiny pictures are doubled, huge ones halved.
 */
function canvasOf(im: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const long = Math.max(w, h)
  const k = long < 600 ? 2 : long > 4000 ? 0.5 : 1
  const cv = document.createElement('canvas')
  cv.width = Math.round(w * k)
  cv.height = Math.round(h * k)
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, cv.width, cv.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(im, 0, 0, cv.width, cv.height)
  return cv
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const u = URL.createObjectURL(file),
      im = new Image()
    im.onload = () => {
      URL.revokeObjectURL(u)
      resolve(im)
    }
    im.onerror = () => {
      URL.revokeObjectURL(u)
      reject(
        new Error(
          /\.(heic|heif)$/i.test(file.name)
            ? 'Dieses iPhone-Foto (HEIC) kann der Browser nicht lesen. Exportiere es als JPG.'
            : 'Dieses Bild konnte nicht gelesen werden. Versuche es als JPG oder PNG.'
        )
      )
    }
    im.src = u
  })
}

function fromWords(words: OcrWord[], colorAt: ColorAt, name: string): ChartImport {
  const r = readChartWords(words, colorAt)
  if (!r)
    throw new Error(
      'In «' +
        name +
        '» wurden keine Zahlen erkannt. Bei Handschrift, schrägen Fotos oder sehr kleiner Schrift hilft nur Abtippen.'
    )
  return {
    title: r.title,
    unit: r.unit,
    source: r.source,
    type: r.type,
    table: { labels: r.labels, series: r.series },
    status: readStatus(r, name)
  }
}

/** Words of a PDF text item, split at spaces with their share of its width. */
function itemWords(str: string, x: number, y0: number, y1: number, width: number): OcrWord[] {
  const out: OcrWord[] = []
  const per = width / Math.max(1, str.length)
  let i = 0
  for (const part of str.split(/(\s+)/)) {
    if (part.trim())
      out.push({ text: part, x0: x + i * per, x1: x + (i + part.length) * per, y0, y1, conf: 100 })
    i += part.length
  }
  return out
}

async function readPdf(file: File, say: (s: string) => void): Promise<ChartImport> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/'
  }).promise
  // The page with the most numbers in its text (of the first ten).
  let best: { n: number; page: number; words: OcrWord[] } = { n: 0, page: 1, words: [] }
  const scale = 2
  for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
    const page = await doc.getPage(p)
    const vp = page.getViewport({ scale })
    const content = await page.getTextContent()
    const words: OcrWord[] = []
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue
      const t = pdfjs.Util.transform(vp.transform, it.transform)
      const h = Math.hypot(t[2] ?? 0, t[3] ?? 0)
      const x = t[4] ?? 0,
        base = t[5] ?? 0
      words.push(...itemWords(it.str, x, base - h * 0.8, base + h * 0.2, it.width * scale))
    }
    const n = words.filter((w) => /\d/.test(w.text)).length
    if (n > best.n) best = { n, page: p, words }
  }
  const page = await doc.getPage(best.page)
  const vp = page.getViewport({ scale })
  const cv = document.createElement('canvas')
  cv.width = Math.round(vp.width)
  cv.height = Math.round(vp.height)
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, cv.width, cv.height)
  await page.render({ canvas: cv, canvasContext: ctx, viewport: vp }).promise
  if (best.n) return fromWords(best.words, colorsOf(cv), file.name)
  // A scanned PDF has no text: read the first page like a picture.
  say('Das PDF enthält keinen Text (Scan). Die Zahlen werden im Browser erkannt …')
  return fromWords(
    await ocr(cv, (p) => say('Texterkennung ' + Math.round(p * 100) + ' % …')),
    colorsOf(cv),
    file.name
  )
}

/**
 * Reads the data of an uploaded chart or table in the browser. `say` gets progress lines for the
 * status area; errors are German and can be shown as they are.
 */
export async function readChartFile(file: File, say: (s: string) => void): Promise<ChartImport> {
  const kind = importKind(file)
  if (kind === 'tabelle') {
    if (/\.xlsx$/i.test(file.name) || /spreadsheetml/.test(file.type))
      return fromRows(await readXlsxRows(new Uint8Array(await file.arrayBuffer()), inflate), file.name)
    return fromRows(csvRows(await file.text()), file.name)
  }
  if (kind === 'pdf') {
    say('Liest das PDF …')
    return readPdf(file, say)
  }
  if (kind === 'bild') {
    say('Lädt die Texterkennung (beim ersten Mal ein paar Sekunden) …')
    const im = await loadImage(file)
    const cv = canvasOf(im, im.naturalWidth, im.naturalHeight)
    const words = await ocr(cv, (p) => say('Texterkennung ' + Math.round(p * 100) + ' % …'))
    return fromWords(words, colorsOf(cv), file.name)
  }
  throw new Error('Diese Datei kann nicht gelesen werden. Möglich sind Bilder, PDF, Excel (.xlsx) und CSV.')
}
