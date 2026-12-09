import { chMix, renderColorLook } from './engine'

class FakeImageData {
  data: Uint8ClampedArray
  constructor(
    public width: number,
    public height: number
  ) {
    this.data = new Uint8ClampedArray(width * height * 4)
  }
}

function flat(w: number, h: number, rgb: number[]) {
  const img = new FakeImageData(w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = rgb[0] ?? 0
    img.data[i + 1] = rgb[1] ?? 0
    img.data[i + 2] = rgb[2] ?? 0
    img.data[i + 3] = 255
  }
  return img
}

function mean(img: FakeImageData) {
  const m = [0, 0, 0]
  for (let i = 0; i < img.data.length; i += 4)
    for (let c = 0; c < 3; c++) m[c] = (m[c] ?? 0) + (img.data[i + c] ?? 0)
  return m.map((v) => v / (img.data.length / 4))
}

const BASE = {
  regions: [],
  mode: 'aus',
  winColor: 'same',
  coarse: 3.5,
  zoom: 2.2,
  ocol: [255, 13, 99],
  alpha: 0.7,
  follow: 'schatten',
  gap: 0.3,
  paper: [255, 255, 255],
  sat: 0,
  bright: 0
}

beforeAll(() => {
  ;(globalThis as unknown as { ImageData: unknown }).ImageData = FakeImageData
})

describe('chMix', () => {
  it('averages back to the target colour over a cell', () => {
    const T = 120,
      G = 220,
      area = 0.6
    // A cell with a fraction 'area' of dot and the rest gap averages to T.
    expect(chMix(T, G, area, 1) * area + chMix(T, G, area, 0) * (1 - area)).toBeCloseTo(T)
  })
})

describe('renderColorLook', () => {
  it('keeps the colour of a flat photo in the Farbraster', () => {
    const w = 120,
      h = 80,
      teal = [30, 130, 150],
      src = flat(w, h, teal)
    const out = renderColorLook(src, src, src, w, h, 4, null, { ...BASE, base: 'farbraster' })
    const m = mean(out)
    m.forEach((v, c) => expect(Math.abs(v - (teal[c] ?? 0))).toBeLessThan(30))
  })

  it('lays dots in the overlay colour over the photo', () => {
    const w = 120,
      h = 80,
      grey = [60, 60, 60],
      src = flat(w, h, grey)
    const out = renderColorLook(src, src, src, w, h, 4, null, { ...BASE, base: 'overlay' })
    const m = mean(out)
    // Pink dots pull red up and green down, but the photo still shows between them.
    expect(m[0]).toBeGreaterThan(80)
    expect(m[1]).toBeLessThan(60)
    expect(m[1]).toBeGreaterThan(20)
  })
})

describe('windows over faces', () => {
  // A photo with fine detail (stripes 6 px wide); the blurred copies have lost it.
  const w = 96,
    h = 64,
    src = flat(w, h, [0, 0, 0]),
    grey = flat(w, h, [128, 128, 128])
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = Math.floor(x / 6) % 2 ? 255 : 0,
        i = (y * w + x) * 4
      src.data[i] = v
      src.data[i + 1] = v
      src.data[i + 2] = v
    }
  // How far the columns of the window stray from the stripes of the photo.
  const detailLoss = (kind: string) => {
    const region = { kind, x: 0.25, y: 0.25, w: 0.5, h: 0.5 }
    const out = renderColorLook(src, grey, grey, w, h, 2, null, {
      ...BASE,
      base: 'farbraster',
      mode: 'ort',
      regions: [region]
    })
    let loss = 0
    for (let x = 32; x < 64; x++) {
      let o = 0
      for (let y = 24; y < 40; y++) o += out.data[(y * w + x) * 4] ?? 0
      loss += Math.abs(o / 16 - (src.data[(24 * w + x) * 4] ?? 0))
    }
    return loss / 32
  }
  it('rasters a face finer, from the sharp photo, so its detail stays', () => {
    expect(detailLoss('gesicht')).toBeLessThan(detailLoss('motiv') * 0.7)
  })
})
