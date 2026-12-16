// Builds the PowerPoint template in the Rasterfilm look (public/vorlagen/bajour-praesentation.pptx):
// theme colours of the palette, Roboto, the logo and the dot raster from the generator's own code,
// one layout per kind of slide and an example slide for each. Run by hand after a change to the
// look: `node scripts/make-template.mts`, then commit the .pptx. Not part of the build.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import pptxgen from 'pptxgenjs'
import sharp from 'sharp'
import { LOGO_PATHS } from '../src/lib/carousel/engine.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'vorlagen', 'bajour-praesentation.pptx')

// The palette of the generator (ink1, ink2, paper) and its companions.
const AUB = '770A6A',
  PINK = 'FF0D63',
  PAPER = 'FDDDD2',
  INK = '1A1A1A',
  WHITE = 'FFFFFF',
  GREEN = 'A8EEA6'

/** SVG markup rasterised to a PNG data URL (sharp comes with Next): every PowerPoint, Keynote
 * and preview shows it, not only those that read SVG. `scale` sets the pixel density. */
async function png(w: number, h: number, body: string, scale = 2): Promise<string> {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}">${body}</svg>`
  const buf = await sharp(Buffer.from(markup)).png({ compressionLevel: 9 }).toBuffer()
  return 'image/png;base64,' + buf.toString('base64')
}

/** The logo: a white disc with the black «b» (drawLogo in engine.ts). */
const logo = await png(
  700,
  700,
  `<circle cx="350" cy="350" r="330" fill="#FFFFFF"/><g transform="translate(0 700) scale(0.1 -0.1)" fill="#000000">${LOGO_PATHS.map((d: string) => `<path d="${d}"/>`).join('')}</g>`
)

/**
 * The raster motif: dots on a grid growing from r0 to r1 (share of a cell) along `dir`
 * («down»: towards the bottom edge, «right», «up»).
 */
async function dots(
  w: number,
  h: number,
  cell: number,
  color: string,
  dir: 'down' | 'right' | 'up',
  r0: number,
  r1: number
) {
  const cols = Math.floor(w / cell),
    rows = Math.floor(h / cell)
  let body = ''
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const t =
        dir === 'right'
          ? i / Math.max(1, cols - 1)
          : dir === 'down'
            ? j / Math.max(1, rows - 1)
            : 1 - j / Math.max(1, rows - 1)
      const r = (cell / 2) * (r0 + (r1 - r0) * t)
      if (r < 0.6) continue
      body += `<circle cx="${((i + 0.5) * cell).toFixed(1)}" cy="${((j + 0.5) * cell).toFixed(1)}" r="${r.toFixed(2)}"/>`
    }
  return png(w, h, `<g fill="#${color}">${body}</g>`)
}

const pres = new pptxgen()
pres.layout = 'LAYOUT_WIDE' // 13.333 × 7.5 in
pres.author = 'Bajour'
pres.company = 'Bajour'
pres.title = 'Bajour Präsentation im Rasterfilm-Look'
pres.theme = { headFontFace: 'Roboto', bodyFontFace: 'Roboto' }

const THEME = {
  name: 'Bajour Rasterfilm',
  headFontFace: 'Roboto',
  bodyFontFace: 'Roboto',
  colors: {
    dk1: INK,
    lt1: WHITE,
    dk2: AUB,
    lt2: PAPER,
    accent1: AUB,
    accent2: PINK,
    accent3: INK,
    accent4: 'C27BB6',
    accent5: 'FF86B1',
    accent6: GREEN,
    hlink: PINK,
    folHlink: AUB
  }
}

const W = 13.333,
  H = 7.5
const band = async (color: string, h: number) => ({
  image: {
    data: await dots(1333, Math.round(h * 100), 24, color, 'down', 0.05, 0.95),
    x: 0,
    y: H - h,
    w: W,
    h
  }
})
const logoAt = (x: number, y: number, s: number) => ({ image: { data: logo, x, y, w: s, h: s } })
const footer = (color: string) => ({
  text: {
    text: 'bajour.ch',
    options: { x: 0.6, y: H - 0.5, w: 3, h: 0.3, fontSize: 10, bold: true, color, margin: 0 }
  }
})
const num = (color: string) => ({
  x: W - 1.2,
  y: H - 0.5,
  w: 0.6,
  h: 0.3,
  fontSize: 10,
  color,
  align: 'right' as const
})

