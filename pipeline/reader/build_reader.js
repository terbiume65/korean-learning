/* Validates all batch drafts, compiles the expanded reader library,
   and writes korean-app/data/reader-lib.js + coverage report.
   Run: node pipeline/reader/build_reader.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'korean-app');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'batches.json'), 'utf8'));
const partial = process.argv.includes('--partial');

// 1) Run check_draft.js for each batch first (clear, isolated output).
const failures = [];
for (const b of manifest.batches) {
  const check = path.join(__dirname, 'check_draft.js');
  try {
    const out = execFileSync(process.execPath, [check, b.batch], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const summary = out.split('\n').filter(l => l.includes('texts |') || l.includes('grammar points=') || l.includes('new deck vocab')).join(' | ');
    console.log(`[check] ${b.batch}: OK  ${summary}`);
  } catch (e) {
    failures.push(b.batch);
    console.error(`[check] ${b.batch}: FAILED`);
    console.error((e.stderr || e.stdout || e.message || '').toString().trim().split('\n').slice(-20).join('\n'));
  }
}
if (failures.length && !partial) {
  console.error(`\n${failures.length} batch(es) failed validation: ${failures.join(', ')}. reader-lib.js was not rebuilt.`);
  process.exit(1);
}
if (failures.length && partial) console.warn(`[partial] skipping ${failures.length} unfinished batch(es): ${failures.join(', ')}`);

// 2) Load reference data.
global.window = global;
require(path.join(APP, 'data/grammar-core.js'));
for (const f of ['grammar-part1', 'grammar-part2', 'grammar-part3', 'grammar-part4', 'grammar-part5', 'grammar-part6']) {
  require(path.join(APP, 'data', f + '.js'));
}
require(path.join(APP, 'data/vocab.js'));
require(path.join(APP, 'data/reader-texts.js'));
const GRAMMAR = window.GRAMMAR_ITEMS;
const GORDER = {}; GRAMMAR.forEach((g, i) => { GORDER[g.id] = i; });
const GSET = new Set(GRAMMAR.map(g => g.id));
const DECK = new Set(window.VOCAB.map(v => v.word));
const EXTRA_GLOSSARY = {
  "가을": "秋天", "감독": "导演；监督", "교환": "交换；更换", "규칙": "规则", "그립다": "想念；怀念",
  "기억": "记忆", "기후": "气候", "낭비": "浪费", "대중교통": "公共交通", "독서": "读书；阅读",
  "로봇": "机器人", "모임": "聚会", "문화": "文化", "미루다": "推迟；拖延", "반려동물": "宠物",
  "반찬": "小菜", "배려": "体谅；关怀", "벌점": "扣分；罚分", "변화": "变化", "보람": "成就感；价值",
  "봉사": "志愿服务", "분리배출": "垃圾分类投放", "분양": "分配；出售（使用权）", "상상력": "想象力",
  "상인": "商人；摊贩", "세배": "拜年（春节行礼）", "수리": "修理", "스마트폰": "智能手机", "습관": "习惯",
  "시민": "市民", "연락": "联系", "연장": "延长", "열람실": "阅览室", "옆집": "隔壁；邻居家",
  "예절": "礼仪", "온라인": "线上", "우정": "友情", "원작": "原作", "윷놀이": "柶戏（韩国传统游戏）",
  "이어폰": "耳机", "익명": "匿名", "일자리": "工作岗位", "자동화": "自动化", "자신감": "自信",
  "잔액": "余额", "재활용": "回收利用", "전기": "电；电气", "전시": "展览", "점검": "检查；检修",
  "정책": "政策", "존중": "尊重", "줄이다": "减少", "집중": "集中", "집중력": "专注力",
  "참여": "参与", "책임": "责任", "체험": "体验", "초인종": "门铃", "추억": "回忆",
  "출입": "出入", "충전": "充电；充值", "텃밭": "小菜园", "평생": "一生；终身", "포장": "包装",
  "학습": "学习", "헌책방": "旧书店", "혼밥": "独自吃饭", "화면": "画面；屏幕", "환불": "退款",
};
const EXISTING = window.READER_TEXTS.slice();

function plainLine(ko) { return String(ko || '').replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1'); }
function charCount(ko) { return plainLine(ko).replace(/[\s.,!?'"~·…\-—:;()\[\]「」『』“”‘’<>]/g, '').length; }
function wordCount(ko) { return plainLine(ko).split(/\s+/).filter(Boolean).length; }

const compiled = [];
const checks = [];

const GLOSS_PARTICLES = [
  "에서는", "에게서", "한테서", "으로는", "에서", "에게", "한테", "으로", "부터", "까지",
  "처럼", "보다", "하고", "은", "는", "이", "가", "을", "를", "에", "도", "만", "와", "과",
  "의", "로", "께", "쯤", "마다", "밖에", "이나", "나",
];
const DECK_STEMS = {};
for (const v of window.VOCAB) {
  const st = v.word.replace(/(하다|다)$/, "");
  if (st.length >= 2) (DECK_STEMS[st] = DECK_STEMS[st] || []).push(v.word);
}
function deckWordsFor(text) {
  const found = new Set();
  (text.vocab || []).forEach(w => { if (DECK.has(w)) found.add(w); });
  const plain = (text.lines || []).map(l => plainLine(l.ko)).join(" ");
  const tokens = plain.match(/[가-힣A-Za-z0-9]+/g) || [];
  for (const tok of tokens) {
    if (DECK.has(tok)) { found.add(tok); continue; }
    let base = null;
    for (const p of GLOSS_PARTICLES) {
      if (tok.length > p.length && tok.endsWith(p)) {
        const b = tok.slice(0, -p.length);
        if (DECK.has(b)) { found.add(b); base = b; break; }
      }
    }
    if (base) continue;
    for (const [st, words] of Object.entries(DECK_STEMS)) {
      if (tok.startsWith(st) || (base && base.startsWith(st))) words.forEach(w => found.add(w));
    }
  }
  return [...found];
}

for (const b of manifest.batches) {
  if (partial && failures.includes(b.batch)) continue;
  const draftPath = path.join(ROOT, b.draftFile);
  if (!fs.existsSync(draftPath)) { if (partial) continue; console.error('missing draft ' + b.draftFile); process.exit(1); }
  const code = fs.readFileSync(draftPath, 'utf8');
  const sandbox = { window: { READER_LIB: [] } };
  try { vm.runInNewContext(code, sandbox, { filename: b.draftFile, timeout: 2000 }); }
  catch (e) { console.error(`Failed to evaluate ${b.draftFile}: ${e.message}`); process.exit(1); }
  const texts = sandbox.window.READER_LIB;
  if (!Array.isArray(texts) || texts.length !== b.count) {
    console.error(`${b.batch}: unexpected text count ${texts && texts.length}`); process.exit(1);
  }
  texts.forEach((t, i) => {
    const meta = b.topics[i];
    const gset = new Set();
    t.lines.forEach(ln => {
      for (const m of ln.ko.matchAll(/\[\[([^\[\]]+)\]\]/g)) {
        const parts = m[1].split('|');
        if (parts.length === 2 && parts[1].startsWith('g:')) gset.add(parts[1].slice(2));
      }
    });
    const grammar = [...gset].filter(id => GSET.has(id)).sort((a, c) => GORDER[a] - GORDER[c]);
    const vocab = [...new Set((t.vocab || []).map(w => String(w).trim()).filter(Boolean))];
    const chars = t.lines.reduce((n, l) => n + charCount(l.ko), 0);
    const words = t.lines.reduce((n, l) => n + wordCount(l.ko), 0);
    compiled.push({
      id: meta.id,
      level: b.level,
      order: meta.order,
      title: t.title,
      subtitle: t.subtitle,
      summary: t.summary,
      icon: t.icon,
      topic: t.topic,
      genre: meta.genre,
      topikType: t.topikType || null,
      grammar,
      vocab,
      chars,
      words,
      lines: t.lines.map(l => ({ ko: l.ko, zh: l.zh })),
    });
  });
  checks.push({ batch: b.batch, level: b.level, count: texts.length });
}

compiled.sort((a, b) => a.level - b.level || a.order - b.order);
// IDs should be r13..r120 (new) contiguous; levels 1-8 each 15 texts when merged.
const allIds = new Set();
for (const t of compiled) {
  if (allIds.has(t.id)) { console.error('duplicate id ' + t.id); process.exit(1); }
  allIds.add(t.id);
}

// 3) Coverage report + per-text deck-word exposure map.
const allTexts = EXISTING.concat(compiled.map(t => ({ ...t })));
const deckWordsByText = {};
allTexts.forEach(t => { deckWordsByText[t.id] = deckWordsFor(t); });
const out = (
  "/* TOPIK I expanded graded reader library (8 levels, 120 texts total with the original 12).\n" +
  "   Generated by pipeline/reader/build_reader.js from pipeline/reader/drafts/*.js. */\n" +
  "window.READER_EXTRA = " + JSON.stringify(compiled) + ";\n" +
  "window.READER_DECK_WORDS = " + JSON.stringify(deckWordsByText) + ";\n" +
  "window.READER_EXTRA_GLOSSARY = " + JSON.stringify(EXTRA_GLOSSARY) + ";\n"
);
fs.writeFileSync(path.join(APP, 'data/reader-lib.js'), out, 'utf8');
const byLevel = {};
const grammarCovered = new Set();
const deckVocab = new Set();
const listedDeckVocab = new Set();
const extraVocab = new Set();
let totalChars = 0, newChars = 0;
allTexts.forEach(t => {
  const chars = t.chars != null ? t.chars : t.lines.reduce((n, l) => n + charCount(l.ko), 0);
  totalChars += chars;
  (t.grammar || []).forEach(g => grammarCovered.add(g));
  (t.vocab || []).forEach(w => { if (DECK.has(w)) listedDeckVocab.add(w); else extraVocab.add(w); });
  (deckWordsByText[t.id] || []).forEach(w => deckVocab.add(w));
  const lv = byLevel[t.level] = byLevel[t.level] || { texts: 0, chars: 0, grammar: new Set(), vocab: new Set() };
  lv.texts++; lv.chars += chars;
  (t.grammar || []).forEach(g => lv.grammar.add(g));
  (deckWordsByText[t.id] || []).forEach(w => lv.vocab.add(w));
});
compiled.forEach(t => { newChars += t.chars; });
const missingGrammar = GRAMMAR.map(g => g.id).filter(g => !grammarCovered.has(g));
const report = {
  generatedAt: new Date().toISOString(),
  existingTexts: EXISTING.length,
  newTexts: compiled.length,
  totalTexts: allTexts.length,
  totalChars: totalChars,
  newChars: newChars,
  grammarCovered: grammarCovered.size,
  grammarTotal: GRAMMAR.length,
  missingGrammar: missingGrammar,
  deckVocabCovered: deckVocab.size,
  deckVocabListedCovered: listedDeckVocab.size,
  deckVocabTotal: window.VOCAB.length,
  extraVocab: [...extraVocab],
  byLevel: Object.fromEntries(Object.entries(byLevel).map(([k, v]) => [k, { texts: v.texts, chars: v.chars, grammar: v.grammar.size, deckVocab: v.vocab.size }])),
  batches: checks,
};
fs.writeFileSync(path.join(__dirname, 'coverage.json'), JSON.stringify(report, null, 2));

