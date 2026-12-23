import { useEffect } from 'react'

/**
 * Per-page title/meta for public routes (SPA-feasible SEO basics, Phase 4).
 * Canonical domain is https://abqi.org.et (abqi.vercel.app is an alias).
 * Static sitemap/robots live in public/; JSON-LD is in index.html.
 * Prerendering strategy: see docs/runbook.md ("SEO / prerender").
 */
export const CANONICAL_ORIGIN = 'https://abqi.org.et'

function setMeta(selector: string, value: string): () => void {
  const element = document.querySelector<HTMLMetaElement>(selector)
  if (!element) return () => undefined
  const previous = element.content
  element.content = value
  return () => {
    element.content = previous
  }
}

export function usePageMeta(
  title: string,
  description?: string,
  path?: string
) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = title
    const restores: (() => void)[] = [
      setMeta('meta[property="og:title"]', title),
      setMeta('meta[property="twitter:title"]', title),
    ]
    if (description) {
      restores.push(
        setMeta('meta[name="description"]', description),
        setMeta('meta[property="og:description"]', description),
        setMeta('meta[property="twitter:description"]', description)
      )
    }
    const canonical = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    )
    const previousCanonical = canonical?.href
    if (canonical && path) {
      canonical.href = `${CANONICAL_ORIGIN}${path}`
      restores.push(
        setMeta('meta[property="og:url"]', `${CANONICAL_ORIGIN}${path}`)
      )
    }
    return () => {
      document.title = previousTitle
      if (canonical && previousCanonical) canonical.href = previousCanonical
      restores.forEach((restore) => restore())
    }
  }, [title, description, path])
}
