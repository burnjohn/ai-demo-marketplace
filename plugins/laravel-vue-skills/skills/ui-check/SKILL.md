---
name: ui-check
description: "A manual UI check step run by the main session: opens the running app in a browser through the Playwright MCP, walks the spec's screen scenarios as each user role, and writes a pass/fail report with screenshots for the reviewer and the PR. Replaces end-to-end test suites: nothing is committed as a test. Use after any change a person would see in the app (a screen, a filter, a chart, an export, routing by role), at integration before review, or when the user says 'check the UI', 'click through it', /ui-check."
---

# UI check: an agent walks the app like a person

This step assumes the project has **no end-to-end test suite**. What a person would see in the app is checked here:
the main session opens the running, seeded stack in a browser, does what the spec says, and records what it
saw. Unit, contract and component checks stay in the project's verify script; this step covers what only the real
app with real data shows. The project's AGENTS.md lists the exact commands, URL and seed.

Run it yourself, in the main session: delegated implementer and reviewer agents usually have no browser.

## When

- After integration, once the project's full verify run is green and **before** review.
- In a small change, after the change, when it touches anything a person sees.
- After a fix that changed a UI file: only the affected scenarios.
- Not for backend-only, schema-only or docs-only changes: write `UI check: not needed (<why>)` in the report.

## Before you start

1. The stack runs and is seeded (the project's start command, then the app answers at its local URL, for example
   http://localhost:8080). If it does not come up, the check is `inconclusive` with the reason; never `pass`.
2. The browser tools (`mcp__playwright__browser_*`) come from the project's MCP config. If they are missing, the
   session started before the server was added or the person has not approved it: say so and stop, do not fall back
   to curl. The server drives the host's Google Chrome (headless, 1440×900); if Chrome is missing, the person
   runs `npx playwright install chrome` once.

## Scenarios

Take them from the spec, in this order, until every screen the change touched has at least one:

1. Every acceptance criterion whose `observable:` says `UI check`, one scenario each.
2. Any other criterion about a screen, a filter, a chart, an export or what a role sees.
3. For each touched route: open it as each role that can reach it; the screen renders with data, the
   console has no errors, nothing overflows at 1440 px.

At most 25 scenarios. Write the list down (id, role, route, steps, expected) before you open the browser.

## How to walk one scenario

1. **Role.** Pick it in the dev actor switcher at the top ("View as"): `Internal`, or an account under
   *Merchant* / *Partner*. A switch lands on that role's home screen.
2. **Route and state.** Navigate, then set filters, periods and toggles with the controls, the way a person
   would. Report parameters live in the URL: copy the URL into the report so the scenario can be replayed.
3. **Check what the spec says, with values.** Read the numbers and labels from the page snapshot, not from a
   screenshot. "The table shows something" is not a check; "Total row Net revenue = $… and equals the sum of
   the rows" is.
4. **Access.** As a merchant or partner, nothing internal-only is on the screen or in an export (margin, cost,
   the other side's prices). Any of it visible is a `fail`, whatever the spec says.
5. **Console and network.** No console error; no failed `/api/` request (a 422 for a role is a `fail`
   unless the scenario expects it).
6. **Screenshot** of the final state: `browser_take_screenshot`, saved under the plan's evidence folder (or the
   scratchpad for a small change). Screenshots are evidence for the PR, not baselines: never compare against them
   later.

## Report

Write the report next to the plan (small change: in your answer):

```markdown
# UI check: <plan> on <short sha>

Stack: started with <command>, seed of <date>. Browser: Playwright MCP, Chrome, 1440×900.

| # | Criterion | Role | Route | Result | What I saw |
|---|-----------|------|-------|--------|------------|
| 1 | AC-4 | Internal | /reports/sales?… | pass | Totals: 14 rows, Total Net revenue $… = Σ rows |
| 2 | AC-20 | Merchant · Apex Retail | /reports/sales | fail | "Margin" column visible |

Verdict: pass | fail | inconclusive (<reason>)
```

- `pass` only for what you saw pass. Never pass a scenario because the code looks right.
- A `fail` becomes a backlog task for the owning area, with the scenario row; rerun only that scenario after
  the fix.
- The reviewer gets this file as evidence: for a screen criterion, a `pass` row is the evidence instead of a test.

## Do not

- Write Playwright, Cypress or any other end-to-end test files, or add an `e2e` mode, target or step. The
  check is the agent walking the app, not a suite in the repo.
- Change the seed, the data or the code to make a scenario pass during the check: report it.
- Commit the screenshots folder unless the plan asks for it; link it from the PR instead.
