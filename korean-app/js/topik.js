/* TOPIK I preparation: learning path, full mock exams, section drills,
   type drills, immediate-feedback practice, results, review and wrong book. */
(function (root) {
  "use strict";

  var Store = root.Store;
  var Deck = root.Deck;
  var EXAMS = (root.TOPIK_EXAMS || []).slice();
  var TYPES = (root.TOPIK_TYPES || []).slice();
  var GRAMMAR_ITEMS = root.GRAMMAR_ITEMS || [];
  var READER_TEXTS = root.READER_TEXTS || [];

  var EXAM_BY_ID = {};
  var TYPE_BY_ID = {};
  var Q_BY_ID = {};
  var GROUP_BY_EXAM = {};

  EXAMS.forEach(function (exam) {
    EXAM_BY_ID[exam.id] = exam;
    GROUP_BY_EXAM[exam.id] = {};
    (exam.groups || []).forEach(function (g) {
      GROUP_BY_EXAM[exam.id][g.id] = g;
    });
    exam.questions.forEach(function (q) {
      q.examId = exam.id;
      q.qid = exam.id + ":" + q.no;
      Q_BY_ID[q.qid] = q;
      q.exam = exam;
    });
  });
  TYPES.forEach(function (t) {
    TYPE_BY_ID[t.id] = t;
  });

  var CIRCLED = ["①", "②", "③", "④"];
  var TARGET = 150;
  var PASS_L1 = 80;
  var PASS_L2 = 140;

  var ctx = null;
  var ui = {
    resultFilters: {},
    reviewSection: "all",
    reviewExam: null,
  };
  var audio = new Audio();
  audio.preload = "none";
  var currentAudioQid = null;
  var lastAutoQid = null;
  var timeoutHandled = false;

  /* ---------------------------------------------------------------- utils */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function clone(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function pct(n, d) {
    return d ? Math.round((n / d) * 100) : 0;
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + " 分 " + (s < 10 ? "0" : "") + s + " 秒";
  }

  function fmtClock(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h ? h + ":" : "") + (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
  }

  function fmtDate(ts) {
    if (!ts) return "";
    return new Date(ts).toLocaleDateString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function fmtDateTime(ts) {
    if (!ts) return "";
    return new Date(ts).toLocaleString("zh-CN", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function state() {
    return ctx.getState();
  }

  function ts() {
    var st = state();
    if (!st.topik) st.topik = { attempts: [], wrong: {}, types: {}, active: null };
    if (!Array.isArray(st.topik.attempts)) st.topik.attempts = [];
    if (!st.topik.wrong || typeof st.topik.wrong !== "object") st.topik.wrong = {};
    if (!st.topik.types || typeof st.topik.types !== "object") st.topik.types = {};
    return st.topik;
  }

  function save() {
    Store.save(state());
  }

  function go(hash) {
    if (location.hash === hash) ctx.rerender();
    else location.hash = hash;
  }

  function iconSvg(name, size) {
    size = size || 16;
    var paths = {
      play: '<path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor" stroke="none"/>',
      flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      back: '<path d="m15 18-6-6 6-6"/>',
      arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
      check: '<path d="m20 6-11 11-5-5"/>',
      headphone: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/>',
      book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
      target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
      layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
      list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    };
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || "") + "</svg>";
  }

  /* ---------------------------------------------------------------- data helpers */

  function groupOf(q) {
    return (GROUP_BY_EXAM[q.examId] || {})[q.group] || { instruction: "", instructionZh: "", section: q.section };
  }

  function passageData(q) {
    var g = groupOf(q);
    return {
      passage: q.passage != null ? q.passage : g.passage || "",
      passageZh: q.passageZh != null ? q.passageZh : g.passageZh || "",
      image: q.image || g.image || "",
    };
  }

  function typeName(id) {
    return (TYPE_BY_ID[id] || {}).name || id;
  }

  function qAudioPath(q) {
    return "assets/topik/" + q.examId + "/audio/" + q.audio;
  }

  function allQuestions() {
    var out = [];
    EXAMS.forEach(function (exam) {
      exam.questions.forEach(function (q) { out.push(q); });
    });
    return out;
  }

  function typeQuestionCount(typeId) {
    return allQuestions().filter(function (q) { return q.type === typeId; }).length;
  }

  function nextGrammar() {
    var g = state().grammar || {};
    for (var i = 0; i < GRAMMAR_ITEMS.length; i++) {
      var item = GRAMMAR_ITEMS[i];
      if (!(g[item.id] && g[item.id].completed)) return item;
    }
    return null;
  }

  function nextReading() {
    var r = state().reading || {};
    for (var i = 0; i < READER_TEXTS.length; i++) {
      var text = READER_TEXTS[i];
      if (!(r[text.id] && r[text.id].read)) return text;
    }
    return null;
  }

  function examLabel(examId) {
    return (EXAM_BY_ID[examId] || {}).label || examId;
  }

  function attemptStats(a) {
    var sections = {
      listening: { score: 0, max: 0, correct: 0, count: 0 },
      reading: { score: 0, max: 0, correct: 0, count: 0 },
    };
    var types = {};
    var score = 0, max = 0, correct = 0, wrong = 0, blank = 0;
    var qids = (a && a.qids) || [];
    qids.forEach(function (qid) {
      var q = Q_BY_ID[qid];
      if (!q) return;
      var sec = sections[q.section];
      sec.max += q.points;
      sec.count += 1;
      max += q.points;
      var ans = a.answers ? a.answers[qid] : undefined;
      var ok = ans === q.answer;
      if (ans === undefined || ans === null) blank += 1;
      if (ok) {
        sec.score += q.points;
        sec.correct += 1;
        score += q.points;
        correct += 1;
      } else if (ans !== undefined && ans !== null) {
        wrong += 1;
      }
      var t = types[q.type] || (types[q.type] = { correct: 0, total: 0 });
      t.total += 1;
      if (ok) t.correct += 1;
    });
    var count = qids.length;
    var both = sections.listening.count === 30 && sections.reading.count === 40;
    var single = !both && (sections.listening.count === 30 || sections.reading.count === 40);
    var accuracy = count ? correct / count : 0;
    var scaled = max ? (score / max) * 200 : 0;
    var level = { code: "practice", label: "练习正确率 " + Math.round(accuracy * 100) + "%", tone: "ok" };
    if (both) {
      if (score >= PASS_L2) level = { code: "L2", label: "Level 2", tone: "good" };
      else if (score >= PASS_L1) level = { code: "L1", label: "Level 1", tone: "ok" };
      else level = { code: "none", label: "未达 Level 1", tone: "low" };
    } else if (single) {
      if (scaled >= PASS_L2) level = { code: "est2", label: "单科换算 ≈ Level 2 水平", tone: "good" };
      else if (scaled >= PASS_L1) level = { code: "est1", label: "单科换算 ≈ Level 1 水平", tone: "ok" };
      else level = { code: "est0", label: "单科换算低于 Level 1 水平", tone: "low" };
    }
    return {
      sections: sections,
      types: types,
      score: score,
      max: max,
      correct: correct,
      wrong: wrong,
      blank: blank,
      count: count,
      accuracy: accuracy,
      both: both,
      single: single,
      scaled: scaled,
      level: level,
    };
  }

  function bestAttempt(filterFn, scoreFn) {
    var best = null;
    (ts().attempts || []).forEach(function (a) {
      if (!filterFn(a)) return;
      if (!best || scoreFn(a) > scoreFn(best)) best = a;
    });
    return best;
  }

  function fullAttempts() {
    return (ts().attempts || []).filter(function (a) {
      return a.mode === "mock" && a.examId && EXAM_BY_ID[a.examId] && attemptStats(a).both;
    });
  }

  function attemptByMode(examId, mode, section) {
    return (ts().attempts || []).filter(function (a) {
      if (a.mode !== mode) return false;
      if (examId && a.examId !== examId) return false;
      if (section && a.mode === "section") {
        var first = Q_BY_ID[a.qids[0]];
        if (!first || first.section !== section) return false;
      }
      return true;
    });
  }

  /* ---------------------------------------------------------------- session lifecycle */

  function activeSession() {
    return ts().active || null;
  }

  function isStrict(s) {
    return !!s && (s.mode === "mock" || s.mode === "section");
  }

  function currentQ(s) {
    return Q_BY_ID[s.qids[s.idx]];
  }

  function scopeItems(s) {
    var sec = isStrict(s) ? s.phase : null;
    var out = [];
    s.qids.forEach(function (qid, i) {
      var q = Q_BY_ID[qid];
      if (!q) return;
      if (sec && q.section !== sec) return;
      out.push({ q: q, i: i });
    });
    return out;
  }

  function saveActive() {
    save();
  }

  function stopAudio() {
    try {
      audio.pause();
      audio.removeAttribute("src");
      if (audio.load) audio.load();
    } catch (e) { /* ignore */ }
    currentAudioQid = null;
    lastAutoQid = null;
    updateAudioButton();
    updateAudioBar(0);
  }

  function startSession(opts) {
    var existing = activeSession();
    if (existing) {
      if (!window.confirm("有进行中的考试或练习，开始新的会放弃当前进度。确定继续吗？")) return;
    }
    stopAudio();
    var exam = opts.examId ? EXAM_BY_ID[opts.examId] : null;
    var mode = opts.mode;
    var section = opts.section || "both";
    var qids = [];
    var label = "";
    var now = Date.now();
    if (mode === "mock") {
      qids = exam.questions.map(function (q) { return q.qid; });
      label = exam.label + " · 完整模拟考";
      section = "both";
    } else if (mode === "section") {
      qids = exam.questions.filter(function (q) { return q.section === section; }).map(function (q) { return q.qid; });
      label = exam.label + (section === "listening" ? " · 听力专项" : " · 阅读专项");
    } else if (mode === "practice") {
      qids = exam.questions.filter(function (q) { return section === "both" || q.section === section; }).map(function (q) { return q.qid; });
      label = exam.label + (section === "both" ? " · 学习模式" : section === "listening" ? " · 听力学习" : " · 阅读学习");
    } else if (mode === "types") {
      var type = TYPE_BY_ID[opts.typeId];
      if (!type) return;
      qids = allQuestions().filter(function (q) { return q.type === opts.typeId; }).map(function (q) { return q.qid; });
      label = "题型专练 · " + type.name;
      section = "both";
    } else if (mode === "wrong") {
      qids = Object.keys(ts().wrong || {}).filter(function (qid) { return Q_BY_ID[qid]; });
      qids.sort(function (a, b) {
        var qa = Q_BY_ID[a], qb = Q_BY_ID[b];
        if (qa.examId !== qb.examId) return qa.examId < qb.examId ? -1 : 1;
        return qa.no - qb.no;
      });
      if (!qids.length) {
        ctx.toast("错题本是空的，先去练习或模考吧。");
        return;
      }
      label = "错题重练";
      section = "both";
    } else if (mode === "single") {
      var q = Q_BY_ID[opts.qid];
      if (!q) return;
      qids = [opts.qid];
      label = "单题重练 · " + examLabel(q.examId) + " 第 " + q.no + " 题";
      section = "both";
      exam = null;
    } else {
      return;
    }
    if (!qids.length) {
      ctx.toast("没有可用的题目。");
      return;
    }
    var strict = mode === "mock" || mode === "section";
    var phase = strict ? (mode === "mock" ? "listening" : section) : null;
    var deadline = null;
    if (strict) {
      var limits = exam.limits || { listening: 40, reading: 60 };
      var minutes = mode === "mock" ? limits.listening : limits[section] || 40;
      deadline = now + minutes * 60000;
    }
    ts().active = {
      examId: exam ? exam.id : null,
      mode: mode,
      section: section,
      phase: phase,
      qids: qids,
      idx: 0,
      answers: {},
      flags: {},
      played: {},
      startedAt: now,
      phaseStartedAt: now,
      deadline: deadline,
      timed: strict,
      typeId: opts.typeId || null,
      label: label,
      updatedAt: now,
    };
    timeoutHandled = false;
    saveActive();
    go("#/topik/session");
  }

  function selectOption(index) {
    var s = activeSession();
    if (!s) return;
    var q = currentQ(s);
    if (!q) return;
    var strict = isStrict(s);
    if (!strict && s.answers[q.qid] !== undefined) return;
    s.answers[q.qid] = index;
    s.updatedAt = Date.now();
    saveActive();
    ctx.rerender();
    if (strict) updateAudioButton();
  }

  function moveBy(step) {
    var s = activeSession();
    if (!s) return;
    var scope = scopeItems(s);
    var pos = -1;
    scope.forEach(function (x, k) { if (x.i === s.idx) pos = k; });
    var nextPos = pos + step;
    if (nextPos < 0 || nextPos >= scope.length) return;
    s.idx = scope[nextPos].i;
    s.updatedAt = Date.now();
    saveActive();
    ctx.rerender();
    window.scrollTo(0, 0);
  }

  function jumpTo(idx) {
    var s = activeSession();
    if (!s) return;
    var scope = scopeItems(s);
    var ok = scope.some(function (x) { return x.i === idx; });
    if (!ok) return;
    s.idx = idx;
    s.updatedAt = Date.now();
    saveActive();
    ctx.rerender();
    window.scrollTo(0, 0);
  }

  function toggleFlag() {
    var s = activeSession();
    if (!s) return;
    var q = currentQ(s);
    if (!q) return;
    if (s.flags[q.qid]) delete s.flags[q.qid];
    else s.flags[q.qid] = true;
    saveActive();
    ctx.rerender();
  }

  function beginReadingPhase(s, auto) {
    if (!s || s.mode !== "mock" || s.phase !== "listening") return;
    var exam = EXAM_BY_ID[s.examId];
    var first = -1;
    s.qids.forEach(function (qid, i) {
      if (first < 0 && Q_BY_ID[qid] && Q_BY_ID[qid].section === "reading") first = i;
    });
    if (first < 0) return;
    var now = Date.now();
    s.phase = "reading";
    s.idx = first;
    s.phaseStartedAt = now;
    s.deadline = now + ((exam.limits && exam.limits.reading) || 60) * 60000;
    s.updatedAt = now;
    timeoutHandled = false;
    stopAudio();
    saveActive();
    ctx.toast(auto ? "听力时间到，已自动进入阅读（60 分钟）。" : "听力结束，开始阅读（60 分钟）。");
    if (location.hash.indexOf("#/topik/session") === 0) {
      ctx.rerender();
      window.scrollTo(0, 0);
    }
  }

  function applyAnswersToStats(s, qids, now) {
    var t = ts();
    qids.forEach(function (qid) {
      var q = Q_BY_ID[qid];
      if (!q) return;
      var ans = s.answers[qid];
      var ok = ans === q.answer;
      if (ok) {
        delete t.wrong[qid];
      } else {
        var prev = t.wrong[qid] || {};
        t.wrong[qid] = {
          count: (Number(prev.count) || 0) + 1,
          lastAt: now,
          examId: q.examId,
          no: q.no,
          lastChoice: ans === undefined || ans === null ? -1 : ans,
        };
      }
      if (s.mode !== "single") {
        var st = t.types[q.type] || { correct: 0, total: 0 };
        st.total += 1;
        if (ok) st.correct += 1;
        t.types[q.type] = st;
      }
    });
  }

  function submitSession(auto) {
    var s = activeSession();
    if (!s) return;
    stopAudio();
    var strict = isStrict(s);
    var now = Date.now();
    var qids = s.qids.slice();
    if (!strict) {
      qids = qids.filter(function (qid) { return s.answers[qid] !== undefined; });
    }
    if (!qids.length) {
      ts().active = null;
      save();
      ctx.toast("本次没有作答任何题目，已退出。");
      go("#/topik");
      return;
    }
    var attempt = {
      id: "tk" + now,
      examId: s.examId || "mixed",
      mode: s.mode,
      label: s.label,
      typeId: s.typeId || null,
      startedAt: s.startedAt,
      finishedAt: now,
      durationSec: Math.max(0, Math.round((now - s.startedAt) / 1000)),
      qids: qids,
      answers: clone(s.answers),
      autoSubmitted: !!auto,
    };
    applyAnswersToStats(s, qids, now);
    ts().attempts.push(attempt);
    ts().active = null;
    save();
    var stats = attemptStats(attempt);
    var beans = 0;
    if (strict) beans = s.mode === "mock" ? 20 : 10;
    else if (qids.length >= 5) beans = 5;
    if (beans && root.Store && Store.addBeans) {
      Store.addBeans(state(), beans);
      ctx.toast("已完成 · 咖啡豆 +" + beans + " ☕");
    }
    if (auto && location.hash.indexOf("#/topik/session") !== 0) {
      ctx.toast("考试时间到，已自动交卷。");
      ctx.rerender();
      return;
    }
    go("#/topik/result/" + attempt.id);
    if (auto) ctx.toast("时间到，已自动交卷。");
  }

  function primarySubmit() {
    var s = activeSession();
    if (!s) return;
    if (isStrict(s) && s.mode === "mock" && s.phase === "listening") {
      beginReadingPhase(s, false);
      return;
    }
    if (isStrict(s)) {
      var unanswered = s.qids.filter(function (qid) { return s.answers[qid] === undefined; }).length;
      var msg = unanswered ? "还有 " + unanswered + " 题未作答，确定交卷吗？" : "确定交卷吗？交卷后不能修改答案。";
      if (!window.confirm(msg)) return;
    }
    submitSession(false);
  }

  function leaveSession() {
    var s = activeSession();
    if (!s) {
      go("#/topik");
      return;
    }
    if (isStrict(s)) {
      if (!window.confirm("暂离后计时不会暂停。可以从 TOPIK 首页的「继续考试」回到这里。确定暂离吗？")) return;
      stopAudio();
      go("#/topik");
      return;
    }
    var answered = s.qids.filter(function (qid) { return s.answers[qid] !== undefined; }).length;
    if (answered > 0) {
      if (!window.confirm("结束本次练习并查看结果？已作答的 " + answered + " 题会按规定记入错题本。")) return;
      submitSession(false);
    } else {
      stopAudio();
      ts().active = null;
      save();
      go("#/topik");
    }
  }

  function abandonActive() {
    var s = activeSession();
    if (!s) return;
    if (!window.confirm("确定放弃进行中的「" + s.label + "」吗？本次作答不会保存。")) return;
    stopAudio();
    ts().active = null;
    save();
    ctx.rerender();
    ctx.toast("已放弃本次考试。");
  }

  /* ---------------------------------------------------------------- audio */

  function audioStateFor(q) {
    var s = activeSession();
    if (!s) return { strict: false, played: false };
    var strict = isStrict(s);
    return { strict: strict, played: !!(strict && s.played[q.qid]) };
  }

  function playQuestion(q, auto) {
    var s = activeSession();
    var strict = s && isStrict(s);
    if (strict && s.played[q.qid]) {
      updateAudioButton();
      return;
    }
    if (currentAudioQid !== q.qid) {
      audio.pause();
      audio.src = qAudioPath(q);
      audio.currentTime = 0;
      currentAudioQid = q.qid;
    }
    updateAudioBar(0);
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function () {
        if (auto) {
          var btn = document.querySelector('[data-tk="play-audio"]');
          if (btn && !btn.disabled) btn.textContent = "点击播放音频";
        }
      });
    }
  }

  function playReviewAudio(src) {
    audio.pause();
    audio.src = src;
    audio.currentTime = 0;
    currentAudioQid = null;
    updateAudioBar(0);
    var p = audio.play();
    if (p && p.catch) p.catch(function () { ctx.toast("无法播放音频，请检查浏览器设置。", "error"); });
  }

  function updateAudioBar(ratio) {
    var bar = document.getElementById("topik-audio-bar");
    if (bar) bar.style.width = Math.max(0, Math.min(100, Math.round(ratio * 100))) + "%";
  }

  function updateAudioButton() {
    var s = activeSession();
    if (!s) return;
    var q = currentQ(s);
    var btn = document.querySelector('[data-tk="play-audio"]');
    if (!q || !btn) return;
    var strict = isStrict(s);
    var playing = currentAudioQid === q.qid && !audio.paused && !audio.ended;
    if (strict && s.played[q.qid]) {
      btn.disabled = true;
      btn.classList.remove("btn-primary");
      btn.classList.add("btn-ghost");
      btn.textContent = playing ? "播放中…" : "已播放（不可重播）";
    } else {
      btn.disabled = false;
      btn.textContent = playing ? "播放中…" : strict ? "播放音频（仅一次）" : (s.played[q.qid] ? "重新播放音频" : "播放音频");
    }
  }

  audio.addEventListener("playing", function () {
    var s = activeSession();
    if (s && currentAudioQid) {
      s.played[currentAudioQid] = true;
      if (isStrict(s)) saveActive();
    }
    updateAudioButton();
  });
  audio.addEventListener("timeupdate", function () {
    if (audio.duration && isFinite(audio.duration)) updateAudioBar(audio.currentTime / audio.duration);
  });
  audio.addEventListener("ended", function () {
    updateAudioBar(1);
    updateAudioButton();
  });
  audio.addEventListener("pause", function () {
    updateAudioButton();
  });

  /* ---------------------------------------------------------------- rendering helpers */

  function exampleHtml(g) {
    var ex = g.example;
    if (!ex) return "";
    var lines = (ex.lines || ex.dialogue || []).map(function (l) {
      return '<div class="tk-ex-line"><span class="tk-tr-spk">' + esc(l.s || "가") + '</span><div><div lang="ko">' + (esc(l.ko) || "________________") + '</div>' + (l.zh ? '<div class="tk-tr-zh" lang="zh-CN">' + esc(l.zh) + "</div>" : "") + "</div></div>";
    }).join("");
    var opts = (ex.options || []).map(function (o, i) {
      return '<span class="' + (i === ex.answer ? "right" : "") + '">' + CIRCLED[i] + " " + esc(o) + "</span>";
    }).join("");
    return (
      '<details class="tk-example"><summary>查看例题与说明</summary>' +
      '<div class="tk-example-body"><div class="tk-example-tag">' + esc(g.instruction) + "</div>" +
      '<div class="tk-example-lines">' + lines + "</div>" +
      '<div class="tk-example-opts">' + opts + "</div>" +
      '<p class="tk-example-zh" lang="zh-CN">' + esc(g.instructionZh) + "</p>" +
      "</div></details>"
    );
  }

  function instructionHtml(g) {
    return (
      '<div class="tk-instruction">' +
      '<div class="tk-inst-ko" lang="ko">' + esc(g.instruction) + "</div>" +
      '<div class="tk-inst-zh" lang="zh-CN">' + esc(g.instructionZh) + "</div>" +
      "</div>"
    );
  }

  function audioCardHtml(q, strict, played) {
    var disabled = strict && played;
    return (
      '<div class="tk-audio-card" data-qid="' + esc(q.qid) + '">' +
      '<div class="tk-audio-icon">' + iconSvg("headphone", 22) + "</div>" +
      '<div class="tk-audio-main">' +
      '<div class="tk-audio-row"><button class="btn btn-primary tk-audio-btn' + (disabled ? " btn-ghost" : "") + '" data-tk="play-audio"' + (disabled ? " disabled" : "") + ">" + (disabled ? "已播放（不可重播）" : strict ? "播放音频（仅一次）" : "播放音频") + "</button>" +
      "<div class=\"tk-audio-meta\"><strong>第 " + q.no + " 题听力音档</strong><span>" + (strict ? "模拟考规则：每题只播放一次，不能暂停或重播。" : "学习模式：可反复播放；答题后显示听力原文与翻译。") + "</span></div></div>" +
      '<div class="tk-audio-track"><div class="tk-audio-fill" id="topik-audio-bar"></div></div>' +
      "</div></div>"
    );
  }

  function reviewAudioHtml(q) {
    return (
      '<div class="tk-audio-card review">' +
      '<div class="tk-audio-icon">' + iconSvg("headphone", 22) + "</div>" +
      '<div class="tk-audio-main"><div class="tk-audio-row">' +
      '<button class="btn btn-soft tk-audio-btn" data-tk="play-review" data-src="' + esc(qAudioPath(q)) + '">' + iconSvg("play", 14) + " 播放第 " + q.no + " 题音档</button>" +
      '<div class="tk-audio-meta"><span>回顾模式可反复播放，下方附听力原文与中文翻译。</span></div>' +
      "</div></div></div>"
    );
  }

  function optionsHtml(q, opts) {
    var selected = opts.selected;
    var reveal = !!opts.reveal;
    var locked = !!opts.locked;
    var showZh = !!opts.showZh;
    var items = q.options.map(function (o, i) {
      var cls = "tk-option";
      if (selected === i) cls += " selected";
      if (reveal) {
        if (i === q.answer) cls += " correct";
        else if (selected === i) cls += " wrong";
      }
      var inner =
        '<span class="tk-option-no">' + CIRCLED[i] + "</span>" +
        (q.imageOptions ? "" : '<span class="tk-option-text"><span lang="ko">' + esc(o) + "</span>" + (showZh ? '<span class="tk-option-zh" lang="zh-CN">' + esc(q.optionsZh[i]) + "</span>" : "") + "</span>") +
        (reveal && i === q.answer ? '<span class="tk-option-badge">正确答案</span>' : "") +
        (reveal && selected === i && i !== q.answer ? '<span class="tk-option-badge wrong">你的选择</span>' : "");
      if (locked) {
        return '<button class="' + cls + '" disabled aria-pressed="' + (selected === i ? "true" : "false") + '">' + inner + "</button>";
      }
      return '<button class="' + cls + '" data-tk="select-option" data-index="' + i + '" aria-pressed="' + (selected === i ? "true" : "false") + '">' + inner + "</button>";
    }).join("");
    var html = '<div class="tk-options' + (q.imageOptions ? " image-options" : "") + '">' + items + "</div>";
    if (q.imageOptions && showZh) {
      html += '<div class="tk-image-option-zh" lang="zh-CN">选项：' + q.optionsZh.map(function (z, i) { return CIRCLED[i] + " " + esc(z); }).join(" · ") + "</div>";
    }
    return html;
  }

  function knowledgeHtml(q) {
    var cards = (q.knowledge || []).map(function (k) {
      var card = Deck.byWord ? Deck.byWord[k.ko] : null;
      var actions = "";
      if (card) actions += '<button class="tk-k-link" data-tk="open-word" data-word="' + esc(k.ko) + '">词卡</button>';
      if (k.g && root.GRAMMAR_ITEMS && root.GRAMMAR_ITEMS.some(function (g) { return g.id === k.g; })) {
        actions += '<a class="tk-k-link" href="#/grammar/item/' + esc(k.g) + '">语法课</a>';
      }
      return (
        '<div class="tk-k-card"><div class="tk-k-main"><span class="tk-k-ko" lang="ko">' + esc(k.ko) + '</span><span class="tk-k-zh" lang="zh-CN">' + esc(k.zh) + "</span></div>" +
        (actions ? '<div class="tk-k-actions">' + actions + "</div>" : "") + "</div>"
      );
    }).join("");
    return '<div class="tk-knowledge"><h4>知识点</h4><div class="tk-knowledge-grid">' + cards + "</div></div>";
  }

  function transcriptHtml(q) {
    if (!q.transcript || !q.transcript.length) return "";
    return (
      '<div class="tk-analysis-block"><h4>听力原文与翻译</h4><div class="tk-transcript">' +
      q.transcript.map(function (l) {
        return (
          '<div class="tk-tr-line"><span class="tk-tr-spk">' + esc(l.s) + '</span><div><div class="tk-tr-ko" lang="ko">' + esc(l.ko) + '</div><div class="tk-tr-zh" lang="zh-CN">' + esc(l.zh) + "</div></div></div>"
        );
      }).join("") +
      "</div></div>"
    );
  }

  function analysisHtml(q) {
    return (
      (q.section === "listening" ? transcriptHtml(q) : "") +
      '<div class="tk-analysis-block"><h4>解析</h4><p class="tk-explanation-text">' + esc(q.explanation) + "</p></div>" +
      knowledgeHtml(q)
    );
  }

  function feedbackHtml(q, selected) {
    var ok = selected === q.answer;
    return (
      '<div class="tk-feedback ' + (ok ? "ok" : "bad") + '">' +
      '<div class="tk-feedback-head"><span class="tk-feedback-badge">' + (ok ? "回答正确" : "回答错误") + "</span>" +
      "<span>你的答案 <strong>" + CIRCLED[selected] + "</strong> · 正确答案 <strong>" + CIRCLED[q.answer] + "</strong></span></div>" +
      analysisHtml(q) +
      "</div>"
    );
  }

  function stemHtml(q, opts) {
    opts = opts || {};
    var g = groupOf(q);
    var pd = passageData(q);
    var showZh = !!opts.showZh;
    var showPrompt = opts.showPrompt !== false;
    var html = instructionHtml(g) + exampleHtml(g);
    if (q.section === "reading") {
      if (pd.passage) {
        html += '<div class="tk-passage" lang="ko">' + esc(pd.passage) + "</div>";
      }
      if (pd.image) {
        html += '<figure class="tk-figure"><img loading="lazy" src="' + esc(pd.image) + '" alt="第 ' + q.no + ' 题阅读材料" /></figure>';
      }
      if (showZh && pd.passageZh) {
        html += '<div class="tk-passage-zh" lang="zh-CN"><span>参考译文</span><p>' + esc(pd.passageZh) + "</p></div>";
      }
    } else if (pd.image) {
      html += '<figure class="tk-figure"><img loading="lazy" src="' + esc(pd.image) + '" alt="第 ' + q.no + ' 题图片选项" /></figure>';
    }
    if (showPrompt && q.prompt) {
      html += '<div class="tk-prompt" lang="ko">' + esc(q.prompt) + "</div>";
      if (showZh && q.promptZh) html += '<div class="tk-prompt-zh" lang="zh-CN">' + esc(q.promptZh) + "</div>";
    }
    return html;
  }

  function reviewCardHtml(q, opts) {
    opts = opts || {};
    var exam = EXAM_BY_ID[q.examId];
    var selected = undefined;
    if (opts.attempt) selected = opts.attempt.answers[q.qid];
    else if (opts.wrongInfo && opts.wrongInfo.lastChoice >= 0) selected = opts.wrongInfo.lastChoice;
    var hasAns = selected !== undefined && selected !== null;
    var correct = hasAns && selected === q.answer;
    var status = !hasAns ? "未作答" : correct ? "正确" : "错误";
    var tone = !hasAns ? "blank" : correct ? "ok" : "bad";
    var meta = [];
    if (opts.attempt) {
      meta.push('<span class="tk-review-status ' + tone + '">' + status + "</span>");
      if (hasAns) meta.push("<span>你的答案 " + CIRCLED[selected] + "</span>");
    } else if (opts.wrongInfo) {
      meta.push('<span class="tk-review-status bad">错 ' + (opts.wrongInfo.count || 1) + " 次</span>");
      if (opts.wrongInfo.lastChoice >= 0) meta.push("<span>上次选择 " + CIRCLED[opts.wrongInfo.lastChoice] + "</span>");
    }
    meta.push("<span>正确答案 " + CIRCLED[q.answer] + "</span>");
    meta.push("<span>" + q.points + " 分</span>");

    var body = stemHtml(q, { showZh: true, showPrompt: true });
    if (q.section === "listening") body += reviewAudioHtml(q);
    body += optionsHtml(q, { selected: hasAns ? selected : undefined, reveal: true, showZh: true, locked: true });
    body += analysisHtml(q);
    if (opts.showRemove) {
      body += '<div class="tk-review-actions"><button class="btn btn-soft btn-sm" data-tk="remove-wrong" data-qid="' + esc(q.qid) + '">已掌握，移出错题本</button><button class="btn btn-ghost btn-sm" data-tk="practice-one" data-qid="' + esc(q.qid) + '">只练这一题</button></div>';
    }
    return (
      '<details class="tk-review-card ' + tone + '"' + (opts.open ? " open" : "") + ">" +
      '<summary class="tk-review-summary">' +
      '<span class="tk-review-no">第 ' + q.no + " 题</span>" +
      '<span class="tk-review-title">' + esc(exam ? exam.label : "") + " · " + esc(typeName(q.type)) + "</span>" +
      '<span class="tk-review-meta">' + meta.join("") + "</span>" +
      "</summary>" +
      '<div class="tk-review-body">' + body + "</div>" +
      "</details>"
    );
  }

  /* ---------------------------------------------------------------- session render */

  function sessionHeaderHtml(s, q, scope, pos) {
    var strict = isStrict(s);
    var phase = strict ? s.phase : q.section;
    var phaseLabel = phase === "listening" ? "听力" : "阅读";
    var phaseCount = scope.length;
    var submitLabel = strict ? (s.mode === "mock" && s.phase === "listening" ? "结束听力" : "交卷") : "结束练习";
    var flagged = !!s.flags[q.qid];
    var remain = s.timed ? Math.max(0, s.deadline - Date.now()) : 0;
    return (
      '<div class="tk-exam-bar">' +
      '<div class="tk-exam-bar-left">' +
      '<button class="btn btn-ghost btn-sm" data-tk="leave-session">' + iconSvg("back", 15) + (strict ? " 暂离" : " 结束练习") + "</button>" +
      '<div class="tk-bar-title"><strong>' + esc(s.label) + "</strong>" +
      '<span class="tk-bar-sub">' + (strict ? phaseLabel + " · 第 " + (pos + 1) + " / " + phaseCount + " 题" : "第 " + (pos + 1) + " / " + phaseCount + " 题 · 即时解析") + "</span></div>" +
      "</div>" +
      '<div class="tk-exam-bar-right">' +
      (s.timed ? '<span class="tk-timer" id="topik-timer"' + (strict && phaseLabel === "阅读" ? "" : "") + ">" + iconSvg("clock", 16) + "<span>" + fmtClock(remain) + "</span></span>" : '<span class="tk-untimed-pill">学习模式 · 不计时</span>') +
      '<button class="btn btn-sm ' + (flagged ? "btn-soft tk-flagged" : "btn-ghost") + '" data-tk="flag" aria-pressed="' + (flagged ? "true" : "false") + '">' + iconSvg("flag", 15) + (flagged ? " 已标记" : " 标记") + "</button>" +
      (strict ? '<button class="btn btn-primary btn-sm" data-tk="submit">' + submitLabel + "</button>" : "") +
      "</div></div>"
    );
  }

  function sheetHtml(s, scope) {
    var strict = isStrict(s);
    var answered = scope.filter(function (x) { return s.answers[x.q.qid] !== undefined; }).length;
    var submitLabel = strict ? (s.mode === "mock" && s.phase === "listening" ? "结束听力，进入阅读" : "交卷") : "查看结果";
    var note = "";
    if (strict && s.mode === "mock") {
      note = s.phase === "listening" ? "听力 40 分钟。结束后自动进入阅读 60 分钟；阅读阶段不能返回听力。" : "阅读 60 分钟；时间到会自动交卷。";
    } else if (strict) {
      note = (s.phase === "listening" ? "听力" : "阅读") + "限时 " + ((EXAM_BY_ID[s.examId].limits || {})[s.phase] || 0) + " 分钟；时间到会自动交卷。";
    } else {
      note = "学习模式：选完立即显示答案、翻译与知识点；可随时结束并查看结果。";
    }
    var buttons = scope.map(function (x) {
      var cls = "tk-sheet-btn";
      if (s.answers[x.q.qid] !== undefined) cls += " answered";
      if (s.flags[x.q.qid]) cls += " flagged";
      if (x.i === s.idx) cls += " current";
      return '<button class="' + cls + '" data-tk="jump" data-idx="' + x.i + '" aria-label="第 ' + x.q.no + " 题" + (s.answers[x.q.qid] !== undefined ? "，已作答" : "，未作答") + (s.flags[x.q.qid] ? "，已标记" : "") + '">' + x.q.no + "</button>";
    }).join("");
    return (
      '<aside class="panel tk-sheet">' +
      '<div class="tk-sheet-head"><h3>答题卡</h3><span>已答 ' + answered + " / " + scope.length + "</span></div>" +
      '<div class="tk-sheet-grid">' + buttons + "</div>" +
      '<div class="tk-sheet-legend"><span><i class="dot answered"></i>已答</span><span><i class="dot blank"></i>未答</span><span><i class="dot current"></i>当前</span><span><i class="dot flagged"></i>标记</span></div>' +
      '<button class="btn btn-primary tk-sheet-submit" data-tk="submit">' + submitLabel + "</button>" +
      '<p class="tk-sheet-note">' + note + "</p>" +
      "</aside>"
    );
  }

  function renderSession() {
    var s = activeSession();
    if (!s) {
      return (
        '<div class="topik-page"><div class="panel tk-empty-panel"><h2>没有进行中的考试</h2><p>从 TOPIK 首页选择一套试卷开始，或继续你的学习路径。</p><a class="btn btn-primary" href="#/topik">返回 TOPIK 首页 ' + iconSvg("arrow", 15) + "</a></div></div>"
      );
    }
    var q = currentQ(s);
    if (!q) {
      return '<div class="topik-page"><div class="panel tk-empty-panel"><h2>题目数据异常</h2><p>请退出后重新开始。</p><button class="btn btn-primary" data-tk="leave-session">返回</button></div></div>';
    }
    var strict = isStrict(s);
    var scope = scopeItems(s);
    var pos = 0;
    scope.forEach(function (x, k) { if (x.i === s.idx) pos = k; });
    var answered = s.answers[q.qid] !== undefined;
    var selected = s.answers[q.qid];
    var showZh = !strict && answered;
    var g = groupOf(q);
    var pd = passageData(q);
    var atFirst = pos === 0;
    var atLast = pos === scope.length - 1;
    var nextLabel;
    if (strict && s.mode === "mock" && s.phase === "listening" && atLast) nextLabel = "进入阅读 " + iconSvg("arrow", 15);
    else if (atLast) nextLabel = strict ? "交卷" : "查看结果 " + iconSvg("arrow", 15);
    else nextLabel = "下一题 " + iconSvg("arrow", 15);
    var showListeningPrompt = q.section !== "listening" || !strict || showZh;

    // Build card in a single consistent path
    var inner = "";
    inner += '<div class="tk-q-head"><div class="tk-q-no">第 <strong>' + q.no + "</strong> 题</div>" +
      '<div class="tk-q-meta"><span class="pill">' + esc(typeName(q.type)) + "</span><span>" + q.points + " 分</span>" +
      (strict ? '<span class="tk-strict-pill">' + (s.mode === "mock" ? "模拟考" : "限时专项") + "</span>" : '<span class="tk-practice-pill">即时解析</span>') + "</div></div>";
    inner += instructionHtml(g) + exampleHtml(g);
    if (q.section === "listening") inner += audioCardHtml(q, strict, !!(strict && s.played[q.qid]));
    if (q.section === "reading") {
      if (pd.passage) inner += '<div class="tk-passage" lang="ko">' + esc(pd.passage) + "</div>";
      if (pd.image) inner += '<figure class="tk-figure"><img loading="lazy" src="' + esc(pd.image) + '" alt="第 ' + q.no + ' 题阅读材料" /></figure>';
      if (showZh && pd.passageZh) inner += '<div class="tk-passage-zh" lang="zh-CN"><span>参考译文</span><p>' + esc(pd.passageZh) + "</p></div>";
    } else if (pd.image) {
      inner += '<figure class="tk-figure"><img loading="lazy" src="' + esc(pd.image) + '" alt="第 ' + q.no + ' 题图片选项" /></figure>';
    }
    if (showListeningPrompt && q.prompt) {
      inner += '<div class="tk-prompt" lang="ko">' + esc(q.prompt) + "</div>";
      if (showZh && q.promptZh) inner += '<div class="tk-prompt-zh" lang="zh-CN">' + esc(q.promptZh) + "</div>";
    }
    inner += optionsHtml(q, {
      selected: selected,
      locked: !strict && answered,
      reveal: !strict && answered,
      showZh: showZh,
    });
    if (!strict && answered) inner += feedbackHtml(q, selected);

    var qcard = '<div class="panel tk-question-card' + (strict ? " strict" : " practice") + '" id="tk-question-card">' + inner + "</div>";
    var nav =
      '<div class="tk-q-nav">' +
      '<button class="btn btn-ghost" data-tk="prev"' + (atFirst ? " disabled" : "") + ">" + iconSvg("back", 15) + " 上一题</button>" +
      '<span class="tk-q-nav-hint">' + (strict ? "可先标记，交卷前都能修改答案" : (answered ? "已显示解析，可继续下一题" : "选择答案后立即显示解析")) + "</span>" +
      '<button class="btn btn-primary" data-tk="next">' + nextLabel + "</button>" +
      "</div>";

    return (
      '<div class="topik-page tk-session-page">' +
      sessionHeaderHtml(s, q, scope, pos) +
      '<div class="tk-session-grid">' +
      '<div class="tk-session-main">' + qcard + nav + "</div>" +
      sheetHtml(s, scope) +
      "</div></div>"
    );
  }

  /* ---------------------------------------------------------------- result & review */

  function resultFilterOf(attempt, stats) {
    if (ui.resultFilters[attempt.id]) return ui.resultFilters[attempt.id];
    return stats.wrong + stats.blank > 0 ? "wrong" : "all";
  }

  function renderResult(attemptId) {
    var attempt = null;
    (ts().attempts || []).forEach(function (a) { if (a.id === attemptId) attempt = a; });
    if (!attempt) {
      return '<div class="topik-page"><div class="panel tk-empty-panel"><h2>找不到这次成绩</h2><p>可能是进度被重置或尚未同步。</p><a class="btn btn-primary" href="#/topik">返回 TOPIK 首页</a></div></div>';
    }
    var stats = attemptStats(attempt);
    var filter = resultFilterOf(attempt, stats);
    var wrongTotal = stats.wrong + stats.blank;
    var byFilter = attempt.qids.filter(function (qid) {
      var q = Q_BY_ID[qid];
      if (!q) return false;
      var ans = attempt.answers[qid];
      var ok = ans === q.answer;
      if (filter === "wrong") return !ok;
      if (filter === "correct") return ok;
      return true;
    });
    var isExamLike = attempt.mode === "mock" || attempt.mode === "section";
    var targetGap = Math.max(0, TARGET - stats.score);
    var weak = Object.keys(stats.types).map(function (tid) {
      var t = stats.types[tid];
      return { id: tid, name: typeName(tid), correct: t.correct, total: t.total, acc: t.total ? t.correct / t.total : 0 };
    }).filter(function (x) { return x.total > 0 && x.acc < 0.8; }).sort(function (a, b) { return a.acc - b.acc; }).slice(0, 6);

    var heroTarget = "";
    if (stats.both) {
      heroTarget =
        '<div class="tk-target-bar-wrap"><div class="tk-target-labels"><span>0</span><span>Level 1 · 80</span><span>Level 2 · 140</span><span>150 目标</span><span>200</span></div>' +
        '<div class="tk-target-bar"><div class="tk-target-fill" style="width:' + Math.min(100, (stats.score / 200) * 100) + '%"></div>' +
        '<i class="tk-target-mark" style="left:40%" title="Level 1 · 80 分"></i><i class="tk-target-mark" style="left:70%" title="Level 2 · 140 分"></i><i class="tk-target-mark target" style="left:75%" title="目标 150 分"></i></div>' +
        '<p class="tk-target-gap">' + (targetGap > 0 ? "距离 150 分目标还差 <strong>" + targetGap + "</strong> 分。" : "已达到 150 分目标，继续保持！") + " " + (stats.level.code === "L2" ? "已达到 TOPIK I Level 2（140 分以上）。" : stats.level.code === "L1" ? "已获得 Level 1，离 Level 2 还差 " + Math.max(0, PASS_L2 - stats.score) + " 分。" : "还未达到 Level 1（80 分），先打牢基础再挑战。") + "</p></div>";
    } else {
      heroTarget = '<p class="tk-target-gap">' + (stats.single ? "单科成绩满分 100 分；等级标签为按单科得分换算的参考，不等同正式等级。" : "练习与题型专练不计算 TOPIK 等级，重点看正确率与薄弱题型。") + "</p>";
    }

    var sectionCards = [["listening", "听力"], ["reading", "阅读"]].filter(function (x) {
      return stats.sections[x[0]].max > 0;
    }).map(function (x) {
      var sec = stats.sections[x[0]];
      return '<div class="tk-result-channel"><div class="tk-result-channel-head"><span>' + x[1] + "</span><strong>" + sec.score + " <small>/ " + sec.max + "</small></strong></div>" +
        '<div class="tk-result-channel-bar"><div style="width:' + pct(sec.score, sec.max) + '%"></div></div>' +
        "<p>" + sec.correct + " / " + sec.count + " 题正确 · " + pct(sec.score, sec.max) + "%</p></div>";
    }).join("");

    var weakHtml = weak.length
      ? '<div class="tk-weak-list">' + weak.map(function (w) {
          return '<span class="tk-weak-chip"><strong>' + esc(w.name) + '</strong> ' + Math.round(w.acc * 100) + "% · " + w.correct + "/" + w.total + ' <button class="tk-k-link" data-tk="start-type" data-type="' + esc(w.id) + '">去专练</button></span>';
        }).join("") + "</div>"
      : '<p class="tk-muted-note">各题型正确率都在 80% 以上，继续保持。</p>';

    var retryBtn = "";
    if (attempt.mode === "mock") retryBtn = '<button class="btn btn-primary" data-tk="start-mock" data-exam="' + esc(attempt.examId) + '">再考一次完整模拟考</button>';
    else if (attempt.mode === "section") {
      var sec = Q_BY_ID[attempt.qids[0]] ? Q_BY_ID[attempt.qids[0]].section : "listening";
      retryBtn = '<button class="btn btn-primary" data-tk="start-section" data-exam="' + esc(attempt.examId) + '" data-section="' + sec + '">再练一次' + (sec === "listening" ? "听力" : "阅读") + "专项</button>";
    } else if (attempt.mode === "types" && attempt.typeId) {
      retryBtn = '<button class="btn btn-primary" data-tk="start-type" data-type="' + esc(attempt.typeId) + '">再练一次「' + esc(typeName(attempt.typeId)) + "」</button>";
    } else if (attempt.mode === "practice") {
      retryBtn = '<button class="btn btn-primary" data-tk="start-practice" data-exam="' + esc(attempt.examId) + '" data-section="both">再练一遍学习模式</button>';
    } else if (attempt.mode === "wrong") {
      retryBtn = '<button class="btn btn-primary" data-tk="start-wrong">继续重练错题</button>';
    }

    var filters = [["all", "全部", attempt.qids.length], ["wrong", "错题与未答", wrongTotal], ["correct", "正确", stats.correct]].map(function (f) {
      return '<button class="chip ' + (filter === f[0] ? "active" : "") + '" data-tk="result-filter" data-filter="' + f[0] + '" data-attempt="' + esc(attempt.id) + '">' + f[1] + " " + f[2] + "</button>";
    }).join("");

    var list = byFilter.map(function (qid) {
      var q = Q_BY_ID[qid];
      return reviewCardHtml(q, { attempt: attempt, open: filter === "wrong" });
    }).join("");

    return (
      '<div class="topik-page tk-result-page">' +
      '<div class="tk-breadcrumb"><a href="#/topik">TOPIK 首页</a><span>/</span><span>成绩报告</span></div>' +
      '<div class="tk-result-hero">' +
      '<div class="tk-result-hero-main"><p class="eyebrow">TOPIK I · 成绩报告</p><h1>' + esc(attempt.label) + "</h1>" +
      '<p class="tk-result-sub">' + fmtDateTime(attempt.finishedAt) + " · 用时 " + fmtDuration(attempt.durationSec) + (attempt.autoSubmitted ? " · 时间到自动交卷" : "") + "</p>" +
      '<div class="tk-result-score-row"><div class="tk-result-score"><strong>' + stats.score + '</strong><span>/ ' + stats.max + ' 分</span></div><span class="tk-level-badge ' + stats.level.tone + '">' + esc(stats.level.label) + "</span></div>" +
      heroTarget +
      '<div class="tk-result-actions">' + retryBtn + '<a class="btn btn-soft" href="#/topik">返回学习路径</a><a class="btn btn-ghost" href="#/topik/wrong">错题本</a></div>' +
      "</div>" +
      '<div class="tk-result-hero-side">' +
      '<div class="tk-result-stat"><span>正确率</span><strong>' + Math.round(stats.accuracy * 100) + "%</strong><small>" + stats.correct + " / " + stats.count + " 题</small></div>" +
      '<div class="tk-result-stat"><span>错题</span><strong>' + stats.wrong + "</strong><small>未答 " + stats.blank + " 题</small></div>" +
      '<div class="tk-result-stat"><span>用时</span><strong>' + Math.round(attempt.durationSec / 60) + "</strong><small>分钟</small></div>" +
      "</div></div>" +
      '<div class="tk-result-grid">' + sectionCards + "</div>" +
      '<section class="panel tk-weak-panel"><div class="panel-head"><h2>需要加强的题型</h2><span>正确率低于 80%</span></div>' + weakHtml + "</section>" +
      '<section class="tk-result-review"><div class="tk-result-review-head"><h2>逐题解析</h2><div class="chips">' + filters + "</div></div>" +
      '<div class="tk-review-list">' + (list || '<div class="empty">这个分类下没有题目。</div>') + "</div></section>" +
      "</div>"
    );
  }

  function renderReview(examId) {
    var exam = EXAM_BY_ID[examId];
    if (!exam) return renderHome();
    if (ui.reviewExam !== examId) {
      ui.reviewExam = examId;
      ui.reviewSection = "all";
    }
    var filter = ui.reviewSection || "all";
    var qs = exam.questions.filter(function (q) { return filter === "all" || q.section === filter; });
    var chips = [["all", "全部 70 题"], ["listening", "听力 30 题"], ["reading", "阅读 40 题"]].map(function (c) {
      return '<button class="chip ' + (filter === c[0] ? "active" : "") + '" data-tk="review-filter" data-section="' + c[0] + '">' + c[1] + "</button>";
    }).join("");
    return (
      '<div class="topik-page tk-review-page">' +
      '<div class="tk-breadcrumb"><a href="#/topik">TOPIK 首页</a><span>/</span><a href="#/topik/exam/' + esc(exam.id) + '">' + esc(exam.label) + "</a><span>/</span><span>试题解析</span></div>" +
      '<div class="page-head"><div><p class="eyebrow">' + esc(exam.label) + " · " + esc(exam.paper) + "</p><h1>试题解析</h1><p>逐题查看原题、听力原文与翻译、参考译文、答案解析和知识点；点击题目展开。</p></div>" +
      '<div class="tk-head-actions"><button class="btn btn-primary" data-tk="start-practice" data-exam="' + esc(exam.id) + '" data-section="both">进入学习模式</button><button class="btn btn-soft" data-tk="start-mock" data-exam="' + esc(exam.id) + '">完整模拟考</button></div></div>' +
      '<div class="chips tk-review-chips">' + chips + "</div>" +
      '<div class="tk-review-list">' + qs.map(function (q) { return reviewCardHtml(q, { open: false }); }).join("") + "</div>" +
      "</div>"
    );
  }

  /* ---------------------------------------------------------------- types & wrong book */

  function renderTypes() {
    function sectionHtml(sec, title, sub) {
      return (
        '<div class="tk-types-section"><div class="tk-types-head"><h2>' + title + "</h2><p>" + sub + "</p></div>" +
        '<div class="tk-types-grid">' +
        TYPES.filter(function (t) { return t.section === sec; }).map(function (t) {
          var st = ts().types[t.id] || { correct: 0, total: 0 };
          var acc = st.total ? Math.round((st.correct / st.total) * 100) : null;
          var n = typeQuestionCount(t.id);
          return (
            '<article class="panel tk-type-card">' +
            '<div class="tk-type-card-head"><span class="pill">第 ' + esc(t.range) + " 题</span>" + (acc === null ? '<span class="tk-type-acc none">未练</span>' : '<span class="tk-type-acc ' + (acc >= 80 ? "good" : acc >= 60 ? "ok" : "low") + '">' + acc + "%</span>") + "</div>" +
            "<h3>" + esc(t.name) + "</h3><p>" + esc(t.desc) + "</p>" +
            '<div class="tk-type-card-foot"><span>' + (acc === null ? "两届共 " + n + " 题 · 可开始练习" : "已练 " + st.total + " 题 · 答对 " + st.correct + " 题") + '</span><button class="btn btn-soft btn-sm" data-tk="start-type" data-type="' + esc(t.id) + '">开始专练 ' + iconSvg("arrow", 14) + "</button></div>" +
            "</article>"
          );
        }).join("") +
        "</div></div>"
      );
    }
    return (
      '<div class="topik-page tk-types-page">' +
      '<div class="tk-breadcrumb"><a href="#/topik">TOPIK 首页</a><span>/</span><span>题型专练</span></div>' +
      '<div class="page-head"><div><p class="eyebrow">TOPIK I · 18 种题型</p><h1>题型专练</h1><p>把第 60、64 届的同题型题目混合练习；选完立即显示正确答案、翻译、解析与知识点。每次答对会更新题型正确率，答错自动进入错题本。</p></div></div>' +
      sectionHtml("listening", "听力 · 8 种题型", "听音档作答；学习模式可反复播放，答题后显示听力原文。") +
      sectionHtml("reading", "阅读 · 10 种题型", "阅读原题材料作答；答题后显示全文翻译、解析与知识点。") +
      "</div>"
    );
  }

  function renderWrong() {
    var wrong = ts().wrong || {};
    var qids = Object.keys(wrong).filter(function (qid) { return Q_BY_ID[qid]; });
    qids.sort(function (a, b) {
      var qa = Q_BY_ID[a], qb = Q_BY_ID[b];
      if (qa.examId !== qb.examId) return qa.examId < qb.examId ? -1 : 1;
      return qa.no - qb.no;
    });
    var body;
    if (!qids.length) {
      body = '<div class="panel tk-empty-panel"><h2>错题本是空的</h2><p>做模考、专项或题型练习时答错或未答的题目会自动收进这里；之后答对会自动移出。</p><a class="btn btn-primary" href="#/topik/types">去题型专练</a></div>';
    } else {
      body =
        '<div class="tk-wrong-top"><div><strong>' + qids.length + '</strong><span>道待掌握错题</span></div><p>重练时答对会自动移出错题本；也可以展开查看解析后手动移出。</p><div class="tk-wrong-actions"><button class="btn btn-primary" data-tk="start-wrong">重练全部错题</button></div></div>' +
        '<div class="tk-review-list">' + qids.map(function (qid) {
          var q = Q_BY_ID[qid];
          return reviewCardHtml(q, { wrongInfo: wrong[qid], open: false, showRemove: true });
        }).join("") + "</div>";
    }
    return (
      '<div class="topik-page tk-wrong-page">' +
      '<div class="tk-breadcrumb"><a href="#/topik">TOPIK 首页</a><span>/</span><span>错题本</span></div>' +
      '<div class="page-head"><div><p class="eyebrow">薄弱点复盘</p><h1>错题本</h1><p>来自第 60、64 届真题与题型练习的错题。每一题都附原文、翻译、解析和知识点。</p></div></div>' +
      body +
      "</div>"
    );
  }

  /* ---------------------------------------------------------------- home / learning path */

  function recommendType() {
    var stats = ts().types || {};
    var practiced = TYPES.map(function (t) {
      var s = stats[t.id] || { correct: 0, total: 0 };
      return { type: t, correct: s.correct || 0, total: s.total || 0, acc: s.total ? (s.correct || 0) / s.total : null };
    });
    var weak = practiced.filter(function (x) { return x.total > 0 && x.acc < 0.85; }).sort(function (a, b) {
      if (a.acc !== b.acc) return a.acc - b.acc;
      return b.total - a.total;
    });
    if (weak.length) return weak[0];
    var unpracticed = practiced.filter(function (x) { return x.total === 0; });
    if (unpracticed.length) return unpracticed[0];
    return practiced.slice().sort(function (a, b) { return a.acc - b.acc; })[0] || null;
  }

  function pickNextExam() {
    var exams = EXAMS.map(function (exam) {
      var fulls = (ts().attempts || []).filter(function (a) { return a.mode === "mock" && a.examId === exam.id && attemptStats(a).both; });
      var best = 0;
      fulls.forEach(function (a) { best = Math.max(best, attemptStats(a).score); });
      return { exam: exam, taken: fulls.length > 0, best: best };
    });
    var untaken = exams.filter(function (x) { return !x.taken; });
    if (untaken.length) return untaken[0].exam;
    exams.sort(function (a, b) { return a.best - b.best; });
    return exams[0].exam;
  }

  function targetPanelHtml() {
    var fulls = fullAttempts();
    if (!fulls.length) {
      return (
        '<div class="tk-target-card">' +
        '<div class="tk-target-empty"><div class="tk-target-big">—<span>/ 200</span></div><div><p class="eyebrow">目标 150 分</p><h2>先完成一次完整模拟考</h2><p>TOPIK I 满分 200 分：Level 1 为 80 分以上，Level 2 为 140 分以上。我们把目标设在 150 分，留出安全余量。</p></div></div>' +
        '<div class="tk-target-bar-wrap"><div class="tk-target-labels"><span>0</span><span>Level 1 · 80</span><span>Level 2 · 140</span><span>150 目标</span><span>200</span></div><div class="tk-target-bar"><i class="tk-target-mark" style="left:40%"></i><i class="tk-target-mark" style="left:70%"></i><i class="tk-target-mark target" style="left:75%"></i></div></div>' +
        '<div class="tk-target-actions"><button class="btn btn-primary" data-tk="start-mock" data-exam="' + esc(pickNextExam().id) + '">开始第一次完整模拟考</button><button class="btn btn-soft" data-tk="start-practice" data-exam="60" data-section="both">先用学习模式熟悉题型</button></div>' +
        "</div>"
      );
    }
    var latest = fulls[fulls.length - 1];
    var stats = attemptStats(latest);
    var best = bestAttempt(function (a) { return a.mode === "mock" && a.examId && attemptStats(a).both; }, function (a) { return attemptStats(a).score; });
    var bestStats = best ? attemptStats(best) : stats;
    var gap = Math.max(0, TARGET - stats.score);
    return (
      '<div class="tk-target-card">' +
      '<div class="tk-target-main">' +
      '<div class="tk-target-big">' + stats.score + "<span>/ 200</span></div>" +
      "<div><p class=\"eyebrow\">最近一次完整模考 · " + esc(latest.label) + "</p>" +
      '<h2>' + (gap > 0 ? "距离 150 分目标还差 <em>" + gap + "</em> 分" : "已达到 150 分目标") + '</h2>' +
      '<p>' + (stats.level.code === "L2" ? "本次已达到 Level 2（140 分以上）。" : stats.level.code === "L1" ? "本次获得 Level 1，离 Level 2 还差 " + Math.max(0, PASS_L2 - stats.score) + " 分。" : "本次未达 Level 1（80 分），建议先回到基础与题型专练。") +
      " 听力 " + stats.sections.listening.score + " 分 · 阅读 " + stats.sections.reading.score + " 分 · 最佳 " + bestStats.score + " 分。</p>" +
      '<span class="tk-level-badge ' + stats.level.tone + '">' + esc(stats.level.label) + "</span></div></div>" +
      '<div class="tk-target-bar-wrap"><div class="tk-target-labels"><span>0</span><span>Level 1 · 80</span><span>Level 2 · 140</span><span>150 目标</span><span>200</span></div>' +
      '<div class="tk-target-bar"><div class="tk-target-fill" style="width:' + Math.min(100, (stats.score / 200) * 100) + '%"></div><i class="tk-target-mark" style="left:40%"></i><i class="tk-target-mark" style="left:70%"></i><i class="tk-target-mark target" style="left:75%"></i></div></div>' +
      '<div class="tk-target-actions"><button class="btn btn-primary" data-tk="start-mock" data-exam="' + esc(pickNextExam().id) + '">再考一次完整模拟考</button><a class="btn btn-soft" href="#/topik/result/' + esc(latest.id) + '">查看最近成绩报告</a><a class="btn btn-ghost" href="#/topik/wrong">错题本</a></div>' +
      "</div>"
    );
  }

  function todayTasksHtml() {
    var st = state();
    var c = Store.dueCounts(st, Date.now(), "forward");
    var d = Store.today(st);
    var settings = st.settings || {};
    var allow = Math.max(0, (Number(settings.newPerDay) || 20) - (d.new || 0));
    var newToday = Math.min(c.new, allow);
    var learned = Deck.count - c.new;
    var gProg = Store.grammarProgress(st);
    var gNext = nextGrammar();
    var rProg = Store.readingProgress(st);
    var rNext = nextReading();
    var wrongN = Object.keys(ts().wrong || {}).filter(function (qid) { return Q_BY_ID[qid]; }).length;
    var tasks = [];

    tasks.push({
      tag: "词汇",
      title: "今日词汇复习",
      desc: (c.due ? "待复习 " + c.due + " 个 · " : "暂无到期复习 · ") + "新词 " + newToday + " 个 · 已认读 " + learned.toLocaleString() + " / " + Deck.count.toLocaleString(),
      action: '<button class="btn btn-soft btn-sm" data-tk="start-vocab">开始复习</button>',
    });
    if (gNext) {
      tasks.push({
        tag: "语法",
        title: gNext.title,
        desc: "语法路径 " + gProg.completed + " / " + gProg.total + " · " + gNext.pattern,
        action: '<a class="btn btn-soft btn-sm" href="#/grammar/item/' + esc(gNext.id) + '">学习下一课</a>',
      });
    } else {
      tasks.push({ tag: "语法", title: "112 课语法已全部完成", desc: "可以随时回到任意单元复习。", action: '<a class="btn btn-soft btn-sm" href="#/grammar">打开语法</a>' });
    }
    if (rNext) {
      tasks.push({
        tag: "阅读",
        title: rNext.title,
        desc: "已读 " + rProg.read + " / " + rProg.total + " 篇 · 等级 " + rNext.level + " · " + (rNext.subtitle || ""),
        action: '<a class="btn btn-soft btn-sm" href="#/reader/' + esc(rNext.id) + '">打开阅读</a>',
      });
    }
    var rec = recommendType();
    if (rec) {
      tasks.push({
        tag: "题型",
        title: rec.type.name + (rec.total ? " · 正确率 " + Math.round(rec.acc * 100) + "%" : " · 尚未练习"),
        desc: rec.total ? "当前最值得优先突破的题型（" + rec.correct + " / " + rec.total + " 正确）。" : "用 2–4 分钟熟悉一个题型，答完立刻看解析。",
        action: '<button class="btn btn-soft btn-sm" data-tk="start-type" data-type="' + esc(rec.type.id) + '">开始专练</button>',
      });
    }
    if (wrongN > 0) {
      tasks.push({
        tag: "错题",
        title: "错题重练 · " + wrongN + " 题",
        desc: "重练答对会自动移出错题本。",
        action: '<button class="btn btn-soft btn-sm" data-tk="start-wrong">重练错题</button>',
      });
    } else {
      var ne = pickNextExam();
      tasks.push({
        tag: "模考",
        title: "尝试 " + ne.label + " 完整模拟考",
        desc: "听力 40 分钟 + 阅读 60 分钟，交卷后显示分数、等级预估与逐题解析。",
        action: '<button class="btn btn-soft btn-sm" data-tk="start-mock" data-exam="' + esc(ne.id) + '">开始模考</button>',
      });
    }
    return (
      '<div class="tk-tasks">' +
      tasks.map(function (t, i) {
        return '<div class="tk-task"><span class="tk-task-num">' + (i + 1) + '</span><div class="tk-task-main"><span class="tk-task-tag">' + esc(t.tag) + "</span><strong>" + esc(t.title) + "</strong><p>" + esc(t.desc) + "</p></div>" + t.action + "</div>";
      }).join("") +
      "</div>"
    );
  }

  function phase1Html() {
    var st = state();
    var c = Store.dueCounts(st, Date.now(), "forward");
    var learned = Deck.count - c.new;
    var gProg = Store.grammarProgress(st);
    var rProg = Store.readingProgress(st);
    var gNext = nextGrammar();
    var rNext = nextReading();
    return (
      '<div class="tk-phase-grid">' +
      '<div class="tk-phase-card"><div class="tk-phase-card-top"><span class="tk-phase-icon">词</span><span>' + learned.toLocaleString() + " / " + Deck.count.toLocaleString() + '</span></div><h3>FSRS 词汇</h3><p>每天先清到期复习，再学新词。TOPIK 题型专练里遇到不熟的词也能直接打开词卡。</p><div class="tk-progress"><div style="width:' + pct(learned, Deck.count) + '%"></div></div><div class="tk-phase-card-foot"><span>已认读 ' + pct(learned, Deck.count) + '%</span><button class="tk-link-btn" data-tk="start-vocab">去复习 ' + iconSvg("arrow", 13) + "</button></div></div>" +
      '<div class="tk-phase-card"><div class="tk-phase-card-top"><span class="tk-phase-icon">文</span><span>' + gProg.completed + " / " + gProg.total + '</span></div><h3>语法路径</h3><p>' + (gNext ? "下一课：" + esc(gNext.title) + " · " + esc(gNext.pattern) : "全部完成，可随时回看任意课程。") + '</p><div class="tk-progress"><div style="width:' + pct(gProg.completed, gProg.total) + '%"></div></div><div class="tk-phase-card-foot"><span>' + pct(gProg.completed, gProg.total) + '%</span>' + (gNext ? '<a class="tk-link-btn" href="#/grammar/item/' + esc(gNext.id) + '">学习下一课 ' + iconSvg("arrow", 13) + "</a>" : '<a class="tk-link-btn" href="#/grammar">打开语法</a>') + "</div></div>" +
      '<div class="tk-phase-card"><div class="tk-phase-card-top"><span class="tk-phase-icon">读</span><span>' + rProg.read + " / " + rProg.total + '</span></div><h3>分级阅读</h3><p>' + (rNext ? "下一篇：" + esc(rNext.title) + " · 等级 " + rNext.level : "全部文章已读，可随时重读。") + '</p><div class="tk-progress"><div style="width:' + pct(rProg.read, rProg.total) + '%"></div></div><div class="tk-phase-card-foot"><span>' + pct(rProg.read, rProg.total) + '%</span>' + (rNext ? '<a class="tk-link-btn" href="#/reader/' + esc(rNext.id) + '">打开文章 ' + iconSvg("arrow", 13) + "</a>" : '<a class="tk-link-btn" href="#/reader">打开阅读</a>') + "</div></div>" +
      "</div>"
    );
  }

  function typeChipsHtml(sec) {
    return TYPES.filter(function (t) { return t.section === sec; }).map(function (t) {
      var st = ts().types[t.id] || { correct: 0, total: 0 };
      var done = st.total > 0;
      var acc = done ? Math.round((st.correct / st.total) * 100) : null;
      return (
        '<button class="tk-type-chip' + (done ? (acc >= 80 ? " good" : acc >= 60 ? " mid" : " low") : "") + '" data-tk="start-type" data-type="' + esc(t.id) + '" title="' + esc(t.desc) + '">' +
        '<span class="tk-type-chip-name">' + esc(t.name) + '</span><span class="tk-type-chip-sub">' + (done ? acc + "% · " + st.correct + "/" + st.total : "未练 · " + typeQuestionCount(t.id) + " 题") + "</span></button>"
      );
    }).join("");
  }

  function phase2Html() {
    var stats = ts().types || {};
    var practiced = TYPES.filter(function (t) { return stats[t.id] && stats[t.id].total > 0; }).length;
    return (
      '<div class="tk-type-columns">' +
      '<div><h4>听力题型 · 8 种</h4><div class="tk-type-chip-grid">' + typeChipsHtml("listening") + "</div></div>" +
      '<div><h4>阅读题型 · 10 种</h4><div class="tk-type-chip-grid">' + typeChipsHtml("reading") + "</div></div>" +
      "</div>" +
      '<div class="tk-phase-foot"><span>已练 ' + practiced + " / " + TYPES.length + ' 种题型 · 点击任意题型立即开始混合练习</span><a class="tk-link-btn" href="#/topik/types">查看全部题型说明 ' + iconSvg("arrow", 13) + "</a></div>"
    );
  }

  function examCardHtml(exam) {
    var fulls = attemptByMode(exam.id, "mock");
    var bestA = null, bestS = null;
    fulls.forEach(function (a) { var s = attemptStats(a); if (!bestS || s.score > bestS.score) { bestA = a; bestS = s; } });
    var listenings = attemptByMode(exam.id, "section", "listening");
    var readings = attemptByMode(exam.id, "section", "reading");
    var lBest = null, rBest = null;
    listenings.forEach(function (a) { var s = attemptStats(a); if (!lBest || s.score > lBest.score) lBest = s; });
    readings.forEach(function (a) { var s = attemptStats(a); if (!rBest || s.score > rBest.score) rBest = s; });
    return (
      '<article class="tk-exam-card">' +
      '<div class="tk-exam-top"><div><span class="tk-exam-round">' + esc(exam.label) + " · " + esc(exam.paper) + "</span><h3>" + esc(exam.title) + "</h3></div>" +
      (bestS ? '<div class="tk-exam-best"><strong>' + bestS.score + '</strong><span>/ 200 · 最佳</span><em class="' + bestS.level.tone + '">' + esc(bestS.level.label) + "</em></div>" : '<div class="tk-exam-best none"><strong>—</strong><span>尚未模考</span></div>') + "</div>" +
      '<p class="tk-exam-meta">听力 30 题 + 阅读 40 题 · 满分 200 · 限时 100 分钟（听力 40 + 阅读 60）</p>' +
      '<p class="tk-exam-note">' + esc(exam.note) + "</p>" +
      (lBest || rBest ? '<p class="tk-exam-section-best">' + (lBest ? "听力最佳 " + lBest.score + " / 100" : "") + (lBest && rBest ? " · " : "") + (rBest ? "阅读最佳 " + rBest.score + " / 100" : "") + "</p>" : "") +
      '<div class="tk-exam-actions">' +
      '<button class="btn btn-primary" data-tk="start-mock" data-exam="' + esc(exam.id) + '">开始完整模拟考</button>' +
      '<button class="btn btn-soft" data-tk="start-practice" data-exam="' + esc(exam.id) + '" data-section="both">学习模式</button>' +
      '<a class="btn btn-ghost" href="#/topik/review/' + esc(exam.id) + '">试题解析</a>' +
      "</div>" +
      '<div class="tk-exam-links"><button class="tk-link-btn" data-tk="start-section" data-exam="' + esc(exam.id) + '" data-section="listening">听力专项 40 分钟</button><span>·</span><button class="tk-link-btn" data-tk="start-section" data-exam="' + esc(exam.id) + '" data-section="reading">阅读专项 60 分钟</button><span>·</span><a href="#/topik/exam/' + esc(exam.id) + '">试卷详情</a></div>' +
      "</article>"
    );
  }

  function phase4Html() {
    var wrongN = Object.keys(ts().wrong || {}).filter(function (qid) { return Q_BY_ID[qid]; }).length;
    var attempts = (ts().attempts || []).slice(-8).reverse();
    var history = attempts.length
      ? '<div class="tk-history">' + attempts.map(function (a) {
          var s = attemptStats(a);
          return (
            '<a class="tk-history-row" href="#/topik/result/' + esc(a.id) + '">' +
            '<div><strong>' + esc(a.label) + "</strong><span>" + fmtDate(a.finishedAt) + "</span></div>" +
            '<div class="tk-history-score"><strong>' + (s.both || s.single ? s.score + " / " + s.max : Math.round(s.accuracy * 100) + "%") + '</strong><span class="tk-level-badge ' + s.level.tone + '">' + esc(s.level.label) + "</span></div>" +
            "</a>"
          );
        }).join("") + "</div>"
      : '<p class="tk-muted-note">完成一次模考、专项或题型练习后，成绩会显示在这里。</p>';
    return (
      '<div class="tk-phase4-grid">' +
      '<div class="panel tk-wrong-mini"><div class="tk-wrong-mini-head"><div><span class="eyebrow">错题本</span><h3>' + wrongN + ' 道待掌握</h3></div><span class="tk-wrong-icon">' + iconSvg("target", 22) + "</span></div>" +
      "<p>答错或未答的真题会自动进入错题本；之后在模考、专项、题型练习或错题重练中答对，会自动移出。</p>" +
      '<div class="tk-target-actions">' + (wrongN ? '<button class="btn btn-primary" data-tk="start-wrong">开始错题重练</button>' : "") + '<a class="btn btn-soft" href="#/topik/wrong">打开错题本</a></div></div>' +
      '<div class="panel tk-history-panel"><div class="panel-head"><h2>最近成绩</h2><span>' + (ts().attempts || []).length + " 次记录</span></div>" + history + "</div>" +
      "</div>"
    );
  }

  function activeBannerHtml() {
    var s = activeSession();
    if (!s) return "";
    var remain = s.timed ? Math.max(0, s.deadline - Date.now()) : 0;
    var done = s.qids.filter(function (qid) { return s.answers[qid] !== undefined; }).length;
    return (
      '<div class="tk-resume-banner"><div class="tk-resume-icon">' + iconSvg("clock", 20) + '</div><div class="tk-resume-main"><strong>进行中：' + esc(s.label) + "</strong><span>" + (s.timed ? "剩余 " + fmtClock(remain) + " · 计时不会暂停" : "学习模式 · 已答 " + done + " / " + s.qids.length + " 题") + "</span></div>" +
      '<div class="tk-resume-actions"><button class="btn btn-primary btn-sm" data-tk="resume">继续</button><button class="btn btn-ghost btn-sm" data-tk="abandon-active">放弃</button></div></div>'
    );
  }

  function renderHome() {
    var fulls = fullAttempts();
    var st = state();
    var d = Store.today(st);
    var totalToday = (d.reviews || 0) + (d.reverseReviews || 0);
    var cts = Store.dueCounts(st, Date.now(), "forward");
    var learned = Deck.count - cts.new;
    return (
      '<div class="topik-page tk-home">' +
      '<div class="tk-home-head"><div><p class="eyebrow">TOPIK I · 完整学习路径</p><h1>从基础，到 <em>150 分</em>。</h1>' +
      "<p class=\"tk-home-lead\">把每日词汇、语法课、120 篇分级阅读、18 种题型专练和真题模考串成一条路。当前已收录第 60、64 届完整真题与逐题音档（共 " + (EXAMS.length * 70) + " 题）。</p></div>" +
      '<div class="tk-home-metrics"><div><span>已认读词汇</span><strong>' + learned.toLocaleString() + "</strong><small>/ " + Deck.count.toLocaleString() + "</small></div><div><span>今日学习</span><strong>" + totalToday + "</strong><small>题</small></div><div><span>模考记录</span><strong>" + fulls.length + "</strong><small>次完整</small></div></div></div>" +
      activeBannerHtml() +
      '<section class="tk-target-section">' + targetPanelHtml() + "</section>" +
      '<section class="tk-today-section"><div class="panel-head"><h2>今天从这里开始</h2><span>按学习路径自动推荐</span></div>' + todayTasksHtml() + "</section>" +
      '<section class="tk-path-section">' +
      '<div class="tk-path-head"><p class="eyebrow">学习路径 · 四个阶段</p><h2>基础 → 题型 → 真题 → 复盘</h2><p>按顺序走最稳；也可以直接跳到需要加强的阶段。</p></div>' +
      '<div class="tk-phase"><div class="tk-phase-head"><span class="tk-phase-no">01</span><div><h3>打基础</h3><p>词汇、语法、阅读三条线并进，为真题积累「看得懂、听得出」的底子。</p></div></div>' + phase1Html() + "</div>" +
      '<div class="tk-phase"><div class="tk-phase-head"><span class="tk-phase-no">02</span><div><h3>题型专练</h3><p>把两届真题按 18 种题型拆开练；每道题答完立即显示翻译、解析和知识点，答错自动进错题本。</p></div></div>' + phase2Html() + "</div>" +
      '<div class="tk-phase"><div class="tk-phase-head"><span class="tk-phase-no">03</span><div><h3>真题模考</h3><p>完整模考严格计时：听力 40 分钟 → 阅读 60 分钟，听力每题只播放一次，交卷后给出 200 分制成绩与等级预估。</p></div></div>' +
      '<div class="tk-exam-grid">' + EXAMS.map(examCardHtml).join("") + "</div>" +
      '<p class="tk-muted-note tk-coming-note">第 35–52 届真题的逐题音档切分与题库正在整理中；目前先提供第 60、64 届完整内容。</p></div>' +
      '<div class="tk-phase"><div class="tk-phase-head"><span class="tk-phase-no">04</span><div><h3>错题与成绩复盘</h3><p>错题自动归档、重练答对自动移出；每次模考与练习都保留成绩记录，方便观察趋势。</p></div></div>' + phase4Html() + "</div>" +
      "</section>" +
      "</div>"
    );
  }

  function renderExam(examId) {
    var exam = EXAM_BY_ID[examId];
    if (!exam) return renderHome();
    var typesL = TYPES.filter(function (t) { return t.section === "listening"; });
    var typesR = TYPES.filter(function (t) { return t.section === "reading"; });
    return (
      '<div class="topik-page tk-exam-page">' +
      '<div class="tk-breadcrumb"><a href="#/topik">TOPIK 首页</a><span>/</span><span>' + esc(exam.label) + "</span></div>" +
      '<div class="tk-exam-hero"><div><p class="eyebrow">' + esc(exam.label) + " · TOPIK I · " + esc(exam.paper) + "</p><h1>" + esc(exam.title) + "</h1><p>" + esc(exam.note) + "</p>" +
      '<div class="tk-exam-facts"><span><strong>70</strong> 题</span><span><strong>200</strong> 分</span><span><strong>100</strong> 分钟</span><span><strong>30</strong> 个逐题音档</span></div></div>' +
      '<div class="tk-exam-hero-actions"><button class="btn btn-primary btn-lg" data-tk="start-mock" data-exam="' + esc(exam.id) + '">开始完整模拟考</button><button class="btn btn-soft btn-lg" data-tk="start-practice" data-exam="' + esc(exam.id) + '" data-section="both">学习模式</button></div></div>' +
      '<div class="tk-exam-modes">' +
      '<article class="panel tk-mode-card"><span class="tk-mode-tag">严格计时</span><h3>完整模拟考</h3><p>听力 40 分钟 + 阅读 60 分钟。听力音频每题仅播放一次；交卷前可修改、可标记；时间到自动交卷。</p><button class="btn btn-primary" data-tk="start-mock" data-exam="' + esc(exam.id) + '">开始模考</button></article>' +
      '<article class="panel tk-mode-card"><span class="tk-mode-tag">单项限时</span><h3>听力专项 · 40 分钟</h3><p>只做听力 30 题，满分 100 分；按单科得分换算参考水平，交卷后逐题回看听力原文与翻译。</p><button class="btn btn-soft" data-tk="start-section" data-exam="' + esc(exam.id) + '" data-section="listening">开始听力专项</button></article>' +
      '<article class="panel tk-mode-card"><span class="tk-mode-tag">单项限时</span><h3>阅读专项 · 60 分钟</h3><p>只做阅读 40 题，满分 100 分；交卷后显示全文翻译、答案解析与知识点。</p><button class="btn btn-soft" data-tk="start-section" data-exam="' + esc(exam.id) + '" data-section="reading">开始阅读专项</button></article>' +
      '<article class="panel tk-mode-card"><span class="tk-mode-tag">不计时</span><h3>学习模式</h3><p>按顺序做 70 题，选完立即显示正确答案、原文/译文、解析和知识点；听力可以反复播放。</p><button class="btn btn-soft" data-tk="start-practice" data-exam="' + esc(exam.id) + '" data-section="both">进入学习模式</button></article>' +
      "</div>" +
      '<section class="panel tk-structure"><div class="panel-head"><h2>试卷结构</h2><span>官方 70 题 / 200 分制</span></div>' +
      '<div class="tk-structure-grid"><div><h3>听力 · 30 题 · 100 分 · 40 分钟</h3><ul>' + typesL.map(function (t) { return "<li><span>第 " + esc(t.range) + " 题</span><strong>" + esc(t.name) + "</strong><small>" + esc(t.desc) + "</small></li>"; }).join("") + "</ul></div>" +
      '<div><h3>阅读 · 40 题 · 100 分 · 60 分钟</h3><ul>' + typesR.map(function (t) { return "<li><span>第 " + esc(t.range) + " 题</span><strong>" + esc(t.name) + "</strong><small>" + esc(t.desc) + "</small></li>"; }).join("") + "</ul></div></div></section>" +
      '<div class="tk-target-actions tk-exam-bottom-actions"><a class="btn btn-soft" href="#/topik/review/' + esc(exam.id) + '">浏览全部试题解析</a><a class="btn btn-ghost" href="#/topik/types">按题型专练</a><a class="btn btn-ghost" href="#/topik">返回学习路径</a></div>' +
      "</div>"
    );
  }

  /* ---------------------------------------------------------------- public render */

  function render(hash) {
    var raw = (hash || location.hash || "").replace(/^#\/?/, "");
    var parts = raw.split("/");
    if (parts[0] !== "topik") return "";
    var sub = parts[1] || "";
    if (sub === "session") return renderSession();
    if (sub === "result" && parts[2]) return renderResult(parts[2]);
    if (sub === "review" && parts[2]) return renderReview(parts[2]);
    if (sub === "exam" && parts[2]) return renderExam(parts[2]);
    if (sub === "types") return renderTypes();
    if (sub === "wrong") return renderWrong();
    return renderHome();
  }

  /* ---------------------------------------------------------------- events */

  function onClick(e) {
    var el = e.target.closest ? e.target.closest("[data-tk]") : null;
    if (!el) return false;
    var action = el.getAttribute("data-tk");
    switch (action) {
      case "start-mock":
        e.preventDefault();
        startSession({ examId: el.getAttribute("data-exam"), mode: "mock" });
        return true;
      case "start-section":
        e.preventDefault();
        startSession({ examId: el.getAttribute("data-exam"), mode: "section", section: el.getAttribute("data-section") });
        return true;
      case "start-practice":
        e.preventDefault();
        startSession({ examId: el.getAttribute("data-exam"), mode: "practice", section: el.getAttribute("data-section") || "both" });
        return true;
      case "start-type":
        e.preventDefault();
        startSession({ mode: "types", typeId: el.getAttribute("data-type") });
        return true;
      case "start-wrong":
        e.preventDefault();
        startSession({ mode: "wrong" });
        return true;
      case "practice-one":
        e.preventDefault();
        startSession({ mode: "single", qid: el.getAttribute("data-qid") });
        return true;
      case "resume":
        e.preventDefault();
        go("#/topik/session");
        return true;
      case "abandon-active":
        e.preventDefault();
        abandonActive();
        return true;
      case "leave-session":
        e.preventDefault();
        leaveSession();
        return true;
      case "select-option":
        e.preventDefault();
        selectOption(Number(el.getAttribute("data-index")));
        return true;
      case "prev":
        e.preventDefault();
        moveBy(-1);
        return true;
      case "next":
        e.preventDefault();
        var s = activeSession();
        if (!s) return true;
        var scope = scopeItems(s);
        var pos = 0;
        scope.forEach(function (x, k) { if (x.i === s.idx) pos = k; });
        if (pos === scope.length - 1) primarySubmit();
        else moveBy(1);
        return true;
      case "jump":
        e.preventDefault();
        jumpTo(Number(el.getAttribute("data-idx")));
        return true;
      case "flag":
        e.preventDefault();
        toggleFlag();
        return true;
      case "submit":
        e.preventDefault();
        primarySubmit();
        return true;
      case "play-audio":
        e.preventDefault();
        var cur = activeSession() ? currentQ(activeSession()) : null;
        if (cur) playQuestion(cur, false);
        return true;
      case "play-review":
        e.preventDefault();
        playReviewAudio(el.getAttribute("data-src"));
        return true;
      case "open-word":
        e.preventDefault();
        var card = Deck.byWord ? Deck.byWord[el.getAttribute("data-word")] : null;
        if (card && ctx.openCard) ctx.openCard(card.id);
        else ctx.toast("词库中没有找到对应的词卡。");
        return true;
      case "start-vocab":
        e.preventDefault();
        if (ctx.startVocab) ctx.startVocab();
        return true;
      case "result-filter":
        e.preventDefault();
        ui.resultFilters[el.getAttribute("data-attempt")] = el.getAttribute("data-filter");
        ctx.rerender();
        return true;
      case "review-filter":
        e.preventDefault();
        ui.reviewSection = el.getAttribute("data-section");
        ctx.rerender();
        return true;
      case "remove-wrong":
        e.preventDefault();
        var qid = el.getAttribute("data-qid");
        delete ts().wrong[qid];
        save();
        ctx.rerender();
        ctx.toast("已移出错题本。");
        return true;
      default:
        return false;
    }
  }

  function onKey(e) {
    if (location.hash.indexOf("#/topik/session") !== 0) return false;
    var s = activeSession();
    if (!s) return false;
    var tag = e.target && e.target.tagName;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag || "")) return false;
    if (/^[1-4]$/.test(e.key)) {
      var idx = Number(e.key) - 1;
      if (isStrict(s) || s.answers[currentQ(s).qid] === undefined) {
        e.preventDefault();
        selectOption(idx);
        return true;
      }
      return false;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      var scope = scopeItems(s);
      var pos = 0;
      scope.forEach(function (x, k) { if (x.i === s.idx) pos = k; });
      if (pos < scope.length - 1) moveBy(1);
      return true;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveBy(-1);
      return true;
    }
    if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      toggleFlag();
      return true;
    }
    return false;
  }

  /* ---------------------------------------------------------------- timers & afterRender */

  function findView(pred) {
    var apps = document.querySelectorAll("#app *");
    for (var i = 0; i < apps.length; i++) {
      if (pred(apps[i])) return apps[i];
    }
    return null;
  }

  function updateTimerDom(remain) {
    var timer = document.getElementById("topik-timer");
    if (timer) {
      var span = timer.querySelector("span") || timer;
      span.textContent = fmtClock(remain);
      timer.classList.toggle("low", remain <= 5 * 60000);
    }
  }

  function tick() {
    var s = activeSession();
    if (!s || !s.timed) return;
    var remain = Math.max(0, s.deadline - Date.now());
    updateTimerDom(remain);
    if (remain > 0) {
      timeoutHandled = false;
      return;
    }
    if (timeoutHandled) return;
    timeoutHandled = true;
    if (s.mode === "mock" && s.phase === "listening") {
      beginReadingPhase(s, true);
    } else {
      submitSession(true);
    }
  }

  function afterRender() {
    var s = activeSession();
    if (!s) return;
    if (location.hash.indexOf("#/topik/session") !== 0) {
      lastAutoQid = null;
      return;
    }
    if (s.timed) updateTimerDom(Math.max(0, s.deadline - Date.now()));
    var q = currentQ(s);
    if (!q) return;
    if (q.section === "listening") {
      var strict = isStrict(s);
      if (strict) {
        if (!s.played[q.qid] && currentAudioQid !== q.qid) {
          playQuestion(q, true);
        }
      } else {
        var answered = s.answers[q.qid] !== undefined;
        if (!answered && lastAutoQid !== q.qid) {
          lastAutoQid = q.qid;
          playQuestion(q, true);
        }
      }
    }
    updateAudioButton();
  }

  function init(options) {
    ctx = options;
    setInterval(tick, 500);
    window.addEventListener("beforeunload", function (e) {
      var s = activeSession();
      if (s && s.timed) {
        e.preventDefault();
        e.returnValue = "";
        return "";
      }
    });
    // Avoid leaked audio when navigating away from the TOPIK section.
    if (!root.__topikHashHooked) {
      root.__topikHashHooked = true;
      root.addEventListener("hashchange", function () {
        if (location.hash.indexOf("#/topik") !== 0) {
          stopAudio();
        }
      });
    }
  }

  root.Topik = {
    init: init,
    render: render,
    onClick: onClick,
    onKey: onKey,
    afterRender: afterRender,
    stopAudio: stopAudio,
    activeSession: activeSession,
    startSession: startSession,
    attemptStats: attemptStats,
  };
})(typeof self !== "undefined" ? self : this);
