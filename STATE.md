# STATE — Паспорт гражданина Интернета

Last updated: 2026-12-11

## Done (v1, 11.12.2026)

- Two finished 9-page passport PDFs (EN + RU), 88×125 mm print-ready.
- Cover matches the supplied reference: bright blue `#0004e2`, white
  serif, globe-with-nodes emblem cut from the reference itself
  (`global.png`, transparent bg, antialiased edges).
- Inside: bare-HTML 2000s style (table layouts, `#000080` header rows,
  Courier MRZ, groove rules, "best viewed 800x600", blink accents).
- Removed at user's request: the strange "WELCOME" first page and the
  whole guestbook section. Online-since year changed 2010 → **2012**
  everywhere (age-appropriate), 14 years of residence.
- Verified programmatically: no element overflows page bounds;
  EN PDF contains 0 Cyrillic chars; RU PDF latin only in `GPT`.

## Next idea (user, 11.12.2026) — develop into a website

**A site that issues a Citizen-of-the-Internet passport after passing
an exam.** Concept: a visitor takes a quiz/exam about Internet history,
memes, forums, platforms and corporations; on passing, the site
generates his personal passport (name, "online since" year, stamp pages
based on what he demonstrated) as a downloadable PDF — and possibly a
verifiable page/number.

## Alpha site (built 11.12.2026)

Static site at `site/`: 8-question exam in RU/EN, script substitutes data
into the finished HTML templates via `{{PLACEHOLDERS}}`, no LLM and no
backend. Result is shown in an iframe with download/print buttons.
Verified end-to-end in a browser: RU 8/8 → `ИНТ-2012-C5US`, EN 8/8 →
`INT-2012-115M`, fail path rejects <3 correct. `site/README.md` has
run instructions; `site/examples/` holds a sample issued passport.

Hosted 11.12.2026 at https://passport.87-251-76-226.sslip.io/ (nginx,
`/srv/passport-site`, Let's Encrypt TLS to 11.03.2027, noindex). Live browser test:
8/8 → `ИНТ-2012-1K2M`, 9-page passport generated, no placeholders.
Deploy script: `site/scripts/deploy.sh`.
Handoff package for the laptop bot: `handoff/паспорт-гражданина-интернета/`
(and `паспорт-гражданина-интернета-handoff.zip`); start with `HANDOFF.md`.
Verified: zip integrity, template regeneration and all site files served 200
from the handoff copy.
Still to do: more questions, public verification by number, real domain.
