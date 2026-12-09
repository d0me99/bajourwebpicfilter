import { CUT_CASES, LOOK_CASES } from './cutcases'

describe('CUT_CASES', () => {
  it('has good and unclear examples, each with a photo, a slug and a note', () => {
    expect(CUT_CASES.some((c) => c.verdict === 'gut')).toBe(true)
    expect(CUT_CASES.some((c) => c.verdict === 'unklar')).toBe(true)
    for (const c of CUT_CASES) {
      expect(c.img).toMatch(/^https:\/\/media-bajour\.wepublish\.cloud\//)
      expect(c.slug).toMatch(/^[a-z0-9-]+$/)
      expect(c.title.length).toBeGreaterThan(3)
      expect(c.note.length).toBeGreaterThan(20)
    }
  })

  it('shows each photo once', () => {
    expect(new Set(CUT_CASES.map((c) => c.img)).size).toBe(CUT_CASES.length)
  })
})

describe('LOOK_CASES', () => {
  it('has good and difficult examples, each photo once', () => {
    expect(LOOK_CASES.some((c) => c.verdict === 'gut')).toBe(true)
    expect(LOOK_CASES.some((c) => c.verdict === 'unklar')).toBe(true)
    expect(new Set(LOOK_CASES.map((c) => c.img)).size).toBe(LOOK_CASES.length)
    for (const c of LOOK_CASES) expect(c.img).toMatch(/^https:\/\/media-bajour\.wepublish\.cloud\//)
  })
})
