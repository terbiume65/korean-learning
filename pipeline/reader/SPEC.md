# TOPIK I 阅读库：分批次写作规范（给写作子代理）

你的任务：为一个指定批次（例如 `L1A`）原创编写 3 或 6 篇韩语分级阅读文章，写入 `pipeline/reader/drafts/<BATCH>.js`，并让它通过自动检查。

**只写这一个草稿文件，不要修改 App、数据文件、构建脚本或其它批次的草稿。** 完成后只需简短汇报：批次号、篇数、标题列表、`check_draft.js` 结果。

## 1. 先读这些参考

在项目根目录 `/Users/terbiume65/Documents/Daily Life/korean-learning` 下：

1. `pipeline/reader/batches.json`：找到你的批次，里面有：
   - `level`、`count`、`topics`（每篇的 `id` 目标编号、`category` 主题分类、`titleHint` 选题方向、`genre` 文体、`topikType` 对应 TOPIK 阅读题型或 `null`、`hint` 写作提示）
   - `chars` 字数范围、`lines` 行数范围、`grammarCount` 语法点数量范围、`vocabCount` 生词数量范围
   - `grammarTargets`：本批次必须覆盖的目标语法 ID（L5–L8 至少覆盖其中 4 个；L1–L4 全部覆盖）
   - `grammarFocus`：本级别允许使用的语法 ID 列表（L1–L3 有严格范围；L4–L8 为全部 112 项）
   - 同 Level 的 `levels` 说明与 `existingVocab`（原有 12 篇已列过的词）
2. `pipeline/reader/grammar_ref.md`：112 个语法点的 ID、句型、中文说明和例句。
3. `pipeline/reader/vocab_ref.tsv`：现有词库 1,315 词的 `id / word / meaning_zh / hanja`。
4. `korean-app/data/reader-texts.js`：原有 12 篇的风格、长度、标记方式；**不要照抄它们的题材、标题或句子**。

## 2. 输出文件格式

文件必须是合法的 JavaScript（CommonJS 可直接 `require`，无 import/export）：

```js
window.READER_LIB = window.READER_LIB || [];
window.READER_LIB.push(
  {
    title: "도서관에서",              // 韩语标题（不能含汉字）
    subtitle: "在图书馆",             // 中文副标题（不能含韩文）
    summary: "玛丽第一次去图书馆借书，在馆员的帮助下找到了想读的小说。", // 1–2 句简体中文概要
    icon: "📖",                       // 一个 emoji
    topic: "校园",                    // 必须与 batches.json 里对应 topics[i].category 完全一致
    topikType: null,                  // 必须与 topics[i].topikType 一致（null 也要写 null）
    vocab: ["도서관", "책", "빌리다", "찾다", "소설", "안내", "규칙", "돌려주다", "기간", "조용하다"],
    lines: [
      { ko: "안녕하세요? [[도서관]]에 처음 왔어요. [[책]]을 [[빌리고|g:u4-1]] [[싶어요|g:u8-1]].", zh: "你好？我第一次来图书馆。我想借书。" },
      { ko: "[[안내]]를 보니까 [[규칙]]이 [[있어요|g:u0-2]].", zh: "看了介绍，发现有一些规则。" }
    ]
  },
  // ... 按 batches.json 的 topics 顺序写满 count 篇
);
```

- **不要写 `id`、`level`、`order`、`grammar`**。构建脚本会按 `batches.json` 的顺序自动分配 `id/order/level`，并从你的 `|g:` 标记自动提取 `grammar` 数组。
- 文本顺序必须与 `batches.json` 的 `topics` 顺序一一对应。
- `lines[i].ko` 与 `lines[i].zh` 一一对应：`zh` 是这一行的**简体中文**翻译，不能残留韩文。
- 不要把多行合成一个长字符串；用多个 `lines` 对象。每行通常 1–3 句（高等级可 2–4 句），行与行之间是自然的段落/句群停顿。不要在行内写 `\n`。

## 3. 内容要求

