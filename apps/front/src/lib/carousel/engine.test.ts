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
