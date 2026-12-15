// Copies the browser runtimes the generator loads from its own origin into public/, so they are
// never committed and nothing is fetched from a CDN at runtime. Runs before `dev` and `build`.
// - MediaPipe (person cut-out, «Personen freistellen»): 15 MB WebAssembly; the model next to it is committed.
// - Tesseract (reading the numbers of an uploaded chart picture without AI): worker, the three
//   LSTM cores the worker picks from by browser support, and the German model (best_int, 1.3 MB).
// - pdf.js (reading the text of an uploaded PDF): worker, CMaps and standard fonts.
import { copyFileSync, cpSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const modules = join(root, 'node_modules')
const pub = join(root, 'public')

function copy(from: string, to: string, files: string[]) {
  mkdirSync(join(pub, to), { recursive: true })
  for (const file of files) copyFileSync(join(modules, from, file), join(pub, to, file))
}

copy('@mediapipe/tasks-vision/wasm', 'mediapipe/wasm', [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm'
])

copy('tesseract.js/dist', 'ocr', ['worker.min.js'])
copy('tesseract.js-core', 'ocr/core', [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js'
])
copy('@tesseract.js-data/deu/4.0.0_best_int', 'ocr/lang', ['deu.traineddata.gz'])

copy('pdfjs-dist/build', 'pdfjs', ['pdf.worker.min.mjs'])
for (const dir of ['cmaps', 'standard_fonts'])
  cpSync(join(modules, 'pdfjs-dist', dir), join(pub, 'pdfjs', dir), { recursive: true })
