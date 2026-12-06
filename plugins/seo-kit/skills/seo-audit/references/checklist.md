# SEO audit checklist

Categories are in priority order. Thresholds marked *(guideline)* are common practice, not Google requirements — report misses as low priority, never as blockers.

Contents: Verify before reporting · 1 Crawl & index · 2 Technical · 3 On-page · 4 Content & E-E-A-T · 5 Structured data · 6 Performance · 7 Mobile & UX · 8 International · 9 Links · 10 AI search (GEO) · 11 Local

---

## Verify before reporting

The collector reads raw HTML with simple rules. These signals often produce false positives — check before turning them into findings:

- **`images_missing_dimensions`** — images filled into a sized container (Next.js `<Image fill>`, CSS `aspect-ratio`, `object-fit`) have no width/height attributes but don't shift layout. If CLS is good (≤ 0.1), don't report it.
- **`empty_anchor_text`** — links whose only content is an `<img alt>` or that carry `aria-label` have an accessible name. Only report links with no text, no alt and no label.
- **`orphan_candidates`** — "not linked from the sampled pages", not "not linked anywhere". Confirm with more pages or the source before calling a page orphaned.
- **Missing JSON-LD / meta / content** on JS-heavy sites (`looks_client_rendered` or a SPA) — confirm in the rendered DOM.
- **`word_count`** includes nav and footer. Compare pages against each other, not against an absolute number.
- **`ms`** is measured from wherever you run; treat it as a rough TTFB hint.

## 1. Crawlability & indexing (blockers live here)

| Check | Pass | Evidence |
|---|---|---|
| Key pages return 200 | Homepage and sampled pages 200; no 4xx/5xx in sitemap URLs | `pages[].status`, `sitemap_problems` |
| Not blocked by robots.txt | `star_blocks_all` false; no `Disallow` covering important paths or CSS/JS | `site.robots` |
| No accidental noindex | No `noindex` in `meta_robots` or `x_robots_tag` on pages meant to rank | per page |
| robots.txt exists and lists sitemap | 200, `Sitemap:` line present | `site.robots` |
| Sitemap is valid and clean | Parses; only canonical, indexable, 200, non-redirecting URLs | `site.sitemaps`, `sitemap_problems` |
| `lastmod` is truthful | Reflects real content changes. Identical values on every URL (script `warning`) mean build time — Google ignores lastmod it can't trust. Fix or omit. | `site.sitemaps[].warning` |
| Canonicals | Self-referencing on indexable pages, absolute URL, points to a 200 page; not all pages canonical to the homepage | `canonical`, `canonical_self` |
| Soft 404s | Unknown URL returns 404/410, not 200 | `site.unknown_url_status` |
| Client-rendered content | If `looks_client_rendered`, verify rendered HTML contains the content and links; Google renders JS but with delay and limits | rendered check |
| Index coverage | From Search Console (Pages report) if the user provides it; otherwise *not measured*. A `site:` search is a rough hint only | user data |

## 2. Technical foundation

