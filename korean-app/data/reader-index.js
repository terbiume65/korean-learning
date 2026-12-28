/* Merges the original 12 graded-reader texts with the expanded library
   (data/reader-lib.js) and orders everything by level, then stage order. */
(function () {
  "use strict";
  var existing = (window.READER_TEXTS || []).slice();
  var extra = window.READER_EXTRA || [];
  var legacyTopics = {
    r01: "校园", r02: "家庭", r03: "日常", r04: "日常", r05: "计划", r06: "购物",
    r07: "故事", r08: "旅行", r09: "邻里", r10: "书信", r11: "民间故事", r12: "语言学习"
  };
  var counts = {};
  existing.forEach(function (t) {
    counts[t.level] = (counts[t.level] || 0) + 1;
    t.order = counts[t.level];
    if (!t.topic) t.topic = legacyTopics[t.id] || "日常";
    if (t.topikType === undefined) t.topikType = null;
    if (!t.source) t.source = "original";
  });
  var seen = {};
  existing.forEach(function (t) { seen[t.id] = true; });
  extra.forEach(function (t) {
    if (!t || !t.id || seen[t.id]) return;
    seen[t.id] = true;
    if (t.topikType === undefined) t.topikType = null;
    if (!t.topic) t.topic = "阅读";
    existing.push(t);
  });
  // Non-deck topic words used in the expanded library: make them hoverable in the reader.
  var extraGloss = window.READER_EXTRA_GLOSSARY || {};
  window.READER_OVERRIDES = window.READER_OVERRIDES || {};
  Object.keys(extraGloss).forEach(function (w) {
    if (!window.READER_OVERRIDES[w]) window.READER_OVERRIDES[w] = { r: "", zh: extraGloss[w] };
  });
  existing.sort(function (a, b) {
    if (a.level !== b.level) return a.level - b.level;
    return (a.order || 0) - (b.order || 0);
  });
  window.READER_TEXTS = existing;
})();
