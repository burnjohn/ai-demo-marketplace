# Slide archetypes

Class names come from the reference deck. You can rename them, but the engine reads the **state attributes** (`data-s`, `data-hl`, `data-go`, `data-pane`, `data-at`, `data-reveal`, `data-skill`, `data-steps`) exactly as written. Visual decisions (style, grid, scale) come from `ui-ux-pro-max`.

## Slide shell

```html
<section class="slide" data-toc="Short title for the contents" data-block="3 · Agents · Demo" data-time="0:25–0:50" data-steps="5">
  <div class="hd"><span class="tag">Context · subsection</span><h2>Conclusion headline</h2></div>
  <div class="bd"> … </div>
  <template class="notes">
    <p>What to say.</p>
    <pre class="prompt" data-t="Run (demo)">Prompt text</pre>
  </template>
</section>
```

- `data-toc` is the line in the contents and the scrubber preview. `data-block` is `N · Name` (the number drives the footer section button and the scrubber boundary).
- Variants: `.cover` (cover/finale), `.split` (headline on the left, 2–6 items on the right), `.toc` (contents), `.statement` (one phrase, Q&A).
- Content is anchored to the headline and uses the slide's height. Don't leave 200 px empty bands (a typical first-draft flaw).

## 1. Cover / block divider
Huge type, brand graphics (`img.art`) bleeding off the edge, a tag like "Session 1 of 2 · audience". Divider: outlined number `01`, block name, one phrase. The cover's notes hold the "open before you start" checklist.

## 2. Contents
`.toc .tc[data-g="1 · Your patterns|2 · Foundations"]` — columns the engine fills with slide buttons, numbers and block times. Click to jump.

## 3. Key points grid (Bento)
`.g3 > .tile[data-s=k]`: icon, `h3`, explanation, a `.fix` ("how to fix it") at the bottom. One `.aura` tile (brand fill) is the hero. Up to 6 tiles.

## 4. Ladder / track
```html
<div class="track" style="--n:4"><div class="stop" data-hl="1"><div class="node">…svg…</div><span class="sm">Step 1</span><b>Chat</b><p>…</p></div> …</div>
```
Use `data-hl` so the whole ladder stays visible and the current rung glows. One concluding note below the track.

## 5. Concept on two examples (framework walkthrough)
On the left, a large gradient letter/concept + definition. On the right, two tiles `data-hl="1"`, `data-hl="2"` with key-value pairs for two agents.

## 6. Before / after (case)
Two lanes `.lane.bad` and `.lane.good[data-s=1]`: a big time number on the left, a chain of pill steps with arrows. The last "after" step is the human (review), accented.

## 7. Poll
```html
<section class="slide split" data-steps="1" data-reveal="1">
  <div class="hd"><span class="tag">Poll 2</span><h2>Question?</h2><div class="chat">Type the number in chat</div></div>
  <div class="bd"><div class="opts">
    <div class="opt"><span class="d">1</span><span class="l">Option</span></div>
    <div class="opt ok"><span class="d">4</span><span class="l">Correct one</span><span class="verdict">Correct</span></div>
  </div></div>
</section>
```
Use `.opt.no` + a verdict for an explicitly wrong option if needed.

## 8. System (agent overview)
`.g3` with three tiles: agent 1 — shared log (`.aura`, narrower, in the middle) — agent 2. Each has what it does, `.mini` source pills, "Runs", "Output". A note below states the key boundary ("never sends anything to candidates").

## 9. Data
Row table `.dt > .dr`: source (with `↗` and sub-links) · what's there · `steps 1, 3`. No steps.

## 10. Pipeline with panes (workflow)
```html
<div class="pipe">
  <button type="button" class="go orc" data-go="0"><span class="gn"><i>0</i>Orchestrator</span><code>agent-x</code><small>run and order</small></button>
  <svg class="arr">…</svg>
  <button type="button" class="go" data-go="1"><span class="gn"><i>1</i>Collect</span><code>collect</code><small>Gmail · Slack</small></button>
</div>
<div class="pane p3" data-pane="0">…overall logic: schedule, dry/draft/live modes, "each step writes a file", what the agent takes / what stays with the human…</div>
<div class="pane p3" data-pane="1">
  <div class="box"><h4>Input</h4>…<h4>What it does</h4>…</div>
  <div class="box fl"><div class="bar"><b>Step 1 output</b><span>step 1 → steps 2, 3</span></div>…key/value rows…</div>
  <div class="box"><h4>How to verify</h4>…<div class="ask"><small>Separately in chat</small>"prompt"</div></div>
</div>
```
`data-steps` = number of steps excluding zero. The pane's three columns are always the same: **input + action → output file → verification**, so the audience learns the format once. The engine turns the button's `code` into a link to the skill modal.

## 11. Skill grid
```html
<div class="skg">
  <button type="button" class="skc orc" data-skill="agent-x"><code>agent-x</code><span class="d">One-sentence description</span><span class="bg"><i>orchestrator</i></span></button>
  …
</div>
<p class="note">Full SKILL.md text here; helper files not shown.</p>
```
Badges: "orchestrator", "shared skill" (used by both agents). A skill with status `spec` gets a dashed border + "draft". Skill data lives in one `<script type="application/json" id="skills-data">` with `{id, desc, md, status: "ready"|"spec"|"draft", plan?, role?}`.

## 12. Rules + cases
Left: `.rules > .rl[data-at="1 3"]` (number · condition · decision). Right: case buttons `data-go` with a name and short tag, `data-pane` below. Pane 0 is "How to read": the order of checks, "the first one that fires decides", a link to the full rules. A case pane: facts with quotes → decision badge → who does what next.

## 13. Calculation (formula + options)
Left: formula (`.fm`) and threshold pills (🔴/🟡/🟢). Right: object buttons (e.g. vacancies) → a pane with the numbers plugged in (`.cline`) and a big result.

## 14. Agent message with primary sources
Left: a message mockup (`.slk`), each item a `button.al[data-go=k]`. Right: `data-pane` with "Why it fired" → "What it's based on" (`.raw` blocks with a quote and source ↗) → "What to do and who". Pane 0 explains how to read the message.

## 15. Live demo
`.mock`: on the left a `.win.chatw` (title bar with three dots and a name) with the user's message and `.run[data-s=k]` lines (status icon, step name, one-sentence result; `.ask` for a step with a warning, `.done` for the final one). On the right an `ol` "What to show along the way" with ↗ links. Prompts and plan B go in the notes.

## 16. Result and verification
An output mockup (Slack/Notion) + a second card `data-s=1` with the verification page, its properties and quotes. Or an `img.shot` of a real run captioned "Test run … on demo data".

## 17. Impact dashboard
`.g4 > .tile[data-s=k]`: label, big number (`3.1 → 0.4`, `🔴 → 🟡`), caption, how it was calculated. A note on minimum sample size and links to the data.

## 18. Settings / tool mockup
A `.win` with settings rows (name, description, source badge, toggle) + an `ol.hsteps > li[data-s=k]` step-by-step guide next to it.

## 19. Exercise / homework
A grid of self-assessment questions (question + small "why it matters"), the hero tile is "where to start". Homework: a template + 2–3 "how to build it" slides with copyable prompts (`button[data-copy=id]`).
