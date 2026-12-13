#!/usr/bin/env python3
"""Generate template-*.html from the finished passport layouts.

Each replacement is checked: the source string must occur exactly once.
Run from anywhere:  python3 site/scripts/make-templates.py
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
    ("С 2012 по 2026 — без выезда.", "С {{ONLINE_SINCE}} по 2026 — без выезда."),
    ('<div class="n">14 ЛЕТ В СЕТИ</div>', '<div class="n">{{YEARS_RU_UPPER}} В СЕТИ</div>'),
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
    ("2012 to 2026 — no exit.", "{{ONLINE_SINCE}} to 2026 — no exit."),
    ('<div class="n">14 YEARS ONLINE</div>', '<div class="n">{{YEARS_EN_UPPER}} ONLINE</div>'),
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
]


def build(src_name, out_name, pairs):
    text = (V1 / src_name).read_text(encoding="utf-8")
    # Self-contained templates: embed the globe as a data URI so generated
    # passports work as blobs, downloads and prints with no sidecar files.
    if text.count('src="global.png"') != 1:
        raise SystemExit(f"{src_name}: globe <img> not found exactly once")
    text = text.replace('src="global.png"', f'src="{GLOBE_DATA_URI}"')
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            raise SystemExit(f"{src_name}: expected 1 occurrence, found {n}: {old[:70]}")
        text = text.replace(old, new)
    (SITE / out_name).write_text(text, encoding="utf-8")
    remaining = [p for p in ("{{SURNAME}}", "{{ONLINE_SINCE}}", "{{DOC_NUMBER}}", "{{MRZ}}") if p not in text]
    if remaining:
        raise SystemExit(f"{out_name}: missing placeholders {remaining}")
    print(f"{out_name}: ok ({len(pairs)} substitutions)")


build("pasport_ru.html", "template-ru.html", RU)
build("pasport.html", "template-en.html", EN)
