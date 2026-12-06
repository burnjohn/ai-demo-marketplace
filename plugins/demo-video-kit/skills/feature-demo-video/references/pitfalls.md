# Pitfalls (all hit in practice)

## Capture
- **Stale hover readouts.** A component may keep the last hovered value after the mouse leaves, and even after
  the data changes. Take "plain" screenshots **before** any hover, and `page.mouse.move(0, 0)` before a reload —
  the Playwright mouse stays where it was and re-hovers the element under it.
- **Persona switch redirects.** Switching "View as" can land on another route; navigate to the target screen
  again after switching.
- **Ambiguous accessible names.** `getByRole('button', { name: 'Net profit' })` also matches 168 heatmap cells
  ("… net profit per day"); use `exact: true`.
- **Page coordinates, not viewport.** Store boxes as `getBoundingClientRect() + scrollX/scrollY`; the camera works
  in page space.
- **Wait for data.** `networkidle` + a visible chart element + ~1 s, then capture.
- **Playwright without a project install.** `npm i playwright-core` and `executablePath` to a cached Chromium in
  `~/Library/Caches/ms-playwright/chromium-*/…/Google Chrome for Testing`.
- **The Playwright MCP can only write under the project folder**; write capture output with a script instead.

## Building
- Callout pills placed with a negative `dy` often land on the card title; put pills on the sentence or row they
  describe and push them into empty space (`dy` toward margins).
- Text built from captured strings gets truncated by naive splits (`split(' (')`); write pill text explicitly.
- Two-colour gradients between complementary colours (ultramarine → saffron) turn muddy brown in the middle; add
  a vivid mid stop from the product palette.
- `staticFile()` paths are relative to `public/`.

## Audio
- **Letters leak at cuts.** TTS alignment ends are late and next-sentence starts early by 30–90 ms; gaps in a
  one-take recording are often only 0.03–0.08 s. Cut in the middle of the measured silence (see Voice in
  SKILL.md), never at `t1 + fixed tail`.
- **Frame rounding moves cuts by up to 17 ms**; cut inside a quiet stretch with margin, not at its edge.
- **A re-recorded line differs in loudness** (by 10+ dB); normalise it to the take's LUFS before splicing.
- **A re-recorded line differs in tone** from the take unless it gets `previous-text` (v4) or an emotion tag (v3).

## Visuals
- **Crude drawn characters** (circle heads, blob bodies) and **plain box-and-arrow flows** read as cheap next to
  real product screens. Use UI cards or a rich illustrated scene, and approve stills first.
- **Chapter cards between voiced sections** create dead air; the person will ask to remove them.

## Review
- Always render a half-scale draft and look at a contact sheet before the final render; problems are almost never
  visible in code.
- Frames at transition boundaries look broken (crossfades); sample mid-scene.
- Check total duration with `ffprobe` against the plan; new scenes add up fast.
