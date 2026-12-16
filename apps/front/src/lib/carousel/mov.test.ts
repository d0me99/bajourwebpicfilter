import { movH264, movPng } from './mov'

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47]
const fakePng = (n: number) => new Uint8Array([...PNG_SIG, 13, 10, 26, 10, ...new Array(n).fill(n & 255)])

const u32 = (b: Uint8Array, i: number) =>
  ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0
const type = (b: Uint8Array, i: number) => String.fromCharCode(b[i]!, b[i + 1]!, b[i + 2]!, b[i + 3]!)

/** The boxes inside [from, to), by type, with the offset of their body. */
function boxes(b: Uint8Array, from: number, to: number): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (let p = from; p < to; ) {
    const size = u32(b, p)
    ;(out[type(b, p + 4)] ||= []).push(p + 8, p + size)
    if (size < 8) throw new Error('bad box at ' + p)
    p += size
  }
  return out
}
const inside = (b: Uint8Array, at: [number, number] | number[], path: string[]): number[] => {
  let range = at
  for (const t of path) {
    const found = boxes(b, range[0]!, range[1]!)[t]
    if (!found) throw new Error('missing ' + t)
    range = found
  }
  return range
}

describe('movPng', () => {
  const frames = [fakePng(10), fakePng(300), fakePng(7)]
  const mov = movPng(frames, { width: 1080, height: 1920, fps: 25 })

  it('has ftyp, mdat and moov, and nothing after them', () => {
    expect(Object.keys(boxes(mov, 0, mov.length))).toEqual(['ftyp', 'mdat', 'moov'])
  })

  it('points every sample at its PNG with its size', () => {
    const moov = boxes(mov, 0, mov.length).moov!
    const stbl = inside(mov, moov, ['trak', 'mdia', 'minf', 'stbl'])
    const stsz = boxes(mov, stbl[0]!, stbl[1]!).stsz![0]!
    const stco = boxes(mov, stbl[0]!, stbl[1]!).stco![0]!
    expect(u32(mov, stsz + 8)).toBe(3)
    expect(u32(mov, stco + 4)).toBe(3)
    frames.forEach((f, i) => {
      expect(u32(mov, stsz + 12 + i * 4)).toBe(f.length)
      const off = u32(mov, stco + 8 + i * 4)
      expect(Array.from(mov.subarray(off, off + 4))).toEqual(PNG_SIG)
      expect(mov[off + f.length - 1]).toBe(f[f.length - 1])
    })
  })

  it('describes PNG with alpha at the right size and frame rate', () => {
    const moov = boxes(mov, 0, mov.length).moov!
    const stbl = inside(mov, moov, ['trak', 'mdia', 'minf', 'stbl'])
    const stsd = boxes(mov, stbl[0]!, stbl[1]!).stsd![0]!
    const entry = stsd + 8
    expect(type(mov, entry + 4)).toBe('png ')
    expect(((mov[entry + 32]! << 8) | mov[entry + 33]!) >>> 0).toBe(1080)
    expect(((mov[entry + 34]! << 8) | mov[entry + 35]!) >>> 0).toBe(1920)
    expect(((mov[entry + 82]! << 8) | mov[entry + 83]!) >>> 0).toBe(32)
    const mdhd = inside(mov, moov, ['trak', 'mdia', 'mdhd'])[0]!
    expect(u32(mov, mdhd + 12)).toBe(25)
    expect(u32(mov, mdhd + 16)).toBe(3)
    const mvhd = boxes(mov, moov[0]!, moov[1]!).mvhd![0]!
    expect(u32(mov, mvhd + 16) / u32(mov, mvhd + 12)).toBeCloseTo(3 / 25)
  })

  it('stores a repeated frame once and points both samples at it', () => {
    const a = fakePng(500),
      b = fakePng(20)
    const m = movPng([a, a, a, b, a], { width: 1080, height: 1920, fps: 25 })
    const mdat = boxes(m, 0, m.length).mdat!
    expect(mdat[1]! - mdat[0]!).toBe(a.length + b.length)
    const stbl = inside(m, boxes(m, 0, m.length).moov!, ['trak', 'mdia', 'minf', 'stbl'])
    const stco = boxes(m, stbl[0]!, stbl[1]!).stco![0]!
    const offs = [0, 1, 2, 3, 4].map((k) => u32(m, stco + 8 + k * 4))
    expect(new Set([offs[0], offs[1], offs[2], offs[4]]).size).toBe(1)
    expect(offs[3]).toBe(offs[0]! + a.length)
    expect(u32(m, inside(m, boxes(m, 0, m.length).moov!, ['trak', 'mdia', 'mdhd'])[0]! + 16)).toBe(5)
  })
})

describe('movH264', () => {
  const avcC = new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 2, 0x67, 0x64, 1, 0, 2, 0x68, 0xee])
  const samples = [
    { data: new Uint8Array([0, 0, 0, 3, 0x65, 1, 2]), key: true },
    { data: new Uint8Array([0, 0, 0, 2, 0x41, 9]), key: false },
    { data: new Uint8Array([0, 0, 0, 2, 0x65, 7]), key: true }
  ]
  const mov = movH264(samples, avcC, { width: 1080, height: 1920, fps: 25 })
  const moov = boxes(mov, 0, mov.length).moov!
  const stbl = inside(mov, moov, ['trak', 'mdia', 'minf', 'stbl'])

  it("describes H.264 with the encoder's avcC", () => {
    const stsd = boxes(mov, stbl[0]!, stbl[1]!).stsd!
    const entryAt = stsd[0]! + 8
    expect(type(mov, entryAt + 4)).toBe('avc1')
    const entryEnd = entryAt + u32(mov, entryAt)
    // The avcC box closes the 86-byte sample entry.
    const avcAt = entryAt + 86
    expect(type(mov, avcAt + 4)).toBe('avcC')
    expect(Array.from(mov.slice(avcAt + 8, entryEnd))).toEqual(Array.from(avcC))
  })

  it('lists the key frames and points at every sample', () => {
    const b = boxes(mov, stbl[0]!, stbl[1]!)
    const stss = b.stss!
    expect(u32(mov, stss[0]! + 4)).toBe(2)
    expect([u32(mov, stss[0]! + 8), u32(mov, stss[0]! + 12)]).toEqual([1, 3])
    const stco = b.stco!
    samples.forEach((sm, i) => {
      const off = u32(mov, stco[0]! + 8 + i * 4)
      expect(Array.from(mov.slice(off, off + sm.data.length))).toEqual(Array.from(sm.data))
    })
  })
})
