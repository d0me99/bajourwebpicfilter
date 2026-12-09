import { ltFrameName, ltFrames, ltReveal } from './lowerthird'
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
