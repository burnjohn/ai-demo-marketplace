---
name: session-secrets-scan
description: >-
  Finds secrets that AI coding agents copied into their own session history and logs (Claude Code
  ~/.claude/projects, Codex ~/.codex/sessions, Cursor chats), reports which keys leaked and where without printing
  them, and gives a rotate-and-clean plan. Use when the user asks whether agent history contains secrets, after an
  agent read .env or printed credentials, before sharing a machine, backups or transcripts, or when setting up
  agent hygiene for a team.
---

# Session secrets scan

When an agent reads `.env` or runs a command that prints a token, the value is written into the session transcript
on disk. Rotating the key in `.env` does not remove those copies, and backups may keep them too. Research on
developer machines found that most secrets in agent history entered through the agent's own tool output, not through
what the user typed.

## Steps

1. **Locate history** (only what exists on this machine):
   - Claude Code: `~/.claude/projects/**/*.jsonl` (and `subagents/` inside), plus the config dir if
     `CLAUDE_CONFIG_DIR` is set;
   - Codex: `~/.codex/sessions/`, `~/.codex/*.sqlite`;
   - Cursor: `~/.cursor/chats/`.
2. **Scan with a real scanner, no upload.** Prefer `gitleaks` (local):
   ```bash
   gitleaks dir ~/.claude/projects --no-banner --redact --report-format json --report-path /tmp/agent-secrets.json
   ```
   If gitleaks is missing, ask before installing it. A fallback is a grep for common prefixes (`AKIA`, `ghp_`,
   `github_pat_`, `glpat-`, `sk-`, `xox[bp]-`, `-----BEGIN`), but say that it misses a lot.
3. **Report without values.** Group by secret type and by project/session file. Never print the secret, even
   partially beyond what `--redact` shows.
4. **Plan:**
   - rotate every real secret found (the copy in history is already a leak if the history was synced or backed up);
   - delete or redact the affected session files only after the user confirms — this destroys history;
   - exclude agent history folders from backups and cloud sync, or encrypt them;
   - stop the source: secrets from a secret manager (`op://...`), a separate low-privilege token for the agent,
     sandbox without real secrets on disk, `deny` + sandbox for `.env`.
5. **Skills and plugins:** a skill that reads past sessions can mine these keys. Flag any installed skill or plugin
   that reads `~/.claude/projects` or similar paths (see `plugin-vetting`).

## Do not

- Do not send history or findings to any external service.
- Do not delete anything without explicit confirmation.
