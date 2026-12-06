# Scoring

Scores help the owner see where they stand at a glance and compare re-audits over time. Keep them honest and explainable — anyone should be able to trace a score to the findings.

## Category weights

| Category | Weight |
|---|---|
| Crawlability & indexing | 20 |
| Technical foundation | 10 |
| On-page | 15 |
| Content quality & E-E-A-T | 20 |
| Structured data | 5 |
| Performance & CWV | 10 |
| Mobile & UX | 5 |
| Links (internal) | 5 |
| AI search / GEO | 5 |
| International | 5 (only if applicable) |
| Local | 5 (only if applicable) |

Drop categories that don't apply and renormalise the remaining weights to 100. If a category is entirely *not measured*, exclude it from the overall and show "—".

## Per-category score

Start at 100 and subtract per finding:
- **Blocker** (prevents indexing/ranking of important pages, e.g. sitewide noindex, robots blocks all, 5xx): −40 to −100
- **High** (affects many pages or key pages materially): −15 to −25
- **Medium** (real but partial impact): −5 to −10
- **Low / guideline miss**: −1 to −3

A finding that touches two categories (e.g. internal links that redirect: Technical + Links) is deducted once, in the category where the fix lives; mention it in the other row's "Why".

Floor at 0. Scale deductions by how much of the site is affected (one page vs. a template used by all pages).

**Hard cap:** if Crawlability & indexing has a blocker, the overall score is capped at 40 — a site Google can't index isn't "mostly fine".

## Grades

| Overall | Grade | Meaning |
|---|---|---|
| 90–100 | A | Strong; polish and content growth |
| 75–89 | B | Solid; a few meaningful fixes |
| 60–74 | C | Noticeable gaps holding rankings back |
| 40–59 | D | Significant problems |
| 0–39 | F | Fundamental blockers |

Show the score table with a one-line reason per category. Never present a score without its findings.
