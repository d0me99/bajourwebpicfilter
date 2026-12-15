import { describe, expect, it, vi } from 'vitest'
import { publicSlugAllowed, ttlCache } from './public'

describe('ttlCache', () => {
  it('loads once within the time and again after it', async () => {
    let t = 0
    const load = vi.fn().mockImplementation(async () => t)
    const get = ttlCache(load, 100, () => t)
    expect(await get()).toBe(0)
    t = 50
    expect(await get()).toBe(0)
    expect(load).toHaveBeenCalledTimes(1)
    t = 150
    expect(await get()).toBe(150)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('shares one fetch between callers and retries after a failure', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue('ok')
    const get = ttlCache(load)
    await expect(get()).rejects.toThrow('down')
    const [a, b] = await Promise.all([get(), get()])
    expect([a, b]).toEqual(['ok', 'ok'])
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('publicSlugAllowed', () => {
  it('only allows listed articles', () => {
    expect(publicSlugAllowed('a', [{ slug: 'a' }])).toBe(true)
    expect(publicSlugAllowed('b', [{ slug: 'a' }])).toBe(false)
  })
})
