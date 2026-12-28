/* Validates one reading-batch draft.
   Usage: node pipeline/reader/check_draft.js L1A */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'korean-app');
const batchId = process.argv[2];
if (!batchId) { console.error('usage: node pipeline/reader/check_draft.js <batchId>'); process.exit(2); }

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'batches.json'), 'utf8'));
const batch = manifest.batches.find(b => b.batch === batchId);
if (!batch) { console.error('unknown batch ' + batchId); process.exit(2); }

global.window = global;
require(path.join(APP, 'data/grammar-core.js'));
for (const f of ['grammar-part1', 'grammar-part2', 'grammar-part3', 'grammar-part4', 'grammar-part5', 'grammar-part6']) {
  require(path.join(APP, 'data', f + '.js'));
}
require(path.join(APP, 'data/vocab.js'));
require(path.join(APP, 'data/reader-texts.js'));
require(path.join(APP, 'data/topik-core.js'));

const GIDS = new Set(window.GRAMMAR_ITEMS.map(g => g.id));
const DECK = new Set(window.VOCAB.map(v => v.word));
const DECKS = {}; window.VOCAB.forEach(v => { DECKS[v.word] = v; });
const TYPE_IDS = new Set((window.TOPIK_TYPES || []).map(t => t.id));
const existingTitles = new Set(window.READER_TEXTS.map(t => t.title));
const existingFirst = new Set(window.READER_TEXTS.map(t => plainLine(t.lines[0].ko).slice(0, 18)));
const existingVocab = new Set(manifest.existingVocab);

const draftPath = path.join(ROOT, batch.draftFile);
if (!fs.existsSync(draftPath)) { console.error('draft file not found: ' + batch.draftFile); process.exit(1); }
global.READER_LIB = [];
try { require(draftPath); } catch (e) { console.error('failed to load draft: ' + e.message); process.exit(1); }
const texts = global.window.READER_LIB || global.READER_LIB || [];
const errors = [];
const warnings = [];

