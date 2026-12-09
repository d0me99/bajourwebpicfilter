import { LT_STYLES, cellHash, cellSize, ltFrameName, ltFrames, ltReveal, ltTail } from './lowerthird'
import { crc32, utf8, zipStore } from './zip'

describe('lower third timing', () => {
  it('starts hidden, is complete in the middle and hidden again at the end', () => {
    expect(ltReveal(0, 5)).toEqual({ name: 0, role: 0 })
    expect(ltReveal(2.5, 5)).toEqual({ name: 1, role: 1 })
    const end = ltReveal(5, 5)
    expect(end.name).toBe(0)
    expect(end.role).toBe(0)
  })
  it('brings the function in a little after the name', () => {
    const r = ltReveal(0.3, 5)
    expect(r.name).toBeGreaterThan(r.role)
  })
  it('counts frames at 25 fps and numbers them for an image sequence', () => {
    expect(ltFrames(5)).toBe(125)
    expect(ltFrameName('Anna Muster', 7)).toBe('anna-muster_00007.png')
  })
})

describe('lower third variants', () => {
  const cols = 20,
    rows = 7
  it.each(LT_STYLES.map((v) => v.id))('%s: nothing at the start, a closed box when revealed', (style) => {
    for (let c = 0; c < cols + ltTail(style); c++)
      for (let r = 0; r < rows; r++) {
        expect(cellSize(style, c, r, cols, rows, 0, 0)).toBe(0)
        if (c < cols) expect(cellSize(style, c, r, cols, rows, 1, 2)).toBe(1)
        else expect(cellSize(style, c, r, cols, rows, 1, 2)).toBeLessThan(1) // the tail stays dots
      }
  })
  it('tapers the tail to the right', () => {
    expect(cellSize('verlauf', cols, 0, cols, rows, 1, 0)).toBeGreaterThan(
      cellSize('verlauf', cols + 6, 0, cols, rows, 1, 0)
    )
  })
  it('lets the wave tail move during the hold, the others stand still', () => {
    expect(cellSize('welle', cols + 1, 0, cols, rows, 1, 2)).not.toBe(
      cellSize('welle', cols + 1, 0, cols, rows, 1, 2.2)
    )
    expect(cellSize('wachsen', cols + 1, 0, cols, rows, 1, 2)).toBe(
      cellSize('wachsen', cols + 1, 0, cols, rows, 1, 2.2)
    )
  })
  it('scatters cells in a fixed order', () => {
    expect(cellHash(3, 4)).toBe(cellHash(3, 4))
    expect(cellHash(3, 4)).not.toBe(cellHash(4, 3))
    const mid = Array.from({ length: cols }, (_, c) => cellSize('streuung', c, 2, cols, rows, 0.5, 0))
    expect(mid.some((v) => v === 1)).toBe(true)
    expect(mid.some((v) => v === 0)).toBe(true)
  })
})

describe('zipStore', () => {
  it('encodes names as UTF-8', () => {
    expect(Array.from(utf8('ä'))).toEqual([0xc3, 0xa4])
  })
  it('computes the standard CRC-32', () => {
    expect(crc32(utf8('abc'))).toBe(0x352441c2)
  })
  it('writes local headers, a central directory and the end record', () => {
    const z = zipStore([
      { name: 'a.txt', data: utf8('hallo') },
      { name: 'b.txt', data: utf8('welt') }
    ])
    const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    const end = z.length - 22
    expect(v.getUint32(end, true)).toBe(0x06054b50)
    expect(v.getUint16(end + 10, true)).toBe(2)
    const dirOffset = v.getUint32(end + 16, true)
    expect(v.getUint32(dirOffset, true)).toBe(0x02014b50)
  })
})