pres.defineSlideMaster({
  title: 'Titel',
  background: { color: AUB },
  objects: [
    await band(PINK, 2.6),
    logoAt(0.6, 0.55, 1.0),
    {
      placeholder: {
        options: {
          name: 'label',
          type: 'body',
          x: 0.6,
          y: 2.0,
          w: 8,
          h: 0.6,
          fontSize: 22,
          bold: true,
          color: PINK,
          margin: 0,
          align: 'left'
        },
        text: 'Label'
      }
    },
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.6,
          y: 2.6,
          w: 10.5,
          h: 2.0,
          fontSize: 54,
          bold: true,
          color: PAPER,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Titel der Präsentation'
      }
    }
  ]
})

pres.defineSlideMaster({
  title: 'Kapitel',
  background: { color: PINK },
  objects: [
    { image: { data: await dots(700, 750, 30, WHITE, 'right', 0.05, 0.9), x: W - 7, y: 0, w: 7, h: H } },
    logoAt(0.6, 0.55, 0.8),
    {
      placeholder: {
        options: {
          name: 'nummer',
          type: 'body',
          x: 0.6,
          y: 2.2,
          w: 3,
          h: 1.0,
          fontSize: 48,
          bold: true,
          color: AUB,
          margin: 0,
          align: 'left'
        },
        text: '01'
      }
    },
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.6,
          y: 3.2,
          w: 7.5,
          h: 2.2,
          fontSize: 48,
          bold: true,
          color: WHITE,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Kapitel'
      }
    }
  ]
})

pres.defineSlideMaster({
  title: 'Titel und Inhalt',
  background: { color: PAPER },
  margin: [0.6, 0.6, 1.0, 0.6],
  objects: [
    await band(PINK, 0.9),
    logoAt(W - 1.3, 0.45, 0.7),
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.6,
          y: 0.45,
          w: 10.8,
          h: 1.0,
          fontSize: 34,
          bold: true,
          color: AUB,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Titel'
      }
    },
    {
      placeholder: {
        options: {
          name: 'body',
          type: 'body',
          x: 0.6,
          y: 1.7,
          w: 11.5,
          h: 4.6,
          fontSize: 20,
          color: INK,
          valign: 'top',
          margin: 0,
          align: 'left',
          paraSpaceAfter: 8
        },
        text: 'Text'
      }
    }
  ],
  slideNumber: num(AUB)
})

pres.defineSlideMaster({
  title: 'Bild und Text',
  background: { color: PAPER },
  objects: [
    { rect: { x: 0, y: 0, w: W / 2, h: H, fill: { color: AUB } } },
    { image: { data: await dots(667, 750, 26, PINK, 'up', 0.05, 0.6), x: 0, y: 0, w: W / 2, h: H } },
    {
      placeholder: {
        options: { name: 'bild', type: 'pic', x: 0, y: 0, w: W / 2, h: H, color: PAPER },
        text: 'Foto einfügen (vorher im Generator rastern)'
      }
    },
    logoAt(W - 1.3, 0.45, 0.7),
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: W / 2 + 0.6,
          y: 1.2,
          w: 5.4,
          h: 1.6,
          fontSize: 32,
          bold: true,
          color: AUB,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Titel'
      }
    },
    {
      placeholder: {
        options: {
          name: 'body',
          type: 'body',
          x: W / 2 + 0.6,
          y: 3.0,
          w: 5.4,
          h: 3.6,
          fontSize: 18,
          color: INK,
          valign: 'top',
          margin: 0,
          align: 'left',
          paraSpaceAfter: 6
        },
        text: 'Text'
      }
    }
  ],
  slideNumber: num(AUB)
})

