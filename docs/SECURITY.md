# SECURITY — permissions, secrets, script checks

Plugins are installed by people who trust them with a repository, and sometimes a shell, credentials, and external services. So we treat changes like production code.

## Permissions (least privilege)

- Give agents and hooks **only the tools/permissions they actually need**. A read-only reviewer must not have write access.
- On update, the installer shows a **permissions diff**. Scope expansion (e.g. from read-only to network access) must not be accepted automatically — it is a deliberate reviewer decision.
- Document new permissions in the plugin's `CHANGELOG.md`.

## Secrets policy

- **No credentials in the repository** — not in `plugin.json`, not in `marketplace.json`, not in components.
- A manifest may *name* a secret slot (e.g. an expected env variable), but must **not** contain a value.
- Secrets are provided by the environment / a secret manager on the user's side, not through the plugin.

## Absolute paths

- Absolute paths (`/Users/...`, `/home/...`, `C:\...`) are forbidden — they are tied to the author's machine.
- Address scripts and resources through `${CLAUDE_PLUGIN_ROOT}` (the plugin's directory in the cache); state through `${CLAUDE_PLUGIN_DATA}`.
- Do not reach outside the plugin directory with `../`.

## Enforcement

Every PR runs `.github/workflows/validate.yml`:

- `scripts/validate-marketplace.mjs` fails on secret patterns, absolute paths, `..` in a `source`, invisible Unicode characters (tag characters, zero-width, bidi controls — they can hide instructions from a reviewer), binary files in a plugin, and a plugin without its own line in `CODEOWNERS`;
- `claude plugin validate .` and `claude plugin validate <plugin> --strict` for every plugin.

Both checks are offline and need no API key, so fork PRs (`pull_request`, not `pull_request_target`) get no repository secrets. Actions are pinned to commit SHAs and the Claude Code CLI to a version.

The linter is a floor, not a review: skill scanners have been bypassed with padding, bytecode and "corporate configuration" wording. A human still reads every file a PR adds, including what runs outside the sandbox (hooks, MCP servers, `bin/`, scripts). `security-kit:plugin-vetting` is the checklist.
