---
name: interactive-deck
description: How to build interactive HTML presentations for live workshops, trainings and talks — especially ones about AI agents, skills, workflows and demos. Covers the narrative (blocks, one idea per slide, concept → system → data → steps → skills → rules with cases → live demo → result), the interaction model (step-by-step reveal, current-step highlight, step buttons with detail panes, cases that light up the matching rules, polls with an answer reveal, click-to-focus, a skill viewer modal), a presenter panel with notes and copyable prompts, and screenshot QA. The visual layer comes from the ui-ux-pro-max skill (plus a brand skill if one exists). Use this skill whenever the user wants a presentation, deck, slides, workshop, training, lecture or "presentation website" in HTML or as an Artifact, wants to walk through an agent or workflow on slides, wants an interactive process demo, or wants to rework an existing HTML presentation — even if they never say "interactive".
---

# Interactive Deck

This skill is for presentations that a presenter **shares on screen and drives live**: each slide is a stage the presenter clicks through, revealing steps, opening details and files, and then switching to a live demo. It is topic- and brand-agnostic; the examples below use an AI hiring-agent workshop only as an illustration.

This skill covers **logic and architecture**. How a slide looks (style, typography, grid, contrast, motion) is decided by `ui-ux-pro-max`, and the brand by a brand skill.

## Three layers and who owns what

| Layer | Source | What it decides |
| --- | --- | --- |
| Narrative and interaction | **this skill** | blocks, slide order, what reveals step by step, what opens, what stays on the slide, presenter panel |
| Visual rules | **`ui-ux-pro-max`** — required | slide styles, hierarchy, type scale, grid and spacing, contrast ≥ 4.5:1, motion and `prefers-reduced-motion`, SVG icons instead of emoji in UI, hover/focus states, pre-delivery checklist |
| Brand | the client's or user's brand skill / design system if one exists, otherwise tokens from the user, otherwise a direction picked with `ui-ux-pro-max` | palette, fonts, logo, brand graphics |

How to work with `ui-ux-pro-max`:
1. Load it **before** writing markup (via the Skill tool; it may be listed as `ui-ux-pro-max` or with a plugin prefix such as `anthropic-skills:ui-ux-pro-max`). Take its rules (priorities 1–7 in the category table) and its Pre-Delivery Checklist — in its SKILL.md, or in `references/pro-rules.md` in versions that split it out. If the skill isn't installed, tell the user and apply the same principles from this file.
2. Two styles pair well for decks: **Exaggerated Minimalism** for the cover, block dividers and statement slides (huge type, one accent, lots of air), and **Bento Grid** for content slides (cards of different sizes, **one** hero tile per slide).
3. Running its `--design-system` generator blind can produce someone else's palette and fonts. If there is a brand, the brand wins: take rules and patterns from the skill, not colors.
4. Before delivery, run its checklist on every slide type.

If you publish as an Artifact, load `artifact-design` first. For a deck with a presenter panel and step highlighting, build a **custom HTML page** rather than the Slides type: the type has no steps, prompts or modals.

## Process

1. **Context.** Audience, their level, format (online/offline, headcount), duration, what they should walk away with, which live demos. If there is a participant survey, it supplies patterns, quotes and examples for the notes.
2. **Block map and timing.** 5–9 numbered blocks, `1 · Name`. Every slide gets a block and a time window. Keep a dated decision log (`decisions.md`): the deck will be rewritten many times.
3. **Slide copy** as a separate document before markup: conclusion headline + key points + what to say.
4. **Markup** following `references/slide-patterns.md`, engine per `references/engine.md`.
5. **Interaction.** For every slide decide what reveals in steps, what gets highlighted, and what opens (see "What opens and what doesn't").
6. **Notes and prompts** in a `<template class="notes">` on every slide.
7. **QA**: screenshot every slide in every step state, run the overflow audit, run the `ui-ux-pro-max` checklist.
8. Before every big change, back up to `index.before-<change>.html`. It's a cheap way back.

## Narrative

**One idea per slide.** Two ideas means two slides. The most common complaint about a first draft is "too big, raw theory".

**The headline is a conclusion, not a topic.** Not "Hiring review: risks" but "Hiring review: how a vacancy's risk is calculated". Not "Result" but "Every decision can be checked by hand". Above the headline, a small context tag: `Agent 1 · Resume triage · five steps`.

