// A minimal QuickTime writer, one video track. `movPng`: PNG frames (codec «png », 32 bit, so the
// alpha channel stays), stored as they are, nothing re-encoded: Premiere, After Effects and Final
// Cut import it as a transparent clip. `movH264`: H.264 samples the browser encoded (WebCodecs),
// for opaque video such as a moving photo: small, plays in QuickTime, Premiere and on Instagram.
// Layout: ftyp, mdat (the frames), moov (the index, offsets into mdat).

export interface MovOptions {
  width: number
  height: number
  fps: number
}

function u32(n: number): number[] {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
}
function u16(n: number): number[] {
  return [(n >>> 8) & 255, n & 255]
}
function str(s: string): number[] {
  return Array.from(s, (c) => c.charCodeAt(0) & 255)
}
function box(type: string, ...parts: number[][]): number[] {
  const body = parts.flat()
  return [...u32(body.length + 8), ...str(type), ...body]
}
const MATRIX = [
  ...u32(0x10000),
  ...u32(0),
  ...u32(0),
  ...u32(0),
  ...u32(0x10000),
  ...u32(0),
  ...u32(0),
  ...u32(0),
  ...u32(0x40000000)
]

/** A sample entry (stsd) of a video codec, with optional child boxes (avcC for H.264). */
function sampleEntry(
  type: string,
  name: string,
  depth: number,
  o: MovOptions,
  quality: number,
  extra: number[] = []
) {
  return box(
    type,
    new Array(6).fill(0),
    u16(1), // data reference index
    u16(0), // version
    u16(0), // revision
    str('appl'), // vendor
    u32(0), // temporal quality
    u32(quality), // spatial quality
    u16(o.width),
    u16(o.height),
    u32(72 * 0x10000),
    u32(72 * 0x10000),
    u32(0), // data size
    u16(1), // frames per sample
    [name.length, ...str(name), ...new Array(31 - name.length).fill(0)],
    u16(depth),
    u16(0xffff), // no colour table
    extra
  )
}

/**
 * Writes the movie: `frames` one per 1/fps second; a frame that is the same array as an earlier
 * one is stored once and both samples point to it. `keys` (1-based sample numbers) adds a
 * sync-sample table; without it every sample is a key frame.
 */
function writeMov(frames: Uint8Array[], o: MovOptions, entry: number[], keys?: number[]): Uint8Array {
  const n = frames.length
  const ftyp = box('ftyp', str('qt  '), u32(0x20050300), str('qt  '))
  const unique: Uint8Array[] = []
  const at0 = new Map<Uint8Array, number>()
  const offsets: number[] = []
  let at = ftyp.length + 8
  for (const f of frames) {
    const had = at0.get(f)
    if (had !== undefined) {
      offsets.push(had)
      continue
    }
    at0.set(f, at)
    offsets.push(at)
    unique.push(f)
    at += f.length
  }
  const dataSize = unique.reduce((s, f) => s + f.length, 0)
  if (dataSize + 1024 > 0xffffffff) throw new Error('Das Video wird zu gross. Wähle eine kürzere Dauer.')
  const mdatHead = [...u32(dataSize + 8), ...str('mdat')]
  const movieScale = 600,
    duration = Math.round((n * movieScale) / o.fps)
  const mvhd = box(
    'mvhd',
    u32(0), // version, flags
    u32(0),
    u32(0), // created, modified
    u32(movieScale),
    u32(duration),
    u32(0x10000), // rate 1.0
    u16(0x100), // volume 1.0
    new Array(10).fill(0),
    MATRIX,
    new Array(24).fill(0), // preview, poster, selection, current time
    u32(2) // next track id
  )
  const tkhd = box(
    'tkhd',
    u32(0x3), // enabled, in movie
    u32(0),
    u32(0),
    u32(1), // track id
    u32(0),
    u32(duration),
    new Array(8).fill(0),
    u16(0), // layer
    u16(0), // alternate group
    u16(0), // volume (video)
    u16(0),
    MATRIX,
    u32(o.width * 0x10000),
    u32(o.height * 0x10000)
  )
  const mdhd = box('mdhd', u32(0), u32(0), u32(0), u32(o.fps), u32(n), u16(0), u16(0))
  const hdlr = (kind: string, sub: string, name: string) =>
    box('hdlr', u32(0), str(kind), str(sub), str('appl'), u32(0), u32(0), [name.length, ...str(name)])
  const vmhd = box('vmhd', u32(0x1), u16(0x40), u16(0x8000), u16(0x8000), u16(0x8000))
  const dinf = box('dinf', box('dref', u32(0), u32(1), box('alis', u32(0x1))))
  const stbl = box(
    'stbl',
    box('stsd', u32(0), u32(1), entry),
    box('stts', u32(0), u32(1), u32(n), u32(1)),
    keys ? box('stss', u32(0), u32(keys.length), ...keys.map((k) => u32(k))) : [],
    box('stsc', u32(0), u32(1), u32(1), u32(1), u32(1)),
    box('stsz', u32(0), u32(0), u32(n), ...frames.map((f) => u32(f.length))),
    box('stco', u32(0), u32(n), ...offsets.map((x) => u32(x)))
  )
  const minf = box('minf', vmhd, hdlr('dhlr', 'alis', 'Data Handler'), dinf, stbl)
  const mdia = box('mdia', mdhd, hdlr('mhlr', 'vide', 'Video Handler'), minf)
  const moov = box('moov', mvhd, box('trak', tkhd, mdia))
  const out = new Uint8Array(ftyp.length + 8 + dataSize + moov.length)
  out.set(ftyp, 0)
  out.set(mdatHead, ftyp.length)
  let p = ftyp.length + 8
  for (const f of unique) {
    out.set(f, p)
    p += f.length
  }
  out.set(moov, p)
  return out
}

/**
 * The bytes of a QuickTime movie holding `frames` (PNG files), one per 1/fps second. A frame that is
 * the same array as an earlier one is stored once and both samples point to it (subtitles: the
 * same picture for seconds), so the frame rate stays constant and the file small.
 */
export function movPng(frames: Uint8Array[], o: MovOptions): Uint8Array {
  // Depth 32: millions of colours plus alpha; spatial quality 0x400: lossless.
  return writeMov(frames, o, sampleEntry('png ', 'PNG', 32, o, 0x400))
}

/** One encoded H.264 access unit (AVCC: length-prefixed NAL units) and whether it is a key frame. */
export interface H264Sample {
  data: Uint8Array
  key: boolean
}

/**
 * A QuickTime movie of H.264 samples in decoding order, as WebCodecs' VideoEncoder hands them out
 * with `avc: { format: 'avc' }`; `avcC` is its `decoderConfig.description`.
 */
export function movH264(samples: H264Sample[], avcC: Uint8Array, o: MovOptions): Uint8Array {
  if (!samples.length) throw new Error('Keine Bilder')
  const keys = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean)
  const entry = sampleEntry('avc1', 'H.264', 24, o, 0x200, box('avcC', Array.from(avcC)))
  return writeMov(
    samples.map((s) => s.data),
    o,
    entry,
    keys
  )
}
