import { useEffect } from 'react'

/**
 * Per-page title/meta for public routes (SPA-feasible SEO basics).
 * Canonical domain is https://abqi.org.et (abqi.vercel.app is an alias).
 * Full prerendering + sitemap/robots/JSON-LD are a later phase.
 */
export const CANONICAL_ORIGIN = 'https://abqi.org.et'

export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = title
    let meta: HTMLMetaElement | null = null
    let previousDescription: string | null = null
    if (description) {
      meta = document.querySelector<HTMLMetaElement>(
        'meta[name="description"]'
      )
      if (meta) {
        previousDescription = meta.content
        meta.content = description
      }
    }
    return () => {
      document.title = previousTitle
      if (meta && previousDescription !== null) {
        meta.content = previousDescription
      }
    }
  }, [title, description])
}
