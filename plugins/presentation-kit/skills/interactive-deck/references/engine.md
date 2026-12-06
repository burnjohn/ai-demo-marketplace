# Presentation engine: contract

The reference implementation is `reference-engine.js` (~300 lines, no dependencies). This file describes what it does so it can be ported or rewritten.

## Page skeleton

```html
<div id="viewport"><div id="stage">            <!-- 1600×900, scaled by fit() -->
  <section class="slide">…</section> …
  <div id="skv" hidden role="dialog" aria-modal="true" aria-label="Skill viewer">
    <div class="skb"></div>                      <!-- backdrop, click closes -->
    <nav class="skli"></nav>                     <!-- skills from the same context -->
    <section class="skm"><header><div class="skt"><code></code><span class="sks"></span></div>
      <div class="skx"><button data-tab="read" class="on">Read</button><button data-tab="raw">SKILL.md file</button>
      <button class="skcopy">Copy</button><button class="skclose" aria-label="Close">✕</button></div></header>
      <div class="skbody"></div></section>
  </div>
</div></div>
<aside id="panel">#pos #timer #blk #plan #stp · #notes · #prh/#prompts · #next · #keys</aside>
<div id="bar"></div>
<div id="scrub" role="slider"><div class="trk"><div class="fill"></div></div></div>
<div id="peek"><div class="pv"></div><div class="cap"><b></b><span></span></div></div>
<div id="hint"><button id="b-prev">‹</button><button id="b-next">›</button><button id="b-p">P</button><button id="b-f">F</button></div>
<script type="application/json" id="skills-data">[…]</script>
<script>…engine…</script>
```

## State and render()

`i` is the slide index, `step` the step, `maxS(slide) = +data-steps || 0`.

- `next()`: `step < max ? step++ : (i++, step = 0)`; starts the timer.
- `prev()`: `step > 0 ? step-- : (i--, step = max(i))`.
- `go(n)`: to slide n, step 0.

`render()` on the active slide:

| Selector | Class | Condition |
| --- | --- | --- |
| `.slide` | `active` | k === i |
| `[data-s]` | `on` | `data-s ≤ step` |
| `[data-hl]` | `cur` / `past` / `future` | step > 0 and n === / < / > step |
| `.slide[data-reveal]` | `revealed` | step ≥ reveal |
| `[data-pane]` | `show` | pane === step |
| `[data-go]` | `cur` + `aria-pressed` | go === step |
| `[data-at]` | `hit` | step is in the list |
| `.slide` | `picked` | step > 0 and the slide has `[data-at]` |

Then: progress bar, scrubber, `#sN` via `history.replaceState`, `panel()`. `#stage` gets `data-blk` (block number), so CSS can shift the background light between blocks.

## State CSS (minimum)

```css
[data-s]{opacity:0;transform:translateY(12px);transition:opacity .35s var(--ease),transform .35s var(--ease)}
[data-s].on{opacity:1;transform:none}
[data-hl]{transition:opacity .3s,transform .3s,box-shadow .3s}
.future{opacity:.38} .past{opacity:.85}
.cur{opacity:1;transform:translateY(-4px);box-shadow:0 0 0 2px var(--accent),0 24px 70px -20px var(--accent-glow)}
[data-pane]{display:none} [data-pane].show{display:grid;animation:rise .4s var(--ease)}
.picked .rl{opacity:.32} .picked .rl.hit{opacity:1;background:var(--accent-soft);box-shadow:inset 0 0 0 1px var(--accent)}
.revealed .opt{opacity:.32} .revealed .opt.ok{opacity:1} .opt .verdict{opacity:0} .revealed .opt.ok .verdict{opacity:1}
.sel{outline:2px solid var(--accent);outline-offset:4px}
.has-sel .fx.top:not(.sel):not(:has(.sel)){filter:brightness(.45) saturate(.55)}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
```
Cascade: `[data-s]:nth-child(n){transition-delay:calc(n*70ms)}` or a `--i` variable.

## Display settings

State: `SET = {theme, motion, reveal}` from URL → `localStorage[<storageKey>-<name>]` → `CFG.defaults`. `applySettings()` writes `body[data-theme|data-motion|data-reveal]` and marks **flow slides** (only `data-s`; no `data-hl|pane|go|at`, no `data-reveal`) with `.flow` when `reveal ≠ click`, setting `--si` on each `[data-s]` to its rank among the slide's step numbers.

