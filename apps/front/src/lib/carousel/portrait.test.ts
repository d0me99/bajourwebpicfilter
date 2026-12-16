import { headCrop, portraitFileNames, portraitSize } from './portrait'

/** A mask with a head (circle) and shoulders (wide block below it). */
function person(w: number, h: number, cx: number, top: number, headR: number) {
  const data = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const head = (x - cx) ** 2 + (y - (top + headR)) ** 2 <= headR * headR
      const body = y > top + headR * 2 && Math.abs(x - cx) < headR * 3
      if (head || body) data[y * w + x] = 1
    }
  return { w, h, data }
}

describe('headCrop', () => {
  it('centres on the head and leaves room above it', () => {
    const c = headCrop(person(100, 100, 30, 20, 8), 1)
    expect(c.cx).toBeCloseTo(0.305, 2)
    // About three head widths tall.
    expect(c.hN).toBeGreaterThan(0.35)
    expect(c.hN).toBeLessThan(0.6)
    // The top of the crop sits a little above the head.
    const cropTop = c.cy - c.hN / 2
    expect(cropTop).toBeLessThan(0.2)
    expect(cropTop).toBeGreaterThan(0.1)
  })

  it('a group: crops on the topmost person, not on everybody', () => {
    const a = person(100, 100, 25, 20, 7),
      b = person(100, 100, 75, 26, 7)
    const both = { w: 100, h: 100, data: a.data.map((v, i) => Math.max(v, b.data[i] ?? 0)) }
    const c = headCrop(both, 1)
    expect(c.cx).toBeCloseTo(0.255, 1)
    expect(c.hN).toBeLessThan(0.6)
  })

  it('zooms and stays inside the picture', () => {
    const m = person(100, 100, 50, 10, 10)
    expect(headCrop(m, 1, 2).hN).toBeLessThan(headCrop(m, 1, 1).hN)
    expect(headCrop(m, 1, 0.5).hN).toBeLessThanOrEqual(1)
    expect(headCrop(m, 1).cy).toBeGreaterThanOrEqual(0)
  })

  it('a wide picture: head width counts in picture heights', () => {
    const tall = headCrop(person(100, 100, 50, 20, 8), 1)
    const wide = headCrop(person(100, 100, 50, 20, 8), 1.5)
    expect(wide.hN).toBeGreaterThan(tall.hN)
  })

  it('falls back to the upper middle without a person', () => {
    expect(headCrop(null, 1)).toEqual({ cx: 0.5, cy: 0.42, hN: 0.85 })
    expect(headCrop({ w: 4, h: 4, data: new Float32Array(16) }, 1).cx).toBe(0.5)
  })
})

describe('portrait files', () => {
  it('sizes by shape', () => {
    expect(portraitSize('rund', 800)).toEqual({ w: 800, h: 800 })
    expect(portraitSize('hoch', 800)).toEqual({ w: 800, h: 1000 })
  })

  it('names by caption, numbered when doubled', () => {
    expect(portraitFileNames(['Anna Müller.JPG', 'anna müller.jpg', '', 'Zoë Brändli.heic'])).toEqual([
      'anna-mueller.png',
      'anna-mueller-2.png',
      'portraet-3.png',
      'zoe-braendli.png'
    ])
  })
})
