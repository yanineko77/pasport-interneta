#!/usr/bin/env python3
"""Generate template-*.html from the finished passport layouts.

Each replacement is checked: the source string must occur exactly once.
Run from anywhere:  python3 site/scripts/make-templates.py

Страницы эпох (штампы) в макетах статичны; шаблон вместо них получает плейсхолдеры
{{EPOCH_1}}..{{EPOCH_4}} — их заполняет site/engine.js по данным пула страны.
"""
from pathlib import Path
import base64

ROOT = Path(__file__).resolve().parent.parent.parent
SITE = ROOT / "site"
V1 = ROOT / "v1"          # макеты-образцы v1: страницы-источники и глобус
GLOBE_DATA_URI = "data:image/png;base64," + base64.b64encode((V1 / "global.png").read_bytes()).decode()

RU = [
    ("<title>ПАСПОРТ ГРАЖДАНИНА ИНТЕРНЕТА — с 2012 года</title>",
     "<title>ПАСПОРТ ГРАЖДАНИНА ИНТЕРНЕТА — с {{ONLINE_SINCE}} года</title>"),
    ('<meta name="description" content="Художественный паспорт гражданина Интернета. '
     'Владелец проживает в сети с 2012 года.">',
     '<meta name="description" content="Художественный паспорт гражданина Интернета. '
     'Владелец проживает в сети с {{ONLINE_SINCE}} года.">'),
    ('<div class="num">ИНТ-2012-0001</div>',
     '<div class="num">{{DOC_NUMBER}}</div>'),
    ("<b>ЕМЕЛЬЯНОВ</b>", "<b>{{SURNAME}}</b>"),
    ("<b>КИРИЛЛ ВЛАДИМИРОВИЧ</b>", "<b>{{GIVEN_NAMES}}</b>"),
    ('<td>18.11.2006</td><td>ПОЛ: <b>М</b></td>',
     '<td>{{DOB}}</td><td>ПОЛ: <b>{{SEX}}</b></td>'),
    ('<b><font color="#ff0000">2012</font></b> (14 лет непрерывного проживания)',
     '<b><font color="#ff0000">{{ONLINE_SINCE}}</font></b> ({{YEARS_RU}} непрерывного проживания)'),
    ('<p class="mono tiny" style="margin-top:3mm">П&lt;ИНТЕМЕЛЬЯНОВ&lt;&lt;КИРИЛЛ&lt;ВЛАДИМИРОВИЧ&lt;&lt;&lt;<br>ИНТ2012&lt;0001РОССИЯ20061118М3612116&lt;&lt;&lt;&lt;</p>',
     '<p class="mono tiny" style="margin-top:3mm">{{MRZ}}</p>'),
    ('<td class="lab">НОМЕР ДОКУМЕНТА</td><td colspan="2" class="mono"><b>ИНТ-2012-0001</b></td>',
     '<td class="lab">НОМЕР ДОКУМЕНТА</td><td colspan="2" class="mono"><b>{{DOC_NUMBER}}</b></td>'),
    ('<tr><td class="lab">ПРОЖИВАНИЕ В СЕТИ С</td><td><b>2012</b></td></tr>',
     '<tr><td class="lab">ПРОЖИВАНИЕ В СЕТИ С</td><td><b>{{ONLINE_SINCE}}</b></td></tr>'),
    ('<tr><td class="lab">СТАЖ</td><td>14 лет, непрерывно</td></tr>',
     '<tr><td class="lab">СТАЖ</td><td>{{YEARS_RU}}, непрерывно</td></tr>'),
    ('<tr><td class="lab">ГРАМОТНОСТЬ В ОТСЫЛКАХ</td><td>полная</td></tr>',
     '<tr><td class="lab">ГРАМОТНОСТЬ В ОТСЫЛКАХ</td><td>полная (экзамен: {{SCORE}}/8)</td></tr>'),
    ("с <b>2012 года</b>", "с <b>{{ONLINE_SINCE}} года</b>"),
    ('<p class="mono tiny ctr" style="margin-top:3mm">|| | |||| | || | ||||| || ||<br>ИНТ-2012-0001</p>',
     '<p class="mono tiny ctr" style="margin-top:3mm">|| | |||| | || | ||||| || ||<br>{{DOC_NUMBER}}</p>'),
    ("&copy; 2012–2026 Республика Интернета", "&copy; {{ONLINE_SINCE}}–2026 Республика Интернета"),
    ('<div style="font-size:3.6mm;letter-spacing:.35em;margin-top:2mm">В СЕТИ С 2012 ГОДА</div>',
     '<div style="font-size:3.6mm;letter-spacing:.35em;margin-top:2mm">В СЕТИ С {{ONLINE_SINCE}} ГОДА</div>'),
    ('<td colspan="2">В СЕТИ / российский узел</td>',
     '<td colspan="2">В СЕТИ / узел «{{COUNTRY}}»</td>'),
    ('<td>11.12.2026</td><td>ДЕЙСТВИТЕЛЕН ДО: 11.12.2036</td>',
     '<td>{{ISSUE_DATE}}</td><td>ДЕЙСТВИТЕЛЕН ДО: {{EXPIRY_DATE}}</td>'),
    ('<td>2012 — &infin;</td>', '<td>{{ONLINE_SINCE}} — &infin;</td>'),
    ('<td>2012 — 2070</td>', '<td>{{ONLINE_SINCE}} — 2070</td>'),
]

