// «Foto in Bewegung»: a photo in the raster look as a short opaque video (reel start, story
// background, a cut in a video). The raster is drawn anew for every frame; these are the rules for
// what moves: the dots growing in a wave, a slow zoom with dots of constant size, the coarse
// window gliding across the picture.

export const MOTION_STYLES = [
  {
    id: 'aufbau',
    name: 'Raster baut sich auf',
    hint: 'Die Punkte wachsen in einer Welle aus dem Nichts, bis das ganze Bild steht. Für den Anfang eines Reels.'
  },
  {
    id: 'zoom',
    name: 'Langsamer Zoom',
    hint: 'Das Bild kommt langsam näher, die Punkte bleiben gleich gross. Ruhig, als Hintergrund für Text.'
  },
  {
    id: 'fenster',
    name: 'Fenster wandert',
    hint: 'Das grobe Filmfenster gleitet über das Foto, der Rest steht still.'
  }
] as const
export type MotionStyle = (typeof MOTION_STYLES)[number]['id']

export const MOTION_FORMATS = [
  { id: '916', name: 'Reel / Story 9:16', w: 1080, h: 1920 },
  { id: '45', name: 'Post 4:5', w: 1080, h: 1350 },
  { id: '169', name: 'Video 16:9', w: 1920, h: 1080 }
] as const
export type MotionFormat = (typeof MOTION_FORMATS)[number]['id']

export const MOTION_FPS = 25
export const MOTION_SECONDS = [3, 5, 8] as const

export function motionFormat(id: string) {
  return MOTION_FORMATS.find((f) => f.id === id) ?? MOTION_FORMATS[0]
}

/** Number of frames of a clip. */
export function motionFrames(seconds: number, fps = MOTION_FPS): number {
  return Math.max(2, Math.round(seconds * fps))
}

/** Smooth start and end (smoothstep), t clamped to 0 … 1. */
export function ease(t: number): number {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/**
 * «aufbau»: how far the dot at column i, row j has grown (0 … 1) at time t. A diagonal wave from
 * the top left; the whole picture stands at 75 % of the clip and holds to the end.
 */
export function revealRadius(i: number, j: number, cols: number, rows: number, t: number): number {
  const s = ((cols > 1 ? i / (cols - 1) : 0) + (rows > 1 ? j / (rows - 1) : 0)) / 2
  const tt = Math.max(0, Math.min(1, t / 0.75))
  const w = 0.6
  return ease((tt - s * w) / (1 - w))
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * «zoom»: the crop at time t, inside the starting crop `base` (fractions of the picture), shrinking
 * by `amount` towards the point (fx, fy) of the crop (0 … 1), a face if there is one.
 */
export function zoomRect(base: Rect, t: number, fx = 0.5, fy = 0.45, amount = 0.2): Rect {
  const k = 1 - amount * ease(t)
  const w = base.w * k,
    h = base.h * k
  const x = base.x + (base.w - w) * Math.max(0, Math.min(1, fx))
  const y = base.y + (base.h - h) * Math.max(0, Math.min(1, fy))
  return { x, y, w, h }
}

/** «fenster»: the coarse window (0 … 1 of the frame) at time t, from bottom left to top right. */
export function windowAt(t: number, aspect: number): Rect {
  const e = ease(t)
  // About a third of the shorter side, square on screen.
  const h = aspect >= 1 ? 0.42 : 0.42 * aspect,
    w = aspect >= 1 ? 0.42 / aspect : 0.42
  return {
    x: 0.06 + (0.94 - w - 0.06) * e,
    y: 0.94 - h - (0.94 - h - 0.06) * e,
    w,
    h
  }
}

/** File name of a clip: «foto-zoom-916.mov». */
export function motionFileName(style: MotionStyle, format: MotionFormat): string {
  return `foto-${style}-${format}.mov`
}
