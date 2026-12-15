// The public portfolio (`/portfolio` in the frontend, no sign-in) shows the look on real
// bajour.ch articles. It gets exactly two read-only routes and nothing else: the latest
// articles plus the short news, and one article out of that list. No AI, no reader
// comments. The answer is kept in memory for a few minutes, so anonymous traffic cannot
// turn into traffic on the WePublish API, and the article route is no general proxy.

export const PUBLIC_TTL_MS = 10 * 60 * 1000

/** One value, fetched again when older than `ttl`; one fetch at a time. */
export function ttlCache<T>(
  load: () => Promise<T>,
  ttl = PUBLIC_TTL_MS,
  now = () => Date.now()
) {
  let value: T | null = null
  let at = 0
  let pending: Promise<T> | null = null
  return async (): Promise<T> => {
    if (value !== null && now() - at < ttl) return value
    if (pending) return pending
    pending = load()
      .then((v) => {
        value = v
        at = now()
        return v
      })
      .finally(() => {
        pending = null
      })
    return pending
  }
}

/** Whether a slug may be read publicly: only articles the portfolio list offers. */
export function publicSlugAllowed(
  slug: string,
  allowed: { slug: string }[]
): boolean {
  return allowed.some((a) => a.slug === slug)
}