console.log(`\nCompiled ${compiled.length} new texts (${(out.length / 1024).toFixed(0)} KB) -> korean-app/data/reader-lib.js`);
console.log(`Total texts: ${allTexts.length} | total plain chars: ${totalChars.toLocaleString()} (new ${newChars.toLocaleString()})`);
console.log(`Grammar coverage: ${grammarCovered.size}/${GRAMMAR.length}` + (missingGrammar.length ? ` | MISSING: ${missingGrammar.join(', ')}` : ' (complete)'));
console.log(`Deck vocabulary met in reader texts: ${deckVocab.size}/${window.VOCAB.length} (${Math.round(deckVocab.size / window.VOCAB.length * 100)}%) | listed in vocab tables: ${listedDeckVocab.size} | extra non-deck words: ${extraVocab.size}`);
console.log('By level:', JSON.stringify(report.byLevel));
if (partial) { console.log('BUILD OK (partial)'); process.exit(0); }
if (missingGrammar.length) { console.error('Grammar coverage incomplete'); process.exit(1); }
if (allTexts.length !== 120) { console.error('Expected 120 texts, got ' + allTexts.length); process.exit(1); }
for (const lv of [1, 2, 3, 4, 5, 6, 7, 8]) {
  if (!byLevel[lv] || byLevel[lv].texts !== 15) { console.error(`Level ${lv} should have 15 texts, got ${byLevel[lv] ? byLevel[lv].texts : 0}`); process.exit(1); }
}
console.log('BUILD OK');