EN = [
    ("<title>PASSPORT OF THE CITIZEN OF THE INTERNET — since 2012</title>",
     "<title>PASSPORT OF THE CITIZEN OF THE INTERNET — since {{ONLINE_SINCE}}</title>"),
    ('<div class="num">INT-2012-0001</div>', '<div class="num">{{DOC_NUMBER}}</div>'),
    ("<b>YEMELYANOV</b>", "<b>{{SURNAME}}</b>"),
    ("<b>KIRILL VLADIMIROVICH</b>", "<b>{{GIVEN_NAMES}}</b>"),
    ('<td>18.11.2006</td><td>SEX: <b>M</b></td>',
     '<td>{{DOB}}</td><td>SEX: <b>{{SEX}}</b></td>'),
    ('<b><font color="#ff0000">2012</font></b> (14 years of continuous residence)',
     '<b><font color="#ff0000">{{ONLINE_SINCE}}</font></b> ({{YEARS_EN}} of continuous residence)'),
    ('<p class="mono tiny" style="margin-top:3mm;word-break:break-all">P&lt;INTYEMELYANOV&lt;&lt;KIRILL&lt;VLADIMIROVICH&lt;&lt;&lt;<br>INT2012&lt;0001RU20061118M3612116&lt;&lt;&lt;&lt;</p>',
     '<p class="mono tiny" style="margin-top:3mm;word-break:break-all">{{MRZ}}</p>'),
    ('<td class="lab">DOCUMENT No.</td><td colspan="2" class="mono"><b>INT-2012-0001</b></td>',
     '<td class="lab">DOCUMENT No.</td><td colspan="2" class="mono"><b>{{DOC_NUMBER}}</b></td>'),
    ('<tr><td class="lab">RESIDENCE SINCE</td><td><b>2012</b></td></tr>',
     '<tr><td class="lab">RESIDENCE SINCE</td><td><b>{{ONLINE_SINCE}}</b></td></tr>'),
    ('<tr><td class="lab">LENGTH OF STAY</td><td>14 years, continuous</td></tr>',
     '<tr><td class="lab">LENGTH OF STAY</td><td>{{YEARS_EN}}, continuous</td></tr>'),
    ('<tr><td class="lab">REFERENCE LITERACY</td><td>full</td></tr>',
     '<tr><td class="lab">REFERENCE LITERACY</td><td>full (exam: {{SCORE}}/8)</td></tr>'),
    ("since <b>2012</b>", "since <b>{{ONLINE_SINCE}}</b>"),
    ('<p class="mono tiny ctr" style="margin-top:3mm">|| | |||| | || | ||||| || ||<br>INT-2012-0001</p>',
     '<p class="mono tiny ctr" style="margin-top:3mm">|| | |||| | || | ||||| || ||<br>{{DOC_NUMBER}}</p>'),
    ("&copy; 2012-2026 Republic of the Internet", "&copy; {{ONLINE_SINCE}}-2026 Republic of the Internet"),
    ('<div style="font-size:3.6mm;letter-spacing:.35em;margin-top:2mm">ONLINE SINCE 2012</div>',
     '<div style="font-size:3.6mm;letter-spacing:.35em;margin-top:2mm">ONLINE SINCE {{ONLINE_SINCE}}</div>'),
    ('<td colspan="2">ONLINE / RU node</td>', '<td colspan="2">ONLINE / {{COUNTRY}} node</td>'),
    ('<td>11.12.2026</td><td>EXPIRES: 11.12.2036</td>',
     '<td>{{ISSUE_DATE}}</td><td>EXPIRES: {{EXPIRY_DATE}}</td>'),
    ('<td>2012 — &infin;</td>', '<td>{{ONLINE_SINCE}} — &infin;</td>'),
    ('<td>2012 — 2070</td>', '<td>{{ONLINE_SINCE}} — 2070</td>'),
]

