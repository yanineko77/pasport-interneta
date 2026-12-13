#!/usr/bin/env python3
"""Валидатор данных: схема, уникальность, годы, эпохи, покрытие.

Ошибка (exit 1) — данные невалидны, деплой нельзя.
Предупреждение — данные рабочие, но есть что дочистить (не блокирует).
Схема описана в docs/DATA-SCHEMA.md.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
TAGS = {"social", "search", "messengers", "memes", "video", "games", "piracy",
        "regulation", "mobile", "ai", "hardware", "domains", "payments", "culture"}
LANGS = ("ru", "en")
ID_RE = re.compile(r"^[a-z]{2}-\d{4}-[a-z0-9-]+$")

errors: list[str] = []
warns: list[str] = []


def err(m: str) -> None:
    errors.append(m)


def warn(m: str) -> None:
    warns.append(m)


def main() -> int:
    current_year = 2026
    try:
        eras_doc = json.loads((DATA / "eras.json").read_text())
        current_year = eras_doc["current_year"]
        eras = eras_doc["eras"]
    except Exception as e:  # noqa: BLE001
        print(f"FAIL data/eras.json: {e}")
        return 1

    spans = [(e["id"], e["from"], e["to"]) for e in eras]
    for a, b in zip(spans, spans[1:]):
        if a[2] + 1 != b[1]:
            err(f"eras: разрыв/нахлёст между {a[0]}({a[2]}) и {b[0]}({b[1]})")
    if spans[-1][2] != current_year:
        err(f"eras: последняя эпоха кончается в {spans[-1][2]}, current_year {current_year}")

    def era_of(year: int) -> str | None:
        return next((i for i, lo, hi in spans if lo <= year <= hi), None)

    index = json.loads((DATA / "countries/index.json").read_text())
    files = {}
    for c in index["countries"]:
        p = DATA / "countries" / c["file"]
        if not p.exists():
            err(f"index: нет файла {c['file']} для {c['code']}")
            continue
        files[c["code"]] = json.loads(p.read_text())

    seen_ids: dict[str, str] = {}
    for code, pool in files.items():
        if pool.get("code") != code:
            err(f"{code}: code в файле = {pool.get('code')}")
        for lang in LANGS:
            if not pool.get("name", {}).get(lang):
                err(f"{code}: нет name.{lang}")
        facts = pool.get("facts", [])
        if not facts:
            err(f"{code}: пустой пул")
            continue

        for f in facts:
            fid = f.get("id", "")
            if not ID_RE.match(fid):
                err(f"{code}: плохой id {fid!r}")
            if fid in seen_ids:
                err(f"{code}: дубль id {fid} (уже в {seen_ids[fid]})")
            seen_ids[fid] = code
            year = f.get("year")
            if not isinstance(year, int):
                err(f"{fid}: year не число")
                continue
            if year > current_year:
                err(f"{fid}: год {year} в будущем")
            if f.get("era") != era_of(year):
                err(f"{fid}: era={f.get('era')} не соответствует году {year} (ожидается {era_of(year)})")
            tags = f.get("tags") or []
            if not (1 <= len(tags) <= 4):
                err(f"{fid}: тегов {len(tags)}, нужно 1–4")
            bad = [t for t in tags if t not in TAGS]
            if bad:
                err(f"{fid}: неизвестные теги {bad}")
            if f.get("weight") not in (1, 2, 3):
                err(f"{fid}: weight {f.get('weight')} вне 1–3")
            if not f.get("source", "").startswith("http"):
                err(f"{fid}: нет source")
            t, b = f.get("title", {}), f.get("blurb", {})
            if not any(t.get(lang) for lang in LANGS):
                err(f"{fid}: пустой title")
            if not any(b.get(lang) for lang in LANGS):
                err(f"{fid}: пустой blurb")
            for lang in LANGS:
                if t.get(lang) and len(t[lang]) > 80:
                    warn(f"{fid}: title.{lang} длиннее 80 знаков ({len(t[lang])})")
                if b.get(lang) and not 90 <= len(b[lang]) <= 200:
                    warn(f"{fid}: blurb.{lang} {len(b[lang])} знаков (норма 100–180)")
            if pool.get("translation_status") == "complete" and not (t.get("ru") and t.get("en")):
                err(f"{fid}: translation_status=complete, но языки не полные")

        years = sorted(f["year"] for f in facts)
        for a, b in zip(years, years[1:]):
            if b - a > 4:
                warn(f"{code}: пропуск {a}→{b} ({b - a} лет)")
        covered = {f["era"] for f in facts}
        missing = [e for e in (i for i, lo, hi in spans if hi >= years[0]) if e not in covered]
        if missing:
            warn(f"{code}: нет фактов в эпохах {missing}")
        heavy = [f["id"] for f in facts if f.get("weight") == 3]
        if len(heavy) > 3:
            warn(f"{code}: weight=3 у {len(heavy)} фактов (максимум 3)")

    print(f"пулов: {len(files)}, фактов: {len(seen_ids)}, эпох: {len(eras)}")
    for w in warns:
        print("WARN:", w)
    for e in errors:
        print("ERR :", e)
    print("REZULT:", "FAIL" if errors else ("OK с предупреждениями" if warns else "OK"))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