**Plain words.** No jargon where an ordinary word works. Explain a term once, when you introduce it.

**Session skeleton:**
1. Opening: cover → about me → plan ("90 minutes, eight blocks") → **clickable table of contents** → warm-up.
2. The audience: their patterns from the survey, a chat poll, a "maturity ladder". Let them recognize themselves.
3. Foundations: one concept per slide, each with a "how to fix it".
4. The demo block (see below) — the heart of the session.
5. A framework (e.g. CRAFT) **after** the demo, explained on the agent they just saw, each letter on two examples.
6. A real before/after case with numbers.
7. Applied blocks: data, security, tools.
8. Exercise: "pick your process", self-assessment questions.
9. Homework with a template → demo sources → Q&A → wrap-up.

Put a divider before each block: a big outlined number, the block name, brand graphics in a corner. The block name lives in every slide's footer (a "back to block start" button) next to a "☰ Contents" button.

### The demo block: how to show an agent, its skills and its workflow

Order matters: each slide answers the question the previous one raised.

| # | Slide | Audience question | Interaction |
| --- | --- | --- | --- |
| 1 | **System**: the agents as one system and what connects them (a shared log) | "What is this?" | agent cards appear in steps, the middle one is the hero |
| 2 | **Data**: which sources it uses, what's in them, which step reads them | "How does it know?" | table source → contents → "steps 1, 3", ↗ links to the real sources |
| 3 | **Workflow / steps**: pipeline 0…N (0 is the orchestrator) | "How does it do it?" | step buttons `data-go`, a `data-pane` below: input → what it does → **step output** (file/card) → how to verify |
| 4 | **Skills**: a grid of cards, each step is a separate skill | "What's inside a step?" | clicking a card opens a **modal with the full SKILL.md** |
| 5 | **Decision rules + cases**: rules on the left, case buttons on the right | "How does it decide?" | clicking a case → a pane with the explanation and **the rules that fired light up** (`data-at`), the rest dim |
| 6 | **Live demo**: a chat-window mockup with run steps + "what to show along the way" | — | run lines appear in steps (`data-s`), prompts live in the presenter panel |
| 7 | **Result and verification**: the agent's output (Slack/Notion mockup or a real screenshot) | "Can I trust it?" | a second card (the verification page) appears on a step |
| 8 | **Alerts → primary sources**: the agent's message, every line clickable | "Why did it say that?" | clicking a line → "why it fired", raw data, the calculation, who does what |
| 9 | **Impact**: a dashboard with 3–4 before → after numbers | "What did it change?" | tiles in steps, a note about minimum sample size |

**When to show skills:** after the steps slide, once the audience knows what each step does. The skill name (`code`) on the steps slide is **also clickable** and opens the same modal. Concept slides ("what is a skill / how to create a skill / what is an agent / agent anatomy") go **before** the demo, in Foundations.

**When to show the workflow:** first the whole pipeline in one row (step 0 selected: the overall run logic — schedule, `dry / draft / live` modes, "each step writes its own file", "what the agent takes / what stays with the human"), then a click per step. Don't repeat the same pipeline on several slides.