EPOCH_MARKERS = {
    "ru": (["<!-- ============ ШТАМПЫ I ============ -->", "<!-- ============ ШТАМПЫ II ============ -->",
            "<!-- ============ ШТАМПЫ III ============ -->", "<!-- ============ ШТАМПЫ IV ============ -->"],
           "<!-- ============ ВИЗЫ / ПРАВА ============ -->"),
    "en": (["<!-- ============ STAMPS I ============ -->", "<!-- ============ STAMPS II ============ -->",
            "<!-- ============ STAMPS III ============ -->", "<!-- ============ STAMPS IV ============ -->"],
           "<!-- ============ VISAS / RIGHTS ============ -->"),
}

REQUIRED = ("{{SURNAME}}", "{{ONLINE_SINCE}}", "{{DOC_NUMBER}}", "{{MRZ}}", "{{COUNTRY}}",
            "{{ISSUE_DATE}}", "{{EXPIRY_DATE}}", "{{EPOCH_1}}", "{{EPOCH_2}}", "{{EPOCH_3}}", "{{EPOCH_4}}")


def cut_epoch_pages(text: str, lang: str, name: str) -> str:
    """Вырезает четыре статичные страницы штампов, ставя на их место {{EPOCH_n}}."""
    starts, end = EPOCH_MARKERS[lang]
    for i, start in enumerate(starts):
        if text.count(start) != 1:
            raise SystemExit(f"{name}: маркер {start!r} найден {text.count(start)} раз")
        a = text.index(start)
        b = text.index(end, a) if i == len(starts) - 1 else text.index(starts[i + 1], a)
        text = text[:a] + "{{EPOCH_%d}}\n\n" % (i + 1) + text[b:]
    return text


def build(src_name, out_name, pairs, lang):
    text = (V1 / src_name).read_text(encoding="utf-8")
    # Self-contained templates: embed the globe as a data URI so generated
    # passports work as blobs, downloads and prints with no sidecar files.
    if text.count('src="global.png"') != 1:
        raise SystemExit(f"{src_name}: globe <img> not found exactly once")
    text = text.replace('src="global.png"', f'src="{GLOBE_DATA_URI}"')
    # Страницы эпох вырезаем до подстановок: часть строк макета живёт внутри них.
    text = cut_epoch_pages(text, lang, src_name)
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            raise SystemExit(f"{src_name}: expected 1 occurrence, found {n}: {old[:70]}")
        text = text.replace(old, new)
    (SITE / out_name).write_text(text, encoding="utf-8")
    missing = [p for p in REQUIRED if p not in text]
    if missing:
        raise SystemExit(f"{out_name}: missing placeholders {missing}")
    print(f"{out_name}: ok ({len(pairs)} substitutions, {text.count('{{EPOCH_1}}')} epoch slot)")


build("pasport_ru.html", "template-ru.html", RU, "ru")
build("pasport.html", "template-en.html", EN, "en")
