# Plan: passport-issuing website (v2 idea)

Status: **idea only, no code yet.** Recorded 11.12.2026 from the user:
"можно дальше развить в виде сайта для выдачи паспорта после прохождения
экзаменов".

## Core flow

1. Landing in the same bare-HTML 2000s style (blue, Times, tables).
2. Exam/quiz: questions about Internet history, old forums, memes,
   vanished platforms and corporations. Starting year inferred from
   which eras the visitor recognizes — or chosen explicitly.
3. Result → personalized passport generated from the existing HTML
   templates (`pasport.html`, `pasport_ru.html`): substitute name,
   "online since" year, stamp pages by passed topics, document number.
4. Download as PDF. Optional public verification page by document number.

## Constraints already decided

- Two languages: EN and RU complete, no mixing.
- Visual system fixed by v1: cover blue `#0004e2`, white serif, globe
  from `global.png`, inside = old HTML. Do not redesign the look.
- Document is explicitly artistic — avoid anything that implies legal
  identity, border crossing, or a real state authority.

## Technical notes for later

- Templating: keep the HTML+CSS working as-is; generate the personal
  copy by string substitution or a small Jinja layer, then print to PDF
  with headless Chrome / CDP `Page.printToPDF` at `88×125 mm`, margins 0.
- Reuse the pypdf metadata rewrite from the v1 build step.
- Verification numbers must be deterministic and unique; no backend
  needed for a purely downloadable artifact, a backend only if a public
  registry page is added.
- Host: chosen when the site is actually built; v1 passport itself is
  local-only so far.