pres.defineSlideMaster({
  title: 'Grosse Zahl',
  background: { color: PAPER },
  objects: [
    await band(PINK, 1.6),
    logoAt(W - 1.3, 0.45, 0.7),
    {
      placeholder: {
        options: {
          name: 'label',
          type: 'body',
          x: 0.6,
          y: 0.9,
          w: 10,
          h: 0.8,
          fontSize: 28,
          bold: true,
          color: AUB,
          margin: 0,
          align: 'left'
        },
        text: 'Worum es geht'
      }
    },
    {
      placeholder: {
        options: {
          name: 'zahl',
          type: 'body',
          x: 0.6,
          y: 1.8,
          w: 12,
          h: 2.6,
          fontSize: 150,
          bold: true,
          color: AUB,
          valign: 'middle',
          margin: 0,
          align: 'left'
        },
        text: '732'
      }
    },
    {
      placeholder: {
        options: {
          name: 'text',
          type: 'body',
          x: 0.6,
          y: 4.5,
          w: 9,
          h: 1.2,
          fontSize: 20,
          color: INK,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Einordnung in einem Satz'
      }
    }
  ],
  slideNumber: num(AUB)
})

pres.defineSlideMaster({
  title: 'Zitat',
  background: { color: AUB },
  objects: [
    await band(PINK, 1.6),
    logoAt(W - 1.3, 0.45, 0.7),
    {
      text: {
        text: '«',
        options: {
          x: 0.45,
          y: 0.4,
          w: 2,
          h: 1.6,
          fontSize: 140,
          bold: true,
          color: PINK,
          margin: 0,
          valign: 'top'
        }
      }
    },
    {
      placeholder: {
        options: {
          name: 'zitat',
          type: 'body',
          x: 0.6,
          y: 2.4,
          w: 11.5,
          h: 2.8,
          fontSize: 36,
          bold: true,
          color: PAPER,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Das Zitat»'
      }
    },
    {
      placeholder: {
        options: {
          name: 'name',
          type: 'body',
          x: 0.6,
          y: 5.2,
          w: 9,
          h: 0.6,
          fontSize: 20,
          bold: true,
          color: PINK,
          margin: 0,
          align: 'left'
        },
        text: 'Name, Funktion'
      }
    }
  ]
})

pres.defineSlideMaster({
  title: 'Nur Titel',
  background: { color: PAPER },
  objects: [
    logoAt(W - 1.3, 0.45, 0.7),
    footer(AUB),
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.6,
          y: 0.45,
          w: 10.8,
          h: 1.0,
          fontSize: 34,
          bold: true,
          color: AUB,
          valign: 'top',
          margin: 0,
          align: 'left'
        },
        text: 'Titel'
      }
    }
  ],
  slideNumber: num(AUB)
})

pres.defineSlideMaster({
  title: 'Schluss',
  background: { color: AUB },
  objects: [
    { image: { data: await dots(1333, 300, 30, PINK, 'up', 0.05, 0.95), x: 0, y: 0, w: W, h: 3 } },
    await band(PINK, 2.2),
    logoAt(W / 2 - 0.6, 5.4 - 1.5, 1.2),
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 1,
          y: 2.9,
          w: W - 2,
          h: 1.0,
          fontSize: 48,
          bold: true,
          color: PAPER,
          align: 'center',
          margin: 0
        },
        text: 'Danke'
      }
    }
  ]
})

// --- Example slides ----------------------------------------------------------------------

const notes = (s: pptxgen.Slide, t: string) => s.addNotes(t)

pres.addSection({ title: 'Anfang' })
let s = pres.addSlide({ masterName: 'Titel', sectionTitle: 'Anfang' })
s.addText('Präsentation', { placeholder: 'label' })
s.addText('Unabhängiger Journalismus für Basel', { placeholder: 'title' })
notes(
  s,
  'Titelfolie: Label oben (Anlass, Datum), Titel in einem Satz. Hintergrund und Punktraster sind Teil des Layouts.'
)

s = pres.addSlide({ masterName: 'Kapitel', sectionTitle: 'Anfang' })
s.addText('01', { placeholder: 'nummer' })
s.addText('Was wir machen', { placeholder: 'title' })
notes(s, 'Kapiteltrenner: Nummer und ein kurzer Titel.')

pres.addSection({ title: 'Inhalt' })
s = pres.addSlide({ masterName: 'Titel und Inhalt', sectionTitle: 'Inhalt' })
s.addText('Eine Botschaft pro Folie', { placeholder: 'title' })
s.addText(
  [
    {
      text: 'Titel als Aussage formulieren, nicht als Stichwort',
      options: { bullet: true, breakLine: true }
    },
    { text: 'Höchstens fünf Punkte, je eine Zeile', options: { bullet: true, breakLine: true } },
    {
      text: 'Fotos vorher im Generator rastern: Web › Fotos im Artikel oder Porträts',
      options: { bullet: true }
    }
  ],
  { placeholder: 'body' }
)
notes(s, 'Standardfolie für Text. Die Punkte unten und das Logo kommen vom Layout.')

s = pres.addSlide({ masterName: 'Bild und Text', sectionTitle: 'Inhalt' })
s.addText('Bild links, Gedanke rechts', { placeholder: 'title' })
s.addText(
  'Ins Bildfeld ein Foto im Rasterfilm-Look einfügen: im Generator gerastert und als PNG geladen. Ohne Foto bleibt die Fläche im Punktraster stehen.',
  {
    placeholder: 'body'
  }
)
notes(s, 'Bildfeld: Rechtsklick › Bild ändern oder Symbol im Platzhalter. Hochformat passt am besten.')

