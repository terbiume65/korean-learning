# -*- coding: utf-8 -*-
"""Build TOPIK I data files for the Korean app and validate them."""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import topik_common
import exam60_listening
import exam60_reading
import exam64_listening
import exam64_reading

APP = ROOT / "korean-app"
DATA = APP / "data"

OFFICIAL = {
    "60": {
        "listening": [2, 3, 4, 2, 2, 3, 4, 3, 1, 1, 2, 1, 2, 3, 2, 2, 4, 3, 4, 4, 3, 3, 1, 4, 2, 4, 3, 1, 4, 1],
        "reading": [2, 1, 4, 3, 1, 4, 1, 2, 4, 1, 1, 2, 1, 4, 4, 3, 1, 2, 4, 3, 1, 3, 3, 2, 4, 2, 3, 2, 2, 1, 4, 3, 3, 2, 3, 2, 1, 3, 4, 4],
    },
    "64": {
        "listening": [2, 3, 3, 4, 3, 2, 1, 2, 1, 2, 2, 4, 1, 3, 3, 1, 4, 1, 3, 2, 2, 4, 2, 4, 1, 3, 4, 1, 4, 4],
        "reading": [4, 2, 1, 2, 4, 2, 1, 4, 3, 3, 2, 2, 2, 1, 2, 3, 4, 3, 1, 4, 1, 3, 3, 1, 4, 3, 2, 3, 1, 1, 2, 1, 4, 1, 4, 2, 4, 3, 3, 4],
    },
}

EXAM_META = {
    "60": {
        "id": "60",
        "round": 60,
        "year": "2018",
        "paper": "B 卷 · 奇数型",
        "label": "第 60 届",
        "title": "第 60 届 TOPIK I 真题",
        "source": "韩国国立国际教育院公开试卷（B 卷奇数型）",
        "limits": {"listening": 40, "reading": 60},
        "note": "官方公开真题；30 题逐题音档；答案与中文解析已按官方答案表核对。",
    },
    "64": {
        "id": "64",
        "round": 64,
        "year": "2019",
        "paper": "B 卷 · 奇数型",
        "label": "第 64 届",
        "title": "第 64 届 TOPIK I 真题",
        "source": "韩国国立国际教育院公开试卷（B 卷奇数型）",
        "limits": {"listening": 40, "reading": 60},
        "note": "官方公开真题；30 题逐题音档；原卷为扫描件，题目与听力文本经 OCR 校对后重新录入，并补充中文翻译与知识点。",
    },
}


def exam_questions(mods):
    groups = []
    questions = []
    for m in mods:
        groups.extend(m.groups())
        questions.extend(m.questions())
    return groups, questions


def validate(exam_id, groups, questions):
    errs = []
    gids = {g["id"] for g in groups}
    type_ids = {t["id"] for t in topik_common.type_defs()}
    qnos = [q["no"] for q in questions]
    if qnos != list(range(1, 71)):
        errs.append(f"{exam_id}: question numbers not 1..70: {qnos}")
    by_sec = {"listening": [], "reading": []}
    for q in questions:
        sec = "listening" if q["no"] <= 30 else "reading"
        by_sec[sec].append(q)
        if q.get("group") not in gids:
            errs.append(f"{exam_id}: Q{q['no']} missing/unknown group {q.get('group')}")
        if q["type"] not in type_ids:
            errs.append(f"{exam_id}: Q{q['no']} unknown type {q['type']}")
        if sec == "listening":
            if not q.get("transcript"):
                errs.append(f"{exam_id}: listening Q{q['no']} missing transcript")
            if not q.get("audio"):
                errs.append(f"{exam_id}: listening Q{q['no']} missing audio")
            else:
                p = APP / "assets/topik" / exam_id / "audio" / q["audio"]
                if not p.exists():
                    errs.append(f"{exam_id}: audio file missing {p}")
        if q.get("image"):
            p = APP / q["image"]
            if not p.exists():
                errs.append(f"{exam_id}: image missing {p}")
        if len(q["options"]) != 4 or len(q["optionsZh"]) != 4:
            errs.append(f"{exam_id}: Q{q['no']} options count")
        if not q["explanation"] or not q["knowledge"]:
            errs.append(f"{exam_id}: Q{q['no']} missing explanation/knowledge")
    for sec, qs in by_sec.items():
        total = sum(q["points"] for q in qs)
        if total != 100:
            errs.append(f"{exam_id} {sec}: points sum {total} != 100")
        official = OFFICIAL[exam_id][sec]
        offset = 0 if sec == "listening" else 30
        for i, q in enumerate(qs):
            if q["no"] != offset + i + 1:
                errs.append(f"{exam_id} {sec}: unexpected order at {q['no']}")
                break
            if q["answer"] + 1 != official[i]:
                errs.append(f"{exam_id} {sec}: Q{q['no']} answer {q['answer']+1}, official {official[i]}")
    # group checks
    for g in groups:
        if g["section"] == "reading" and not g.get("passage"):
            # Some reading groups carry a separate passage on every question instead of the group.
            gqs = [q for q in questions if q.get("group") == g["id"]]
            if not gqs or not all(q.get("passage") for q in gqs):
                errs.append(f"{exam_id}: reading group {g['id']} has no passage")
    return errs


def build_exam(exam_id, mods):
    groups, questions = exam_questions(mods)
    errs = validate(exam_id, groups, questions)
    if errs:
        print("\n".join(errs))
        raise SystemExit(1)
    meta = dict(EXAM_META[exam_id])
    meta["groups"] = groups
    meta["questions"] = questions
    meta["counts"] = {
        "listening": 30,
        "reading": 40,
        "total": 70,
        "listeningPoints": 100,
        "readingPoints": 100,
    }
    return meta


def main():
    types = topik_common.type_defs()
    exams = [
        build_exam("60", [exam60_listening, exam60_reading]),
        build_exam("64", [exam64_listening, exam64_reading]),
    ]

    def js(obj):
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))

    core = (
        "/* TOPIK I exam metadata and question types. Generated by pipeline/topik/build_topik.py. */\n"
        "window.TOPIK_TYPES = " + js(types) + ";\n"
        "window.TOPIK_EXAMS = window.TOPIK_EXAMS || [];\n"
    )
    (DATA / "topik-core.js").write_text(core, encoding="utf-8")
    for ex in exams:
        text = (
            "/* TOPIK I exam " + ex["id"] + ". Generated by pipeline/topik/build_topik.py. */\n"
            "(function () {\n"
            "  window.TOPIK_EXAMS = window.TOPIK_EXAMS || [];\n"
            "  window.TOPIK_EXAMS.push(" + js(ex) + ");\n"
            "})();\n"
        )
        (DATA / ("topik-" + ex["id"] + ".js")).write_text(text, encoding="utf-8")
        print("built", ex["id"], len(ex["questions"]), "questions", len(text) // 1024, "KB")
    print("types", len(types))
    for t in types:
        n = sum(1 for ex in exams for q in ex["questions"] if q["type"] == t["id"])
        print(f"  {t['id']:<12} {t['name']:<10} {n} questions")


if __name__ == "__main__":
    main()
