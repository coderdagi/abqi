# Abqi SEO

Canonical site: **https://abqi.org.et** (apex). `www.abqi.org.et`
permanently redirects to the apex via `vercel.json`.

## Done in code

- Bilingual (English + Amharic) title/description, canonical, robots meta
- Open Graph + Twitter cards pointing at the apex domain and
  `/images/brand/og-card.png` (1200×630)
- `hreflang` alternates for `?lang=en|am|om|ar` + `x-default`
  (the app already honours `?lang=`)
- JSON-LD: `EducationalOrganization` + `WebSite` + `FAQPage`
  (no ratings/reviews — none are claimed until real reviews exist)
- `public/robots.txt` (private areas disallowed) and
  `public/sitemap.xml` (public pages only)
- Per-route title/description/canonical via `SeoManager`;
  signed-in pages are `noindex, nofollow`
- `<noscript>` semantic summary with real links for crawlers
- Cache headers for assets/images/robots/sitemap

## Owner steps — Google Search Console (one time)

1. Open https://search.google.com/search-console and sign in with the
   Google account that should own Abqi search data.
2. Add property → **Domain** → `abqi.org.et`.
3. Google shows a TXT record. Add it in the ethio telecom DNS portal
   (host `@`, type TXT, paste the value, keep all existing records),
   then click **Verify** in Search Console. DNS can take a while.
   - Alternative: URL-prefix property `https://abqi.org.et/` and the
     HTML-tag method — send the tag content to Muse to add to
     `index.html`. Do not paste any password anywhere.
4. In Search Console → **Sitemaps**, submit:
   `https://abqi.org.et/sitemap.xml`
5. Use **URL Inspection** on `https://abqi.org.et/` → Request indexing.
6. Also add the site to Bing Webmaster Tools
   (https://www.bing.com/webmasters) — it can import from Search Console.

## Later, when real data exists

- Add teacher profile URLs (`/t/<slug>`) to the sitemap once teachers
  are listed and profiles are public.
- Add `aggregateRating` to structured data only from real reviews.
- Consider prerendering public pages if Search Console shows indexing
  problems with the SPA shell.
