/* engine.js — движок выдачи паспорта гражданина Интернета.
 *
 * Чистый модуль: никакого DOM, fetch, Date.now по умолчанию и Math.random.
 * Работает и в браузере (window.PassportEngine), и в Node (require('./engine.js')).
 *
 * Всё, что движок делает, — функции от (данные, профиль): один профиль всегда даёт
 * один и тот же экзамен, тот же набор фактов и тот же номер документа.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PassportEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '0.2.0';

  /* ===== детерминированная случайность ===== */

  function fnv1a(str) {
    var h = 2166136261;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seedStr) { return mulberry32(fnv1a(seedStr)); }

  function shuffled(list, rng) {
    var a = list.slice(), i, j, tmp;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rng() * (i + 1));
      tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function pick(list, k, rng) { return shuffled(list, rng).slice(0, Math.max(0, k)); }

  function hash36(seedStr, len) {
    var n = fnv1a(seedStr), out = '', digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (var i = 0; i < len; i++) { out += digits[n % 36]; n = Math.floor(n / 36); }
    return out;
  }

  /* ===== текст ===== */

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* Кириллица → латиница для MRZ (ICAO-подобная таблица, без диакритики). */
  var TRANSLIT = {
    'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'E', 'Ж': 'ZH',
    'З': 'Z', 'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O',
    'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F', 'Х': 'KH', 'Ц': 'TS',
    'Ч': 'CH', 'Ш': 'SH', 'Щ': 'SCH', 'Ъ': 'IE', 'Ы': 'Y', 'Ь': '', 'Э': 'E', 'Ю': 'IU',
    'Я': 'IA', 'Є': 'IE', 'І': 'I', 'Ї': 'I', 'Ґ': 'G',
    'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N', 'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
    'Ä': 'AE', 'Ö': 'OE', 'Ü': 'UE', 'ß': 'SS', 'Ç': 'C', 'É': 'E', 'È': 'E', 'Ê': 'E',
    'À': 'A', 'Î': 'I', 'Ï': 'I', 'Ô': 'O', 'Ù': 'U', 'Û': 'U', 'Œ': 'OE', 'Æ': 'AE',
    'Ã': 'A', 'Õ': 'O', 'Á': 'A', 'Í': 'I', 'Ú': 'U', 'Ñ': 'N', 'Â': 'A', 'Ê': 'E'
  };

  function translit(str) {
    var upper = String(str == null ? '' : str).toUpperCase(), out = '';
    for (var i = 0; i < upper.length; i++) {
      var ch = upper[i];
      out += TRANSLIT.hasOwnProperty(ch) ? TRANSLIT[ch] : ch;
    }
    return out.replace(/[^A-Z0-9]+/g, '<').replace(/^<+|<+$/g, '');
  }

  /* «КИРИЛЛ ВЛАДИМИРОВИЧ» → «КИРИЛЛ<ВЛАДИМИРОВИЧ»: пробелы уже стали '<'. */
  function mrzName(str) { return translit(str); }

  function padRight(str, len, fill) {
    str = String(str);
    fill = fill || '<';
    while (str.length < len) str += fill;
    return str.slice(0, len);
  }

  function yearsRu(n) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' год';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' года';
    return n + ' лет';
  }

  function yearsEn(n) { return n + (n === 1 ? ' year' : ' years'); }

  function clip(str, max) {
    str = String(str == null ? '' : str).trim();
    if (str.length <= max) return str;
    var cut = str.slice(0, max - 1);
    var space = cut.lastIndexOf(' ');
    if (space > max * 0.6) cut = cut.slice(0, space);
    return cut.replace(/[ ,.;:—-]+$/, '') + '…';
  }

  /* ===== даты ===== */

  function parseIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3] };
  }

  function fmtDots(iso) {
    var p = parseIso(iso);
    return p ? pad2(p.d) + '.' + pad2(p.m) + '.' + p.y : '—';
  }

  function fmtCompact(iso) {
    var p = parseIso(iso);
    return p ? String(p.y) + pad2(p.m) + pad2(p.d) : '00000000';
  }

  function fmtMrzDate(iso) {
    var p = parseIso(iso);
    return p ? pad2(p.y % 100) + pad2(p.m) + pad2(p.d) : '000000';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function addYears(iso, years) {
    var p = parseIso(iso);
    if (!p) return '';
    return String(p.y + years) + '-' + pad2(p.m) + '-' + pad2(p.d);
  }

  /* ===== экзамен ===== */

  function examSeed(profile) {
    return [profile.surname, profile.names, profile.dob || '', profile.country || 'XX']
      .join('|').toLowerCase();
  }

  /* 8 вопросов = 4 общих + 4 страновых, перемешанных детерминированно (§4.1 DATA-SCHEMA). */
  function buildExam(data, profile) {
    var rng = makeRng(examSeed(profile));
    var cc = (profile.country || 'XX').toLowerCase();
    /* Банк сортируем по id: порядок вопросов в файле не должен влиять на выдачу. */
    var byId = function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; };
    var generalBank = (data.quiz['default'] || data.quiz.default || { questions: [] }).questions.slice().sort(byId);
    var countryBank = (data.quiz[cc] || data.quiz['default'] || data.quiz.default || { questions: [] }).questions.slice().sort(byId);
    var countryIsDefault = !data.quiz[cc];

    var general = pick(generalBank, 4, rng);
    var taken = {};
    general.forEach(function (q) { taken[q.id] = true; });
    var countryPool = countryBank.filter(function (q) { return !taken[q.id]; });
    var country = pick(countryPool, 4, rng);

    var all = shuffled(general.concat(country), rng);
    return {
      questions: all,
      generalCount: general.length,
      countryCount: country.length,
      countryIsDefault: countryIsDefault
    };
  }

  function grade(answers, questions) {
    var score = 0;
    for (var i = 0; i < questions.length; i++) {
      if (Number(answers[i]) === Number(questions[i].c)) score++;
    }
    return score;
  }

  var MIN_SCORE = 3;

  /* Балл → год вступления: чем лучше помнишь, тем раньше ты в сети (контракт v1). */
  function entryYear(score) {
    if (score >= 7) return 2012;
    if (score >= 5) return 2014;
    if (score >= 4) return 2018;
    if (score >= MIN_SCORE) return 2022;
    return null;
  }

  var EARLIEST_YEAR = 1988;

  /* Год вступления: если человек его указал — верим человеку, иначе решает экзамен. */
  function resolveSince(profile, score, currentYear) {
    var y = Number(profile && profile.since);
    if (y && y >= EARLIEST_YEAR && y <= currentYear) return Math.floor(y);
    return entryYear(score);
  }

  /* ===== отбор фактов ===== */

  function sortFacts(list) {
    return list.slice().sort(function (a, b) {
      if (a.year !== b.year) return a.year - b.year;
      var wa = a.weight == null ? 0 : a.weight, wb = b.weight == null ? 0 : b.weight;
      if (wb !== wa) return wb - wa;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }

  function eraOf(data, year) {
    var eras = data.eras || [];
    for (var i = 0; i < eras.length; i++) {
      if (year >= eras[i].from && year <= eras[i].to) return eras[i];
    }
    return eras.length ? (year < eras[0].from ? eras[0] : eras[eras.length - 1]) : null;
  }

  var STAMPS_PER_PAGE = 4;
  var EPOCH_PAGES = 4;
  var MAX_STAMPS = STAMPS_PER_PAGE * EPOCH_PAGES;      // 16
  var MIN_STAMPS = EPOCH_PAGES;                        // хотя бы по штампу на страницу

  /* Раскладка: до 16 фактов на 4 страницы.
   * 1) факты своего пула в окне [since, currentYear] — основной материал;
   * 2) мало — добираем из общего пула в том же окне;
   * 3) совсем мало (< 4) — контекстные факты ближайших лет, чтобы на каждой странице был штамп.
   * Факты вне окна никогда не вытесняют факты окна: их ровно столько, сколько нужно до четырёх. */
  function selectFacts(data, profile, since) {
    var currentYear = data.current_year || 2026;
    var cc = (profile.country || 'XX').toUpperCase();
    var poolKey = data.pools[cc] ? cc : 'XX';
    var pool = (data.pools[poolKey] || { facts: [] }).facts || [];
    var globalPool = (data.pools.XX || { facts: [] }).facts || [];

    var chosen = [], seen = {};
    function add(list, limit) {
      for (var i = 0; i < list.length && chosen.length < limit; i++) {
        if (!seen[list[i].id]) { seen[list[i].id] = true; chosen.push(list[i]); }
      }
    }
    function inWindow(f) { return f.year >= since && f.year <= currentYear; }
    function distance(f) { return f.year < since ? since - f.year : Math.max(0, f.year - currentYear); }
    function byDistance(a, b) {
      var d = distance(a) - distance(b);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    }

    add(sortFacts(pool.filter(inWindow)), MAX_STAMPS);
    if (chosen.length < MAX_STAMPS) add(sortFacts(globalPool.filter(inWindow)), MAX_STAMPS);
    if (chosen.length < MIN_STAMPS) {
      add(sortFacts(pool.filter(function (f) { return !inWindow(f); })).sort(byDistance), MIN_STAMPS);
    }
    if (chosen.length < MIN_STAMPS) {
      add(sortFacts(globalPool).sort(byDistance), MIN_STAMPS);
    }

    chosen = sortFacts(chosen);

    /* 4 страницы: делим по годам на равные куски, не больше 4 штампов в каждом. */
    var pages = [], n = chosen.length;
    if (n === 0) {
      for (var e = 0; e < EPOCH_PAGES; e++) pages.push({ stamps: [], era: eraOf(data, currentYear) });
    } else {
      var groups = Math.min(EPOCH_PAGES, n);
      var size = Math.ceil(n / groups);
      for (var g = 0; g < groups; g++) {
        var slice = chosen.slice(g * size, (g + 1) * size);
        if (!slice.length) continue;
        pages.push({ stamps: slice, era: null });
      }
      while (pages.length < EPOCH_PAGES) {
        /* истории мало — дополняем пустыми эпохами, чтобы книжечка не стала тоньше контракта */
        pages.push({ stamps: [], era: null });
      }
      /* пересобираем ровно 4 страницы, если кусков получилось больше четырёх */
      if (pages.length > EPOCH_PAGES) {
        var flat = [];
        pages.forEach(function (p) { flat = flat.concat(p.stamps); });
        pages = [];
        var per = Math.ceil(flat.length / EPOCH_PAGES);
        for (var k = 0; k < EPOCH_PAGES; k++) {
          pages.push({ stamps: flat.slice(k * per, (k + 1) * per).slice(0, STAMPS_PER_PAGE), era: null });
        }
      }
    }

    pages.forEach(function (p) {
      var stamps = p.stamps;
      if (stamps.length) {
        p.from = stamps[0].year;
        p.to = stamps[stamps.length - 1].year;
        var mid = stamps[Math.floor(stamps.length / 2)].year;
        p.era = eraOf(data, mid);
      }
    });

    return { pages: pages, pool: poolKey, total: chosen.length };
  }

  /* ===== номер документа и MRZ ===== */

  function profileSeed(profile, since, answers) {
    return [profile.surname, profile.names, profile.dob || '', profile.sex || '',
      profile.country || 'XX', since, (answers || []).join('')].join('|').toLowerCase();
  }

  function docNumber(profile, since, answers) {
    var seed = profileSeed(profile, since, answers);
    var cc = (profile.country || 'XX').toUpperCase();
    return 'ИНТ-' + since + '-' + hash36(seed, 2) + cc;
  }

  function mrzLines(profile, since, answers, issueIso) {
    var seed = profileSeed(profile, since, answers);
    var serial = hash36(seed, 2) + (profile.country || 'XX').toUpperCase();
    var surname = mrzName(profile.surname);
    var names = mrzName(profile.names);
    var line1 = padRight('P<INT' + surname + '<<' + names, 44);
    var body = 'INT' + since + '<' + serial + '<<' + fmtMrzDate(profile.dob) +
      (profile.sex === 'Ж' || profile.sex === 'F' ? 'F' : 'M') + fmtMrzDate(addYears(issueIso, 10));
    var line2 = padRight(body, 44);
    return [line1, line2];
  }

  /* ===== штампы ===== */

  var STAMP_COLORS = ['#000080', '#800000', '#006400', '#551a8b', '#008080', '#8b4513'];

  var KIND = {
    social: { ru: 'ПРОПИСКА', en: 'RESIDENCY' },
    search: { ru: 'ПОИСК', en: 'SEARCH' },
    messengers: { ru: 'ВЪЕЗД', en: 'ENTRY' },
    memes: { ru: 'ВИРУС', en: 'VIRUS' },
    video: { ru: 'КИНО', en: 'CINEMA' },
    games: { ru: 'ИГРА', en: 'GAME' },
    piracy: { ru: 'КОНТРАБАНДА', en: 'SMUGGLING' },
    regulation: { ru: 'ЗАКОН', en: 'LAW' },
    mobile: { ru: 'В КАРМАНЕ', en: 'IN POCKET' },
    ai: { ru: 'ВИЗА ИИ', en: 'AI VISA' },
    hardware: { ru: 'ЖЕЛЕЗО', en: 'HARDWARE' },
    domains: { ru: 'АДРЕС', en: 'ADDRESS' },
    payments: { ru: 'КАССА', en: 'CHECKOUT' },
    culture: { ru: 'ОТМЕТКА', en: 'STAMP' }
  };

  /* Порядок важен: штамп подписывается самой «характерной» темой факта,
     иначе половина паспорта превращается в одинаковые «ЗАКОН». */
  var KIND_ORDER = ['messengers', 'social', 'memes', 'video', 'games', 'piracy', 'payments',
                    'mobile', 'ai', 'hardware', 'domains', 'search', 'regulation', 'culture'];

  function kindOf(fact, lang) {
    var tags = fact.tags || [];
    for (var k = 0; k < KIND_ORDER.length; k++) {
      if (tags.indexOf(KIND_ORDER[k]) >= 0 && KIND[KIND_ORDER[k]]) {
        return KIND[KIND_ORDER[k]][lang] || KIND[KIND_ORDER[k]].ru;
      }
    }
    return lang === 'en' ? 'STAMP' : 'ОТМЕТКА';
  }

  function renderStamp(fact, lang, index) {
    var color = STAMP_COLORS[index % STAMP_COLORS.length];
    var title = clip((fact.title && fact.title[lang]) || '', 34).toUpperCase();
    var blurb = clip((fact.blurb && fact.blurb[lang]) || '', 118);
    return '<div class="stamp" style="color:' + color + ';border-color:' + color + '">' +
      '<div class="y">' + escapeHtml(kindOf(fact, lang)) + ' · ' + fact.year + '</div>' +
      '<div class="n">' + escapeHtml(title) + '</div>' +
      '<div class="s">' + escapeHtml(blurb) + '</div></div>';
  }

  var UI = {
    ru: {
      control: 'ПОГРАНИЧНЫЙ КОНТРОЛЬ',
      epoch: 'ЭПОХА',
      ordinals: ['ПЕРВАЯ', 'ВТОРАЯ', 'ТРЕТЬЯ', 'ЧЕТВЁРТАЯ'],
      page: 'страница', of: 'из', total: 7,
      empty: 'Штампов нет: вы пришли позже, чем здесь всё случилось.',
      foot: 'Штампы не подделывать. Это вам не форум.'
    },
    en: {
      control: 'BORDER CONTROL',
      epoch: 'EPOCH',
      ordinals: ['FIRST', 'SECOND', 'THIRD', 'FOURTH'],
      page: 'page', of: 'of', total: 7,
      empty: 'No stamps: you arrived after it had all happened.',
      foot: 'Do not forge stamps. This is not a forum.'
    }
  };

  function renderEpochPage(data, page, lang, index) {
    var t = UI[lang] || UI.ru;
    var rows = '', stamps = page.stamps || [];
    for (var i = 0; i < stamps.length; i += 2) {
      var first = renderStamp(stamps[i], lang, i);
      rows += stamps[i + 1]
        ? '<tr><td width="50%">' + first + '</td><td width="50%">' + renderStamp(stamps[i + 1], lang, i + 1) + '</td></tr>'
        : '<tr><td>' + first + '</td></tr>';
    }
    var label = page.era ? (': ' + (page.era.label[lang] || page.era.label.ru)).toUpperCase() : '';
    var head = '== ' + t.epoch + ' ' + t.ordinals[index] + label + ' ==';
    var body = rows
      ? '<table width="100%" cellpadding="4" cellspacing="4" style="margin-top:3mm">' + rows + '</table>'
      : '<p class="small ctr" style="margin-top:12mm">' + escapeHtml(t.empty) + '</p>';
    return '<div class="page"><div class="pad">' +
      '<h1 style="font-size:5mm">' + escapeHtml(t.control) + '</h1>' +
      '<h3 class="ctr">' + escapeHtml(head) + '</h3>' + body +
      '<p class="tiny ctr" style="margin-top:3mm">* ' + escapeHtml(t.foot) + '</p>' +
      '</div><div class="pageno">— ' + t.page + ' ' + (index + 2) + ' ' + t.of + ' ' + t.total + ' —</div></div>';
  }

  /* ===== сборка значений для шаблона ===== */

  function countryName(data, code, lang) {
    var norm = (code || 'XX').toUpperCase();
    var row = (data.countries || []).filter(function (c) { return c.code === norm; })[0];
    if (!row) return lang === 'en' ? 'the Internet' : 'Интернет';
    return (row.name && (row.name[lang] || row.name.ru)) || norm;
  }

  /* profile: {surname, names, dob, sex, country, answers, issueDate} */
  function issue(data, profile, lang, opts) {
    opts = opts || {};
    lang = lang === 'en' ? 'en' : 'ru';
    var currentYear = data.current_year || 2026;
    var exam = opts.exam || buildExam(data, profile);
    var score = grade(profile.answers || [], exam.questions);
    if (score < MIN_SCORE) {
      return { ok: false, score: score, minScore: MIN_SCORE, questions: exam.questions };
    }
    var since = resolveSince(profile, score, currentYear);
    var issueIso = profile.issueDate || opts.issueDate || (currentYear + '-12-11');
    var expiryIso = addYears(issueIso, 10);
    var cc = (profile.country || 'XX').toUpperCase();
    var number = docNumber(profile, since, profile.answers);
    var mrz = mrzLines(profile, since, profile.answers, issueIso);
    var selection = selectFacts(data, profile, since);
    var yearsOnline = currentYear - since;
    var yearsText = lang === 'en' ? yearsEn(yearsOnline) : yearsRu(yearsOnline);
    var sex = (profile.sex === 'Ж' || profile.sex === 'F') ? (lang === 'en' ? 'F' : 'Ж') : (lang === 'en' ? 'M' : 'М');

    var values = {
      SURNAME: escapeHtml(String(profile.surname || '').toUpperCase()),
      GIVEN_NAMES: escapeHtml(String(profile.names || '').toUpperCase()),
      DOB: fmtDots(profile.dob),
      SEX: sex,
      ONLINE_SINCE: String(since),
      SCORE: String(score),
      DOC_NUMBER: escapeHtml(number),
      MRZ: mrz.map(escapeHtml).join('<br>'),
      YEARS_RU: yearsRu(yearsOnline),
      YEARS_RU_UPPER: yearsRu(yearsOnline).toUpperCase(),
      YEARS_EN: yearsEn(yearsOnline),
      YEARS_EN_UPPER: yearsEn(yearsOnline).toUpperCase(),
      COUNTRY: escapeHtml(countryName(data, cc, lang)),
      ISSUE_DATE: fmtDots(issueIso),
      EXPIRY_DATE: fmtDots(expiryIso)
    };
    selection.pages.forEach(function (page, i) {
      values['EPOCH_' + (i + 1)] = renderEpochPage(data, page, lang, i);
    });

    return {
      ok: true,
      lang: lang,
      score: score,
      since: since,
      yearsOnline: yearsOnline,
      yearsText: yearsText,
      number: number,
      mrz: mrz,
      country: cc,
      countryName: countryName(data, cc, lang),
      pool: selection.pool,
      pages: selection.pages,
      questions: exam.questions,
      values: values,
      issueDate: issueIso,
      expiryDate: expiryIso
    };
  }

  /* Подстановка {{PLACEHOLDER}} → значение; незаполненный плейсхолдер — ошибка. */
  function fillTemplate(template, values) {
    var out = String(template);
    Object.keys(values).forEach(function (key) {
      out = out.split('{{' + key + '}}').join(String(values[key]));
    });
    var left = out.match(/\{\{[A-Z0-9_]+\}\}/g);
    if (left) throw new Error('unfilled placeholders: ' + left.join(', '));
    return out;
  }

  function renderPassport(templates, data, profile, lang, opts) {
    var result = issue(data, profile, lang, opts);
    if (!result.ok) return result;
    var tpl = lang === 'en' ? templates.en : templates.ru;
    result.html = fillTemplate(tpl, result.values);
    return result;
  }

  /* ===== печать: раскладка A4 (docs/PRINT-SPEC.md) ===== */

  /* Вариант 2 «как есть» по умолчанию (PRINT-SPEC §3). Если тестовая печать (P4-5)
   * покажет зеркальные колонки на обороте — поставить true: оборот листа 1 станет
   * [4][2]/[8][6] вместо [2][4]/[6][8]. Лицо и лист 2 не меняются. */
  var PRINT_MIRROR_BACK = false;

  var PRINT_STRINGS = {
    ru: {
      docTitle: 'ПАСПОРТ ГРАЖДАНИНА ИНТЕРНЕТА — ПЕЧАТЬ ЛИСТА A4',
      title: 'ИНСТРУКЦИЯ ПО СБОРКЕ',
      ruler: '100 mm — проверь линейкой',
      cutNote: 'Эту карточку тоже можно вырезать по cyan-линиям.',
      sheets: ['ЛИСТ 1 · ЛИЦО', 'ЛИСТ 1 · ОБОРОТ', 'ЛИСТ 2 · ЛИЦО', 'ЛИСТ 2 · ОБОРОТ (пустой)'],
      steps: [
        'Печать: масштаб 100 % («Фактический размер», не «Fit to page»), поля «Нет», печать фона включить. Сначала один тестовый лист: проверь линейкой отрезок 100 мм.',
        'Дуплекс: переплёт по длинному краю (Flip on long edge). Нет дуплекса — печатай по одной стороне и переворачивай лист вручную.',
        'Режь по cyan-линиям канцелярским ножом по стальной линейке, 3–5 лёгких проходов.',
        'Разложи карточки по номерам в углу (1…9), сложи стопкой: корешок — левый край.',
        'Сожми стопку зажимами, проколи 3 отверстия по линии корешка (¼, ½, ¾ высоты), сшей ниткой или скрепи 2 скобами степлера через торец.',
        'Обрежь блок в зажатом виде — это снимает накопленную ошибку и даёт ровные 88 × 125 мм.',
        'Бумага 90–120 г/м² для дуплекса; обложка 160–200 г/м², если принтер не тянет дуплекс на плотной.'
      ]
    },
    en: {
      docTitle: 'PASSPORT OF THE CITIZEN OF THE INTERNET — A4 SHEET PRINT',
      title: 'ASSEMBLY INSTRUCTION',
      ruler: '100 mm — check with a ruler',
      cutNote: 'This card can be cut out along the cyan lines too.',
      sheets: ['SHEET 1 · FRONT', 'SHEET 1 · BACK', 'SHEET 2 · FRONT', 'SHEET 2 · BACK (empty)'],
      steps: [
        'Print at 100% scale ("Actual size", not "Fit to page"), margins "None", background graphics on. Print one test sheet first: check the 100 mm segment with a real ruler.',
        'Duplex: flip on long edge. No duplex? Print one side at a time and reinsert the sheet manually.',
        'Cut along the cyan lines with a utility knife against a steel ruler, 3–5 light passes.',
        'Sort the cards by the corner number (1…9) and stack them: spine on the left edge.',
        'Clamp the stack, pierce 3 holes along the spine (¼, ½, ¾ of the height), sew with thread or staple twice through the edge.',
        'Trim the block while clamped — this removes the accumulated error and gives exact 88 × 125 mm.',
        'Paper 90–120 g/m² for duplex; cover 160–200 g/m² if the printer handles heavy stock.'
      ]
    }
  };

  /* Линии реза (PRINT-SPEC §2): x = 17, 105, 193; y = 23.5, 148.5, 273.5.
   * Полноразмерные, с выходом за блок на 5 мм: вертикали y 18.5…278.5,
   * горизонтали x 12…198. Цвет cyan, не чёрный: промах не оставит след на книжке. */
  var PRINT_CUT_X = [17, 105, 193];
  var PRINT_CUT_Y = [23.5, 148.5, 273.5];

  /* Свои print-правила идут ПОСЛЕ CSS шаблона: его @page 88×125 и
   * page-break-after у .page переопределяются здесь (позже + специфичнее). */
  var PRINT_CSS = [
    '@page { size: 210mm 297mm; margin: 0; }',
    'html, body { margin: 0; padding: 0; background: #fff; }',
    '.sheet { position: relative; width: 210mm; height: 297mm; overflow: hidden; background: #fff;',
    '  break-after: page; page-break-after: always; }',
    '.sheet:last-child { break-after: auto; page-break-after: auto; }',
    '.grid { position: absolute; left: 17mm; top: 23.5mm; width: 176mm; height: 250mm;',
    '  display: grid; grid-template-columns: 88mm 88mm; grid-template-rows: 125mm 125mm; gap: 0; }',
    '.grid .page { break-after: auto; page-break-after: auto;',
    '  print-color-adjust: exact; -webkit-print-color-adjust: exact; }',
    '.cell { width: 88mm; height: 125mm; }',
    '.cut { position: absolute; background: #00AEEF; }',
    '.cut.v { width: 0.1mm; top: 18.5mm; height: 260mm; }',
    '.cut.h { height: 0.1mm; left: 12mm; width: 186mm; }',
    '.ruler { position: absolute; left: 17mm; top: 8mm; width: 100mm; height: 9mm; }',
    '.ruler .bar { position: absolute; left: 0; top: 2mm; width: 100mm; height: 0.2mm; background: #000; }',
    '.ruler .tick { position: absolute; top: 0; width: 0.2mm; height: 4mm; background: #000; }',
    '.ruler .tick.l { left: 0; }',
    '.ruler .tick.r { left: 99.8mm; }',
    '.ruler .cap { position: absolute; left: 0; top: 4.5mm; width: 100mm; text-align: center;',
    '  font-family: Arial, sans-serif; font-size: 2.6mm; color: #000; }',
    '.sheet-label { position: absolute; left: 17mm; top: 283mm;',
    '  font-family: Arial, sans-serif; font-size: 2.6mm; color: #808080; }',
    '.instruction h2 { font-size: 3.6mm; }',
    '.instruction ol { padding-left: 5mm; margin-top: 3mm; }',
    '.instruction li { font-size: 2.5mm; line-height: 1.4; margin-bottom: 1.8mm; }'
  ].join('\n');

  /* Режет готовый HTML паспорта на страницы. Разделитель — начало следующего
   * <div class="page (баланс вложенных div не считаем: страницы идут подряд),
   * последняя страница обрезается по </body>. Граница [ "] обязательна:
   * иначе под раздачу попадает <div class="pageno">. */
  function splitPages(html) {
    var src = String(html == null ? '' : html);
    var re = /<div class="page[ "]/g, starts = [], m;
    while ((m = re.exec(src))) starts.push(m.index);
    var bodyEnd = src.search(/<\/body>/i);
    var out = [];
    for (var i = 0; i < starts.length; i++) {
      var end = i + 1 < starts.length ? starts[i + 1] : (bodyEnd > starts[i] ? bodyEnd : src.length);
      out.push(src.slice(starts[i], end).trim());
    }
    return out;
  }

  function printCuts() {
    var s = '', i;
    for (i = 0; i < PRINT_CUT_X.length; i++) s += '<div class="cut v" style="left:' + PRINT_CUT_X[i] + 'mm"></div>';
    for (i = 0; i < PRINT_CUT_Y.length; i++) s += '<div class="cut h" style="top:' + PRINT_CUT_Y[i] + 'mm"></div>';
    return s;
  }

  /* Калибровочная линейка: отрезок ровно 100 мм в верхнем поле листа. */
  function printRuler(lang) {
    var t = PRINT_STRINGS[lang] || PRINT_STRINGS.ru;
    return '<div class="ruler"><div class="tick l"></div><div class="tick r"></div>' +
      '<div class="bar"></div><div class="cap">' + escapeHtml(t.ruler) + '</div></div>';
  }

  function printSheet(cells, label, lang) {
    var inner = '';
    for (var i = 0; i < 4; i++) inner += cells[i] || '<div class="cell empty"></div>';
    return '<div class="sheet"><div class="grid">' + inner + '</div>' +
      printCuts() + printRuler(lang) +
      '<div class="sheet-label">' + escapeHtml(label) + '</div></div>';
  }

  /* Карточка-инструкция в свободной ячейке листа 2 (PRINT-SPEC §4). */
  function renderInstruction(lang) {
    var t = PRINT_STRINGS[lang] || PRINT_STRINGS.ru;
    var items = '';
    for (var i = 0; i < t.steps.length; i++) items += '<li>' + escapeHtml(t.steps[i]) + '</li>';
    return '<div class="page instruction"><div class="pad">' +
      '<h2 class="ctr">' + escapeHtml(t.title) + '</h2>' +
      '<ol>' + items + '</ol>' +
      '<p class="tiny ctr" style="margin-top:2mm">' + escapeHtml(t.cutNote) + '</p>' +
      '</div></div>';
  }

  /* Печатный документ: 2 листа A4 дуплексом по длинному краю (PRINT-SPEC §3).
   * Лист 1 лицо [1][3]/[5][7], оборот [2][4]/[6][8] (или зеркально при
   * PRINT_MIRROR_BACK); лист 2 лицо [9][инструкция]/[ ][ ], оборот пустой.
   * styleCss — CSS шаблона паспорта как есть; свои print-правила идут после. */
  function buildPrintHtml(pageDivs, styleCss, lang) {
    lang = lang === 'en' ? 'en' : 'ru';
    var t = PRINT_STRINGS[lang];
    var p = pageDivs || [];
    var back = PRINT_MIRROR_BACK
      ? [p[3], p[1], p[7], p[5]]
      : [p[1], p[3], p[5], p[7]];
    var sheets = [
      printSheet([p[0], p[2], p[4], p[6]], t.sheets[0], lang),
      printSheet(back, t.sheets[1], lang),
      printSheet([p[8], renderInstruction(lang), '', ''], t.sheets[2], lang),
      printSheet(['', '', '', ''], t.sheets[3], lang)
    ];
    return '<!DOCTYPE html>\n<html lang="' + lang + '"><head><meta charset="utf-8">\n' +
      '<title>' + escapeHtml(t.docTitle) + '</title>\n' +
      '<style>\n' + String(styleCss == null ? '' : styleCss) + '\n</style>\n' +
      '<style>\n' + PRINT_CSS + '\n</style>\n</head>\n<body>\n' +
      sheets.join('\n') + '\n</body></html>';
  }

  return {
    VERSION: VERSION,
    MIN_SCORE: MIN_SCORE,
    STAMPS_PER_PAGE: STAMPS_PER_PAGE,
    EPOCH_PAGES: EPOCH_PAGES,
    fnv1a: fnv1a,
    mulberry32: mulberry32,
    makeRng: makeRng,
    shuffled: shuffled,
    pick: pick,
    hash36: hash36,
    translit: translit,
    mrzName: mrzName,
    yearsRu: yearsRu,
    yearsEn: yearsEn,
    clip: clip,
    fmtDots: fmtDots,
    addYears: addYears,
    escapeHtml: escapeHtml,
    examSeed: examSeed,
    buildExam: buildExam,
    grade: grade,
    entryYear: entryYear,
    resolveSince: resolveSince,
    selectFacts: selectFacts,
    docNumber: docNumber,
    mrzLines: mrzLines,
    kindOf: kindOf,
    renderStamp: renderStamp,
    renderEpochPage: renderEpochPage,
    countryName: countryName,
    issue: issue,
    fillTemplate: fillTemplate,
    renderPassport: renderPassport,
    splitPages: splitPages,
    buildPrintHtml: buildPrintHtml,
    PRINT_MIRROR_BACK: PRINT_MIRROR_BACK,
    PRINT_STRINGS: PRINT_STRINGS
  };
});