s = pres.addSlide({ masterName: 'Grosse Zahl', sectionTitle: 'Inhalt' })
s.addText('Members bis Ende Jahr', { placeholder: 'label' })
s.addText('732', { placeholder: 'zahl' })
s.addText('Beispielwert. Eine Zahl, ein Satz dazu, die Quelle klein in den Notizen oder unter dem Satz.', {
  placeholder: 'text'
})
notes(s, 'Für eine einzelne starke Zahl. Zahlen im Schweizer Format: 12’345, 16,4 %.')

s = pres.addSlide({ masterName: 'Nur Titel', sectionTitle: 'Inhalt' })
s.addText('Grafiken in den Farben von Bajour', { placeholder: 'title' })
s.addChart(
  pres.ChartType.bar,
  [
    {
      name: 'Beispiel',
      labels: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'],
      values: [32, 41, 38, 55, 47]
    }
  ],
  {
    x: 0.6,
    y: 1.7,
    w: 12,
    h: 5,
    barDir: 'bar',
    chartColors: [AUB],
    showValue: true,
    dataLabelPosition: 'outEnd',
    dataLabelColor: INK,
    dataLabelFontFace: '+mn-lt',
    dataLabelFontSize: 14,
    catAxisLabelColor: INK,
    catAxisLabelFontFace: '+mn-lt',
    catAxisLabelFontSize: 14,
    valAxisHidden: true,
    valGridLine: { style: 'none' },
    catGridLine: { style: 'none' },
    showLegend: false,
    objectName: 'Balkengrafik Beispiel'
  }
)
notes(
  s,
  'Native PowerPoint-Grafik: Rechtsklick › Daten bearbeiten. Für Grafiken im Punktraster: Generator › Grafik & Statistik, als PNG einfügen.'
)

s = pres.addSlide({ masterName: 'Zitat', sectionTitle: 'Inhalt' })
s.addText('Ein Zitat, das für sich allein steht und neugierig macht.»', { placeholder: 'zitat' })
s.addText('Vorname Nachname, Funktion', { placeholder: 'name' })
notes(s, 'Zitat ohne öffnendes Zeichen eintippen, das « steht im Layout. Am Schluss » setzen.')

pres.addSection({ title: 'Schluss' })
s = pres.addSlide({ masterName: 'Schluss', sectionTitle: 'Schluss' })
s.addText('Danke', { placeholder: 'title' })
notes(s, 'Schlussfolie.')

mkdirSync(dirname(out), { recursive: true })
await pres.writeFile({ fileName: out })
// pptxgenjs writes Office's stock colours into the theme: put the palette in, so «Designfarben»
// in PowerPoint offer aubergine, pink and paper. Also mends a chart axis value pptxgenjs writes
// wrongly (PowerPoint would offer to repair the file).
const zip = await JSZip.loadAsync(readFileSync(out))
const part = 'ppt/theme/theme1.xml'
const SLOTS = [
  'dk1',
  'lt1',
  'dk2',
  'lt2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink'
] as const
const scheme =
  `<a:clrScheme name="${THEME.name}">` +
  SLOTS.map((k) => `<a:${k}><a:srgbClr val="${THEME.colors[k]}"/></a:${k}>`).join('') +
  '</a:clrScheme>'
const theme = (await zip.file(part)!.async('string'))
  .replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => scheme)
  .replace(
    /(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g,
    (_m: string, head: string) => `${head}${THEME.name}"`
  )
if (!theme.includes(scheme)) throw new Error('theme1.xml has no colour scheme')
zip.file(part, theme)
for (const name of Object.keys(zip.files)) {
  if (zip.files[name]!.dir) continue
  if (!name.endsWith('.xml')) continue
  const xml = await zip.file(name)!.async('string')
  if (xml.includes('<c:crossesAt val="autoZero"/>'))
    zip.file(name, xml.replaceAll('<c:crossesAt val="autoZero"/>', '<c:crosses val="autoZero"/>'))
}
// Folder entries («ppt/media/») are not parts of the package and some readers trip over them:
// copy the files alone into a fresh archive.
const clean = new JSZip()
for (const [name, f] of Object.entries(zip.files))
  if (!f.dir) clean.file(name, await f.async('uint8array'), { createFolders: false })
writeFileSync(out, await clean.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
console.log('written', out)
