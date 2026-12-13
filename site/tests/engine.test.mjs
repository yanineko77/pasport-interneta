/* Тесты движка: node --test site/tests/  (без зависимостей, только node:test) */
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

const BASE = {
  surname: 'Емельянов', names: 'Кирилл Владимирович', dob: '2006-11-18',
  sex: 'М', country: 'RU', issueDate: '2026-12-13'
};

/* Правильные ответы на экзамен этого профиля. */
function answersFor(p, wrong = false) {
  const exam = E.buildExam(DATA, p);
  return exam.questions.map((q) => (wrong ? (q.c + 1) % 4 : q.c));
}
const withAnswers = (p) => ({ ...p, answers: answersFor(p) });

const PROFILE = withAnswers(BASE);

test('fnv1a и mulberry32 детерминированы и не зависят от платформы', () => {
  assert.equal(E.fnv1a('привет'), E.fnv1a('привет'));
  assert.notEqual(E.fnv1a('a'), E.fnv1a('b'));
  assert.equal(E.fnv1a(''), 2166136261);
  const a = E.makeRng('seed'), b = E.makeRng('seed'), c = E.makeRng('other');
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [c(), c(), c()]);
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
});

test('translit: кириллица, диакритика, мусор', () => {
  assert.equal(E.translit('Емельянов'), 'EMELIANOV');
  assert.equal(E.translit('Щербак'), 'SCHERBAK');
  assert.equal(E.translit('Кирилл-Владимир'), 'KIRILL<VLADIMIR');
  assert.equal(E.translit('Łukasz Żółć'), 'LUKASZ<ZOLC');
  assert.equal(E.translit('  Ёж 42 '), 'EZH<42');
  assert.match(E.translit('Иванов!!!'), /^IVANOV<*$/);
  assert.equal(E.translit(''), '');
  assert.equal(E.translit('Ivan Petrov'), 'IVAN<PETROV');
});

test('годы словами', () => {
  const cases = [[1, '1 год'], [2, '2 года'], [4, '4 года'], [5, '5 лет'], [11, '11 лет'],
                 [14, '14 лет'], [21, '21 год'], [22, '22 года'], [25, '25 лет'], [111, '111 лет']];
  for (const [n, want] of cases) assert.equal(E.yearsRu(n), want, n + ' лет');
  assert.equal(E.yearsEn(1), '1 year');
  assert.equal(E.yearsEn(14), '14 years');
});

test('балл → год вступления', () => {
  assert.equal(E.entryYear(8), 2012);
  assert.equal(E.entryYear(7), 2012);
  assert.equal(E.entryYear(6), 2014);
  assert.equal(E.entryYear(5), 2014);
  assert.equal(E.entryYear(4), 2018);
  assert.equal(E.entryYear(3), 2022);
  assert.equal(E.entryYear(2), null);
  assert.equal(E.entryYear(0), null);
});

test('экзамен: 8 вопросов, 4 общих + 4 страновых, без дублей, детерминированно', () => {
  const e1 = E.buildExam(DATA, BASE), e2 = E.buildExam(DATA, BASE);
  assert.equal(e1.questions.length, 8);
  assert.equal(e1.generalCount, 4);
  assert.equal(e1.countryCount, 4);
  assert.deepEqual(e1.questions.map((q) => q.id), e2.questions.map((q) => q.id));
  assert.equal(new Set(e1.questions.map((q) => q.id)).size, 8);
  const countryIds = new Set(DATA.quiz.ru.questions.map((q) => q.id));
  assert.equal(e1.questions.filter((q) => countryIds.has(q.id)).length, 4);
  for (const q of e1.questions) {
    assert.ok(q.q.ru && q.q.en, q.id + ': нет текста на двух языках');
    assert.equal(q.options.ru.length, 4);
    assert.equal(q.options.en.length, 4);
    assert.ok(q.c >= 0 && q.c <= 3);
  }
});

