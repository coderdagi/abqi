export type EmbedSource = { type: 'iframe' | 'video'; src: string }

/**
 * Turns a pasted stream link into something embeddable inside the platform.
 * Supports YouTube (watch / live / shorts / youtu.be), Vimeo, direct
 * video files (mp4, webm, ogg, m3u8) and any embeddable page (Jitsi, Twitch…).
 */
export function toEmbed(rawUrl: string): EmbedSource | null {
  const value = rawUrl.trim()
  if (!value) return null
  if (value.startsWith('/')) return { type: 'iframe', src: value }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  const host = parsed.hostname.replace(/^www\./, '')

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0]
    if (id) {
      return {
        type: 'iframe',
        src: `https://www.youtube.com/embed/${id}?rel=0`,
      }
    }
  }
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com'
  ) {
    const parts = parsed.pathname.split('/').filter(Boolean)
    const id =
      parsed.searchParams.get('v') ??
      (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'shorts'
        ? parts[1]
        : undefined)
    if (id) {
      return {
        type: 'iframe',
        src: `https://www.youtube.com/embed/${id}?rel=0`,
      }
    }
  }
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    const id = parsed.pathname
      .split('/')
      .filter(Boolean)
      .find((part) => /^\d+$/.test(part))
    if (id) {
      return { type: 'iframe', src: `https://player.vimeo.com/video/${id}` }
    }
  }
  if (/\.(mp4|webm|ogv|ogg|mov|m3u8)$/i.test(parsed.pathname)) {
    return { type: 'video', src: parsed.toString() }
  }
  return { type: 'iframe', src: parsed.toString() }
}
