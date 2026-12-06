# security-kit

Security checks for AI agent setups: Rule of Two audit of local/CI/MCP agent config, vetting a plugin/skill/MCP before install, scanning agent session history for leaked secrets.

## Install

```
/plugin marketplace add burnjohn/ai-demo-marketplace
/plugin install security-kit@ai-demo-marketplace
```

## What is inside

| Skill | Use it to |
| --- | --- |
| `agent-setup-audit` | check settings.json, .mcp.json, hooks and CI agents against the Rule of Two |
| `plugin-vetting` | decide whether a plugin, skill, marketplace or MCP server is safe to install or update |
| `skill-inspector` | scan a skill with NVIDIA SkillSpector (static, `--no-llm`) and add a source-aware review; verdict APPROVE / CAUTION / REJECT. Needs the `skillspector` CLI, pinned install in `THIRD_PARTY.md`. Apache-2.0, see `THIRD_PARTY.md` |
| `session-secrets-scan` | find secrets the agent copied into its own session history |

## Pair it with managed settings

Skills advise; settings enforce. A starting point for a team (`managed-settings.json` or server-managed settings):

```json
{
  "strictKnownMarketplaces": [{ "source": "github", "repo": "your-org/*" }],
  "disableSideloadFlags": true,
  "allowManagedHooksOnly": true,
  "permissions": {
    "deny": ["Read(./.env)", "Read(./.env.*)", "Read(~/.ssh/**)", "Read(~/.aws/**)"],
    "ask": ["Bash(git push:*)", "Bash(curl:*)", "Bash(wget:*)"]
  }
}
```

A `deny` rule does not stop `cat .env` through another tool; the boundary is the sandbox and what is on disk.
`ask` rules prompt even in `bypassPermissions` mode.
