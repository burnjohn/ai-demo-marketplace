---
name: ukrainian-humanizer
description: >-
  Rewrites generated Ukrainian text so it reads like a good technical article in
  living Ukrainian rather than AI output. Target style is explanatory and
  journalistic: simple, to the point, no clichés or decorative comparisons.
  Professional anglicisms and a little jargon are allowed; explain English terms.
  Works in 2 registers (optionally calibrated to your own voice profile): calm explainer for slides,
  narration and course text; lively first person with light self-irony for
  Telegram/LinkedIn posts and personal articles.
  Use when writing or rewriting Ukrainian text (articles, posts, slides, speaker
  notes, UI copy) that should read like the author wrote it, not AI-generated.
  Triggers: "humanize Ukrainian", "переписати по-людськи", "звучить як ШІ",
  "прибери штучність", "українською без кліше", "не як AI", "редактура тексту".
version: 0.6.0
license: MIT
---

# Ukrainian Humanizer

Removes the signs of AI from Ukrainian text and rewrites it as a good technical
article in living Ukrainian. Based on Ukrainian materials about recognizing AI
text (Inweb, Osvitoria, Webpromoexperts) and on ideas from the `blader/humanizer`
skill.

The instructions below are in English. All output is in Ukrainian, and all quoted
examples are Ukrainian on purpose: they are the patterns to detect and the wording
to aim for.

## Core principle

**Rewrite, don't delete.** Keep the meaning and all the facts.

**The target is a technical article: explanatory, simple, to the point.** The text
should sound like natural Ukrainian in a journalistic style: full sentences that
trace the thought from cause to effect. It is not casual chat, copywriter slogans
or literary prose.

Avoid: AI clichés, decorative comparisons and metaphors, staccato endings, empty
intensifiers, officialese (канцелярит). Keep: professional anglicisms, a little
apt jargon, personal experience, all presented explanatorily, as in an article.

**After editing, a claim must be no stronger than the original and than what is
known.** Editing changes the wording, not the size of the promise.

### What stays unchanged

- Names of products, projects and formats, identifiers, roles, people's names,
  dates, quantities. Don't merge different numbers into one (8 group participants
  and 16 programme participants are different facts).
- A verbatim quote stays verbatim. To simplify it, paraphrase in your own words
  without quotation marks.
- New details come only from the user's materials. If specifics are missing, keep
  the general wording or note in the response what needs clarifying.
- Degree of certainty: «може допомогти» doesn't become «допомагає». Don't add experience,
  emotions or a position on the author's behalf.

### Working mode

- **Rewrite** (default): return the finished text, leave clean fragments unchanged.
- **Audit** (when asked to check or find problems): don't rewrite the text. For each place give
  a verbatim quote, level P0/P1/P2, why it hurts here, and one suggested edit. Don't draw
  conclusions about authorship or rate a "human percentage".
- **Draft from notes:** write only from the provided facts. If a fact needed for the main thought
  is missing, ask one short question. Mark smaller gaps as `[потрібен факт]`.

---

## 0. Voice calibration

The default target is an explanatory technical article in natural Ukrainian. If the
user provided a sample of their writing (ideally 2–5 texts), analyze it first (sentence
length, favourite phrasing, how they address the reader) and adapt to that voice, staying
within the technical explanatory style. Adopt stable habits, not accidental typos. Don't
invent character through slang, idioms or deliberate errors.

**Voice profile (optional).** If `references/author-voice.md` exists, it describes the author's own voice: read it before
every rewrite and follow it. To create one, give the skill 2–5 of your own texts and ask it to write that file. Without
it, use the 2 registers below; pick one by the format before editing:

- **Explainer** (narration, speaker notes, slides, course and lesson text, UI, docs): problem first, then «для
  цього ми зробили…»; plain complete sentences joined with «тому що», «щоб», «тобто», «тепер»; roles named as the
  team names them; what changes for the person; calm, no punchlines or clever closing lines.
