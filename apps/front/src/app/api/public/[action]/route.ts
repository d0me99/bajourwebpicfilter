import { problem, proxyPublic } from '@/lib/proxy.server'

// /api/public/<action> → /carousel/public/<action> in the Directus extension, without a session:
// the public portfolio (/portfolio). Read-only; the backend caches it and offers no AI.
// GET: portfolio (articles and short news), article?link=… (only one from that list)

const ACTIONS = new Set(['portfolio', 'article'])

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!ACTIONS.has(action)) return problem(404, 'Unbekannte Aktion.')
  const link = new URL(request.url).searchParams.get('link')
  const query = action === 'article' && link !== null ? `?link=${encodeURIComponent(link)}` : ''
  return proxyPublic(`/carousel/public/${action}${query}`)
}
