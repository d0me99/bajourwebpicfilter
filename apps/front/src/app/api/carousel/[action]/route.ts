import { problem, proxyToDirectus } from '@/lib/proxy.server'

// /api/carousel/<action> → Directus extension endpoint /carousel/<action>
// (apps/directus/extensions/app/src/endpoints/carousel). Reading bajour.ch, the
// prompts and the Claude calls all happen there; this handler only forwards.
// GET: status, articles, fdt (Frage des Tages), news (Kurz-News), article?link=…, votes?date=…,
// elections?id=…
// POST: slides, quotes, detect, chart

const GET_ACTIONS = new Set(['status', 'articles', 'fdt', 'news', 'article', 'votes', 'elections', 'facts'])
const POST_ACTIONS = new Set(['slides', 'quotes', 'detect', 'chart'])
// «chart» carries an uploaded picture or PDF (up to 8 MB, base64 in JSON).
const MAX_BODY: Record<string, number> = { chart: 11_500_000 }

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!GET_ACTIONS.has(action)) return problem(404, 'Unbekannte Aktion.')
  const search = new URL(request.url).searchParams
  const link = search.get('link')
  const date = search.get('date')
  const id = search.get('id')
  const query =
    action === 'article' && link !== null
      ? `?link=${encodeURIComponent(link)}`
      : action === 'votes' && date !== null
        ? `?date=${encodeURIComponent(date)}`
        : action === 'elections' && id !== null
          ? `?id=${encodeURIComponent(id)}`
          : ''
  return proxyToDirectus(`/carousel/${action}${query}`, { method: 'GET' })
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!POST_ACTIONS.has(action)) return problem(404, 'Unbekannte Aktion.')
  const body = await request.text()
  if (body.length > (MAX_BODY[action] ?? 2_500_000)) return problem(413, 'Die Anfrage ist zu gross.')
  return proxyToDirectus(`/carousel/${action}`, { method: 'POST', body })
}