test('экзамен: неизвестная страна уходит в общий банк без дублей', () => {
  const e = E.buildExam(DATA, { ...BASE, country: 'ZZ' });
  assert.equal(e.questions.length, 8);
  assert.equal(e.countryIsDefault, true);
  assert.equal(new Set(e.questions.map((q) => q.id)).size, 8);
});

test('экзамен: другой профиль — другой набор, тот же профиль — тот же', () => {
  const a = E.buildExam(DATA, BASE).questions.map((q) => q.id);
  const b = E.buildExam(DATA, { ...BASE, surname: 'Иванов' }).questions.map((q) => q.id);
  const c = E.buildExam(DATA, { ...BASE, country: 'JP' }).questions.map((q) => q.id);
  assert.deepEqual(E.buildExam(DATA, BASE).questions.map((q) => q.id), a);
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('отбор фактов: окно, 4 страницы, не больше 4 штампов, без дублей, по годам', () => {
  for (const since of [2012, 2014, 2018, 2022]) {
    const sel = E.selectFacts(DATA, BASE, since);
    const flat = sel.pages.flatMap((p) => p.stamps);
    assert.equal(sel.pages.length, 4, 'since ' + since + ': страниц не 4');
    assert.equal(new Set(flat.map((f) => f.id)).size, flat.length, 'since ' + since + ': дубли');
    assert.ok(flat.length >= 4 && flat.length <= 16, 'since ' + since + ': ' + flat.length + ' штампов');
    for (const p of sel.pages) assert.ok(p.stamps.length <= 4);
    const years = flat.map((f) => f.year);
    assert.deepEqual(years, years.slice().sort((a, b) => a - b), 'since ' + since + ': не по годам');
    for (const p of sel.pages) {
      if (!p.stamps.length) continue;
      assert.ok(p.from <= p.to);
      assert.ok(p.era && p.era.label.ru, 'since ' + since + ': нет эпохи у страницы');
    }
  }
});

test('отбор фактов: факты вне окна не вытесняют факты окна', () => {
  const since = 2022;
  const sel = E.selectFacts(DATA, BASE, since);
  const years = sel.pages.flatMap((p) => p.stamps).map((f) => f.year);
  assert.ok(years.filter((y) => y >= since).length >= 1);
  assert.ok(years.every((y) => y >= since - 3), 'просочились годы: ' + years.filter((y) => y < since - 3));
});

test('отбор фактов: у страны свои факты, у неизвестной — общий пул', () => {
  const jp = E.selectFacts(DATA, { ...BASE, country: 'JP' }, 2012);
  const jpIds = new Set(DATA.pools.JP.facts.map((f) => f.id));
  assert.equal(jp.pool, 'JP');
  assert.ok(jp.pages.flatMap((p) => p.stamps).filter((f) => jpIds.has(f.id)).length >= 4);

  const zz = E.selectFacts(DATA, { ...BASE, country: 'ZZ' }, 2012);
  assert.equal(zz.pool, 'XX');
  const xxIds = new Set(DATA.pools.XX.facts.map((f) => f.id));
  assert.ok(zz.pages.flatMap((p) => p.stamps).every((f) => xxIds.has(f.id)));
});

test('отбор фактов детерминирован', () => {
  const a = E.selectFacts(DATA, BASE, 2012), b = E.selectFacts(DATA, BASE, 2012);
  assert.deepEqual(a.pages.flatMap((p) => p.stamps.map((f) => f.id)),
                   b.pages.flatMap((p) => p.stamps.map((f) => f.id)));
});

test('номер документа: тот же профиль — тот же номер, разные профили — разные', () => {
  const a = E.docNumber(PROFILE, 2012, PROFILE.answers);
  assert.equal(a, E.docNumber(PROFILE, 2012, PROFILE.answers));
  assert.match(a, /^ИНТ-2012-[0-9A-Z]{2}RU$/);
  const others = [
    { ...PROFILE, surname: 'Иванов' },
    { ...PROFILE, names: 'Пётр' },
    { ...PROFILE, dob: '1999-01-01' },
    { ...PROFILE, country: 'US' }
  ].map((p) => E.docNumber(p, 2012, p.answers));
  assert.equal(new Set([a, ...others]).size, 5, 'номера совпали: ' + [a, ...others].join(' '));
  assert.notEqual(E.docNumber(PROFILE, 2012, [1, 1, 1, 1, 1, 1, 1, 1]), a, 'ответы не влияют на номер');
});

test('MRZ: две строки по 44 символа, только латиница', () => {
  const [l1, l2] = E.mrzLines(PROFILE, 2012, PROFILE.answers, '2026-12-13');
  assert.equal(l1.length, 44);
  assert.equal(l2.length, 44);
  assert.match(l1, /^P<INTEMELIANOV<<KIRILL<VLADIMIROVICH/);
  assert.match(l2, /^INT2012</);
  assert.ok(/^[A-Z0-9<]+$/.test(l1) && /^[A-Z0-9<]+$/.test(l2), l1 + ' / ' + l2);
  assert.ok(l2.includes('061118M'), 'в MRZ нет даты рождения и пола: ' + l2);
  assert.ok(l2.includes('361213'), 'в MRZ нет срока действия: ' + l2);
});

test('MRZ не падает на эмодзи и азиатских именах', () => {
  const p = { ...BASE, surname: '王', names: '小明 🚀', dob: '' };
  const [l1, l2] = E.mrzLines(p, 2022, [0, 0, 0, 0, 0, 0, 0, 0], '2026-12-13');
  for (const line of [l1, l2]) {
    assert.equal(line.length, 44);
    assert.ok(/^[A-Z0-9<]+$/.test(line), line);
  }
  assert.match(l1, /^P<INT/);
});

test('выдача: провал ниже порога, успех — со всеми полями', () => {
  const failing = { ...BASE, answers: answersFor(BASE, true) };
  const bad = E.issue(DATA, failing, 'ru');
  assert.equal(bad.ok, false);
  assert.ok(bad.score < E.MIN_SCORE, 'score=' + bad.score);

  const good = E.issue(DATA, PROFILE, 'ru');
  assert.equal(good.ok, true);
  assert.equal(good.score, 8);
  assert.equal(good.since, 2012);
  assert.equal(good.yearsOnline, 14);
  for (const key of ['SURNAME', 'GIVEN_NAMES', 'DOB', 'SEX', 'ONLINE_SINCE', 'SCORE',
                     'DOC_NUMBER', 'MRZ', 'YEARS_RU', 'YEARS_RU_UPPER', 'YEARS_EN',
                     'YEARS_EN_UPPER', 'COUNTRY', 'ISSUE_DATE', 'EXPIRY_DATE',
                     'EPOCH_1', 'EPOCH_2', 'EPOCH_3', 'EPOCH_4']) {
    assert.ok(good.values[key] && String(good.values[key]).length, 'пустое значение ' + key);
  }
  assert.equal(good.values.DOB, '18.11.2006');
  assert.equal(good.values.ISSUE_DATE, '13.12.2026');
  assert.equal(good.expiryDate, '2036-12-13');
  assert.equal(good.values.YEARS_RU, '14 лет');
  assert.equal(good.values.YEARS_RU_UPPER, '14 ЛЕТ');
});

test('шаблоны: 4 профиля → 4 разных паспорта, плейсхолдеров нет, страниц 9', () => {
  const profiles = [
    PROFILE,
    withAnswers({ ...BASE, surname: 'Иванов', names: 'Пётр', dob: '1999-05-05', country: 'US' }),
    withAnswers({ ...BASE, surname: 'Silva', names: 'Ana', dob: '1985-03-01', sex: 'Ж', country: 'BR' }),
    withAnswers({ ...BASE, surname: '王', names: '小明', dob: '2001-09-09', country: 'ZZ' })
  ];
  const numbers = new Set();
  for (const p of profiles) {
    for (const lang of ['ru', 'en']) {
      const res = E.renderPassport(TEMPLATES, DATA, p, lang);
      assert.equal(res.ok, true, p.surname + ': экзамен не сдан');
      assert.ok(!res.html.includes('{{'), p.surname + '/' + lang + ': остались плейсхолдеры');
      const pages = res.html.match(/class="page[ "]/g) || [];
      assert.equal(pages.length, 9, p.surname + '/' + lang + ': страниц ' + pages.length);
      assert.ok(res.html.includes(res.number), p.surname + ': номер не попал в документ');
    }
    numbers.add(E.issue(DATA, p, 'ru').number);
  }
  assert.equal(numbers.size, 4, 'номера не уникальны: ' + [...numbers].join(' '));
});

test('шаблоны: страницы эпох несут штампы из пула страны', () => {
  const res = E.renderPassport(TEMPLATES, DATA, PROFILE, 'ru');
  assert.equal(res.ok, true);
  const ids = res.pages.flatMap((p) => p.stamps.map((f) => f.id));
  assert.ok(ids.length >= 4);
  assert.ok(res.html.includes('class="stamp"'));
  for (const id of ids) {
    const fact = DATA.pools.RU.facts.concat(DATA.pools.XX.facts).find((f) => f.id === id);
    assert.ok(fact, 'штампа ' + id + ' нет в данных');
    assert.ok(res.html.includes(E.escapeHtml(E.clip(fact.title.ru, 34).toUpperCase())), 'штамп ' + id + ' не отрисован');
  }
});

test('fillTemplate ругается на незаполненный плейсхолдер', () => {
  assert.equal(E.fillTemplate('a {{X}} b', { X: '1' }), 'a 1 b');
  assert.throws(() => E.fillTemplate('a {{Y}} b', { X: '1' }), /unfilled placeholders: \{\{Y\}\}/);
});

test('выдача не зависит от порядка вопросов в банке', () => {
  const swapped = JSON.parse(JSON.stringify(DATA));
  swapped.quiz.ru.questions.reverse();
  swapped.quiz['default'].questions.reverse();
  const a = E.issue(DATA, PROFILE, 'ru'), b = E.issue(swapped, PROFILE, 'ru');
  assert.equal(a.number, b.number);
  assert.deepEqual(a.questions.map((q) => q.id), b.questions.map((q) => q.id));
  assert.deepEqual(a.pages.flatMap((p) => p.stamps.map((f) => f.id)),
                   b.pages.flatMap((p) => p.stamps.map((f) => f.id)));
});

test('выдача не зависит от порядка фактов в пуле', () => {
  const swapped = JSON.parse(JSON.stringify(DATA));
  swapped.pools.RU.facts.reverse();
  const a = E.issue(DATA, PROFILE, 'ru'), b = E.issue(swapped, PROFILE, 'ru');
  assert.deepEqual(a.pages.flatMap((p) => p.stamps.map((f) => f.id)),
                   b.pages.flatMap((p) => p.stamps.map((f) => f.id)));
});

test('год знакомства: указанный человеком главнее балла, вне диапазона — игнорируется', () => {
  const given = E.issue(DATA, { ...PROFILE, since: 2015 }, 'ru');
  assert.equal(given.ok, true);
  assert.equal(given.since, 2015);
  assert.equal(given.yearsOnline, DATA.current_year - 2015);

  for (const bad of [1980, 2030, 0, -1, 'abc']) {
    const res = E.issue(DATA, { ...PROFILE, since: bad }, 'ru');
    assert.equal(res.ok, true, 'since=' + bad + ' сломал выдачу');
    assert.equal(res.since, 2012, 'since=' + bad + ' не откатился к баллу');
  }

  const noExam = { ...BASE, since: 2015, answers: answersFor(BASE, true) };
  assert.equal(E.issue(DATA, noExam, 'ru').ok, false, 'указанный год отменил экзамен');
});