- **HTTPS everywhere:** all four host variants (http/https × www/non-www) end on one canonical host, ideally in **one hop** (two hops = minor). `host_variants`.
- **HSTS** header present on HTTPS *(guideline, security more than SEO)*.
- **Redirects:** 301/308 for permanent moves; no chains > 1 hop; no redirect loops. **Internal links should point straight at the final URL** — links to `/page` that 301 to `/page/` waste a hop on every click and crawl (`internal_links.redirecting`). Common cause: hard-coded paths missing the trailing slash the framework enforces.
- **Mixed content:** `mixed_content` = 0 on HTTPS pages.
- **Status code hygiene:** removed content → 404/410 or 301 to a true equivalent (not blanket redirects to homepage).
- **URL structure:** lowercase, readable, hyphens, no session IDs; consistent trailing-slash policy (both variants shouldn't return 200 without canonical).
- **Faceted/parameter URLs** (e-commerce): controlled via canonical, robots or not linking; not flooding the sitemap.
- **Response time:** HTML TTFB under ~800 ms *(guideline; web.dev "good" TTFB)*. `pages[].ms` is a rough proxy from your location.

## 3. On-page

| Element | Pass |
|---|---|
| `<title>` | Present, unique across pages, describes the page, main topic early. ~30–60 chars *(guideline — Google truncates by pixel width and may rewrite)*. Brand at end is fine. |
| Meta description | Present, unique, a real summary that earns the click. ~70–160 chars *(guideline; not a ranking factor)*. |
| H1 | Exactly one meaningful H1 per page *(guideline; multiple H1s aren't penalised, but one is clearest)*, matching the page intent. |
| Heading hierarchy | H2/H3 structure reflects content; no headings used purely for styling. |
| Images | Descriptive `alt` on content images (empty `alt=""` is correct for decorative ones); `width`/`height` set to prevent CLS; modern formats (WebP/AVIF); lazy-load below the fold only. |
| Internal anchors | Descriptive anchor text, no "click here"; no empty anchors (`empty_anchor_text`). |
| `html lang` | Present and correct. |
| Open Graph / Twitter | `og:title`, `og:description`, `og:image` (≥1200×630), `og:url` — not SEO ranking, but affects shares and some AI previews. |
| Duplicates | No duplicate titles/descriptions across sampled pages (`duplicates`). |

## 4. Content quality & E-E-A-T (qualitative — judge, don't count)

Read 2–3 representative pages fully. Ask the questions from Google's "Creating helpful, reliable, people-first content":
- Does the content show first-hand **experience** and real expertise (examples, data, photos, case studies), or is it generic?
- Is it clear **who** made it (author/about page, credentials, contact) and **why** (helping users vs. ranking)?
- Is it accurate, current, and substantially better than what already ranks for its query?
- Is there thin content (very low `word_count` on pages meant to rank), near-duplicate pages, or doorway pages (many pages targeting city/keyword variants with swapped words)?
- **Scaled content abuse:** mass-produced pages (AI or not) made mainly to rank are a spam-policy violation — flag as high priority.
- Does each important page target a clear search intent, and do two pages compete for the same query (cannibalisation)?

E-E-A-T is a framework raters use, not a direct ranking signal — report findings as content-quality opportunities, not "E-E-A-T score".

## 5. Structured data

- JSON-LD parses (`jsonld_errors` empty) and describes **visible** content — markup for content not on the page violates guidelines.
- Types appropriate to the site, using only types that still produce Google features (check `recent-changes.md`): `Organization`/`Person` + `WebSite` on home, `BreadcrumbList`, `Article`/`BlogPosting`, `Product` + `Offer` + reviews (merchant), `LocalBusiness`, `Event`, `VideoObject`, `Course` list, `JobPosting`, `ProfilePage`, `Recipe`, `SoftwareApplication`.
- Required properties present for the rich result targeted (validate with Rich Results Test — web UI, no API: recommend the owner run it, or use a browser if available).
- `sameAs` links on Organization/Person to official profiles help entity understanding.
- Missing schema is an *opportunity*, not a blocker. Google: structured data isn't required for AI features.
- If `jsonld_types` is empty but the site uses a JS framework, check the rendered DOM before flagging.

## 6. Performance & Core Web Vitals

Thresholds (p75 of real users, mobile and desktop separately — web.dev/articles/vitals):

| Metric | Good | Needs improvement | Poor |
|---|---|---|---|
| LCP | ≤ 2.5 s | ≤ 4.0 s | > 4.0 s |
| INP | ≤ 200 ms | ≤ 500 ms | > 500 ms |
| CLS | ≤ 0.1 | ≤ 0.25 | > 0.25 |

- **Field data (CrUX) beats lab data.** `psi.*.field` is real users; if `origin_fallback` is true it's origin-level, not this URL. No field data (low traffic) → judge from lab, say so.
- Lab (Lighthouse) has no INP; use TBT as a proxy (good ≤ 200 ms).
- Common causes to look for: unoptimised hero image / LCP image lazy-loaded or not preloaded, render-blocking CSS/JS, heavy JS bundles and hydration, web fonts without `font-display`, images/ads/embeds without reserved space (CLS), slow TTFB.
- CWV are a ranking factor but a modest one; a slow site with great content still beats a fast thin one. Prioritise accordingly.

## 7. Mobile & UX

- `viewport` meta present (`width=device-width, initial-scale=1`).
- Mobile-first indexing: the mobile version must have the same content, links, structured data and meta as desktop.
- Tap targets and font sizes usable; no horizontal scroll at 360–390 px (check in a browser if available).
- No intrusive interstitials covering the main content on mobile.
- Lighthouse SEO and accessibility failures from `psi.*.failed_seo_audits` — list them.

## 8. International (only if multiple languages/regions)

- `hreflang` on every language version, **self-referencing**, **reciprocal** (`hreflang_checks[].returns_link`), absolute URLs, targets return 200 and are self-canonical.
- Valid codes: ISO 639-1 language, optional ISO 3166-1 region (`en-GB`, not `en-UK`; `uk` = Ukrainian, `ua` is not a language).
- `x-default` for the fallback/selector page.
- Each locale canonicalises to itself, never to another language.
- Content actually translated (not just UI chrome); `html lang` matches.
- No automatic IP-based redirects that block Googlebot (crawls mostly from US) from seeing other locales.

## 8b. Blog / articles (if the site publishes posts)

- `Article`/`BlogPosting` JSON-LD with `headline`, `author` (linked to the site's `Person`/`Organization` `@id`), `datePublished`, `dateModified`, `image`.
- **Syndication** (Medium, dev.to, DOU, LinkedIn): the copy carries `rel=canonical` to the original on the site, or at least a clear link back; publish on the site first. Check that the canonical actually exists on the copy — some platforms drop it.
- Each post targets its own query; posts and topic/landing pages don't compete for the same one (link between them instead).
- Author block + About page; posts linked from relevant topic pages and from the list page; list page indexable, no thin tag/category pages.
- RSS/Atom feed present and listed via `<link rel="alternate" type="application/rss+xml">` (helps discovery, not ranking).

## 9. Links

- **Internal:** important pages reachable within ~3 clicks from home; no orphan pages (in sitemap but not linked — compare `internal_targets` against sitemap); key pages get more internal links; breadcrumbs on deep sites.
- **Broken / redirecting links:** `internal_links.broken` and `.redirecting` (HEAD-checked targets from the sample). Group by pattern and point at the component that emits them.
- **External/backlinks:** can't be measured without paid tools (Ahrefs, Semrush, GSC Links report). Mark *not measured* unless the user provides data. Don't guess Domain Authority.
- `nofollow`/`sponsored`/`ugc` used appropriately on paid/user links.

## 10. AI search / GEO / AEO

Google's position (AI optimization guide): optimising for AI Overviews / AI Mode **is SEO** — pages must be indexed and snippet-eligible; no special markup or files are needed. For other assistants (ChatGPT search, Perplexity, Claude) similar basics apply plus crawler access.

- Page is indexable and snippet-eligible: no `nosnippet`, `max-snippet:0` or `data-nosnippet` on main content unless intended.
- **AI crawler access** (`site.robots.ai_bots`): blocking GPTBot/ClaudeBot/PerplexityBot/Google-Extended is a *business decision*, not a defect — report what's blocked and the consequence (e.g. blocking `OAI-SearchBot` removes the site from ChatGPT search; blocking `Google-Extended` affects Gemini training, **not** Google Search or AI Overviews). Also check CDN/WAF bot blocking if pages 403 for bot UAs.
- Content answers questions directly: clear headings, a concise answer near the top, then depth; self-contained sections; facts, numbers, sources and dates that are easy to quote.
- Entity clarity: consistent name, `Organization`/`Person` schema with `sameAs`, an About page, presence on authoritative third-party sites (mentions matter more than on-site tricks).
- `llms.txt`: optional, informational only. Not used by Google Search; no evidence of ranking impact anywhere. Never list its absence as an issue.
- Don't promise citations; describe what raises the odds.

## 11. Local SEO (only for businesses serving a location)

- Google Business Profile claimed, correct category, hours, photos, reviews answered (ask the user — not measurable from the site).
- NAP (name, address, phone) identical on the site, GBP and major directories.
- `LocalBusiness` (most specific subtype) schema with address, geo, opening hours, matching GBP.
- Location pages with genuinely unique content per location (not doorway pages); embedded map, directions.
- Reviews: real, on GBP and the site; no self-serving review markup on your own LocalBusiness/Organization.
