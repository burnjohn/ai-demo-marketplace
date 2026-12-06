#!/usr/bin/env node
// Structural linter for the ai-demo-marketplace catalog (ported from dev-digest-ai-marketplace).
// Dependency-free (Node built-ins only). Covers cross-file consistency that
// `claude plugin validate` does not: source-path existence, name matching,
// CODEOWNERS coverage, a secrets / absolute-path / hidden-Unicode / binary scan, skill and agent
// frontmatter, skill references against dependencies, README and CHANGELOG per plugin, version bumps.
// Exits non-zero on any error. Passes cleanly on an empty `plugins: []`.

import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const errors = [];
const err = (m) => errors.push(m);

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Reserved marketplace names (official Anthropic use).
const RESERVED = new Set([
  'claude-code-marketplace', 'claude-code-plugins', 'claude-plugins-official',
  'claude-plugins-community', 'claude-community', 'anthropic-marketplace',
  'anthropic-plugins', 'agent-skills', 'anthropic-agent-skills',
  'knowledge-work-plugins', 'life-sciences', 'claude-for-legal',
  'claude-for-financial-services', 'financial-services-plugins',
  'first-party-plugins', 'healthcare',
]);

// ---------- 1. marketplace.json ----------
const mpPath = join(ROOT, '.claude-plugin', 'marketplace.json');
if (!existsSync(mpPath)) {
  err('.claude-plugin/marketplace.json is missing');
  finish();
}
let mp;
try {
  mp = JSON.parse(readFileSync(mpPath, 'utf8'));
} catch (e) {
  err(`.claude-plugin/marketplace.json is not valid JSON: ${e.message}`);
  finish();
}

if (typeof mp.name !== 'string') err('marketplace.json: "name" must be a string');
else {
  if (!KEBAB.test(mp.name)) err(`marketplace.json: "name" must be kebab-case (got "${mp.name}")`);
  if (RESERVED.has(mp.name)) err(`marketplace.json: "name" "${mp.name}" is reserved for Anthropic`);
}
if (!mp.owner || typeof mp.owner.name !== 'string' || !mp.owner.name.trim())
  err('marketplace.json: "owner.name" is required');
if (!Array.isArray(mp.plugins)) err('marketplace.json: "plugins" must be an array');

// ---------- 2. per-plugin entries ----------
const plugins = Array.isArray(mp.plugins) ? mp.plugins : [];
const seen = new Set();
for (const [i, p] of plugins.entries()) {
  const at = `plugins[${i}]`;
  if (!p || typeof p.name !== 'string') { err(`${at}: "name" required`); continue; }
  const name = p.name;
  if (!KEBAB.test(name)) err(`${at} "${name}": name must be kebab-case`);
  if (seen.has(name)) err(`${at} "${name}": duplicate plugin name`);
  seen.add(name);

  // Object sources (github / url / git-subdir / npm) point outside this repo
  // — e.g. a rollback pinned to a prior sha. Validate the type marker only;
  // local structure cannot be checked here.
  if (p.source && typeof p.source === 'object') {
    const kinds = new Set(['github', 'url', 'git-subdir', 'npm']);
    if (!kinds.has(p.source.source))
      err(`${at} "${name}": object source has unknown type "${p.source.source}"`);
    continue;
  }
  if (typeof p.source !== 'string') { err(`${at} "${name}": "source" must be a string or object`); continue; }
  if (!p.source.startsWith('./')) err(`${at} "${name}": source must start with "./" (got "${p.source}")`);
  if (p.source.includes('..')) err(`${at} "${name}": source must not contain ".."`);

  const dir = join(ROOT, p.source);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    err(`${at} "${name}": source directory "${p.source}" does not exist`);
    continue;
  }
  const manifestPath = join(dir, '.claude-plugin', 'plugin.json');
  if (!existsSync(manifestPath)) { err(`${at} "${name}": missing .claude-plugin/plugin.json`); continue; }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    err(`${at} "${name}": plugin.json invalid JSON: ${e.message}`);
    continue;
  }
  if (manifest.name !== name)
    err(`${at} "${name}": plugin.json name "${manifest.name}" must match marketplace entry "${name}"`);
  if (typeof manifest.version !== 'string' || !manifest.version.trim())
    err(`${at} "${name}": plugin.json "version" (SemVer) is required`);
  if (typeof manifest.description !== 'string' || !manifest.description.trim())
    err(`${at} "${name}": plugin.json "description" is required`);
  if ('repository' in manifest && typeof manifest.repository !== 'string')
    err(`${at} "${name}": plugin.json "repository" must be a string URL, not an object`);
  if ('keywords' in manifest && !Array.isArray(manifest.keywords))
    err(`${at} "${name}": plugin.json "keywords" must be an array`);
}

// ---------- 3. CODEOWNERS coverage ----------
const coPath = ['CODEOWNERS', join('.github', 'CODEOWNERS'), join('docs', 'CODEOWNERS')]
  .map((p) => join(ROOT, p)).find(existsSync);
