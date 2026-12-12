/** Resolve the latest Forgejo generic package as the Desktop update feed. */
import { rcompare, valid } from 'semver'

/** Forgejo host, owner, and package that publish this fork's Desktop releases. */
export const FORGEJO_UPDATE_FEED = Object.freeze({
  server: 'https://forgejo.indi.one',
  owner: 'deepseek-harness',
  packageName: 'deepseek-harness',
})

/** A generic-provider feed pointing at one Forgejo package version. */
export interface ForgejoUpdateFeed {
  readonly provider: 'generic'
  readonly url: string
}

interface ForgejoPackageEntry {
  readonly type: string
  readonly name: string
  readonly version: string
}

/**
 * Whether an untrusted list entry carries the fields this resolver reads.
 * @param value - one Forgejo package list entry.
 * @returns true for a generically named entry.
 */
function isPackageEntry(value: unknown): value is ForgejoPackageEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  return typeof entry.type === 'string' && typeof entry.name === 'string' && typeof entry.version === 'string'
}

/**
 * Resolve the newest published fork build.
 *
 * The generic package keeps every release under its own version, so the feed URL
 * names the selected version; its `latest.yml`/`latest-mac.yml` files carry
 * relative artifact names beside the installers.
 * @param fetchImpl - fetch implementation; tests inject a fake.
 * @param timeoutMs - deadline for the package list request.
 * @returns the feed and version, or undefined when the package has no published version.
 */
export async function resolveForgejoUpdateFeed(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<{ readonly feed: ForgejoUpdateFeed; readonly version: string } | undefined> {
  const listUrl = new URL(`/api/v1/packages/${encodeURIComponent(FORGEJO_UPDATE_FEED.owner)}`, FORGEJO_UPDATE_FEED.server)
  listUrl.searchParams.set('type', 'generic')
  listUrl.searchParams.set('q', FORGEJO_UPDATE_FEED.packageName)
  listUrl.searchParams.set('limit', '50')
  const response = await fetchImpl(listUrl, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) throw /* plain-error: network feed status, reported by the caller's update check. */ new Error(`Forgejo update feed list answered HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (!Array.isArray(body)) throw /* plain-error: untrusted feed payload, reported by the caller's update check. */ new Error('Forgejo update feed list is not an array')
  const versions = [...new Set(body
    .filter(isPackageEntry)
    .filter(entry => entry.type === 'generic'
      && entry.name === FORGEJO_UPDATE_FEED.packageName
      && valid(entry.version) !== null)
    .map(entry => entry.version))].sort((left, right) => rcompare(left, right))
  const version = versions[0]
  if (version === undefined) return undefined
  return {
    feed: {
      provider: 'generic',
      url: `${FORGEJO_UPDATE_FEED.server}/api/packages/${encodeURIComponent(FORGEJO_UPDATE_FEED.owner)}/generic/${encodeURIComponent(FORGEJO_UPDATE_FEED.packageName)}/${encodeURIComponent(version)}/`,
    },
    version,
  }
}