### 3.1 语言与难度（最重要）
- 写**自然、地道、原创**的韩语，不要像练习题或生硬翻译；不要为了凑字数重复同义句。
- 每篇必须是一个完整、连贯、有信息量的语篇（小故事有开头–发展–结尾；说明文有清晰的主题句–展开–总结；公告/广告/邮件有真实文体结构）。
- 以**成人学习者**为读者；题材可以温暖、有趣、贴近生活，避免幼稚化。
- 欢迎语体：L1–L4 主要用 `-아/어요` 体（对话可用 `-아/어요` / 适当 `-습니다`），L5–L8 的公告、广告、指南、邮件用 `-ㅂ/습니다`、`-(으)십시오`、`-기 바랍니다` 等正式体，故事/散文可用 `-아/어요` 或 `-ㅂ/니다`。
- **严格按级别控制语法难度**：
  - L1–L3 只使用 `grammarFocus` 白名单中的语法（`grammarFocus` 已包含该级别及以下所有语法）。少量固定套语（如 `안녕하세요`、`감사합니다`）可以例外，但不要把高阶语法当作主要句型。
  - L4 可使用全部语法，但仍以 L1–L4 学过的句型为主体。
  - L5–L8 可使用全部 112 项语法，句长和抽象度逐级提升；高等级应自然出现长定语、连接词尾、间接引语、被动/使动式常见表达、书面语词汇。
- 不得复制或改写 TOPIK 第 60/64 届真题原文，也不得复制原有 12 篇。选题按 `topics[i].titleHint` / `hint` 创作，标题可自行起得更自然。
- L5–L8 的 `topikType` 表示该篇对应的 TOPIK I 阅读题型，请让文章**真正能用来练该题型**：
  - `r-notice`：公告/广告/通知，含时间、地点、对象、注意事项等可核对细节；
  - `r-purpose`：邮件/通知，写作目的明确，含背景、请求与细节；
  - `r-short`：说明文/介绍文，有明确的小标题式主题和细节；
  - `r-match`：叙述/说明，含多处可判断“内容一致”的细节；
  - `r-center`：观点/短评，中心思想清晰，有铺垫与结论；
  - `r-cloze`：说明文或记叙文，逻辑连接词、指代和过渡自然，适合做填空/衔接训练。
- `icon` 选一个与主题相关的 emoji（如 📖 ☕ 🚇 🏥 🎁 🌱 🤖 🎬 🎒 🐶 🏠 🍳 🌸 📝 🎵 🛒 🌍 🕰️ 💡）。

### 3.2 字数、行数、语法与生词数量
`batches.json` 为每批规定了（检查脚本允许约 ±10% 字数容差、±1 行、语法点上限 +1）：

- `chars`：去掉标记、空格和标点后的韩文字符数（Hangul/数字/拉丁字母各算 1）。可用下面的命令自查：
  ```bash
  node -e '
    global.window=global; window.READER_LIB=[]; require("./pipeline/reader/drafts/L1A.js");
    for (const t of window.READER_LIB) {
      const plain = t.lines.map(l=>l.ko.replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g,"$1")).join(" ");
      console.log(t.title, "chars="+plain.replace(/[\s.,!?~·…"'"'()\-:;]/g,"").length, "lines="+t.lines.length);
    }'
  ```
- `lines`：对话体/实用文可以多分几行（如每句话一行或每个条目一行），散文每行 1–3 句。
- `grammarCount`：每篇实际用 `|g:` 标记的**不同语法 ID** 的数量。
- `vocabCount`：每篇 `vocab` 数组长度（目标生词数）。

### 3.3 标记语法与词汇
- **语法标记**：`[[文本中的表面形式|g:语法ID]]`
  - 例：`[[먹어요|g:u1-2]]`、`[[가고 싶어요|g:u8-1]]`、`[[먹어서|g:u9-1]]`
  - 表面形式必须是文章里真实出现的韩语（可包含词尾/助词，便于学习者把句型和实际活用对应起来）；每个语法点在一篇里标记 1–3 次即可，不要每句都标满。
  - 所有 `|g:` 的 ID 必须在 `grammar_ref.md` 的 112 项里；`grammar` 数组由检查/构建脚本自动提取。每篇至少 4 个不同语法点。
  - 每篇应尽量覆盖分到的 `grammarTargets`；**整个批次合起来**必须覆盖本批 `grammarTargets`（L1–L4 全部；L5–L8 至少 4 个）。
