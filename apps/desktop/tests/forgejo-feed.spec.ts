import { expect, it, vi } from 'vitest'
import { FORGEJO_UPDATE_FEED, resolveForgejoUpdateFeed } from '../src/updates/forgejo-feed.ts'

/**
 * Build a minimal fetch response for the package list.
 * @param body - JSON body.
 * @param status - HTTP status.
 * @returns a Response-shaped object.
 */
function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

it('selects the newest valid generic package version', async () => {
  let requestedUrl: URL | undefined
  const fetchImpl = vi.fn(async (input: unknown) => {
    requestedUrl = new URL(String(input))
    return response([
      { type: 'generic', name: 'deepseek-harness', version: '0.2.3-alpha.4' },
      { type: 'generic', name: 'deepseek-harness', version: '0.2.3-alpha.10' },
      { type: 'generic', name: 'deepseek-harness', version: '0.2.3-alpha.4-fork.1' },
      { type: 'npm', name: 'deepseek-harness', version: '9.9.9' },
      { type: 'generic', name: 'other-package', version: '9.9.9' },
    ])
  })
  const resolved = await resolveForgejoUpdateFeed(fetchImpl as unknown as typeof fetch)
  expect(resolved?.version).toBe('0.2.3-alpha.4-fork.1')
  expect(resolved?.feed).toEqual({
    provider: 'generic',
    url: `${FORGEJO_UPDATE_FEED.server}/api/packages/deepseek-harness/generic/deepseek-harness/0.2.3-alpha.4-fork.1/`,
  })
  expect(requestedUrl?.searchParams.get('type')).toBe('generic')
  expect(requestedUrl?.searchParams.get('q')).toBe('deepseek-harness')
})

it('returns undefined when the package has no valid version', async () => {
  const fetchImpl = vi.fn(async () => response([
    { type: 'generic', name: 'deepseek-harness', version: 'not-a-version' },
  ]))
  expect(await resolveForgejoUpdateFeed(fetchImpl as unknown as typeof fetch)).toBeUndefined()
})

it('rejects a failed package list', async () => {
  const fetchImpl = vi.fn(async () => response({ message: 'nope' }, 503))
  await expect(resolveForgejoUpdateFeed(fetchImpl as unknown as typeof fetch)).rejects.toThrow('HTTP 503')
})
