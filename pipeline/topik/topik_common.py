# -*- coding: utf-8 -*-
"""Helpers for authoring TOPIK I exam data."""


def K(ko, zh, g=None):
    d = {"ko": ko, "zh": zh}
    if g:
        d["g"] = g
    return d


def Q(no, typ, points, ans, options, options_zh, explanation, knowledge, *,
      prompt="", prompt_zh="", group=None, transcript=None, image=None,
      image_options=False, audio=None, passage=None, passage_zh=None):
    assert len(options) == 4, (no, len(options))
    assert len(options_zh) == 4, (no, len(options_zh))
    assert 1 <= ans <= 4, (no, ans)
    q = {
        "no": no,
        "section": "listening" if no <= 30 else "reading",
        "type": typ,
        "points": points,
        "answer": ans - 1,
        "options": options,
        "optionsZh": options_zh,
        "explanation": explanation,
        "knowledge": knowledge,
    }
    if group:
        q["group"] = group
    if prompt:
        q["prompt"] = prompt
    if prompt_zh:
        q["promptZh"] = prompt_zh
    if transcript:
        q["transcript"] = [{"s": s, "ko": ko, "zh": zh} for (s, ko, zh) in transcript]
    if image:
        q["image"] = image
    if image_options:
        q["imageOptions"] = True
    if audio:
        q["audio"] = audio
    if passage:
        q["passage"] = passage
    if passage_zh:
        q["passageZh"] = passage_zh
    return q


def G(gid, section, instruction, instruction_zh, *, example=None, passage=None,
      passage_zh=None, image=None, example_options=None):
    g = {
        "id": gid,
        "section": section,
        "instruction": instruction,
        "instructionZh": instruction_zh,
    }
    if example:
        example = dict(example)
        if example_options:
            ex_lines, ex_opts, ex_opts_zh, ex_ans = example_options
            example.update({"lines": ex_lines, "options": ex_opts, "optionsZh": ex_opts_zh, "answer": ex_ans})
        g["example"] = example
    if passage:
        g["passage"] = passage
    if passage_zh:
        g["passageZh"] = passage_zh
    if image:
        g["image"] = image
    return g


def L(speaker, ko, zh):
    return (speaker, ko, zh)


def E(lines, options, options_zh, answer):
    return {"lines": [{"s": s, "ko": ko, "zh": zh} for (s, ko, zh) in lines],
            "options": options, "optionsZh": options_zh, "answer": answer}


def type_defs():
    return [
        {"id": "l-response", "section": "listening", "name": "听应答", "desc": "听问句，选择最合适的回答（1–4 题）", "range": "1–4"},
        {"id": "l-followup", "section": "listening", "name": "接续话语", "desc": "选择对话接下来最自然的一句话（5–6 题）", "range": "5–6"},
        {"id": "l-place", "section": "listening", "name": "判断场所", "desc": "根据对话判断说话地点（7–10 题）", "range": "7–10"},
        {"id": "l-topic", "section": "listening", "name": "判断话题", "desc": "听对话判断谈论的内容（11–14 题）", "range": "11–14"},
        {"id": "l-picture", "section": "listening", "name": "听音选图", "desc": "听对话选择相符的图片（15–16 题）", "range": "15–16"},
        {"id": "l-match", "section": "listening", "name": "内容一致", "desc": "选出与对话内容相同的选项（17–21 题）", "range": "17–21"},
        {"id": "l-center", "section": "listening", "name": "中心思想", "desc": "选出女子（或男子）的中心想法（22–24 题）", "range": "22–24"},
        {"id": "l-passage", "section": "listening", "name": "长对话理解", "desc": "听通知或长对话，回答目的、原因与细节题（25–30 题）", "range": "25–30"},
        {"id": "r-topic", "section": "reading", "name": "话题判断", "desc": "读两句短文，判断谈论的话题（31–33 题）", "range": "31–33"},
        {"id": "r-grammar", "section": "reading", "name": "句子填空", "desc": "选出括号中最合适的词或语法（34–39 题）", "range": "34–39"},
        {"id": "r-notice", "section": "reading", "name": "公告与广告", "desc": "阅读通知、广告或信息，选出与内容不符的一项（40–42 题）", "range": "40–42"},
        {"id": "r-match", "section": "reading", "name": "内容一致", "desc": "阅读短文，选出与内容相同的一项（43–45 题）", "range": "43–45"},
        {"id": "r-center", "section": "reading", "name": "中心思想", "desc": "阅读短文，选出作者的中心想法（46–48 题）", "range": "46–48"},
        {"id": "r-short", "section": "reading", "name": "短文填空与理解", "desc": "阅读短文，完成填空与内容理解（49–56 题）", "range": "49–56"},
        {"id": "r-order", "section": "reading", "name": "排序", "desc": "把句子按正确顺序排列（57–58 题）", "range": "57–58"},
        {"id": "r-insert", "section": "reading", "name": "句子插入", "desc": "选择给定句子最适合放入的位置（59–60 题）", "range": "59–60"},
        {"id": "r-cloze", "section": "reading", "name": "说明文与故事", "desc": "阅读说明文或故事，完成填空与内容理解（61–62、65–70 题）", "range": "61–62, 65–70"},
        {"id": "r-purpose", "section": "reading", "name": "写作目的与细节", "desc": "阅读邮件或公告，判断写作目的和内容细节（63–64 题）", "range": "63–64"},
    ]