- **词汇标记**：`[[单词或带助词的词]]`（不带 `|g:`）
  - 至少 4 处（建议 6–12 处），优先标记 `vocab` 列表里的目标词，以及文中值得学习的实词。
  - 方括号不能嵌套；不要在 `[[...]]` 里放标点；`[[` 与 `]]` 必须成对。除合法标记外，正文不要出现 `[` 或 `]`。
- 不要在韩语正文里写中文、汉字、罗马音；中文只放在 `zh`、`subtitle`、`summary`。

### 3.4 词汇表 `vocab`
- 每篇 8–20 个（按 `vocabCount`），**至少 80% 必须是 `vocab_ref.tsv` 中的原形词条**（完全匹配 `word` 列，如 `빌리다`、`조용하다`、`도서관`）。专有名词/地名/必要补充词最多占 20%。
- 选与文章主题相关、级别合适的实词（名词/动词/形容词/副词）；避免在每篇反复列 `좋다, 가다, 먹다, 학생` 这类最基础词（这些应当早已认识）。
- 动词/形容词列原形（`-다`），不要列活用形；名词列原形。
- 批次的 `vocab` 列表合起来至少要有 `30`（L1）/ `45`（L2–L8 六篇批次）/ `28`（三篇批次）个**不在原有 12 篇 `existingVocab` 里的新词库词**；同批次各篇尽量不重复列同一个生词。
- 文中 `[[...]]` 标记的目标词应与 `vocab` 一致或相关（检查脚本会对找不到的简单匹配给出 warning，不阻塞但请尽量避免）。

### 3.5 主题与选题（按 `batches.json` 顺序）
每批 `topics[i]` 的 `titleHint` 是中文选题方向，**不要直接把中文当标题**；请起自然的韩语标题（如 `도서관에서 책을 빌려요`、`우리 반 선생님`、`지하철을 타고 가요`）。同批次内标题不得重复，也不得与原有 12 篇标题重复。
`category` 必须原样填进 `topic`；`topikType` 必须与清单一致（无则 `null`）。

## 4. 写完后的强制检查

在项目根目录运行：

```bash
node pipeline/reader/check_draft.js <BATCH>
```

例如 `node pipeline/reader/check_draft.js L1A`。必须修到输出 `OK ✓ draft is valid`，再结束任务。若只有 WARNINGS 可尽量修（尤其 `vocab not found in text`、生词表重复等），有 ERRORS 必须全部修复（常见：字数/行数越界、语法目标缺失、语法数量不对、生词非词库比例过高、出现汉字/韩文残留、标记括号不配对、标题重复、topic/topikType 不符）。

不要修改检查脚本或 `batches.json` 来绕过错误；如认为规则有冲突，在最终汇报中说明，但仍以现有 `batches.json` 为准。

## 5. 质量自检清单（交付前过一遍）
- [ ] 每篇是完整文章，不是句子拼盘；韩语自然、时态/助词/敬语正确。
- [ ] 没有中文混入韩语正文；`zh` 是通顺的简体中文，逐行对应。
- [ ] 级别合适：L1–L3 没用超纲语法；L5–L8 有足够长句、连接与书面表达。
- [ ] 每篇语法标记数量/不同语法点数符合 range；本批 `grammarTargets` 覆盖达标。
- [ ] 每篇生词数量/词库比例达标；批次新词库词数量达标；没有照抄原 12 篇词汇表。
- [ ] `topic`、`topikType`、顺序、篇数完全符合 `batches.json`。
- [ ] `node pipeline/reader/check_draft.js <BATCH>` 通过。
