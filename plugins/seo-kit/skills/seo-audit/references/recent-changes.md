# Recent changes, deprecations and myths

Check here before recommending anything about structured data, CWV or AI search. Last reviewed: December 2026. If a recommendation hinges on a fact that might have changed since, verify on developers.google.com/search (docs changelog / Search Central blog) before stating it.

## Changes to respect

| Change | When | What to do |
|---|---|---|
| **INP replaced FID** as a Core Web Vital | March 2024 | Never cite FID. Use INP (good ≤ 200 ms). |
| **HowTo rich results removed** | 2023 | Don't recommend HowTo markup for rich results. |
| **FAQ rich results** limited to gov/health sites (Aug 2023), **stopped showing entirely** (May 2026), docs removed (June 2026) | 2023–2026 | Don't recommend FAQPage for rich results. Existing FAQPage markup is harmless — don't tell owners to rip it out urgently. |
| Google simplified search results and dropped several rarely used structured data features (announced June & Nov 2025; Search Console reporting removed from Jan 2026) | 2025–2026 | Before calling a type "deprecated", check the current Search Gallery (developers.google.com/search/docs/appearance/structured-data/search-gallery). |
| **AI Overviews / AI Mode** — Google's AI optimization guide: AEO/GEO *is* SEO; pages must be indexed and snippet-eligible; no special schema or files needed; structured data not required for AI features | 2025–2026 | Frame AI-search advice as solid SEO + clear, quotable content + crawler access. |
| **Scaled content abuse**, **site reputation abuse**, **expired domain abuse** spam policies | March 2024 | Flag mass-produced or third-party parasite content as high risk. |
| Mobile-first indexing complete | 2023–2024 | Evaluate the mobile version as *the* version. |
| Google's `cache:` operator and cached-page links removed | 2024 | Don't tell users to check Google cache; use URL Inspection in Search Console. `site:` still works but its counts are rough. |

## Myths not to repeat

- **llms.txt improves rankings / AI visibility.** Google says Search doesn't use it. No major AI search engine has confirmed using it for ranking. Optional, harmless; never an "issue" when absent.
- **Meta keywords** matter. Ignored by Google since 2009.
- **Exact title/description length** is a rule. They're guidelines; Google truncates by pixels and rewrites titles often.
- **Multiple H1s are penalised.** They aren't; one H1 is a clarity recommendation.
- **E-E-A-T is a score or direct ranking factor.** It's a quality-rater framework.
- **Word count is a ranking factor.** Thinness matters relative to intent, not a number.
- **Domain Authority / DR are Google metrics.** They're third-party estimates.
- **AI-generated content is penalised.** Low-value content made to manipulate rankings is, regardless of how it was made.
- **"Optimal citability passage length" (e.g. 134–167 words)** — unverified third-party claim; don't present as fact.
- **Blocking Google-Extended removes you from AI Overviews.** It doesn't; AI Overviews use regular Googlebot. It controls Gemini model training/grounding use.
- **Disallow in robots.txt removes a page from the index.** It prevents crawling; the URL can still be indexed from links. Use `noindex` (and allow crawling) to remove.