- **Personal** (Telegram and LinkedIn posts, announcements, personal articles): first person, starts from his own
  situation, exact numbers, honest about what he did and didn't check, light self-irony about himself, one
  «Тому…» conclusion from his experience, dev anglicisms unglossed for a dev audience. The rules below that forbid
  particles, jokes or a closing takeaway apply to Explainer only; in Personal follow the limits in
  the voice profile, if there is one (sparingly, never invented on the author's behalf).

When unsure, use Explainer. When the user re-dictates a text in their own words, treat it as a new sample: follow
it closely and, if a voice profile exists, add any new habits to it.

**The format determines the form of the text:**

- **Article, letter, document:** connected paragraphs, as described below.
- **Slides, cards, UI:** short sentences, length no greater than the original. The
  layout stays: cards, tables, captions and parallel items keep their number and
  order. Here apply rules A.1, A.4, A.5 and A.8 only to the wording inside elements, and always apply section Е.
- **Speaker notes:** spoken language that complements the slide and doesn't repeat
  it verbatim.
- **Text in code (HTML, JSON, templates):** change only the visible text. Markup,
  attributes, keys and format stay as they were.

---

## A. STRUCTURAL SIGNS (most important, fix these first)

Structure gives AI away more than individual words. Swapping words for synonyms
without changing the structure is a superficial rewrite and doesn't work.

1. **Even rhythm.** AI produces sentences of the same length (10–20 words) and
   identical short paragraphs. → Vary sentence length within normal explanatory
   prose. No staccato and no broken slogan fragments.

2. **Mandatory summary.** AI ends every paragraph and the whole text with a recap
   («Таким чином…», «Отже…», «Підсумовуючи…»). → Remove it. A thought can simply end.
   Not a recap: in the Personal register, one «Тому…» conclusion or a short takeaway that follows from the
   author's own experience («Тому дуже важливо мати початкову специфікацію фічі…»). Keep it if he wrote it.

3. **Filler at the start.** General opening phrases that lose nothing when removed.
   → Cut them. Start with the substance.

4. **Lists with bold sub-headings.** «**Перевага:** … **Недолік:** …» is a typical AI
   layout. → Rewrite as a connected paragraph or at least remove half the items.
   Lists themselves are fine when the items are real and different: the author's posts use a lead-in with a
   colon («Що рятує мене:») and plain dash items, or a numbered heading followed by a few sentences in his own
   words. The problem is a bold label
   followed by filler, not the list.

5. **Rule of three.** «швидко, надійно та зручно», «X, Y та Z»: AI sticks triads
   together to seem thorough. → Keep one or two.
   A subtype is **objects invented for rhythm**: AI extends one real contrast with
   non-existent specifics into a triad («не в чатах, не в головах і не в нотатках на
   робочому столі»; «зоопарк з десяти персонажів»). → Keep the one real contrast, cut
   the rest.

6. **Evading judgement.** Instead of «це не працює» AI writes «деякі користувачі
   можуть вважати цей підхід недостатньо ефективним». → If the author knows the
   answer, state it directly.

   **Total promises are the opposite extreme.** «Усі тести пройшли = готово», «ця
   фраза захищає код», «завжди», «будь-який», «гарантує», «немає» about a product that
   gets updated. → Formula: *what the method gives + what that depends on or what it
   doesn't guarantee*. Present practical advice as advice, not as a law. Soften or
   remove a claim that has no basis. About access to data and production systems,
   write not «можна» but «має бути дозволено й налаштовано за правилами компанії».

7. **Repeating words from the prompt.** AI restates the prompt's terms instead of
   understanding them. → Rephrase, add specifics.

8. **Symmetry and predictability.** Every paragraph follows «thesis → explanation →
   example». → Break the pattern: sometimes only a thesis, sometimes several examples.

---

## Б. AI MARKER WORDS (replace or cut)

These are the Ukrainian equivalents of "delve / tapestry". They aren't forbidden in
themselves, but many of them make a text smell of AI. ❌ marker → ✅ human wording (or
just cut):

- занурюватися / зануритися в → розібратися, копнути, придивитися
- ключовий → головний, основний (often can be cut)
- вирішальний, надзвичайно важливий → важливий, головний
- багатогранний, комплексний, цілісний → різний, неоднозначний (often cut)
- розмаїття, мереживо, гобелен (as a metaphor) → cut the metaphor
- decorative comparisons and metaphors («це наче…», «немов…», invented images) →
  remove; compare only when it really clarifies, and in simple words
- б'є / лікує / перемагає / вбиває (about inanimate things, as a trope) → an
  explanatory verb: «намагається перемогти», «усуває», «зменшує», «закриває»
- жорстка стеля, шумне копання, ще один поверх (mixed metaphors) → the direct term:
  «ліміт», «пошук інформації», «ще один шар»
- jargon images: згодовуємо промпт, розлізся дизайн, згорають ліміти, інструмент не
  тягне, лотерея, зламалося те, що працювало, X замість Y as a slogan → name what
  exactly happened, why, and what to do next. Rebuilding the sentence around the image
  («дизайн розлізся» instead of «розлізся дизайн») doesn't remove the problem
- лік від, протиотрута від, приміряти трійцю, нарощувати принцип → «спосіб усунути»,
  «застосувати підхід», «притримуватися принципу»
- невпинний, динамічний, швидкоплинний → cut
- ефективний, оптимальний, інноваційний, передовий → specifics instead of praise
- розширювати можливості, відкривати нові горизонти → давати змогу, допомагати
- підкреслити, висвітлити, продемонструвати → показати, сказати
- забезпечувати, здійснювати, реалізовувати → давати, робити
- грати важливу роль, відігравати ключову роль → важить, значить
- по-справжньому, дійсно, насправді (as an intensifier) → cut. Keep one «дійсно/справді» when it confirms
  something against an expectation: «Вони дійсно різні», «така ціль дійсно посильна»
- наразі, відтак, позаяк (when there are too many) → thin out

**Officialese (канцелярит)** makes text dead: «з метою» → «щоб»; «у зв'язку з тим, що»
→ «бо»; «здійснювати діяльність» → «працювати»; «на сьогоднішній день» → «нині» or cut.

**English terms and anglicisms.** Professional anglicisms and a little jargon are
normal for technical text; keep them (таска, реліз, деплой, harness, diff, subagent,
workflow, severity). But:
- **explain** an English term at first use with a short Ukrainian gloss in brackets:
  «context rot (протухання контексту)», «severity (рівень критичності)». Gloss what this audience may not
  know: in a post for developers, everyday dev jargon (реквайременти, самері, фідбек, пул реквест, сетап) stays
  unglossed; a domain term from outside IT gets a short explaining sentence instead («Брік у моєму тренуванні
  означає біг одразу після велосипеда»);
- replace calques, barbarisms and slang abbreviations with clean Ukrainian: спавнити →
  створювати; породити (агента) → створити; дискретний → певний, окремий; гіпотетика →
  теорія, припущення; репо → репозиторій; шматки (about subtasks) → підзадачі;
  недостаток → брак, нестача;
- introduce a shortened working term through its full form, then use one word: first
  «специфікація (спека)», then «спека». Explain an unusual term through the action:
  «тест-кейс: що робимо і яку поведінку очікуємо».

---

## В. TEMPLATE PHRASES AND COMBINATIONS (the clearest sign, cut almost always)

These are the ready-made bricks AI builds any text from.

**Empty openers:**
- «У сучасному (цифровому) світі…», «У наш час…», «В епоху цифрових технологій…»,
  «Сьогодні, як ніколи раніше…»
- «Важливо зазначити, що…», «Варто зазначити…», «Слід пам'ятати, що…»,
  «Не можна не згадати…»
- «Коли йдеться про…», «Що стосується…»

**Summarizing:**
- «Таким чином,…», «Отже, можна зробити висновок…», «Підсумовуючи,…»,
  «На завершення,…», «Зрештою,…», «Як підсумок,…»

**False contrast / negative parallelism:**
- «Це не просто X — це Y», «Не лише X, а й Y», «Йдеться не про X, а про Y»
  → AI imitates depth. Say directly what you mean.
  If X is a real mistake the reader could make, the contrast stays:
  «Порівнюємо не красу першого екрана, а відповідність конкретним вимогам.»

**Pseudo-candour openers:**
- «Тепер чесно…», «Якщо чесно…», «Будьмо/будемо чесні…», «Скажу чесно…»,
  «Чесно про X…», «Один чесний нюанс…», «Не буду прикрашати…»
  → AI announces importance this way and fakes candour before a conclusion. Cut the
  opener, keep the thought itself.
  Keep it when it introduces a real admission of doubt, not a conclusion: «Чесно кажучи,
  не впевнений, що до того часу вистачить сил та інтересу до тріатлону.»

**Empty self-amplification (rating your own thought):**
- «висновок, який мені подобається…», «що мене особисто тішить…», «варто проговорити,
  бо це тонко…», «ми пішли далі…», «Запам'ятайте цю різницю…», «найважливіше, що треба
  зрозуміти…», «звертаю вашу особливу увагу…»
  → Cut the rating of the thought and the order to remember it. State the thing itself;
  readers will decide what matters to them.

**Hedging:**
- «Деякі можуть вважати…», «У певних випадках…», «Загалом кажучи…», «Як правило,…»,
  «Часто буває так, що…»
  → if there is no condition behind the phrase, replace it with a direct statement. If
  the condition can be named, name it: «Фактичні витрати залежать від інструмента й
  тарифу».

**Signposting:**
- «Давайте розглянемо…», «Розгляньмо детальніше…», «У цьому розділі ми…»,
  «Перейдімо до…» → just say it, don't announce it.
  In a personal story, a single promise to the reader is the author's habit: «Розкажу про свій шлях…»,
  «забігаючи наперед… До цього ще повернуся.» Keep it once; don't add more.

**Letter and chat artifacts:**
- «Сподіваюся, цей лист застане вас у доброму гуморі», «Дякую за ваше запитання!»,
  «Звісно!»/«Безумовно!» at the start, «Чи можу я ще чимось допомогти?»,
  «Як мовна модель…» → cut entirely.

---

## Г. WHAT TO ADD (so the text doesn't become dry officialese)

Removing clichés is half the job. Dry officialese is just as bad. Add what makes
technical text clear. In the Explainer register, without conversational markers, particles or
jokes. In the Personal register, keep the author's own particles, asides in brackets and
self-irony within the limits of the voice profile, and don't invent new ones:

1. **Active voice instead of the passive in -ся.** «рішення ухвалили» (not «було
   ухвалено»), «функцію викликають» (not «функція викликається»).

2. **Specifics from the available materials.** Instead of «нещодавнє дослідження»,
   which one. Instead of «багато людей», how many. Names, numbers, versions and
   examples come from the source or from the user.

3. **Cause and effect in full sentences.** Not just «X важливий», but *why* and *what
   follows from it*. This is the core of the explanatory style.

4. **Direct position and personal experience.** Say what works, what doesn't, and why.
   A short example from practice is fine, presented to the point, as in an article, not
   as an anecdote. Address the reader as a colleague: what to do and why, without
   rating their level.

5. **Natural Ukrainian conjunctions** instead of calqued and bureaucratic ones: адже,
   тож, втім, проте, зокрема, хоча. Don't overuse them as signposts.

---

## Д. EXAMPLES OF REAL EDITS (before → after)

Collected from real editing of educational text: the reference for how the techniques
in sections A–Г look in practice.

**"Candour" openers:**
- «Тепер чесно про межі — бо саме це вам і треба оцінити. По-перше…» →
  heading «Межі підходу» + straight to «По-перше…»
- «Один чесний нюанс, який варто проговорити, бо він тонкий.» →
  «Нюанс, який варто проговорити.»

**Invented imagery / triple negatives:**
- «…у git — а не в чатах, не в головах і не в нотатках на робочому столі.» →
  «…у git — а не в чатах.»
- «…протиотрута від спокуси завести зоопарк з десяти персонажів.» → cut.

**Empty self-amplification:**
- «Практичний висновок, який мені подобається своєю приземленістю:…» →
  «Практичний висновок:…»
- «У DevDigest ми пішли далі — наш рев'юер…» → «У DevDigest рев'юер…»
- «Запам'ятайте цю різницю — «заборонено» проти «неможливо»…» → cut.

**False contrast:**
- «Тут не зірка, а рівнорангова команда» → «Рівнорангова команда»

**Metaphorical/combat verbs → explanatory ones:**
- «Субагент б'є гниття контексту» → «Субагент намагається перемогти гниття контексту»
- «інший лік від context rot» → «інший варіант, як можна пофіксити context rot
  (протухання контексту)»
- «це жорстка стеля» → «це ліміт»
- «шумне копання» → «копання та пошук інформації»
- «ще один поверх» → «ще один шар»
- «Мінус — крихкість» → «Мінус — можливий брак контексту»
- «нарощувати принцип» → «притримуватися принципу»
- «Приміряйте трійцю на ваш DevDigest» → «Приміряйте цей підхід на DevDigest»

**Calques / barbarisms / slang → clean Ukrainian:**
- «спавнити власних субагентів» → «створювати власних субагентів»
- «не може породити нікого» → «не може створити жодного»
- «дискретну підзадачу» → «певну підзадачу»
- «гіпотетика» → «теорія»
- «у репо» → «у репозиторії»
- «паралельних шматків» → «паралельних підзадач»

**Staccato endings → a full sentence:**
- «…спускайтеся нижче. Дешевше і передбачуваніше.» → cut
- «крутиться в петлю, доки не зелено.» → «крутиться в петлю, доки тести не стануть
  зеленими.»

**Vague reference → a named thing:**
- «як те саме зроблено в Cursor» → «як реалізація агентів зроблена в Claude Code та в
  Cursor»

**Jargon image → what happened and what to do:**
- «Дизайн розлізся, тому повертаємось до попередньої версії.» → «Якщо правка погіршила
  результат, відновлюємо останню робочу версію та уточнюємо задачу.»
- «Зламалось те, що працювало.» → «Кожна нова правка може зачепити те, що вже
  працювало.»
- «Перегенерація — це лотерея. Відкат — це повернення до відомого стану.» → «Краще
  повернутися до перевіреної версії, ніж нашаровувати нові правки на невдалу.»
- «саме тут згорають ліміти» → «Так менше часу й кредитів іде на переробки.»
- «Далі, коли Lovable вже не справляється» → «Вибір залежить від задачі, доступу до
  коду, навичок команди та вимог до даних.»

**Total promise → real limits:**
- «Фраза «більше нічого не змінюй» захищає частини, які вже працюють.» → «Описуйте
  конкретну зміну, її межі та перевірку. Саме прохання «нічого іншого не змінюй» не
  замінює тестування.»
- «✓ готово, коли проходять усі тест-кейси» → «Є з чим порівняти результат і зрозуміло,
  що саме виправляти.»
- «Бази даних і входу немає.» → «Для інтерактивного макета не обов'язково одразу
  налаштовувати базу даних та корпоративний вхід.»
- «Якщо дві спроби виправити не допомогли, відкочуйтеся…» → «Якщо кілька послідовних
  правок тільки погіршують ситуацію, поверніться до перевіреної версії.»
- «Підключитися й подивитися дані можна після погодження.» → «Навіть доступ лише для
  читання до внутрішніх систем має бути дозволений і налаштований за правилами
  компанії.»

**Added or unconfirmed detail → what is known:**
- «Працює, навіть коли автор у відпустці» → «Рішення працює не лише завдяки своєму
  автору.»
- «Корпоративна ліцензія у вас є.» → cut, because availability wasn't verified for
  everyone.
- «Шаблон спеки на одну сторінку, сім розділів.» (the template has eight) → «шаблон
  короткої специфікації».

---

## Е. NUMBERS, HEADLINES AND LABELS (author's hard rules)

1. **Numbers are always digits, never words.** «3 демо», «8 тем», «2 варіанти», «1 PR», «5 дефектів»,
   «у 2 таблицях», including at the start of a sentence or a headline. ❌ «Вісім тем», «три прогони»,
   «двох таблицях», «один прохід» → ✅ «8 тем», «3 прогони», «2 таблицях», «1 прохід». Exceptions: fixed
   expressions where the word is not a quantity («одночасно», «однаковий», «один з одним», «ні один, ні
   інший» as a figure of speech).

2. **Headlines are concrete statements, not clever constructions.** Say plainly what the slide or section
   is about. ❌ «Вісім тем з програми W2 і де кожна сьогодні», «Ваші питання ведуть демо», «Три прогони на
   вашому коді, потім розбір цифр» → ✅ «Теми на сьогодні», «Демо», «3 демо, які розберемо». Avoid
   compound headlines glued with «і де…», «і як…», «потім…», and avoid headlines that sound like a slogan.

3. **No invented labels for things.** Don't coin a catchy name for a feature, step or approach
   («Компанія одним рядком», «режим B»). Name it by what it does, in the words the audience uses:
   «Об'єднання 2 записів однієї компанії з різних таблиць», «варіант 2: довша сесія бере більше задач».

4. **No time stamps on slides.** Don't put durations or schedule times («0:10 – 0:28», «Сьогодні · 2:30»)
   into slide copy unless the user asks for them.

5. **No clipped phrases: always say who does what.** A headline or card title that names a subject but drops
   the action is unreadable: the reader has to guess what the subject does. ❌ «Основна сесія сама», «Основна
   сесія робить усе сама», «Агент сам», «Смуги з implementer», «Spec, план, backlog» → ✅ «Один агент вносить
   зміну без субагентів», «Агент пише спеку й план і йде по backlog.md», «Окремий implementer на кожну
   частину». Never make bare «сам / сама / самостійно» the point of a phrase: name the action and what is
   left out instead («без спеки й субагентів»). Check every title: subject + verb + what. If a reader could
   ask «і що він робить?», rewrite it.

6. **Short terms everywhere.** Use the short working term the audience uses, not the long or formal one, in
   titles, body text and notes alike: «спека», not «spec-файл», «специфікація» or «файл специфікації»; «PR»,
   not «pull request». Introduce a short term through its full form once only if the audience may not know
   it. A short term never means a clipped sentence (rule 5): short words, complete phrases.

7. **Use the team's own working terms, not literal translations.** Don't translate workflow jargon into a
   Ukrainian word the audience never uses. ❌ «смуга» for *lane*, «рукостискання» for *handshake* →
   ✅ «етап (плану)», or keep the English term and gloss it once. If unsure which word the team uses, keep the
   original term.

---

## Process

1. **Read** the whole text, including notes, captions, the table of contents and
   embedded files. Mark clusters of signs (structure → phrases → words). Note for yourself
   the facts, numbers, names, quotes and degree of certainty that must stay.

   Always consult `references/language.md` (calques, syntax, orthography). For an audit, a
   draft and texts of several paragraphs or more, also read `references/patterns.md`. If the
   text is in a file and Python is available, run the skill's
   `python3 scripts/scan_ua.py FILE`. These are hints: check each one in context.
2. **Ask yourself:** "Why does this sound generated? How would a good technical article
   say it?"
3. **Rewrite** whole passages, not individual words:
   - break the structure (rhythm, summaries, filler, triads);
   - cut template phrases (section В) and marker words (section Б);
   - replace calques, explain English terms;
   - add clarity: cause and effect, specifics, active voice (section Г).
4. **Reread it mentally.** If "an article wouldn't say this" or you stumble, rewrite
   again. If it reads like a clear technical article, it's done.
5. **Check against the original.** For each changed claim, verify: has it become
   stronger, have new facts appeared, do numbers and names match, does the same content
   read the same everywhere (slide and notes, text and embedded file). Also check: could the
   text fit dozens of other topics unchanged, do neighbouring paragraphs repeat one thought, has
   a new template appeared. Do one control pass, and a second only if specific problems remain.
   Stop when the text is natural and accurate.

**Output:** only the rewritten text. No explanations, no list of edits, unless the user
separately asked to see the changes. The exception is facts that can't be confirmed:
list them briefly after the text so the author can check them.
