#!/usr/bin/env python3
"""Собирает одностраничное приложение site/dist/index.html.

Внутрь вшивается всё: движок, данные (пулы, эпохи, банки вопросов), оба шаблона паспорта.
Ни одного сетевого запроса при выдаче — это требование приватности, а не оптимизация.

Запуск: python3 site/scripts/build.py
"""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parent.parent.parent
SITE = ROOT / "site"
DATA = ROOT / "data"
SRC = SITE / "src" / "app.html"
OUT = SITE / "dist" / "index.html"


def load_data() -> dict:
    eras_doc = json.loads((DATA / "eras.json").read_text())
    index = json.loads((DATA / "countries" / "index.json").read_text())
    pools = {}
    for country in index["countries"]:
        code = country["code"]
        pools.setdefault(code, json.loads((DATA / "countries" / country["file"]).read_text()))
    if "XX" not in pools:
        pools["XX"] = json.loads((DATA / "countries" / "global.json").read_text())
    quiz = {}
    for path in sorted((DATA / "quiz").glob("*.json")):
        quiz[path.stem] = json.loads(path.read_text())
    return {
        "current_year": eras_doc["current_year"],
        "eras": eras_doc["eras"],
        "countries": index["countries"],
        "default_country": index.get("default", "XX"),
        "pools": pools,
        "quiz": quiz,
    }


def js_safe(obj) -> str:
    """JSON, безопасный внутри <script>: без закрывающих тегов и HTML-комментариев."""
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return text.replace("</", "<\\/").replace("<!--", "<\\!--")


def main() -> int:
    for path in (SRC, SITE / "engine.js", SITE / "template-ru.html", SITE / "template-en.html"):
        if not path.exists():
            print(f"FAIL: нет {path.relative_to(ROOT)}")
            return 1

    html = SRC.read_text(encoding="utf-8")
    engine = (SITE / "engine.js").read_text(encoding="utf-8")
    templates = {
        "ru": (SITE / "template-ru.html").read_text(encoding="utf-8"),
        "en": (SITE / "template-en.html").read_text(encoding="utf-8"),
    }
    data = load_data()

    for marker in ("/*@DATA@*/", "/*@ENGINE@*/", "/*@TEMPLATES@*/"):
        if html.count(marker) != 1:
            print(f"FAIL: маркер {marker} встречается {html.count(marker)} раз")
            return 1

    html = html.replace("/*@DATA@*/", "var PASSPORT_DATA = " + js_safe(data) + ";")
    html = html.replace("/*@ENGINE@*/", engine)
    html = html.replace("/*@TEMPLATES@*/", "var PASSPORT_TEMPLATES = " + js_safe(templates) + ";")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")

    facts = sum(len(p["facts"]) for p in data["pools"].values())
    questions = sum(len(q["questions"]) for q in data["quiz"].values())
    print(f"{OUT.relative_to(ROOT)}: {len(html) // 1024} КБ · {len(data['pools'])} пулов, {facts} фактов, "
          f"{questions} вопросов, шаблоны {len(templates['ru']) // 1024}+{len(templates['en']) // 1024} КБ")
    if not engine.strip().startswith("/* engine.js") or "PASSPORT_DATA" not in html:
        print("FAIL: сборка потеряла движок или данные")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