function plainLine(ko) {
  return String(ko || '').replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1');
}
function charCount(ko) {
  return plainLine(ko).replace(/[\s.,!?'"~·…\-—:;()\[\]「」『』“”‘’<>]/g, '').length;
}
function stripPunct(s) { return String(s || '').replace(/[\s.,!?'"~·…\-—:;()\[\]{}“”‘’]/g, ''); }
function hasHanzi(s) { return /[\u4e00-\u9fff]/.test(s); }
function hasHangul(s) { return /[가-힣]/.test(s); }

if (!Array.isArray(texts) || texts.length !== batch.count) {
  errors.push(`expected ${batch.count} texts in window.READER_LIB, got ${Array.isArray(texts) ? texts.length : typeof texts}`);
}
const batchGrammar = new Set();
const batchDeckVocab = new Set();
const titles = new Set();
const firstLines = new Set();
let totalChars = 0, totalLines = 0;

(texts || []).forEach((t, idx) => {
  const label = `${batchId}[${idx + 1}]` + (t && t.title ? ` (${t.title})` : '');
  const meta = batch.topics[idx];
  if (!meta) { errors.push(`${label}: extra text beyond manifest topics`); return; }
  if (!t || typeof t !== 'object') { errors.push(`${label}: text is not an object`); return; }
  ['title', 'subtitle', 'summary', 'icon'].forEach(k => {
    if (!t[k] || typeof t[k] !== 'string' || !t[k].trim()) errors.push(`${label}: missing ${k}`);
  });
  if (t.title) {
    if (hasHanzi(t.title)) errors.push(`${label}: Korean title must not contain Chinese characters`);
    if (existingTitles.has(t.title)) errors.push(`${label}: title duplicates an existing text`);
    if (titles.has(t.title)) errors.push(`${label}: duplicate title in batch`);
    titles.add(t.title);
  }
  if (t.subtitle && hasHangul(t.subtitle)) errors.push(`${label}: subtitle should be Chinese without Hangul`);
  if (t.summary && hasHangul(t.summary)) errors.push(`${label}: summary should be Chinese without Hangul`);
  if (!t.topic || t.topic !== meta.category) errors.push(`${label}: topic should be "${meta.category}", got "${t.topic || ''}"`);
  const expectType = meta.topikType || null;
  const gotType = t.topikType || null;
  if (gotType !== expectType) errors.push(`${label}: topikType should be ${JSON.stringify(expectType)}, got ${JSON.stringify(gotType)}`);
  if (gotType && !TYPE_IDS.has(gotType)) errors.push(`${label}: unknown topikType ${gotType}`);
  if (!Array.isArray(t.lines) || !t.lines.length) { errors.push(`${label}: missing lines`); return; }

  const [linesMin, linesMax] = batch.lines;
  if (t.lines.length < linesMin - 1 || t.lines.length > linesMax + 1) {
    errors.push(`${label}: lines=${t.lines.length}, expected ${linesMin}-${linesMax}`);
  }
  let chars = 0;
  let gTags = [];
  let vTags = [];
  let koreanAll = '';
  t.lines.forEach((ln, li) => {
    const ll = `${label} line ${li + 1}`;
    if (!ln || typeof ln.ko !== 'string' || typeof ln.zh !== 'string') { errors.push(`${ll}: line needs ko and zh strings`); return; }
    if (!ln.ko.trim()) errors.push(`${ll}: empty ko`);
    if (!ln.zh.trim()) errors.push(`${ll}: empty zh`);
    if (hasHanzi(ln.ko)) errors.push(`${ll}: Korean text contains Chinese characters`);
    if (!hasHangul(ln.ko)) errors.push(`${ll}: ko has no Hangul`);
    if (hasHangul(ln.zh)) errors.push(`${ll}: zh contains Hangul (translate names/words into Chinese)`);
    if (!/[\u4e00-\u9fff]/.test(ln.zh)) errors.push(`${ll}: zh does not look like Chinese`);
    // bracket balance and malformed markup
    let rest = ln.ko;
    const open = (rest.match(/\[\[/g) || []).length;
    const close = (rest.match(/\]\]/g) || []).length;
    if (open !== close) errors.push(`${ll}: unbalanced [[ ]] markup`);
    rest = rest.replace(/\[\[([^\[\]]+)\]\]/g, (m, inside) => {
      const parts = inside.split('|');
      if (!parts[0].trim()) errors.push(`${ll}: empty surface in markup`);
      if (parts.length > 2) errors.push(`${ll}: too many | in markup ${m}`);
      if (parts.length === 2) {
        if (!parts[1].startsWith('g:')) errors.push(`${ll}: second markup part must be g:ID, got ${m}`);
        const gid = parts[1].slice(2);
        if (!GIDS.has(gid)) errors.push(`${ll}: unknown grammar id ${gid}`);
        else { gTags.push(gid); }
      } else {
        vTags.push(parts[0]);
      }
      return parts[0];
    });
    if (/[\[\]]/.test(rest)) errors.push(`${ll}: stray [ or ] outside markup`);
    koreanAll += ' ' + plainLine(ln.ko);
    chars += charCount(ln.ko);
  });
  totalChars += chars; totalLines += t.lines.length;
  const [cMin, cMax] = batch.chars;
  if (chars < Math.floor(cMin * 0.9) || chars > Math.ceil(cMax * 1.1)) {
    errors.push(`${label}: plain char count=${chars}, expected ${cMin}-${cMax} (tolerance 10%)`);
  }
  const gUnique = [...new Set(gTags)];
  gUnique.forEach(g => batchGrammar.add(g));
  const [gMin, gMax] = batch.grammarCount;
  if (gUnique.length < gMin || gUnique.length > gMax + 1) {
    errors.push(`${label}: distinct grammar points=${gUnique.length}, expected ${gMin}-${gMax}`);
  }
  if (vTags.length < 4) errors.push(`${label}: only ${vTags.length} vocabulary [[word]] tags (need at least 4 for gloss hover)`);
  const first = plainLine(t.lines[0].ko).slice(0, 18);
  if (existingFirst.has(first)) errors.push(`${label}: first line duplicates an existing text`);
  if (firstLines.has(first)) errors.push(`${label}: first line duplicates another text in batch`);
  firstLines.add(first);

  // vocabulary list
  if (!Array.isArray(t.vocab)) { errors.push(`${label}: missing vocab array`); }
  else {
    const [vMin, vMax] = batch.vocabCount;
    if (t.vocab.length < vMin - 1 || t.vocab.length > vMax + 2) {
      errors.push(`${label}: vocab list length=${t.vocab.length}, expected ${vMin}-${vMax}`);
    }
    let deckCount = 0;
    const localSeen = new Set();
    t.vocab.forEach(w => {
      if (typeof w !== 'string' || !w.trim()) { errors.push(`${label}: bad vocab entry`); return; }
      if (localSeen.has(w)) { warnings.push(`${label}: duplicate vocab entry ${w}`); return; }
      localSeen.add(w);
      if (DECK.has(w)) { deckCount++; batchDeckVocab.add(w); }
      else if (hasHangul(w) && (w in (window.READER_OVERRIDES || {}))) { /* allow */ }
      else warnings.push(`${label}: vocab entry not in deck: ${w}`);
    });
    if (deckCount < Math.ceil(t.vocab.length * 0.8)) errors.push(`${label}: only ${deckCount}/${t.vocab.length} vocab entries are deck words (need >=80%)`);
    // each vocab entry should be discoverable in the text or its bracket tags
    const plainText = koreanAll;
    const tagSet = new Set(vTags.map(x => stripPunct(x)));
    const missing = t.vocab.filter(w => {
      if (tagSet.has(stripPunct(w)) || plainText.includes(w)) return false;
      const stem = w.replace(/(하다|다)$/, '');
      if (stem.length >= 2 && plainText.includes(stem)) return false;
      return true;
    });
    if (missing.length) warnings.push(`${label}: vocab not found in text by simple match: ${missing.join(', ')}`);
  }
  console.log(`  ${meta.id} L${batch.level} 「${t.title}」 chars=${chars} lines=${t.lines.length} grammar=${gUnique.length} [${gUnique.join(',')}] vocab=${t.vocab ? t.vocab.length : 0} (${t.vocab ? t.vocab.filter(w => DECK.has(w)).length : 0} deck) vTags=${vTags.length}`);
});

// batch grammar targets
const targets = batch.grammarTargets || [];
const coveredTargets = targets.filter(g => batchGrammar.has(g));
const needTargets = batch.level <= 4 ? targets.length : Math.min(4, targets.length);
if (coveredTargets.length < needTargets) {
  errors.push(`${batchId}: grammar targets covered ${coveredTargets.length}/${targets.length} (need >=${needTargets}); missing: ${targets.filter(g => !batchGrammar.has(g)).join(', ')}`);
}
// batch new vocabulary count
const newDeck = [...batchDeckVocab].filter(w => !existingVocab.has(w));
const needVocab = batch.level === 1 ? 30 : (batch.count >= 6 ? 45 : 28);
if (newDeck.length < needVocab) {
  errors.push(`${batchId}: distinct new deck words across batch=${newDeck.length}, need >=${needVocab}`);
}

console.log(`\n${batchId}: ${texts.length}/${batch.count} texts | total chars=${totalChars} lines=${totalLines}`);
console.log(`grammar points=${batchGrammar.size} | targets ${coveredTargets.length}/${targets.length} | missing targets: ${targets.filter(g => !batchGrammar.has(g)).join(', ') || 'none'}`);
console.log(`new deck vocab (not in original 12 texts)=${newDeck.length} | total deck vocab in batch=${batchDeckVocab.size}`);
if (warnings.length) {
  console.log(`\nWARNINGS (${warnings.length}):`);
  warnings.slice(0, 40).forEach(w => console.log('  ! ' + w));
  if (warnings.length > 40) console.log('  ...');
}
if (errors.length) {
  console.error(`\nERRORS (${errors.length}):`);
  errors.forEach(e => console.error('  ✗ ' + e));
  process.exit(1);
}
console.log('\nOK ✓ draft is valid');