- `maxS(s)` is `0` for `.flow` slides, so "next" leaves them in one click; `render()` turns all their `[data-s]` on, and turns them off on every other flow slide so the cascade replays.
- `setOpt(k, v)`: save, `applySettings()`, re-sync the panel (`aria-pressed`), clamp `step`, `render()`. Motion ≠ `full` resets the parallax target to 0.
- Pointer loop: `motion==='off'` → nothing; `flat` → sheen only; `full` → sheen + parallax/tilt.
- Keys `L / M / A` (+ `Д / Ь / Ф`) cycle the values; `Esc` closes the panel. No `B` / `.` (clicker blackout).
- UI: `#b-set` (⚙) appended to `#hint`; `#settings` dialog appended to `body` with one `.row` per setting: label, `kbd`, `.seg` of buttons. Clicks inside don't reach the stage; a pointerdown outside closes it.

```css
#settings{position:fixed;right:16px;bottom:64px;z-index:30;min-width:300px;padding:14px 16px 10px;border-radius:14px;
  background:rgba(16,18,24,.95);border:1px solid rgba(255,255,255,.14);color:#c9ced8;font:400 14px/1.3 system-ui}
#settings .row{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:10px;margin-bottom:10px}
#settings kbd{font:11px/1 ui-monospace,monospace;border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:2px 5px}
#settings .seg{display:flex;border:1px solid rgba(255,255,255,.16);border-radius:999px;overflow:hidden}
#settings .seg button{background:none;border:0;color:inherit;padding:7px 11px;cursor:pointer}
#settings .seg button[aria-pressed="true"]{background:var(--accent);color:#0b0c0f}
#settings .hint2{margin:2px 0 0;font-size:12px;opacity:.6}
.flow [data-s]{transition-delay:calc(var(--si,0)*90ms + .15s)}
body[data-reveal="off"] .flow [data-s]{transition:none}
body[data-motion="off"] *{animation:none!important;transition:none!important}
body[data-motion="flat"] .tilt{transform:none!important}           /* if the deck has a 3D rig */
body[data-theme="light"]{/* redefine the color tokens here */}
```

## Stage clicks (order of checks)

1. `[data-go]` → `step = go`, render.
2. `button, a` → nothing (they have their own action).
3. Selected text → nothing.
4. `.fx` card → toggle `sel` (focus, neighbors dimmed).
5. Something is `sel` → clear it.
6. Otherwise → nothing. A click never changes the slide: only the ‹ › buttons, the keyboard, a clicker or a swipe do. The presenter clicks to open, select text and focus cards, and a stray click must not jump ahead.

`[data-skill]` is intercepted in the capture phase and opens the modal before anything else.

## Skill modal

- `skOpen(id, opener)`: remember the opener, build the list from **skills in the same context** (`closest('.skg, .pipe')`), tab `read`, focus "Close".
- `read`: front-matter as a separate block (`name:`/`description:` in bold) + a minimal markdown renderer (headings, nested lists, tables, quotes, code, `**`, `*`, `` ` ``). `raw`: a `<pre>` with the raw text.
- `status: "spec"` → a "Draft from specification" banner. `status: "draft"` → a "File not written yet" banner + `plan`, copy button hidden.
- Keyboard while the modal is open: intercepted in capture so it doesn't flip slides. `Esc` closes and returns focus.
- Auto-linking: `code` in `.pipe .go` and in tables whose text matches a skill id gets `data-skill` and the `sklink` class.

## Presenter panel

`panel()` clones the active slide's `template.notes`: each `pre.prompt` becomes a "name (`data-t`) + Copy + text" block in `#prompts`, everything else goes to `#notes`. `#next` shows the next slide's headline. Copy uses `navigator.clipboard`, falling back to selecting the text.

## Generated automatically

- Every slide's footer: `NN / total` + logo; a section button (`N Name` → the block's first slide); `☰ Contents`.
- Contents: `.toc .tc[data-g]` columns are filled from `data-toc`/`data-block`/`data-time`.
- Scrubber: ticks at block boundaries; the preview is a clone of the slide with all steps on (cached).
- Glass sheen: card elements get the `fx` class and an `<fx-l>` layer. The sheen position `--px/--py` and parallax `--mx/--my` are computed in a rAF loop that stops once values settle.

## Scaling

`fit()`: `sc = min(w/1600, h/900)`, `transform: translate(...) scale(sc)`. All CSS sizes are in 1600×900 stage pixels. Safe area for the audit: 80…1520 horizontally, 52…812 vertically (footer below).

## QA modes

- `?shot=N&step=K` — `qa` class, no panel, hints or scrubber, slide N at step K (defaults to the last step). Combine with `&theme=`, `&motion=`, `&reveal=`.
- `?audit` — for each slide at its last step, collects elements outside the safe area or with `scrollHeight > clientHeight` while `overflow ≠ visible`; prints a `<pre id="audit">` or `AUDIT OK`.

Headless Chrome screenshots:
```bash
for n in $(seq 1 68); do "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --window-size=1600,900 --screenshot=shots/s$n.png "file://$PWD/index.html?shot=$n"; done
```
Add `&step=K` for intermediate steps. Read the audit with `--dump-dom "…?audit" | grep -A200 'id="audit"'`.