**Honest demos:** label what is a mockup and what is a real run ("Test run in dry mode on demo data"). Demo data is synthetic, and the notes say so. Every live demo has a **plan B** in the notes (connector doesn't respond → ready screenshot / a shorter run) and its duration from rehearsal.

## Interaction model

Presentation state is a pair `(slide, step)`. Each slide has `data-steps="N"`. "Next" first walks through the slide's steps, then moves to the next slide. "Back" from step 0 lands on the previous slide **at its last step**. Every effect below is a function of `step`, so a clicker, the keyboard and a button click all behave the same.

| Mechanic | Attribute | What happens | Use for |
| --- | --- | --- | --- |
| Reveal | `data-s="k"` | element visible from step k | lists, cards, run lines |
| Highlight | `data-hl="k"` | `cur` at step k, `past` before, `future` after | ladders, stages, examples that stay visible |
| Step buttons + panes | `data-go="k"` + `data-pane="k"` | click/"next" sets step = k, shows pane k, button gets `cur` | pipeline, vacancies, tabs |
| Cases → rules | `data-at="k m"` | at step k the row gets `hit`, the rest dim (`.picked`) | decision rules, checks |
| Poll answer | `data-reveal="k"` on the slide | from step k the correct answer is highlighted, the rest dim | chat polls |
| Click-to-focus | any card | click marks the card `sel` and dims its neighbors; background click clears | when the presenter talks about one tile |
| Skill modal | `data-skill="id"` | opens the SKILL.md: "Read" / "SKILL.md file" / "Copy" | skills, names in pipelines and tables |

`data-s` and `data-hl` are different. `data-s` **hides** the future: it hasn't been discussed yet. `data-hl` **shows everything** and guides the eye: the whole structure matters, but we talk about one item. Ladders, framework examples, process stages → `data-hl`. A list of arguments → `data-s`.

Step 0 of a pane slide is always a meaningful state: "how to read this slide" or the overall logic, never emptiness.

### What opens and what doesn't

A slide must read over screen share **without a single click**. A click adds depth; it doesn't rescue the content.

- **Stays on the slide:** the conclusion headline, the structure (pipeline, rule list, skill grid), the key number, the decision.
- **Expands on the same slide (pane / step):** step details, a case breakdown, a calculation. One selected item → show its pane.
- **Opens in a modal:** a long primary artifact worth reading in full: SKILL.md, a file, a raw document. The modal has a focus trap, `Esc`, focus returns to the opener, "Read / Raw file" tabs, "Copy", and a list of sibling skills from the same context (the same grid or pipeline).
- **Opens in a new tab (`↗`):** real primary sources: a Notion doc, an email, a spreadsheet, a channel. Always `target="_blank" rel="noopener"`.
- **Doesn't open at all:** window mockups (chat, Slack, Notion) are illustrations, not interfaces. Links inside a mockup either go to the primary source or are styled as links with no action.
- **Draft vs ready:** a skill without a file shows a plan of "what it should do" labeled "draft", never invented text.

### Highlighting and the cursor

The presenter points with the cursor, so the UI must react in a way the audience can follow:

- **Current** (`cur`): accent ring/outline + slight lift (`translateY(-2…4px)`) + an accent-colored glow shadow. The step number in the button fills with the accent.
- **Past** (`past`): ~85% opacity. **Future** (`future`): ~38%. Don't hide them: the structure must stay visible.
- **Selected in a case** (`hit`): other rows drop to ~32%, the selected one gets an accent background and an inner outline.
- **Hover** on glass: a sheen that follows the cursor (`--px/--py`), a few pixels of background parallax. Only under `(hover:hover) and (pointer:fine)` and without `prefers-reduced-motion`.
- Everything clickable looks clickable without hover (pill buttons, underlined `code`, `↗`), because viewers can't see hover.
- **A click never changes the slide.** Slides move only with the ‹ › buttons on the slide, the keyboard, a clicker or a swipe. A click on a card focuses it, a click on a button or link does its action, a drag selects text, and a click on empty space does nothing (it only clears a focused card).
- **Every card is clickable and reacts to the cursor**: hover lights its border in the accent, a click focuses it (click-to-focus). Anything that names a skill, agent or file opens it (modal or `↗`), wherever it appears: a card, a chip in a row, a word in a sentence, the tag above the title.
- Reveal: a 60–80 ms cascade between elements, 200–400 ms ease-out. One duration for everything looks dead (a `ui-ux-pro-max` rule).

### Chat polls

An online format with no vote collection: the slide shows a question, 3–4 numbered options, and a "Type the number in chat" badge. A humorous option ("It needs more coffee") breaks the ice. The next step (`data-reveal`) highlights the right answer with a "Correct" verdict and dims the rest. The notes say what to say after the answers and how it leads into the next block.

## Presenter panel and controls

- `P` — side panel: position, block, planned time (`data-time`), "Step k of N", **"What to say"** (notes from `template.notes`), **"Prompts"** with a "Copy" button (`<pre class="prompt" data-t="Name">`), "Next: title of the next slide". Panel state is saved in `localStorage`.
- `→ / space / PageDown / clicker` — next. `← / PageUp` — back. `Home / End`. `F` — fullscreen. `T` — timer (starts on the first "next"). Keys work in both EN and UK layouts (`P/З`, `F/А`, `T/Е`); add the equivalents for the presenter's layout.
- `L` theme, `M` motion, `A` content reveal (see "Display settings" below; UK layout: `Д`, `Ь`, `Ф`). Never bind `B` or `.`: many clickers send them for "black screen".
- `#s12` in the URL — a specific slide. A scrubber at the bottom shows a slide preview on hover, with ticks at block boundaries.
- The table of contents is built **automatically** from each slide's `data-toc` and `data-block`, so reordering slides doesn't break it.
- The stage is a fixed 1600×900 and scales to the window via `transform: scale()`.

What goes into the notes: what to say in your own words, participant names/quotes for examples, which tabs to open in advance (on the cover slide), plan B, duration, demo sources as links. Demo prompts go only in the panel, not on the slide, unless the audience needs to read them.

## Display settings (clicker-friendly)

A presenter often has **only a clicker**: no cursor, no keyboard during the talk. So the deck must look right and move nicely with "next" alone, and every switch must be set once before the talk and remembered. The engine has one **⚙ button** in the hint bar; it opens a small settings panel with three segmented controls. Every value is saved in `localStorage` (`<storageKey>-theme|motion|reveal`) and can be forced from the URL.

| Setting | Values | What it does | Key | URL |
| --- | --- | --- | --- | --- |
| Theme | `dark` · `light` | `body[data-theme]`; the deck's tokens switch | `L` | `?theme=light` |
| Motion | `full` · **`flat`** · `off` | `full`: cursor-driven parallax / 3D tilt. `flat`: the slide stands **straight** (no tilt, no parallax — nothing stays skewed when the cursor stops), but transitions, reveals and ambient animation stay. `off`: no motion at all (slow machines, `prefers-reduced-motion`) | `M` | `?motion=flat` |
| Content | **`click`** · `auto` · `off` | `click`: authored steps, one click per `data-s`. `auto`: on **flow slides** the steps collapse — one click = one slide, the heading comes first and the `data-s` blocks cascade in by themselves (in `data-s` order). `off`: same collapse, everything is just there | `A` | `?reveal=auto` |

Bold = default (`CFG.defaults`). Pick defaults for the presenter: a clicker-only talk wants `motion:'flat'` and often `reveal:'auto'`; a workshop driven from the laptop keeps `reveal:'click'`.

- A **flow slide** is one that only reveals (`data-s`) and has no `data-hl`, `data-pane`, `data-go`, `data-at` or `data-reveal`. Slides with those keep their steps in every mode: their steps carry meaning (a highlighted stage, a case, a poll answer), not just pacing.
- `auto` replays the cascade on every visit. Cascade timing is CSS: `.flow [data-s]{transition-delay:calc(var(--si)*90ms + .15s)}` (`--si` is set by the engine).
- `motion` must never change layout — only transforms, opacity and filters. If a deck has a 3D rig, `flat` removes the tilt and keeps the depth; make sure layers at different `translateZ` still line up straight-on.
- **Light theme**: define it as tokens under `body[data-theme=light]` (background, text, glass, borders, and darker accent shades so colored text keeps 4.5:1). Check every slide in both themes. A quick fallback for a dark deck full of hand-set colors: `body[data-theme=light] #stage{filter:invert(1) hue-rotate(180deg)}` and the same filter again on photos, logos, QR codes and light brand stickers (so they are inverted back). It keeps hues, but review contrast; light glows become dark haze.
- The settings UI lives **outside** the stage and never appears in `?shot` screenshots. It fades out with the hint bar, so it never covers content during the talk.

## Type hierarchy

The eye must land on the title first, then on the one thing the slide is about, then on the details. Size, weight and color mark the order, and every level is clearly different from the next. Define the scale once as tokens and never set a font size by hand on a slide.

| Level | What | Size / weight (1600×900 stage) | Color |
| --- | --- | --- | --- |
| L0 | Small tag above the title: context, the skill or demo under test | 15–18, mono or caps | accent or secondary |
| L1 | Title, the conclusion. Exactly one per slide | 48 / 800 | primary |
| L2 | Statement: a closing question or a verdict. At most one per slide, never right under the title | 34 / 700 | primary or status color |
| L3 | Card heading, row name in a table | 28 / 700 | primary |
| L4 | Lead: one sentence under the title, at most two lines | 26 / 400–500 | primary or secondary |
| L5 | Body text in cards and lists | 22–24 / 400 | secondary |
| L6 | Note, caption, source | 17–19 | secondary |
| L7 | Label above a block | 15, mono caps | secondary or accent |

Rules:
- **Nothing competes with the title.** No other text on the slide is above ~0.75 of the title size (36 px for a 48 px title). The one exception is a single hero number or verdict that *is* the point of the slide (a version, a score, “−3%”).
- **Neighboring levels differ in size by at least ~1.2×,** or, when they share a size (L3 and L4), by weight and color. Two texts that look alike are read as one level.
- **The line under the title is a lead (L4), not a second title.** A bold 38 px sentence under a 48 px title flattens the slide.
- **A name never wraps.** Skill, file and command names are `white-space: nowrap`. If a long name doesn't fit, the layout makes room (auto-sized columns, a smaller divider size, the button moves under the name). Breaking a name over lines is never the fix.
- **Section dividers have their own scale** (name ~90–120 px). A long name gets a smaller size so it clears the 3D graphic and the buttons.
- Run a size audit before delivery: for each slide, list text elements at ≥ 30 px that are not the title, and justify each one as L2 or the hero.

## Content rules

- **Every eval or demo slide says what is under test and what it is for.** A tag above the title (“Skill under test: `code-review` · Demo 2”, clickable) or one lead sentence (“We run `make-release` on a test repo, then read the tag it left in git”). The audience must never wonder which skill, what input and what is compared.
- **A reference is a link.** If a slide names a file, a line, a label or a case (`analyticsController.js:697`, `case.yaml`), it says what that is in plain words (“the label a person wrote”) and links to it (`↗` to the repo, or the modal).
- **Label invented material.** “From a saved run” vs “written for this slide”.
- **Code on a slide is always syntax-highlighted**: keywords, function names, strings, variables and comments in different colors (each ≥ 4.5:1 on the code background), comments dimmed. Plain monochrome code is unreadable from the back of the room. Diffs use red/green line backgrounds; prompts (plain text, not code) stay plain.
- **Numbers are always digits**, never words: “4 changes, 4 evals”, “1-line PR”, “3 ways”, “5 missed defects”, including at the start of a title. Words stay only where they are not a count: “first”, “once”, “twice”, the pronoun “one” (“a new one”).
- **Short.** When a slide needs context, add a tag or one lead line and cut elsewhere, rather than piling on sentences.

- A number without a source doesn't go on a slide. Its source goes next to it or in the notes.
- Every agent decision on a slide has a reason, a link to the primary source, and **the person who takes the next step**.
- Show the boundaries: what the agent takes over and what stays with the human. What it does **not** do (doesn't email candidates, doesn't change the system of record).
- Examples use concrete (synthetic) names and details, not "Candidate A".
- Emoji statuses (🟢🟡🔴) are fine **inside mockups** of messages, because that's what real output looks like. The deck's own UI uses SVG icons.

## QA

The engine has QA modes (see `references/engine.md`):
- `?shot=N&step=K` — a single slide with no chrome, for a headless-browser screenshot (1600×900). Add `&theme=light`, `&reveal=auto` to check other modes; shoot both themes.
- `?audit` — runs every slide at its last step and lists elements that leave the safe area or are clipped (`AUDIT OK` if none).

Capture every slide in every step state and look at them. Then run the `ui-ux-pro-max` checklist: contrast, focus, target size, reduced motion, no horizontal scroll.

Before the talk: open the deck on the presenting laptop, set ⚙ (theme for the room's projector, `flat`, the reveal mode), and walk the whole deck with the clicker only.

## Skill files

| File | When to read |
| --- | --- |
| `references/slide-patterns.md` | while writing markup: slide archetypes with markup |
| `references/engine.md` | when writing or changing the engine JS/CSS: attribute contract, states, modal, panel, QA |
| `references/reference-engine.js` | a working, dependency-free engine. Use it as a base: everything deck-specific (logo, UI strings, closing blocks, storage key) is in the `CFG` object at the top; block names are read from `data-block` |
