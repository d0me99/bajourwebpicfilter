import { problem, proxyToDirectus } from '@/lib/proxy.server'

// /api/carousel/<action> → Directus extension endpoint /carousel/<action>
// (apps/directus/extensions/app/src/endpoints/carousel). Reading bajour.ch, the
// prompts and the Claude calls all happen there; this handler only forwards.
// GET: status, articles, fdt (Frage des Tages), article?link=…

const GET_ACTIONS = new Set(['status', 'articles', 'fdt', 'article'])
const POST_ACTIONS = new Set(['slides', 'quotes', 'detect'])

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!GET_ACTIONS.has(action)) return problem(404, 'Unbekannte Aktion.')
  const link = new URL(request.url).searchParams.get('link')
  const query = action === 'article' && link !== null ? `?link=${encodeURIComponent(link)}` : ''
  return proxyToDirectus(`/carousel/${action}${query}`, { method: 'GET' })
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!POST_ACTIONS.has(action)) return problem(404, 'Unbekannte Aktion.')
  const body = await request.text()
  if (body.length > 2_500_000) return problem(413, 'Die Anfrage ist zu gross.')
  return proxyToDirectus(`/carousel/${action}`, { method: 'POST', body })
}
