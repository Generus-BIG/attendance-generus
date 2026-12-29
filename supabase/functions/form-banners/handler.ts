const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store',
}

function json(body: unknown, status = 200) {
  return Response.json(body, { headers, status })
}

// A selection must hit the exact download_location (including its tracking
// parameters). Never forward the application key to a client-supplied host.
function downloadUrl(id: unknown, location: unknown) {
  if (
    typeof id !== 'string' ||
    !/^[\w-]{1,80}$/.test(id) ||
    typeof location !== 'string' ||
    location.length > 4096 ||
    !URL.canParse(location)
  )
    return null
  const url = new URL(location)
  if (
    url.origin !== 'https://api.unsplash.com' ||
    url.username ||
    url.password ||
    url.pathname !== '/photos/' + id + '/download'
  )
    return null
  return url
}

type Photo = {
  id?: string
  user?: { username?: string; name?: string }
  urls?: { small?: string; regular?: string }
  links?: { download_location?: string }
  alt_description?: string | null
}

function result(photo: Photo) {
  const { id, urls, user, links } = photo
  const location = links?.download_location
  if (
    !downloadUrl(id, location) ||
    !user?.name?.trim() ||
    !user.username ||
    !/^[\w.-]{1,100}$/.test(user.username) ||
    !urls?.small?.startsWith('https://images.unsplash.com/') ||
    !urls.regular?.startsWith('https://images.unsplash.com/')
  )
    return []
  return [
    {
      banner: {
        id,
        url: urls.regular,
        username: user.username,
        name: user.name,
      },
      thumb: urls.small,
      alt: photo.alt_description || '',
      location,
    },
  ]
}

interface Dependencies {
  key?: string
  getRole: (token: string) => Promise<string | undefined>
  fetch: typeof fetch
}

export async function handleBanners(request: Request, deps: Dependencies) {
  if (request.method === 'OPTIONS') return new Response('ok', { headers })
  if (request.method !== 'POST')
    return json({ error: 'Method not allowed' }, 405)
  const token = request.headers
    .get('authorization')
    ?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return json({ error: 'Sign in required' }, 401)
  try {
    const role = await deps.getRole(token)
    if (!role || !['admin', 'super_admin'].includes(role))
      return json({ error: 'Admin access required' }, 403)
    if (!deps.key) return json({ error: 'Unsplash is not configured' }, 503)
    const body = await request.json().catch(() => null)
    let url: URL | null = null
    if (body?.action === 'search') {
      const q = typeof body.query === 'string' && body.query.trim()
      if (
        !q ||
        q.length > 100 ||
        !Number.isInteger(body.page) ||
        body.page < 1 ||
        body.page > 100
      )
        return json({ error: 'Invalid search' }, 400)
      url = new URL('https://api.unsplash.com/search/photos')
      url.search = new URLSearchParams({
        query: q,
        per_page: '12',
        page: String(body.page),
        orientation: 'landscape',
        content_filter: 'high',
      }).toString()
    } else if (body?.action === 'select') {
      url = downloadUrl(body.id, body.location)
    }
    if (!url) return json({ error: 'Invalid request' }, 400)
    const response = await deps.fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: 'Client-ID ' + deps.key,
        'Accept-Version': 'v1',
      },
    })
    if (!response.ok) {
      const limited =
        response.status === 429 ||
        (response.status === 403 &&
          response.headers.get('X-Ratelimit-Remaining') === '0')
      return json({ error: 'Unsplash unavailable' }, limited ? 429 : 502)
    }
    if (body.action === 'select') return json({ ok: true })
    const data = await response.json()
    if (!Array.isArray(data.results))
      return json({ error: 'Invalid response' }, 502)
    return json({
      photos: data.results.flatMap(result),
      more: body.page < Math.min(data.total_pages, 100),
    })
  } catch {
    return json({ error: 'Photo service unavailable' }, 502)
  }
}
