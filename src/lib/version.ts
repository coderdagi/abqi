/**
 * Release version, baked in at build time (vite.config.ts `define`)
 * and published at /version.json by the same build. The update
 * prompt compares the two: a different build id on the server means
 * a new Abqi was deployed while this tab/PWA was open.
 */
export const APP_VERSION: string =
  typeof __ABQI_VERSION__ !== 'undefined' ? __ABQI_VERSION__ : 'dev'
export const APP_BUILD: string =
  typeof __ABQI_BUILD__ !== 'undefined' ? __ABQI_BUILD__ : 'dev'

export const versionLabel = `Abqi ${APP_VERSION} (${APP_BUILD})`

export interface LatestVersion {
  version: string
  build: string
}

/** Fresh /version.json from the server (never from cache/SW). */
export async function fetchLatestVersion(): Promise<LatestVersion | null> {
  try {
    const res = await fetch('/version.json', {
      cache: 'no-store',
      headers: { accept: 'application/json' },
    })
    if (!res.ok) return null
    const data = (await res.json()) as Partial<LatestVersion>
    if (typeof data.version !== 'string' || typeof data.build !== 'string')
      return null
    return { version: data.version, build: data.build }
  } catch {
    return null
  }
}

export function isNewerBuild(latest: LatestVersion | null): boolean {
  return Boolean(latest && APP_BUILD !== 'dev' && latest.build !== APP_BUILD)
}
