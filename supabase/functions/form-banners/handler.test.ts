import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleBanners } from './handler.ts'

const query = { action: 'search', query: ' lake & trees ', page: 2 }
const location = 'https://api.unsplash.com/photos/test_1/download?ixid=sample'
const select = { action: 'select', id: 'test_1', location }
const url = 'https://images.unsplash.com/photo-test?ixid=sample&w=1080'
const photo = {
  id: 'test_1',
  user: { username: 'fixture', name: 'Fixture Author' },
  links: { download_location: location },
  urls: { small: url + '&small', regular: url },
}

function run(
  body: unknown,
  upstream: typeof fetch,
  role = 'admin',
  key = 'fixture'
) {
  return handleBanners(
    new Request('https://example.invalid/', {
      method: 'POST',
      headers: { authorization: 'Bearer fixture' },
      body: JSON.stringify(body),
    }),
    { key, getRole: async () => role, fetch: upstream }
  )
}
test('banner search keeps hotlinks intact, includes credits and never embeds credentials', async () => {
  const response = await run(query, async (input, options) => {
    const target = new URL(String(input))
    assert.equal(
      target.origin + target.pathname,
      'https://api.unsplash.com/search/photos'
    )
    assert.equal(target.searchParams.get('query'), 'lake & trees')
    assert.equal(target.searchParams.get('page'), '2')
    assert.equal(target.searchParams.get('content_filter'), 'high')
    assert.equal(
      new Headers(options?.headers).get('Authorization'),
      'Client-ID fixture'
    )
    return Response.json({
      results: [photo, { ...photo, user: null }],
      total_pages: 3,
    })
  })
  assert.deepEqual(await response.json(), {
    photos: [
      {
        banner: { id: photo.id, ...photo.user, url },
        thumb: photo.urls.small,
        alt: '',
        location,
      },
    ],
    more: true,
  })
})
test('selection tracks the exact download location once and discards the download response', async () => {
  let calls = 0
  const response = await run(
    select,
    async (input, options) => {
      calls++
      assert.equal(String(input), location)
      assert.equal(options?.redirect, 'error')
      return Response.json({ url: 'unused' })
    },
    'super_admin'
  )
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(calls, 1)
})
test('only admin and super_admin can search and select banners', async () => {
  for (const role of [
    'admin',
    'super_admin',
    'team_manager',
    'member',
    'mt',
    '',
  ]) {
    const allowed = role === 'admin' || role === 'super_admin'
    for (const action of [query, select]) {
      let calls = 0
      const response = await run(
        action,
        async () => {
          calls++
          return Response.json({ results: [], total_pages: 0 })
        },
        role
      )
      assert.equal(
        response.status,
        allowed ? 200 : 403,
        role + ' ' + action.action
      )
      assert.equal(calls, allowed ? 1 : 0)
    }
  }
})

test('CORS preflight and requests without a bearer token never reach auth or Unsplash', async () => {
  let calls = 0
  const unexpected = async () => {
    calls++
    throw new Error('Unexpected call')
  }
  const deps = { getRole: unexpected, fetch: unexpected }
  const preflight = await handleBanners(
    new Request('https://example.invalid/', { method: 'OPTIONS' }),
    deps
  )
  assert.equal(preflight.status, 200)
  assert.match(
    preflight.headers.get('access-control-allow-headers') ?? '',
    /authorization/
  )
  const anonymous = await handleBanners(
    new Request('https://example.invalid/', {
      method: 'POST',
      body: JSON.stringify(query),
    }),
    deps
  )
  assert.equal(anonymous.status, 401)
  assert.equal(calls, 0)
})

test('missing configuration and bad requests never call Unsplash', async () => {
  let calls = 0
  const unexpected = async () => {
    calls++
    return Response.json({})
  }
  assert.equal((await run(query, unexpected, 'admin', '')).status, 503)
  for (const body of [
    { ...query, page: 0 },
    { ...query, query: ' ' },
    { ...select, id: 'other' },
    { ...select, location: 'https://example.invalid/photos/test_1/download' },
  ]) {
    assert.equal((await run(body, unexpected)).status, 400)
  }
  assert.equal(calls, 0)
})
test('rate limits and failures propagate without leaking upstream details', async () => {
  for (const [status, expected] of [
    [429, 429],
    [500, 502],
  ]) {
    const response = await run(
      query,
      async () => new Response('upstream detail', { status })
    )
    assert.equal(response.status, expected)
    assert.doesNotMatch(await response.text(), /upstream detail/)
  }
})
