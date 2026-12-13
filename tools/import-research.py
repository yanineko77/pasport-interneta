#!/usr/bin/env python3
"""Импорт сырой выгрузки исследования в формат data/countries/*.json.

Сырьё: data/raw/facts-research-*.json (единый массив [{country, facts:[{year,event,blurb,tags,source}]}]).
Результат: по одному файлу на страну + сводка в stdout. Идемпотентен: можно гонять многократно.

Чего НЕ делает: не переводит. Недостающий язык пишется пустой строкой, `translation_status`
в файле показывает, что тексты ждут редактуры (P1-2). Веса и `primary` — провизорные.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

CODE_MAP = {"UK": "GB", "GLOBAL": "XX"}
TAGS = {
    "мессенджеры": "messengers", "железо": "hardware", "цензура/регулирование": "regulation",
    "домены": "domains", "поиск": "search", "соцсети": "social", "платежи": "payments",
    "видеохостинг": "video", "мемы": "memes", "пиратство": "piracy", "мобильный": "mobile",
    "ии": "ai", "игры": "games", "культура": "culture", "соцсети/медиа": "social",
}
CYR = re.compile(r"[А-Яа-яЁё]")


def era_for(year: int, eras: list[dict]) -> str:
    for e in eras:
        if e["from"] <= year <= e["to"]:
            return e["id"]
    raise ValueError(f"год {year} вне эпох")


def main() -> int:
    raw_files = sorted(DATA.glob("raw/facts-research-*.json"))
    if not raw_files:
        print("нет data/raw/facts-research-*.json", file=sys.stderr)
        return 2
    raw = json.loads(raw_files[-1].read_text())
    eras = json.loads((DATA / "eras.json").read_text())["eras"]
    index = json.loads((DATA / "countries/index.json").read_text())
    by_code = {c["code"]: c for c in index["countries"]}
    current_year = json.loads((DATA / "eras.json").read_text())["current_year"]

    written, total, warnings = [], 0, []
    seen_ids: set[str] = set()

    for pool in raw:
        code = pool["country"].upper()
        code = CODE_MAP.get(code, code)
        if code not in by_code:
            warnings.append(f"страна {pool['country']} нет в index.json — пропущена")
            continue
        facts = []
        for i, f in enumerate(sorted(pool["facts"], key=lambda x: x["year"]), 1):
            year = int(f["year"])
            if not 1988 <= year <= current_year:
                warnings.append(f"{code}-{year}: год вне окна, факт пропущен")
                continue
            title, blurb = f["event"].strip(), f["blurb"].strip()
            lang = "ru" if CYR.search(title + blurb) else "en"
            tags = [TAGS[t.strip().lower()] for t in f.get("tags", []) if t.strip().lower() in TAGS]
            unknown = [t for t in f.get("tags", []) if t.strip().lower() not in TAGS]
            if unknown:
                warnings.append(f"{code}-{year}: неизвестные теги {unknown}")
            fid = f"{code.lower()}-{year}-{i:02d}"
            if fid in seen_ids:
                warnings.append(f"дубль id {fid}")
            seen_ids.add(fid)
            facts.append({
                "id": fid,
                "year": year,
                "era": era_for(year, eras),
                "title": {lang: title},
                "blurb": {lang: blurb},
                "tags": tags[:4] or ["culture"],
                "source": f.get("source", ""),
                "weight": 2,
                "primary": False,
            })

        out = {
            "code": code,
            "name": by_code[code]["name"],
            "window": {"from": min((f["year"] for f in facts), default=1988), "to": current_year},
            "translation_status": "partial" if any(len(f["title"]) < 2 for f in facts) else "complete",
            "facts": facts,
        }
        (DATA / "countries" / by_code[code]["file"]).write_text(
            json.dumps(out, ensure_ascii=False, indent=1) + "\n")
        written.append((code, len(facts), out["translation_status"]))
        total += len(facts)

    print(f"{'код':<4}{'фактов':>7}  перевод")
    for code, n, ts in written:
        print(f"{code:<4}{n:>7}  {ts}")
    print(f"\nвсего: {total} фактов в {len(written)} пулах")
    for w in warnings:
        print("WARN:", w)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
