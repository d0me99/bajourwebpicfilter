// Person segmentation in the browser: MediaPipe's Selfie Segmenter (250 KB) draws the outline,
// EfficientDet-Lite0 (4.6 MB) checks that there is a person at all and where (the segmenter alone
// also «finds» people in still lifes). Both Apache 2.0, on the CPU, loaded only when someone
// switches «Personen freistellen» on. The model and runtime are
// served by this app (public/mediapipe); no picture leaves the browser. Thin glue: the rules
// that use the mask are in cutout.ts.

import { gateByBoxes, makeMask, type Box, type Mask } from './cutout'

type Segmenter = {
  segment: (img: HTMLImageElement) => {
    confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array }[]
    close?: () => void
  }
}

type Detector = {
  detect: (img: HTMLImageElement) => {
    detections: { boundingBox?: { originX: number; originY: number; width: number; height: number } }[]
  }
}

let models: Promise<{ seg: Segmenter; det: Detector }> | null = null

function load(): Promise<{ seg: Segmenter; det: Detector }> {
  if (!models)
    models = import('@mediapipe/tasks-vision').then(
      async ({ FilesetResolver, ImageSegmenter, ObjectDetector }) => {
        const files = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        const seg = (await ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: '/mediapipe/selfie_segmenter.tflite', delegate: 'CPU' },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true
        })) as unknown as Segmenter
        const det = (await ObjectDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: '/mediapipe/efficientdet_lite0.tflite', delegate: 'CPU' },
          runningMode: 'IMAGE',
          scoreThreshold: 0.35,
          categoryAllowlist: ['person'],
          maxResults: 20
        })) as unknown as Detector
        return { seg, det }
      }
    )
  return models
}

/** The person mask of a loaded picture, or null when it shows nobody. */
export async function personMask(img: HTMLImageElement): Promise<Mask | null> {
  const { seg, det } = await load()
  const W = img.naturalWidth,
    H = img.naturalHeight
  const boxes: Box[] = det
    .detect(img)
    .detections.map((d) => d.boundingBox)
    .filter((b): b is NonNullable<typeof b> => !!b)
    .map((b) => ({ x: b.originX / W, y: b.originY / H, w: b.width / W, h: b.height / H }))
  if (!boxes.length) return null
  const res = seg.segment(img)
  const m = res.confidenceMasks?.[0]
  if (!m) return null
  const data = gateByBoxes(new Float32Array(m.getAsFloat32Array()), m.width, m.height, boxes)
  res.close?.()
  return makeMask(data, m.width, m.height)
}
