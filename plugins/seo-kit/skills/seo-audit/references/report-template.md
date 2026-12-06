# Report template

Adapt section depth to scope (single page → shorter). Write in the user's language; keep SEO terms in English.

```markdown
# SEO audit: <site> — <date>

**Scope:** <full site / page / migration check> · **Site type:** <assumed or given> · **Sample:** <N> pages of <M> in sitemap
**Overall:** <score>/100 (<grade>)

## Summary
<2–4 sentences: the state of the site in plain words.>

**Top 3 problems**
1. ...
2. ...
3. ...

**Do this first:** <one action with the biggest payoff>

## Scores
| Category | Score | Why |
|---|---|---|
| Crawlability & indexing | 95 | Clean robots/sitemap; one redirecting URL in sitemap |
| ... | | |

## Findings
### 🔴 Blockers
### 🟠 High impact
### 🟢 Quick wins
### 🔵 Long-term

## What's working
- <things not to break>

## Not measured
| What | Why | How to check |
|---|---|---|
| Field Core Web Vitals | PSI quota (429) | PageSpeed Insights web UI or Search Console → Core Web Vitals |
| Backlinks | Needs paid tool | GSC → Links, Ahrefs Webmaster Tools (free for verified sites) |

## Next steps
<ordered checklist; re-audit suggestion>
```

## Finding format

Each finding in the tier sections:

```markdown
**<Short issue title>** · <category> · affects <N pages / template / sitewide>
- **Evidence:** <URL> — <what you saw, quoted value>
- **Impact:** <why it matters for search, concretely>
- **Fix:** <exact change; file/path if the source is known>
```

Example:

```markdown
**Sitemap lists redirecting URLs** · Crawlability · 12 of 46 URLs
- **Evidence:** https://example.com/blog/post-1 → 301 → /blog/post-1/ (trailing slash)
- **Impact:** Google spends crawl budget on redirects and gets mixed canonical signals.
- **Fix:** Generate sitemap URLs with the trailing slash in `app/sitemap.ts`, matching the canonical.
```

Group repeated findings (same issue on many pages) into one entry with the count and 2–3 example URLs.
