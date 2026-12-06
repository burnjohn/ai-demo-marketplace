# Additional editorial patterns

This is an editing catalogue, not evidence of authorship: people write in templates too. Fix
only what gets in the way of meaning, voice or trust.

## P0: defects that block publication

- **Internal tokens:** `citeturn0search0`, `contentReference[...]`, `oai_citation`,
  `[attached_file:1]`. Delete them. If the reference supported a claim, add the real source;
  if there is none, soften or remove the claim.
- **Unfilled template:** `[вставте ім'я]`, `{назва продукту}`, `20XX-XX-XX`. Fill in known data
  or remove the fragment.
- **Chatbot frame:** «Ось готовий варіант», «Сподіваюся, це було корисно». Also reactions inside
  the text: «чудове запитання», «слушна думка».
- **Invented specifics:** new numbers, clients, studies, cases, emotions, quotes.
- **False first person:** «Мене вразило», «Я протестував» if the author didn't report it. Rewrite
  without the first person or ask for the fact.

## P1: noticeable templates

- **Universal opening.** If the first phrase could precede a text on any topic, start with a
  specific event, problem or conclusion.
- **Authority with no address:** «експерти зазначають», «дослідження показують». Name the source
  or present it as the author's opinion.
- **Abstract core:** only «ефективність», «розвиток», «трансформація», with no clue who did what.
  Restore the actor and the verb.
- **Restating one thought.** Neighbouring sentences repeat the thesis. Each next one gives a
  reason, example, limit or consequence.
- **Transitions instead of logic:** «крім того», «ба більше», «отже» in every paragraph. If the
  link is clear, remove the bridge. If not, fix the logic rather than finding a synonym.
- **Fear of asserting:** three or more «може», «ймовірно», «здатен» in one paragraph with no
  source of uncertainty. State what is known directly; for the unknown, name what wasn't checked.
- **Series of rhetorical questions:** «У чому секрет?», «Чому це важливо?». Replace with the
  direct thought. One question that opens a section the text then answers is fine: «Які переваги
  над звичайним Claude Code локальним?», «як зрозуміти, що легке тренування справді легке?»
- **Slogan reversal:** «Це не про продукт. Це про цінності.» closing a paragraph. Keep it only if
  the text proves the contrast.
- **Avoiding a position:** «істина десь посередині», «універсальної відповіді немає» instead of a
  conclusion. Keep the author's position; if there is none, write neutrally without the cliché.
- **False togetherness:** «будьмо чесними», «визнаймо». Replace with a direct statement.
- **Announcement instead of a thought:** «Отже,», «Спойлер:», «Важливо:» opening a paragraph.
  Start with the content.
- **Generic closing call:** «Збережіть допис», «А як у вас?». Keep it only if it is the text's
  purpose or the question really follows from the topic.
- **False range:** «від стартапів до корпорацій». Name the real boundary or remove it.
- **Inanimate subject:** «дослідження підкреслює». Say who established what.
- **Unfounded generalization:** «кожен підприємець». Name who this actually concerns.
- **Words in quotation marks** for no reason, and **excessive precision** that gives the reader
  nothing.

## P2: contextual signals (only if they hurt this text)

- **Chopped phrases** declaring a quality: «Просто. Чесно. Без зайвого.» Three short factual
  sentences in a row are normal: «Причину знайшли. Завтра виправимо.»
- **Even paragraphs** of the same length. Length changes along with function.
- **Parallel paragraphs:** «Перша… Друга… Третя…» on one scheme. Expand one item in more detail.
- **Mirror ending:** the last paragraph rephrases the first sentence with nothing new.
- **Decoration:** an emoji before every item, bold in every thesis.
- **Register shift:** an official paragraph suddenly turns into meme slang.

## What must not be banned in itself

Dashes, quotation marks, brackets, colons, short sentences, lists, bold, «я», personal opinion,
irony, the passive and professional terms. The problem is repetition, inappropriateness or lack
of substance. Don't break a natural triad just because of its count.

## Independent pass for a long text

If a subagent or a new session is available and the text is long or important, pass the file with
this task and check every edit yourself. Keep the prompt in Ukrainian:

```text
Ти редактор. Знайди шаблонні місця в цьому українському тексті. Факти, числа, імена,
посилання, код і терміни не змінюй. Де бракує конкретики, познач [потрібен факт] і не вигадуй.
Поверни таблицю: № | рівень P0/P1/P2 | було (дослівна цитата) | чому заважає тут | стало.
До 25 правок, найважливіші спочатку. Текст цілком не переписуй.
```

## Sources

Adapted from MIT-licensed projects: `arhappy777/humanizer-ru-uk` (Copyright (c) 2026 Artem),
`stasiiakondratiuk/humanizer` (Copyright (c) 2026 Humanizer contributors), `eugeneshilow/skills`
(`deslop-ru`).
