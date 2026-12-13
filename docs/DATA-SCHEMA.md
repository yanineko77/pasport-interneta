# СХЕМА ДАННЫХ

Версия: черновик 1 · 13.12.2026
Всё, что подбирается в паспорт, лежит в `data/` как JSON и проверяется `tools/validate-data.py` в CI.
Логика выдачи не содержит текстов фактов — только алгоритм.

---

## 1. `data/countries/index.json`

```json
{
  "version": 1,
  "default": "global",
  "countries": [
    { "code": "RU", "file": "ru.json", "name": { "ru": "Россия", "en": "Russia" },
      "quiz": "ru.json", "available": true },
    { "code": "XX", "file": "global.json", "name": { "ru": "Другая страна", "en": "Other country" },
      "quiz": "default.json", "available": true }
  ]
}
```

Правила: `code` — ISO-3166 alpha-2 или `XX` для общего пула; `file` — относительно `data/countries/`;
`quiz` — относительно `data/quiz/`; список сортируется по алфавиту локали, `XX` всегда последний.

---

## 2. `data/countries/<code>.json` — пул фактов

```json
{
  "code": "RU",
  "name": { "ru": "Россия", "en": "Russia" },
  "window": { "from": 1988, "to": 2026 },
  "facts": [
    {
      "id": "ru-1998-icq",
      "year": 1998,
      "era": "dial-up",
      "title": { "ru": "ICQ в каждом интернет-кафе", "en": "ICQ in every internet cafe" },
      "blurb": {
        "ru": "Номер в шесть-девять цифр стал первым сетевым паспортом: по нему находили друг друга в реале.",
        "en": "A six-to-nine digit number became the first online passport people exchanged in real life."
      },
      "tags": ["messengers"],
      "source": "https://example.org/icq-history",
      "weight": 2,
      "primary": false
    }
  ]
}
```

### Поля факта

| Поле | Тип | Обязательно | Правила |
|---|---|---|---|
| `id` | string | да | `^[a-z]{2}-\d{4}-[a-z0-9-]+$`, уникален во всём проекте |
| `year` | int | да | в пределах `window`, не в будущем относительно `CURRENT_YEAR` |
| `era` | enum | да | `pioneers` \| `dial-up` \| `forums` \| `social` \| `mobile` \| `ai` |
| `title` | {ru,en} | да | ≤ 60 символов на язык |
| `blurb` | {ru,en} | да | 100–180 символов на язык, без «революционных» клише |
| `tags` | string[] | да | 1–4 из закрытого списка (ниже) |
| `source` | string | да | реальный URL (Википедия/пресс-релиз/агентство), проверяется глазом, не автоматом |
| `weight` | int 1–3 | да | 3 — обязательный к показу, 1 — «если осталось место» |
| `primary` | bool | нет | `true` — «якорный» факт страны (не более 3 на страну) |

### Закрытый список тегов

`social`, `search`, `messengers`, `memes`, `video`, `games`, `piracy`, `regulation`, `mobile`,
`ai`, `hardware`, `domains`, `payments`, `culture`.

Тег — основа для «виз» и штампов: показали человеку 3 факта с тегом `memes` → штамп «мемолог».

### Требования к пулу страны

- окно покрыто: нет пропусков > 6 лет между соседними фактами (при 190 фактах на 12 пулов средний шаг
  ~2,5 года; больше 6 лет — сигнал, что пул редкий и человек увидит дыру в собственной биографии);
- ≥ 1 факт в эпохах `social`, `mobile`, `ai` (если страна существовала в эти годы);
- ≤ 3 факта с `weight: 3`;
- ни одного факта позже `CURRENT_YEAR` — сверяется автоматически.

---

## 3. `data/eras.json`

```json
{
  "current_year": 2026,
  "eras": [
    { "id": "pioneers", "from": 1988, "to": 1996,
      "label": { "ru": "Первопроходцы", "en": "Pioneers" },
      "hint": { "ru": "Было слышно, как поёт модем.", "en": "You could hear the modem sing." } },
    { "id": "dial-up", "from": 1997, "to": 2003, "label": { "ru": "Диалап", "en": "Dial-up" } },
    { "id": "forums",   "from": 2004, "to": 2009, "label": { "ru": "Форумы и ADSL", "en": "Forums & DSL" } },
    { "id": "social",   "from": 2010, "to": 2015, "label": { "ru": "Соцсети", "en": "Social networks" } },
    { "id": "mobile",   "from": 2016, "to": 2021, "label": { "ru": "Мобильный интернет", "en": "Mobile internet" } },
    { "id": "ai",       "from": 2022, "to": 2026, "label": { "ru": "Эпоха ИИ", "en": "AI era" } }
  ]
}
```

Границы эпох не пересекаются, покрывают окно целиком, `to` последней = `current_year`.

---

## 4. `data/quiz/<name>.json` — экзамен

```json
{
  "version": 1,
  "time_limit": null,
  "questions": [
    {
      "id": "q-ru-2012",
      "q": { "ru": "Что было главным на русскоязычном сайте в 2012 году?",
             "en": "What dominated the Russian-language web in 2012?" },
      "options": { "ru": ["Стена, музыка и статусы", "Истории с истекающим сроком",
                          "Короткие вертикальные видео", "Государственный мессенджер"],
                   "en": ["Wall, music and statuses", "Stories that expire",
                          "Short vertical videos", "A state messenger"] },
      "c": 0,
      "why": { "ru": "ВКонтакте был стеной, музыкой и статусами.", "en": "VK was a wall, music and statuses." },
      "tags": ["social"]
    }
  ]
}
```

- ровно 8 вопросов в выдаче (из пула можно больше — берём seeded-выборку 8);
- `c` — индекс правильного в `options` (одинаковый для всех языков);
- дистракторы — правдоподобные, не абсурдные; никаких «все ответы верны».

---

## 5. Профиль и результат (только в памяти)

```js
{ surname: "Емельянов", names: "Кирилл", dob: "2006-11-18", sex: "М",
  country: "RU", since: 2012, lang: "ru", answers: [0,0,0,0,0,0,0,0] }
```

Производные (не сохраняются, живут до закрытия вкладки):

```js
{ score: 8, entryYear: 2012, era: "social", yearsOnline: 14,
  number: "ИНТ-2012-C5US", mrzLines: ["P<...", "..."], stamps: ["мемолог", "диалап-выживший"] }
```

---

## 6. Правила отбора (детерминизм)

1. `since` — год вступления; берём факты с `year >= since`, плюс не более 1 «контекстного» факта
   на 1–3 года раньше, если эпоха иначе осталась бы пустой.
2. Факты сортируются по году, затем по `weight` (убыв.), затем по `id`.
3. Рандомизация — только через `mulberry32(fnv1a(seed))`, где
   `seed = surname + since + country + answers.join("")`. Никаких `Math.random()`.
4. Квоты на страницу задаются раскладкой (см. `PRINT-SPEC.md`), а не данными.
5. Один и тот же профиль → один и тот же набор фактов и тот же номер документа. Всегда.