if (!coPath) {
  err('CODEOWNERS file is missing');
} else {
  const lines = readFileSync(coPath, 'utf8').split('\n')
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  // Every plugin needs its own owner line: a catch-all `*` does not say who maintains the plugin.
  {
    for (const name of seen) {
      const covered = lines.some((l) => {
        const pat = l.split(/\s+/)[0];
        return pat.replace(/^\//, '').startsWith(`plugins/${name}`);
      });
      if (!covered) err(`CODEOWNERS: no owner covers plugins/${name}/`);
    }
  }
}

// ---------- 4. secrets / absolute-path scan (plugins/ only) ----------
const SECRET_RULES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/\bghp_[A-Za-z0-9]{20,}\b/, 'GitHub token'],
];
// Generic key/value credential rule. Requires a QUOTED literal value — an
// unquoted right-hand side is a variable or expression (e.g.
// `password: hashedPassword`, `token = cookieStore.get(...)`), not a secret.
// Obvious example/dummy values are skipped, since best-practice skill docs
// legitimately carry sample credentials. High-signal provider tokens above stay strict.
const CRED_RE = /\b(password|passwd|secret|token|api[_-]?key)\b\s*[:=]\s*(['"])([^'"]{6,})\2/i;
const PLACEHOLDER = /(\$\{?[A-Za-z_]|<[^>]+>|YOUR_|xxxx|example|placeholder|\.\.\.)/i;

// Is a quoted credential value an obvious example rather than a real secret?
// Real leaked secrets/keys are long and high-entropy (and provider tokens are
// caught by the strict rules above); doc examples are short words, word+digits,
// or plain numbers. This keeps the generic rule quiet on best-practice skill docs.
function isDummyCredential(v) {
  if (/^\d+$/.test(v)) return true;                        // 12345678
  if (/^[a-z][a-z-]{0,14}$/.test(v)) return true;          // hidden, changeme
  if (/^[a-z]+[-_]?\d+$/i.test(v)) return true;            // secret123, password_1
  if (/^(password|passwd|secret|token|changeme|example|sample|dummy|test|placeholder|redacted|your|foo|bar|hunter2)/i.test(v)) return true;
  return false;
}
// Invisible characters can hide instructions from a human reviewer (tag chars, zero-width, bidi controls).
const HIDDEN_UNICODE = /[\u{E0000}-\u{E007F}\u200B-\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/u;
// Compiled or binary files cannot be reviewed in a PR.
const BINARY_EXT = new Set(['.dll', '.exe', '.so', '.dylib', '.pyc', '.pyo', '.wasm', '.class', '.jar', '.bin']);
const ABS_PATH = [/\/Users\//, /\/home\/[a-z]/, /[A-Za-z]:\\\\/];
const TEXT_EXT = new Set(['.md', '.json', '.js', '.mjs', '.ts', '.sh', '.yml', '.yaml', '.txt', '.py', '']);

const pluginsRoot = join(ROOT, 'plugins');
if (existsSync(pluginsRoot)) walk(pluginsRoot);

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    if (entry.name === '.gitkeep') continue;
    const dot = entry.name.lastIndexOf('.');
    const ext = dot >= 0 ? entry.name.slice(dot) : '';
    if (BINARY_EXT.has(ext.toLowerCase())) { err(`${relative(ROOT, full)}: binary file in a plugin (ship source, not ${ext})`); continue; }
    if (!TEXT_EXT.has(ext)) continue;
    let content;
    try { content = readFileSync(full, 'utf8'); } catch { continue; }
    if (content.includes('\0')) continue; // binary (NUL byte)
    const rel = relative(ROOT, full);
    content.split('\n').forEach((line, n) => {
      for (const [re, label] of SECRET_RULES)
        if (re.test(line) && !PLACEHOLDER.test(line)) err(`${rel}:${n + 1}: possible ${label}`);
      const cred = line.match(CRED_RE);
      if (cred && !PLACEHOLDER.test(line) && !isDummyCredential(cred[3]))
        err(`${rel}:${n + 1}: possible hardcoded credential`);
      if (HIDDEN_UNICODE.test(line)) err(`${rel}:${n + 1}: invisible Unicode character (possible hidden instruction)`);
      for (const re of ABS_PATH)
        if (re.test(line)) err(`${rel}:${n + 1}: absolute path (use \${CLAUDE_PLUGIN_ROOT})`);
    });
  }
}

// ---------- 6. content: frontmatter, skill references, dependencies, docs ----------
// `claude plugin validate` checks the manifest's shape; these check what an agent will actually load.
// Minimal frontmatter reader: top-level `key: value`, block scalars (>-, |) and `- item` lists.
function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const out = {}; let key = null;
  for (const raw of m[1].split('\n')) {
    const line = raw.replace(/\s+#.*$/, '');
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (kv) { key = kv[1]; const v = kv[2].trim(); out[key] = /^[>|][+-]?$/.test(v) ? '' : v.replace(/^["']|["']$/g, ''); if (v === '') out[key] = []; continue; }
    if (!key) continue;
    const item = /^\s+-\s+(.+)$/.exec(line);
    if (item && Array.isArray(out[key])) { out[key].push(item[1].trim()); continue; }
    if (/^\s+\S/.test(line) && typeof out[key] === 'string') out[key] = (out[key] + ' ' + line.trim()).trim();
    else if (/^\s+\S/.test(line) && Array.isArray(out[key]) && !out[key].length) out[key] = line.trim();
  }
  return out;
}
const list = (v) => Array.isArray(v) ? v : (typeof v === 'string' && v ? v.replace(/^\[|\]$/g, '').split(',').map((x) => x.trim()).filter(Boolean) : []);
const skillsOf = (name) => { const d = join(ROOT, 'plugins', name, 'skills'); return existsSync(d) ? readdirSync(d).filter((x) => existsSync(join(d, x, 'SKILL.md'))) : []; };

for (const p of plugins) {
  if (!p || typeof p.source !== 'string' || !seen.has(p.name)) continue;
  const name = p.name, dir = join(ROOT, p.source);
  let manifest; try { manifest = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8')); } catch { continue; }
  // dependencies: "plugin", "plugin@marketplace" or "plugin@marketplace@range"; local ones must exist in this catalog
  const deps = new Set();
  for (const d of list(manifest.dependencies)) {
    const [dn, dm] = String(typeof d === 'object' ? d.name : d).split('@');
    deps.add(dn);
    if ((!dm || dm === mp.name) && !seen.has(dn)) err(`plugins/${name}: dependency "${dn}" is not in this marketplace`);
  }
  if (!existsSync(join(dir, 'README.md'))) err(`plugins/${name}: README.md is missing`);
  const cl = join(dir, 'CHANGELOG.md');
  if (!existsSync(cl)) err(`plugins/${name}: CHANGELOG.md is missing`);
  else if (manifest.version && !new RegExp(`^##\\s+\\[?${manifest.version.replace(/\./g, '\\.')}\\]?`, 'm').test(readFileSync(cl, 'utf8')))
    err(`plugins/${name}: CHANGELOG.md has no "## ${manifest.version}" entry`);

  const own = skillsOf(name);
  for (const sk of own) {
    const rel = `plugins/${name}/skills/${sk}/SKILL.md`;
    const fm = frontmatter(readFileSync(join(dir, 'skills', sk, 'SKILL.md'), 'utf8'));
    if (!fm) { err(`${rel}: no frontmatter`); continue; }
    if (fm.name !== sk) err(`${rel}: name "${fm.name}" must match its folder "${sk}"`);
    const desc = typeof fm.description === 'string' ? fm.description : '';
    if (!desc) err(`${rel}: description is required (it decides when the skill runs)`);
    else if (desc.length > 1024) err(`${rel}: description is ${desc.length} chars, max 1024`);
  }
  const agentsDir = join(dir, 'agents');
  if (existsSync(agentsDir)) for (const f of readdirSync(agentsDir).filter((x) => x.endsWith('.md'))) {
    const rel = `plugins/${name}/agents/${f}`;
    const fm = frontmatter(readFileSync(join(agentsDir, f), 'utf8'));
    if (!fm) { err(`${rel}: no frontmatter`); continue; }
    if (!fm.name) err(`${rel}: name is required`);
    if (!fm.description) err(`${rel}: description is required`);
    // a skill an agent preloads must ship with this plugin or a declared dependency; otherwise it works only
    // on the author's machine, where the skill happens to be installed
    for (const ref of list(fm.skills)) {
      const [pl, sk] = ref.includes(':') ? ref.split(':') : [name, ref];
      if (pl !== name && !deps.has(pl)) err(`${rel}: skill "${ref}" comes from "${pl}", which is not in plugin.json dependencies (a transitive one may disappear)`);
      else if (seen.has(pl) && !skillsOf(pl).includes(sk)) err(`${rel}: skill "${ref}" does not exist in plugins/${pl}/skills/`);
    }
  }
}

// ---------- 5. optional: version bump when plugin files change in a PR ----------
// Enable in CI by setting BASE_SHA to the PR base commit.
const baseSha = process.env.BASE_SHA;
if (baseSha && seen.size) {
  try {
    const changed = execSync(`git diff --name-only ${baseSha}...HEAD`, { encoding: 'utf8' })
      .split('\n').filter(Boolean);
    for (const name of seen) {
      const prefix = `plugins/${name}/`;
      const touched = changed.some((f) => f.startsWith(prefix) && !f.endsWith('CHANGELOG.md'));
      if (!touched) continue;
      const mfRel = `${prefix}.claude-plugin/plugin.json`;
      let baseVer = null;
      try { baseVer = JSON.parse(execSync(`git show ${baseSha}:${mfRel}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).version; }
      catch { baseVer = null; } // new plugin — nothing to compare
      if (baseVer !== null) {
        const curVer = JSON.parse(readFileSync(join(ROOT, mfRel), 'utf8')).version;
        if (curVer === baseVer)
          err(`plugins/${name}: files changed but version not bumped (still ${curVer})`);
      }
    }
  } catch (e) {
    console.warn(`version-bump check skipped: ${e.message}`);
  }
}

finish();

function finish() {
  if (errors.length) {
    console.error(`✗ marketplace validation failed (${errors.length}):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`✓ marketplace structural checks passed (${seen.size} plugin(s))`);
  process.exit(0);
}
