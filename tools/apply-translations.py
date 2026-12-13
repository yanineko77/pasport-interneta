#!/usr/bin/env python3
"""Наложить переводы из data/raw/translations-*.json на пулы стран.

Формат выгрузки (ключ = id факта):
    {"ru-1998-abc123": {"title": {"en": "..."}, "blurb": {"en": "..."}}}

Правила:
- заполняем ТОЛЬКО отсутствующие языки, существующие не перезаписываем;
- id, которого нет ни в одном пуле, — предупреждение, а не падение;
- `translation_status` страны становится `complete`, когда у всех фактов есть оба языка.

Запуск: python3 tools/apply-translations.py [--dry-run]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
LANGS = ("ru", "en")

dry = "--dry-run" in sys.argv

translations: dict[str, dict] = {}
sources = sorted((DATA / "raw").glob("translations-*.json"))
for src in sources:
    for fid, langs in json.loads(src.read_text()).items():
        if fid in translations:
            print(f"WARN: id {fid} встречается в нескольких выгрузках — беру первый")
            continue
        translations[fid] = langs

if not translations:
    print("нет выгрузок translations-*.json — нечего делать")
    raise SystemExit(0)

filled, unknown, skipped = 0, [], 0
for path in sorted((DATA / "countries").glob("*.json")):
    if path.name == "index.json":
        continue
    pool = json.loads(path.read_text())
    for fact in pool.get("facts", []):
        add = translations.get(fact["id"])
        if not add:
            continue
        for field in ("title", "blurb"):
            for lang in LANGS:
                value = (add.get(field) or {}).get(lang, "").strip()
                if not value:
                    continue
                if fact.setdefault(field, {}).get(lang):
                    skipped += 1
                    continue
                fact[field][lang] = value
                filled += 1
    complete = all(all((f.get(field) or {}).get(lang) for lang in LANGS)
                   for f in pool.get("facts", []) for field in ("title", "blurb"))
    pool["translation_status"] = "complete" if complete else "partial"
    if not dry:
        path.write_text(json.dumps(pool, ensure_ascii=False, indent=1) + "\n")
    print(f"{path.name}: status={pool['translation_status']}")

known = {f["id"] for p in (DATA / "countries").glob("*.json") if p.name != "index.json"
         for f in json.loads(p.read_text()).get("facts", [])}
unknown = sorted(set(translations) - known)

print(f"\nвыгрузок: {len(sources)} | переводов: {len(translations)} | заполнено полей: {filled}"
      f" | уже было: {skipped} | неизвестных id: {len(unknown)}")
if unknown:
    print("WARN неизвестные id:", ", ".join(unknown[:20]), "…" if len(unknown) > 20 else "")
if dry:
    print("(dry-run: файлы не тронуты)")
