import { drawOverlay, newOverlay, overlayColors, overlayFileName, overlayFoot, storySafe } from './overlay'
import { SALES_COLORS } from './series'

describe('story overlay', () => {
  it('keeps out of the top 250 and bottom 340 px of a story, scaled', () => {
    expect(storySafe(1080, 1920)).toEqual({ x: 64, y: 250, w: 952, h: 1330 })
    expect(storySafe(540, 960)).toEqual({ x: 32, y: 125, w: 476, h: 665 })
  })

  it('names the partner on sales overlays', () => {
    const o = newOverlay()
    expect(overlayFoot(o)).toBe('Mehr auf bajour.ch')
    expect(overlayFoot({ ...o, sender: 'sales', partner: ' Kaserne Basel ' })).toBe(
      'präsentiert von Kaserne Basel'
    )
    expect(overlayFoot({ ...o, sender: 'sales', partner: '' })).toBe('Mehr auf bajour.ch')
  })

  it('takes the partner green for sales and the look for the newsroom', () => {
    expect(overlayColors('sales', '#770A6A', '#FF0D63', '#FDDDD2').accent).toBe(SALES_COLORS.accent)
    expect(overlayColors('redaktion', '#770A6A', '#FF0D63', '#FDDDD2')).toMatchObject({
      main: '#770A6A',
      accent: '#FF0D63',
      light: '#FDDDD2'
    })
  })

  it('makes a file name from the place', () => {
    expect(overlayFileName({ title: 'Wahlsonntag in Zürich', roof: 'Live' })).toBe(
      'story-overlay-wahlsonntag-in-zuerich.png'
    )
    expect(overlayFileName({ title: '', roof: '' })).toBe('story-overlay-story.png')
  })
})

describe('story overlay placement', () => {
  // A canvas stand-in that records where boxes are filled.
  const fake = () => {
    const rects: { y: number; h: number }[] = []
    const ctx = {
      font: '',
      fillStyle: '',
      textBaseline: '',
      measureText: (t: string) => ({ width: t.length * 20 }),
      fillRect: (_x: number, y: number, _w: number, h: number) => rects.push({ y, h }),
      fillText: () => undefined,
      beginPath: () => undefined,
      arc: () => undefined,
      fill: () => undefined,
      roundRect: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      scale: () => undefined,
      rotate: () => undefined,
      drawImage: () => undefined
    }
    return { ctx: ctx as unknown as CanvasRenderingContext2D, rects }
  }
  const draw = {
    colors: overlayColors('redaktion', '#000', '#f00', '#fff'),
    emblem: null,
    emblemW: 0,
    emblemH: 0
  }

  it('puts the text block under the profile or just above the reply field, never in the Redzone', () => {
    const safe = storySafe(1080, 1920)
    for (const place of ['oben', 'unten'] as const) {
      const { ctx, rects } = fake()
      drawOverlay(ctx, { ...newOverlay(), logo: false, place }, draw)
      const top = Math.min(...rects.map((r) => r.y)),
        bottom = Math.max(...rects.map((r) => r.y + r.h))
      expect(top).toBeGreaterThanOrEqual(safe.y)
      expect(bottom).toBeLessThanOrEqual(safe.y + safe.h)
      if (place === 'oben') expect(top).toBeLessThan(safe.y + 40)
      else expect(bottom).toBeGreaterThan(safe.y + safe.h - 40)
    }
  })
})
