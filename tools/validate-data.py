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


def check_quizzes(index: dict) -> tuple[int, int]:
    """Проверка банков вопросов data/quiz/*.json. Возвращает (файлов, вопросов)."""
    qdir = DATA / "quiz"
    refs = {c["quiz"] for c in index["countries"]} | {index["countries"][-1].get("quiz", "default.json")}
    missing = sorted(r for r in refs if not (qdir / r).exists())
    for r in missing:
        err(f"quiz: index ссылается на отсутствующий файл {r}")
    if not qdir.exists():
        return 0, 0

    total, seen_qids = 0, {}
    for path in sorted(qdir.glob("*.json")):
        name = path.name
        try:
            doc = json.loads(path.read_text())
        except Exception as e:  # noqa: BLE001
            err(f"quiz/{name}: не JSON ({e})")
            continue
        if doc.get("version") != 1:
            err(f"quiz/{name}: version {doc.get('version')}, ожидается 1")
        if doc.get("time_limit") is not None:
            warn(f"quiz/{name}: time_limit задан — в контракте экзамен без таймера")
        questions = doc.get("questions") or []
        if not 8 <= len(questions) <= 16:
            warn(f"quiz/{name}: вопросов {len(questions)}, нужно 8–16 (иначе выдача 8 не набирается)")
        total += len(questions)
        for q in questions:
            qid = q.get("id", "")
            if not re.match(r"^q-[a-z0-9-]{3,40}$", qid):
                err(f"quiz/{name}: плохой id {qid!r}")
            if qid in seen_qids:
                err(f"quiz/{name}: дубль id {qid} (уже в {seen_qids[qid]})")
            seen_qids[qid] = name

            text = q.get("q") or {}
            opts = q.get("options") or {}
            why = q.get("why") or {}
            for lang in LANGS:
                if not (text.get(lang) or "").strip():
                    err(f"{qid}: пустой q.{lang}")
                if not (why.get(lang) or "").strip():
                    err(f"{qid}: пустой why.{lang}")
                items = opts.get(lang) or []
                if len(items) != 4:
                    err(f"{qid}: options.{lang} — {len(items)} вариантов, нужно 4")
                if len({s.strip().casefold() for s in items}) != len(items):
                    err(f"{qid}: options.{lang} — повторяющиеся варианты")
                if any(not str(s).strip() for s in items):
                    err(f"{qid}: options.{lang} — пустой вариант")
                if text.get(lang) and len(text[lang]) > 90:
                    warn(f"{qid}: q.{lang} {len(text[lang])} знаков (норма ≤ 90)")
                for s in items:
                    if len(s) > 60:
                        warn(f"{qid}: вариант {len(s)} знаков (норма ≤ 60): {s[:40]}…")
                        break
                if why.get(lang) and len(why[lang]) > 140:
                    warn(f"{qid}: why.{lang} {len(why[lang])} знаков (норма ≤ 140)")
            if len(opts.get("ru") or []) != len(opts.get("en") or []):
                err(f"{qid}: разное число вариантов ru/en")
            c = q.get("c")
            if not isinstance(c, int) or not 0 <= c <= 3:
                err(f"{qid}: c={c!r}, нужен индекс 0–3")
            tags = q.get("tags") or []
            if not 1 <= len(tags) <= 3:
                err(f"{qid}: тегов {len(tags)}, нужно 1–3")
            bad = [t for t in tags if t not in TAGS]
            if bad:
                err(f"{qid}: неизвестные теги {bad}")
    return len(list(qdir.glob("*.json"))), total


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
            if b - a > 6:
                warn(f"{code}: пропуск {a}→{b} ({b - a} лет)")
        covered = {f["era"] for f in facts}
        missing = [e for e in (i for i, lo, hi in spans if hi >= years[0]) if e not in covered]
        if missing:
            warn(f"{code}: нет фактов в эпохах {missing}")
        heavy = [f["id"] for f in facts if f.get("weight") == 3]
        if len(heavy) > 3:
            warn(f"{code}: weight=3 у {len(heavy)} фактов (максимум 3)")

    quiz_count, quiz_questions = check_quizzes(index)

    print(f"пулов: {len(files)}, фактов: {len(seen_ids)}, эпох: {len(eras)}")
    print(f"экзаменов: {quiz_count}, вопросов: {quiz_questions}")
    for w in warns:
        print("WARN:", w)
    for e in errors:
        print("ERR :", e)
    print("REZULT:", "FAIL" if errors else ("OK с предупреждениями" if warns else "OK"))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
