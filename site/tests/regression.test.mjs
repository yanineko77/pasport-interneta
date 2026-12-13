/* Регресс-снимок P8-2: 10 фиксированных профилей с ожидаемыми номерами и числом штампов.
   Смысл: правки данных/движка не должны молча менять выдачу. Если значения изменились
   ОСОЗНАННО — обнови снимок в этом файле и объясни причину в коммите.
   Запуск: node --test site/tests/*.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadData() {
  const j = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
  const erasDoc = j('data/eras.json');
  const index = j('data/countries/index.json');
  const pools = {};
  for (const c of index.countries) {
    if (!pools[c.code]) pools[c.code] = j('data/countries/' + c.file);
  }
  if (!pools.XX) pools.XX = j('data/countries/global.json');
  const quiz = {};
  for (const f of readdirSync(path.join(ROOT, 'data/quiz'))) {
    if (!f.endsWith('.json')) continue;
    quiz[f.replace(/\.json$/, '')] = j('data/quiz/' + f);
  }
  return { current_year: erasDoc.current_year, eras: erasDoc.eras, countries: index.countries, pools, quiz };
}

const DATA = loadData();
const TEMPLATES = {
  ru: readFileSync(path.join(ROOT, 'site/template-ru.html'), 'utf8'),
  en: readFileSync(path.join(ROOT, 'site/template-en.html'), 'utf8')
};

/* Снимок от 2026-12-13 (issueDate зафиксирован во всех профилях). */
const SNAPSHOT = [
  { label: 'RU/2012/ru', profile: { surname: 'Емельянов', names: 'Кирилл Владимирович', dob: '2006-11-18', sex: 'М', country: 'RU', since: 2012 }, lang: 'ru', number: 'ИНТ-2012-06RU', stamps: 12, since: 2012, years: 14 },
  { label: 'US/1999/en', profile: { surname: 'Smith', names: 'John', dob: '1990-05-04', sex: 'M', country: 'US', since: 1999 }, lang: 'en', number: 'ИНТ-1999-WUUS', stamps: 16, since: 1999, years: 27 },
  { label: 'JP/2020/ru', profile: { surname: 'Танака', names: 'Кэн', dob: '2001-03-03', sex: 'М', country: 'JP', since: 2020 }, lang: 'ru', number: 'ИНТ-2020-F1JP', stamps: 5, since: 2020, years: 6 },
  { label: 'CN/2015/en', profile: { surname: 'Ван', names: 'Сяомин', dob: '1998-07-07', sex: 'Ж', country: 'CN', since: 2015 }, lang: 'en', number: 'ИНТ-2015-VXCN', stamps: 7, since: 2015, years: 11 },
  { label: 'DE/2005/en', profile: { surname: 'Müller', names: 'Hans', dob: '1985-01-01', sex: 'M', country: 'DE', since: 2005 }, lang: 'en', number: 'ИНТ-2005-FDDE', stamps: 16, since: 2005, years: 21 },
  { label: 'UA/2010/ru', profile: { surname: 'Шевченко', names: 'Ольга', dob: '2000-09-09', sex: 'Ж', country: 'UA', since: 2010 }, lang: 'ru', number: 'ИНТ-2010-G8UA', stamps: 12, since: 2010, years: 16 },
  { label: 'KZ/2018/ru', profile: { surname: 'Нурланов', names: 'Ерлан', dob: '1999-12-31', sex: 'М', country: 'KZ', since: 2018 }, lang: 'ru', number: 'ИНТ-2018-CQKZ', stamps: 4, since: 2018, years: 8 },
  { label: 'BR/2008/en', profile: { surname: 'Silva', names: 'Maria', dob: '1995-06-15', sex: 'F', country: 'BR', since: 2008 }, lang: 'en', number: 'ИНТ-2008-SJBR', stamps: 15, since: 2008, years: 18 },
  { label: 'IN/2021/en', profile: { surname: 'Sharma', names: 'Priya', dob: '2003-02-20', sex: 'F', country: 'IN', since: 2021 }, lang: 'en', number: 'ИНТ-2021-SUIN', stamps: 4, since: 2021, years: 5 },
  { label: 'XX/1995/en', profile: { surname: 'Unknown', names: 'Person', dob: '1970-01-01', sex: 'M', country: 'XX', since: 1995 }, lang: 'en', number: 'ИНТ-1995-OBXX', stamps: 12, since: 1995, years: 31 }
];

for (const s of SNAPSHOT) {
  test(`снимок ${s.label}: номер, штампы, годы неизменны`, () => {
    const p = { ...s.profile, issueDate: '2026-12-13' };
    const answers = E.buildExam(DATA, p).questions.map((q) => q.c);
    const r = E.renderPassport(TEMPLATES, DATA, { ...p, answers }, s.lang);
    assert.equal(r.ok, true, `${s.label}: выдача отказала`);
    assert.equal(r.number, s.number, `${s.label}: номер`);
    assert.equal(r.pages.flatMap((x) => x.stamps).length, s.stamps, `${s.label}: штампы`);
    assert.equal(r.since, s.since, `${s.label}: since`);
    assert.equal(r.yearsOnline, s.years, `${s.label}: годы онлайн`);
    assert.equal(r.score, 8, `${s.label}: балл`);
    assert.ok(!r.html.includes('{{'), `${s.label}: плейсхолдеры`);
  });
}

test('снимок: повторный прогон даёт тот же номер (детерминизм)', () => {
  const s = SNAPSHOT[0];
  const p = { ...s.profile, issueDate: '2026-12-13' };
  const answers = E.buildExam(DATA, p).questions.map((q) => q.c);
  const a = E.renderPassport(TEMPLATES, DATA, { ...p, answers }, s.lang);
  const b = E.renderPassport(TEMPLATES, DATA, { ...p, answers }, s.lang);
  assert.equal(a.number, b.number);
  assert.equal(a.html, b.html);
});
