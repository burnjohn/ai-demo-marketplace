---
name: agent-setup-audit
description: >-
  Audits how AI coding agents are set up in a repository against the Agents Rule of Two: for every place an
  agent runs (local Claude Code / Codex / Cursor config, MCP servers, CI workflows that call an agent) it checks
  whether the agent at the same time reads untrusted text, holds secrets or private data, and can act or send data
  outside. Reports each agent's 3 properties, the exfiltration channel, and the smallest fix. Use when the user asks
  to review agent security, check `.claude/settings.json`, `.mcp.json`, hooks or an agent in GitHub Actions / GitLab
  CI, asks "is our agent setup safe", "what can the agent do if it reads a malicious instruction", or prepares to
  turn on auto mode / skip-permissions. NOT for reviewing application code for vulnerabilities.
---

# Agent setup audit

Prompt injection is not solved: vendors say so themselves, and adaptive attacks get past published filters. So this
audit does not ask "can the model be tricked". It assumes it can, and asks **what the agent could do without a human
after it reads someone else's instruction**, and which channel would carry data out.

## The rule

An agent may combine at most 2 of these 3 properties without a human approving each action (Meta, *Agents Rule of
Two*; Simon Willison's *lethal trifecta* is the same idea):

| | Property | Typical sources in a repo |
| --- | --- | --- |
| **A** | Reads untrusted text | issues, PR/MR titles and comments, commit messages, web pages, `node_modules`/`vendor`, MCP tool output, cloned repos' `AGENTS.md`/`CLAUDE.md`, support tickets, emails |
| **B** | Has secrets or private data | `.env`, `~/.ssh`, cloud credentials, CI secrets, tokens with access to private repos, DB connections |
| **C** | Changes state or communicates outside | posting comments, opening PRs, `git push`, network access (`curl`, WebFetch to any domain), rendering external images/links, writing to a DB |

All 3 together = an exfiltration path. The fix is to **cut 1 leg or put a human on C**, not to add an instruction
("never reveal secrets") — instructions and filters are probabilistic.

## Steps

1. **Inventory every place an agent runs.** Read, don't guess:
   - `.claude/settings.json`, `.claude/settings.local.json` (is it git-ignored?), managed settings if present;
     `permissions.allow/ask/deny`, `defaultMode`, `sandbox`, `hooks`.
   - `.mcp.json` and MCP servers in plugins: which servers, pinned versions or `@latest`, what credentials each gets,
     read-only or read-write, which DB user.
   - CI: `.github/workflows/*.yml`, `.gitlab-ci.yml` — any job that runs Claude Code, Codex, Gemini CLI, Copilot,
     a review bot. Note the trigger (`pull_request`, `pull_request_target`, `issues`, `issue_comment`, schedule),
     whether fork PRs can trigger it, which secrets it gets, `permissions:` of the token.
   - Agent instruction files that are loaded automatically (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules`, `SKILL.md`)
     and who can change them (CODEOWNERS).
   - Installed plugins: hooks, MCP servers and `bin/` run **outside** the sandbox with the user's privileges.
2. **Fill the table** for each agent: A / B / C with the concrete source, secret and channel.
3. **Name the exfiltration channel** for every row that has all 3: e.g. "posts a PR comment with the token",
   "WebFetch to an allowed domain encodes data in the URL", "markdown image URL", "pushes to a public repo".
4. **Propose the smallest fix per row**, in this order of preference:
   - remove the leg: no secret in that job / token scoped to 1 repo and read-only / no network (sandbox, egress
     allowlist) / agent only reads and a separate non-LLM step publishes ("safe outputs");
   - put a human on C: `ask` rules for `git push`, comments, network tools — `ask` rules prompt even in
     `bypassPermissions` mode;
   - split the session: a subagent without secrets reads the untrusted text and returns a summary.
5. **Check the boundaries that are often mistaken for security:**
   - a `deny` rule on `Read(.env)` does not stop `cat .env` or a Python one-liner through Bash — the boundary is
     the sandbox and what exists on disk, not the rule;
   - hooks on `Edit|Write` miss edits done through Bash (`sed -i`, heredoc);
   - auto mode is a classifier: useful against mistakes, not a security boundary;
   - "read-only" flags in DB MCP servers are best-effort — the real boundary is the DB user's grants;
   - CI agents are usually the least watched: check them first.

## Output

```
| Where | A: untrusted text | B: secrets/data | C: outside | All 3? | Channel | Smallest fix |
```

Then a short list: **Fix now** (rows with all 3), **Fix soon** (2 of 3 with broad scope), **OK** (with why). End with
the 1 question for the team to answer in writing: *"What will the agent do without me if it reads someone else's
instruction?"*

## Do not

- Do not print secret values you find; name the file and line.
- Do not change CI or settings yourself unless asked; propose the diff.
- Do not rate the setup "safe". Say which legs are cut and which risks remain.
