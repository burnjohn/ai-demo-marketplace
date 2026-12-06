# ukrainian-humanizer

A Claude skill that rewrites AI-generated **Ukrainian** text so it reads like a
real person wrote it — not a language model.

Unlike English humanizers, this targets the tells that actually give away
Ukrainian LLM output: **sentence structure, marker-words, and phrase templates**.
It deliberately does **not** chase normative grammar perfection — *too-clean*
Ukrainian («вихолощеність») is itself an AI tell, so minor roughness and
colloquialism are allowed.

## What it does

- **Structure** — breaks uniform rhythm, kills forced «Таким чином» summaries,
  empty intros, rule-of-three triads, bold-header lists.
- **Marker-words** — replaces/cuts the UK equivalents of *delve/tapestry*
  (занурюватися, ключовий, багатогранний, висвітлити…).
- **Phrase templates** — strips «У сучасному світі…», «Важливо зазначити…»,
  false contrasts («не просто X — це Y»), hedging, signposting, chat artifacts.
- **Adds human signals** — particles (ж/бо/таки/от), кличний відмінок, active
  voice, personal stance, concrete detail, фразеологізми, natural unevenness.
- **Optional voice-matching** — give it a sample of your writing to match.

## Usage

In Claude Code:

> Перепиши цей текст по-людськи (skill: ukrainian-humanizer): «<your text>»

Or invoke it on AI-drafted Ukrainian and ask it to humanize. Provide a writing
sample for voice-matching:

> Олюдни цей текст. Ось зразок мого стилю для калібрування: «<sample>»

The skill outputs only the rewritten text by default.

## Sources

- Inweb — слова-маркери та фрази, що видають ШІ-текст
- Osvitoria — ознаки дописів, згенерованих ШІ
- Webpromoexperts — «Операція Впізнай автора»
- Wikipedia: *Signs of AI writing* (WikiProject AI Cleanup) — structural patterns
- Structure inspired by `blader/humanizer` (MIT)

## License

MIT
