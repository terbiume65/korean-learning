/* Generates reader reference files and the batch manifest.
   Run: node pipeline/reader/make_refs.js */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'korean-app');
global.window = global;
require(path.join(APP, 'data/grammar-core.js'));
for (const f of ['grammar-part1', 'grammar-part2', 'grammar-part3', 'grammar-part4', 'grammar-part5', 'grammar-part6']) {
  require(path.join(APP, 'data', f + '.js'));
}
require(path.join(APP, 'data/vocab.js'));
require(path.join(APP, 'data/reader-texts.js'));
require(path.join(APP, 'data/topik-core.js'));

const GRAMMAR = window.GRAMMAR_ITEMS;
const VOCAB = window.VOCAB;
const EXISTING = window.READER_TEXTS;
const TOPIK_TYPES = window.TOPIK_TYPES;
const UNITS = {};
window.GRAMMAR_UNITS.forEach(u => { UNITS[u.id] = u; });

// ---------------- grammar allocation ----------------
const ids = (unit, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `u${unit}-${from + i}`);
const L1 = [
  ...ids(0, 1, 5), 'u1-1', 'u1-2', 'u2-1',
  ...ids(3, 1, 12), 'u3-14', 'u3-15', 'u3-16', 'u3-17', 'u3-18', 'u3-20',
  'u4-1', 'u5-1', 'u5-5', 'u8-1', 'u12-1', 'u18-1', ...ids(24, 1, 7),
];
const L2 = [
  'u1-3', 'u1-4', 'u1-5', 'u2-2', 'u2-3', 'u3-13', 'u3-19',
  'u4-2', 'u4-3', 'u4-4', 'u5-2', 'u5-3', 'u5-4', 'u5-7', 'u6-1',
  ...ids(7, 1, 6), 'u8-2', 'u9-1', 'u9-3', 'u10-1',
  ...ids(12, 2, 5), 'u13-2', 'u13-3', 'u15-1', 'u15-2', 'u15-3', 'u16-1',
  'u17-2', 'u18-2', 'u18-3', 'u19-1', 'u19-3', 'u20-3', 'u21-1', 'u21-2', 'u22-2',
];
const L3 = [
  'u1-6', 'u5-6', 'u5-8', 'u5-9', 'u5-10', 'u6-2', 'u9-2', 'u10-2', 'u11-1', 'u11-2',
  'u13-1', 'u14-1', 'u14-2', 'u15-4', 'u15-5', 'u16-2', 'u16-3', 'u17-1', 'u17-3', 'u17-4',
  'u18-4', 'u19-2', 'u19-4', 'u20-1', 'u20-2', 'u22-1', 'u23-1',
];
const L4 = ['u23-2', 'u23-3'];
const ALL_IDS = GRAMMAR.map(g => g.id);
const LEVEL_SETS = { 1: L1, 2: L2, 3: L3, 4: L4, 5: ALL_IDS, 6: ALL_IDS, 7: ALL_IDS, 8: ALL_IDS };
const union = new Set([...L1, ...L2, ...L3, ...L4]);
const missing = ALL_IDS.filter(id => !union.has(id));
if (missing.length) throw new Error('Grammar allocation misses: ' + missing.join(', '));
for (const [level, arr] of Object.entries(LEVEL_SETS)) {
  for (const id of arr) if (!ALL_IDS.includes(id)) throw new Error(`Level ${level} has invalid grammar ${id}`);
}
const existingGrammar = new Set();
EXISTING.forEach(t => (t.grammar || []).forEach(g => existingGrammar.add(g)));
const newByLevel = {};
for (const lv of [1, 2, 3, 4]) newByLevel[lv] = LEVEL_SETS[lv].filter(id => !existingGrammar.has(id));
// u23-2 / u23-3 are both new in L4; spread them across both L4 batches.
newByLevel[4] = ['u23-2', 'u23-3'];

// ---------------- level metadata ----------------
const LEVELS = [
  { id: 1, name: "시작", en: "起步", desc: "现在时、基础助词与超短描述文；每篇约 300–450 字，建立“看得懂韩语”的第一感觉。", focus: "现在时、基础助词、存在句、基本疑问" },
  { id: 2, name: "일상", en: "日常", desc: "过去时、否定、时间顺序、请求与计划；每篇约 450–650 字，读懂日常生活短文。", focus: "过去/将来时、否定、连接词尾、请求与许可" },
  { id: 3, name: "이야기", en: "故事", desc: "原因、条件、经历、引语与较长叙事；每篇约 650–880 字，读懂有起承转合的故事。", focus: "原因/条件、经历、引语、推测与背景说明" },
  { id: 4, name: "긴 글", en: "长文", desc: "间接引语、观点、书信、民间故事与感想文；每篇约 850–1,100 字，进入完整篇章阅读。", focus: "间接引语、复杂连接、观点与情感表达" },
  { id: 5, name: "실용문", en: "实用文", desc: "公告、广告、邮件、说明与规则；每篇约 1,050–1,380 字，对齐 TOPIK I 阅读 31–42 题。", focus: "实用文体、敬语与正式表达、信息定位" },
  { id: 6, name: "짧은 글", en: "短文理解", desc: "短评、说明文、比较与观点；每篇约 1,250–1,550 字，对齐 TOPIK I 阅读 43–48 题。", focus: "中心思想、内容一致、因果与对比" },
  { id: 7, name: "중급 준비", en: "进阶阅读", desc: "社会、文化、科学等熟悉话题的长文；每篇约 1,500–1,850 字，对齐 TOPIK I 阅读 49–60 题。", focus: "填空、排序、插入句子、逻辑衔接" },
  { id: 8, name: "TOPIK I 독해", en: "读解实战", desc: "TOPIK I 风格长文与实用文；每篇约 1,800–2,200 字，对齐 TOPIK I 阅读 61–70 题。", focus: "写作目的、细节、主旨、推断与综合理解" },
];

// ---------------- topic lists ----------------
// category, titleHint, genre, topikType, hint (focus hints for the author)
function T(category, titleHint, genre, topikType, hint) { return { category, titleHint, genre, topikType, hint }; }
const TOPICS = {
  1: [
    T("校园", "我的教室", "描述文", null, "介绍教室里的物品、位置、颜色、数量；重点用 u0-2, u0-3, u3-5, u3-6, u3-11, u3-18。"),
    T("家庭", "我的家人", "介绍文", null, "介绍家庭成员、职业、年龄、喜好；重点用 u0-1, u0-3, u3-1, u3-2, u3-10, u3-11。"),
    T("饮食", "早餐", "日常记录", null, "早餐吃什么、谁做、几点吃；重点用 u0-5, u3-3, u3-6, u3-12, u5-5。"),
    T("生活", "我的宠物", "描述文", null, "宠物名字、样子、习性、一起做的事；重点用 u0-1, u3-4, u3-11, u8-1, u18-1。"),
    T("家庭", "我的房间", "描述文", null, "家具、位置、方位、颜色；重点用 u0-2, u3-5, u3-6, u3-14, u3-17。"),
    T("购物", "便利店", "情景叙事", null, "在便利店买饮料零食、价格、数量与简单对话；重点用 u0-3, u3-3, u3-15, u3-16, u12-1。"),
    T("校园", "上学路", "路线说明", null, "从家到学校怎么走、经过哪里、花多久；重点用 u3-7, u3-8, u3-9, u3-14, u3-17, u3-20。"),
    T("生活", "衣服与颜色", "描述文", null, "衣柜里的衣服、颜色、大小、喜欢穿什么；重点用 u3-1, u3-2, u3-5, u3-11, u3-18。"),
    T("天气", "天气与周末", "日记", null, "天气、周末做的事、心情；重点用 u1-2, u3-6, u3-20, u5-5, u4-1。"),
    T("校园", "学校食堂", "场景叙事", null, "食堂菜单、点餐、味道、价格与简单对话；重点用 u0-3, u3-3, u3-10, u3-12, u3-15, u12-1。"),
    T("家庭", "生日礼物", "小故事", null, "为家人或朋友选礼物、颜色、价格与理由；重点用 u0-4, u3-11, u3-12, u3-14, u3-18, u8-1。"),
    T("校园", "我的老师", "介绍文", null, "老师的性格、上课方式、喜欢和不喜欢；重点用 u0-1, u1-2, u3-2, u3-18, u18-1, u24-6。"),
  ],
  2: [
    T("社交", "打电话约朋友", "对话体叙事", null, "电话邀请、约定时间地点、改约；重点用 u1-4, u12-1, u12-3, u12-5, u13-3, u15-1。"),
    T("交通", "坐地铁", "说明与对话", null, "换乘、方向、时间、交通卡；重点用 u3-13, u3-19, u3-14, u5-2, u6-1, u7-1。"),
    T("健康", "医院看病", "对话体叙事", null, "症状、病因、吃药休息、医嘱；重点用 u1-3, u7-2, u7-3, u9-1, u9-3, u10-1。"),
    T("生活", "邮局寄包裹", "对话体叙事", null, "寄信寄包裹、价格、多久到；重点用 u1-3, u5-3, u6-1, u10-1, u12-4, u20-3。"),
    T("旅行", "旅行准备", "清单说明", null, "行李、天气、提前预订、护照；重点用 u5-1, u5-2, u7-3, u7-4, u12-2, u15-2, u16-1。"),
    T("饮食", "昨天做的菜", "日记", null, "买菜、做菜步骤、味道、失败或成功；重点用 u1-3, u2-2, u4-2, u4-3, u5-3, u5-4。"),
    T("运动", "运动与健身房", "日常记录", null, "运动频率、身体变化、目标；重点用 u1-5, u3-11, u3-12, u7-5, u8-2, u19-1, u19-3。"),
    T("购物", "买手机", "对话体叙事", null, "比较价格与功能、决定、付款；重点用 u3-19, u4-3, u4-4, u6-1, u12-4, u13-2。"),
    T("生活", "迟到与道歉", "小故事", null, "迟到原因、道歉、弥补；重点用 u1-3, u2-3, u4-4, u9-1, u9-3, u10-1, u13-2。"),
    T("家庭", "周末打扫", "日常记录", null, "打扫顺序、家务分工、结果；重点用 u2-2, u3-12, u5-2, u5-3, u5-4, u7-6, u15-1。"),
    T("娱乐", "去电影院", "对话体叙事", null, "选电影、时间、座位、意见；重点用 u1-4, u4-2, u4-3, u7-4, u12-1, u12-5, u13-3, u17-2。"),
    T("校园", "在图书馆借书", "场景叙事", null, "借书还书、期限、安静规则；重点用 u2-3, u6-1, u7-1, u7-2, u7-5, u12-3, u15-1, u21-2。"),
  ],
  3: [
    T("校园", "准备考试", "日记", null, "学习计划、时间安排、压力与坚持；重点用 u5-6, u5-9, u5-10, u9-2, u9-3, u15-4, u16-2, u17-4。"),
    T("成长", "学骑自行车", "小故事", null, "学骑车、摔倒、想放弃、最后学会；重点用 u5-8, u11-1, u11-2, u14-1, u16-3, u19-4。"),
    T("饮食", "第一次做韩国菜", "日记", null, "学做一道韩国菜、步骤、味道、感受；重点用 u5-3, u5-6, u9-2, u10-2, u11-1, u13-1, u14-2, u20-2。"),
    T("生活", "搬到新城市", "记叙文", null, "搬家原因、新环境、适应过程；重点用 u1-6, u5-10, u9-3, u14-1, u19-4, u23-1。"),
    T("旅行", "旅行中迷路", "故事", null, "迷路经过、问路、陌生人帮助；重点用 u5-8, u5-9, u11-2, u14-2, u17-4, u21-1, u22-1。"),
    T("生活", "丢失的雨伞", "小故事", null, "丢伞、寻找、意外找回；重点用 u1-6, u5-8, u9-2, u10-2, u11-2, u17-4, u23-1。"),
    T("社会", "志愿者活动", "记叙与感想", null, "参加志愿活动、遇到的人、感受；重点用 u5-6, u5-10, u9-3, u11-2, u15-4, u15-5, u16-3, u19-4。"),
    T("友情", "照顾生病的朋友", "故事", null, "朋友生病、探望、帮忙、恢复；重点用 u5-9, u9-2, u10-2, u13-1, u14-1, u15-5, u16-2, u21-2。"),
    T("友情", "生日惊喜", "故事", null, "准备惊喜派对、分工、意外、感动；重点用 u5-6, u5-8, u9-2, u14-2, u15-5, u17-1, u17-3, u18-4, u23-1。"),
    T("校园", "考试失败之后", "感想文", null, "失败经历、原因、重新计划、领悟；重点用 u1-6, u5-10, u9-3, u11-2, u14-1, u16-3, u17-4, u20-1, u22-1。"),
    T("邻里", "邻居之间的误会", "故事", null, "误会发生、解释、和解；重点用 u5-9, u8-2, u9-2, u11-2, u14-2, u15-5, u16-3, u23-1。"),
    T("娱乐", "去看演唱会", "小故事", null, "买票、排队、等待、现场感受；重点用 u5-8, u5-9, u5-10, u6-2, u11-1, u13-1, u15-4, u17-4, u19-4。"),
  ],
  4: [
    T("成长", "小时候的梦想", "感想文", null, "童年梦想、变化、现在的想法；重点用 u1-6, u5-10, u14-1, u16-3, u17-4, u23-2。"),
    T("书信", "给朋友的建议信", "书信", null, "朋友烦恼、给出建议、鼓励；重点用 u7-3, u8-2, u14-2, u16-2, u17-1, u23-2, u23-3。"),
    T("成长", "一次难忘的错误", "叙事文", null, "犯错、后果、道歉、学到的道理；重点用 u1-6, u5-10, u9-2, u11-2, u14-1, u16-3, u23-2。"),
    T("家庭", "节日记忆", "记叙与感想", null, "小时候过节、家人、食物、今昔对比；重点用 u1-6, u5-6, u8-2, u14-1, u17-4, u23-1, u23-2。"),
    T("社会", "环保从小事做起", "倡议文", null, "环境问题、日常行动、呼吁；重点用 u7-3, u15-4, u16-2, u17-2, u23-2。"),
    T("科技", "智能手机与生活", "观点文", null, "手机便利与问题、平衡建议；重点用 u4-3, u9-3, u14-1, u16-3, u17-4, u23-2, u23-3。"),
    T("故事", "山神的礼物", "民间故事改编", null, "诚实与贪心、民间故事口吻、教训；重点用 u1-6, u5-8, u9-2, u14-2, u16-3, u23-1, u23-2。"),
    T("职场", "咖啡店打工日记", "日记", null, "打工第一天、失误、同事帮助、收获；重点用 u5-6, u5-10, u9-2, u11-2, u14-1, u21-1, u23-2。"),
    T("生活", "搬家与怀念", "感想文", null, "离开旧家、新家、怀念与期待；重点用 u1-6, u5-10, u9-3, u14-1, u17-4, u23-2。"),
    T("旅行", "旅行中遇到的人", "记叙与感想", null, "陌生人帮助、对话、感悟；重点用 u5-6, u9-2, u14-2, u15-5, u23-1, u23-2, u23-3。"),
    T("阅读", "读书的乐趣", "感想与说明", null, "阅读习惯、喜欢的书、收获、建议；重点用 u7-3, u15-4, u16-2, u17-4, u23-2。"),
    T("书信", "写给未来自己的一封信", "书信", null, "现在的自己、希望、约定；重点用 u8-2, u14-1, u15-5, u16-3, u23-2, u23-3。"),
  ],
  5: [
    T("实用文", "图书馆使用指南", "使用指南", "r-notice", "图书馆开放时间、借还规则、注意事项；语言清楚正式，含条目式信息。"),
    T("实用文", "地铁票价与换乘优惠", "说明文", "r-short", "地铁票价、换乘规则、优惠对象；含数字、时间段与条件。"),
    T("实用文", "小区垃圾分类通知", "公告", "r-notice", "垃圾分类投放时间、地点、可回收物与违规提醒。"),
    T("实用文", "咖啡店招聘兼职", "招聘启事", "r-purpose", "招聘岗位、工作时间、要求、联系方式与截止日期。"),
    T("实用文", "网购衬衫换货邮件", "邮件", "r-purpose", "收到衬衫尺码不合适，说明情况并请求换货；含订单、日期、尺码。"),
    T("实用文", "租房咨询邮件", "邮件", "r-purpose", "询问房源位置、租金、入住日期、周边交通；礼貌请求回复。"),
    T("实用文", "电影优惠券活动广告", "广告", "r-notice", "优惠券价格、使用期限、适用影院、限制条件。"),
    T("实用文", "健身房会员公告", "公告", "r-notice", "营业时间调整、课程安排、会员注意事项。"),
    T("实用文", "医院预约与就诊提示", "提示说明", "r-short", "预约方式、就诊当天携带物品、到达时间、取消规则。"),
    T("实用文", "邮局寄包裹指南", "使用指南", "r-short", "包裹种类、资费、填写地址、禁寄物品与查询方式。"),
    T("实用文", "公寓电梯检修通知", "公告", "r-notice", "电梯检修日期与时间、替代楼梯、对住户的影响与提醒。"),
    T("实用文", "语言交换活动海报", "海报", "r-notice", "活动时间地点、参加对象、活动内容、报名方式。"),
    T("实用文", "交通卡使用说明", "说明文", "r-short", "交通卡购买、充值、刷卡乘车、退款与注意事项。"),
    T("实用文", "大学宿舍生活规则", "规则说明", "r-notice", "门禁、访客、厨房使用、安静时间、违规处理。"),
    T("实用文", "春节传统活动介绍", "活动介绍", "r-short", "春节活动内容、时间地点、体验项目与参与方式。"),
  ],
  6: [
    T("观点", "早起的习惯", "短评", "r-center", "早起的好处、个人经历、如何养成习惯；表达中心想法。"),
    T("观点", "养宠物的责任", "短评", "r-center", "养宠物带来的快乐与责任、照顾与陪伴。"),
    T("旅行", "独自旅行的好处", "说明文", "r-match", "独自旅行的自由、遇见的人、注意事项与成长。"),
    T("社会", "网络购物的变化", "说明文", "r-match", "网络购物如何改变生活方式、便利与问题。"),
    T("家乡", "家乡的四季", "抒情散文", "r-short", "家乡春夏秋冬的景色与回忆；含比喻和感官描写。"),
    T("阅读", "读书与看电影", "比较文", "r-center", "读书和看电影的不同体验、各自优点。"),
    T("学习", "学外语的方法", "说明文", "r-short", "每天练习、大量阅读、开口交流、不怕犯错。"),
    T("城市", "城市里的公园", "短评", "r-center", "城市公园的作用：运动、休息、邻里交流。"),
    T("健康", "健康饮食", "说明文", "r-short", "均衡饮食、少吃加工食品、规律作息。"),
    T("职场", "兼职工作的收获", "感想文", "r-short", "兼职中学到的沟通、责任、时间管理与金钱观。"),
    T("校园", "同学之间的合作", "记叙与感想", "r-match", "一次小组合作完成任务的经历与体会。"),
    T("文化", "参观博物馆", "游记", "r-short", "博物馆参观过程、看到的展品、印象最深的发现。"),
    T("生活", "天气与心情", "短评", "r-center", "天气如何影响心情、如何调节。"),
    T("城市", "骑自行车的城市", "说明与倡议", "r-center", "自行车出行的好处、城市设施、安全规则。"),
    T("成长", "从失败中学到什么", "短评", "r-center", "失败不可怕，分析原因、重新尝试才重要。"),
  ],
  7: [
    T("科学", "睡眠与学习", "说明文", "r-cloze", "睡眠如何帮助记忆与学习、青少年睡眠不足的问题与建议。"),
    T("环境", "垃圾分类与回收", "说明文", "r-short", "垃圾回收流程、分类方法、减少垃圾的生活习惯。"),
    T("阅读", "数字时代的阅读", "观点文", "r-center", "手机阅读与纸质阅读的差异、深度阅读的重要性。"),
    T("城市", "城市交通问题", "说明文", "r-cloze", "交通拥堵的原因、公共交通、错峰出行与共享出行。"),
    T("环境", "气候变化与日常生活", "说明文", "r-short", "气候变化的日常表现、节能与减少浪费的小行动。"),
    T("社会", "志愿服务的力量", "短评", "r-center", "志愿服务的意义、个人故事、社区影响。"),
    T("文化", "韩国咖啡文化的变化", "说明文", "r-short", "从速溶咖啡到咖啡馆文化、空间功能、消费习惯变化。"),
    T("社会", "网络表达与礼貌", "观点文", "r-center", "网络匿名性带来的表达问题、尊重与责任。"),
    T("学习", "终身学习", "短评", "r-center", "快速变化的社会中持续学习的意义与方法。"),
    T("科技", "机器人会取代工作吗", "说明文", "r-cloze", "自动化对工作的影响、消失与新增的职业、人的优势。"),
    T("社会", "独自吃饭的人", "说明文", "r-short", "一人食文化兴起的原因、餐厅与消费方式的变化。"),
    T("经济", "传统市场的变化", "说明文", "r-match", "传统市场面临的挑战、线上销售与体验活动带来的变化。"),
    T("旅行", "旅行前的文化差异", "说明文", "r-short", "旅行前了解当地礼仪、称呼、用餐与公共规则的重要性。"),
    T("自我管理", "时间管理", "说明文", "r-cloze", "拖延的原因、重要与紧急的事、制定计划与复盘。"),
    T("生活", "幸福的小习惯", "短评", "r-center", "散步、写日记、感谢、早睡等小习惯如何带来幸福感。"),
  ],
  8: [
    T("实用文", "公寓电梯检修与停车通知", "公告", "r-notice", "电梯检修时间、停车位调整、住户替代方案与注意事项。"),
    T("实用文", "网购耳机退换货邮件", "邮件", "r-purpose", "收到的耳机有故障，说明订单与问题，要求退换货。"),
    T("实用文", "图书馆延长开放公告", "公告", "r-notice", "考试期间延长开放时间、适用楼层、入馆与安静规则。"),
    T("实用文", "博物馆夜间开放广告", "广告", "r-notice", "夜间开放日期、特别展览、体验活动、票价与预约。"),
    T("实用文", "韩国传统游戏体验通知", "活动通知", "r-notice", "传统游戏体验活动的内容、时间地点、对象与报名方式。"),
    T("实用文", "社区共享菜园通知", "公告", "r-notice", "共享菜园申请资格、使用规则、分配方式与活动安排。"),
    T("社会", "独自吃饭的潮流", "说明文", "r-center", "一人食文化、餐厅变化、人们对独自用餐看法的改变。"),
    T("社会", "公共场所礼仪的变化", "观点文", "r-center", "手机外放、排队、公共交通礼仪等公共规则的变化与原因。"),
    T("社会", "邻里互助", "记叙与感想", "r-center", "邻居之间互相帮助的故事、信任与社区感。"),
    T("文化", "咖啡店读书会", "说明文", "r-short", "读书会的组织方式、参与者的变化、咖啡店空间的新用途。"),
    T("生活", "旧书循环", "记叙与感想", "r-cloze", "旧书交换活动、书本流转、人与书相遇的故事。"),
    T("成长", "朋友搬家后学到的", "记叙文", "r-cloze", "朋友搬走后的失落、保持联系的方式、对友情的理解。"),
    T("旅行", "错过火车后的意外收获", "记叙文", "r-cloze", "旅行中错过火车、改变计划、遇到善意与意外风景。"),
    T("科学", "人为什么要睡觉", "说明文", "r-cloze", "睡眠对大脑与身体的作用、睡眠不足的影响、改善睡眠的方法。"),
    T("经济", "传统市场的创新", "说明文", "r-center", "传统市场结合线上销售、体验活动与年轻人创业的变化。"),
  ],
};

// ---------------- batches ----------------
const BATCH_META = [
  // id, level, startIndex, count, chars range, lines range, grammar range, vocab range
  { id: 'L1A', level: 1, topics: [0, 6], chars: [280, 390], lines: [10, 13], g: [4, 6], v: [8, 11] },
  { id: 'L1B', level: 1, topics: [6, 12], chars: [350, 460], lines: [11, 14], g: [5, 7], v: [9, 12] },
  { id: 'L2A', level: 2, topics: [0, 6], chars: [450, 560], lines: [12, 15], g: [5, 7], v: [9, 12] },
  { id: 'L2B', level: 2, topics: [6, 12], chars: [530, 650], lines: [13, 16], g: [6, 8], v: [10, 14] },
  { id: 'L3A', level: 3, topics: [0, 6], chars: [650, 780], lines: [14, 17], g: [6, 8], v: [10, 14] },
  { id: 'L3B', level: 3, topics: [6, 12], chars: [740, 880], lines: [15, 18], g: [6, 9], v: [11, 15] },
  { id: 'L4A', level: 4, topics: [0, 6], chars: [850, 1000], lines: [16, 20], g: [6, 9], v: [12, 15] },
  { id: 'L4B', level: 4, topics: [6, 12], chars: [950, 1120], lines: [18, 22], g: [7, 10], v: [12, 16] },
  { id: 'L5A', level: 5, topics: [0, 6], chars: [1050, 1200], lines: [16, 20], g: [6, 9], v: [12, 16] },
  { id: 'L5B', level: 5, topics: [6, 12], chars: [1150, 1300], lines: [17, 21], g: [7, 9], v: [12, 16] },
  { id: 'L5C', level: 5, topics: [12, 15], chars: [1200, 1380], lines: [18, 22], g: [7, 10], v: [12, 18] },
  { id: 'L6A', level: 6, topics: [0, 6], chars: [1250, 1380], lines: [18, 22], g: [7, 10], v: [14, 17] },
  { id: 'L6B', level: 6, topics: [6, 12], chars: [1320, 1480], lines: [19, 23], g: [7, 10], v: [14, 18] },
  { id: 'L6C', level: 6, topics: [12, 15], chars: [1400, 1550], lines: [20, 24], g: [8, 10], v: [14, 18] },
  { id: 'L7A', level: 7, topics: [0, 6], chars: [1500, 1650], lines: [20, 24], g: [8, 11], v: [14, 18] },
  { id: 'L7B', level: 7, topics: [6, 12], chars: [1600, 1750], lines: [21, 25], g: [8, 11], v: [14, 18] },
  { id: 'L7C', level: 7, topics: [12, 15], chars: [1700, 1850], lines: [22, 26], g: [9, 12], v: [15, 18] },
  { id: 'L8A', level: 8, topics: [0, 6], chars: [1800, 1950], lines: [22, 26], g: [8, 11], v: [15, 19] },
  { id: 'L8B', level: 8, topics: [6, 12], chars: [1900, 2050], lines: [23, 27], g: [8, 12], v: [15, 20] },
  { id: 'L8C', level: 8, topics: [12, 15], chars: [2000, 2200], lines: [24, 28], g: [9, 12], v: [15, 20] },
];

let nextIdNum = 13;
const existingPerLevel = {};
EXISTING.forEach(t => { existingPerLevel[t.level] = (existingPerLevel[t.level] || 0) + 1; });
const orderCursor = {};
const batches = [];
for (const meta of BATCH_META) {
  const [a, b] = meta.topics;
  const topics = TOPICS[meta.level].slice(a, b);
  const count = topics.length;
  const orderBase = (existingPerLevel[meta.level] || 0) + (orderCursor[meta.level] || 0);
  const texts = topics.map((tp, i) => ({
    id: 'r' + String(nextIdNum + i).padStart(2, '0'),
    order: orderBase + i + 1,
    category: tp.category,
    titleHint: tp.titleHint,
    genre: tp.genre,
    topikType: tp.topikType,
    hint: tp.hint,
  }));
  nextIdNum += count;
  orderCursor[meta.level] = (orderCursor[meta.level] || 0) + count;

  let targets;
  let focus;
  if (meta.level <= 4) {
    const batchIndex = BATCH_META.filter(x => x.level === meta.level).findIndex(x => x.id === meta.id);
    const newIds = newByLevel[meta.level];
    // split new grammar across same-level batches alternately
    targets = newIds.filter((_, i) => i % 2 === batchIndex);
    focus = meta.level === 4 ? ALL_IDS : LEVEL_SETS[meta.level];
  } else {
    // rotating review targets across all 112 grammar points
    const idx = batches.length;
    const offset = (idx * 6) % ALL_IDS.length;
    targets = Array.from({ length: 8 }, (_, k) => ALL_IDS[(offset + k * 7) % ALL_IDS.length]);
    targets = [...new Set(targets)];
    focus = ALL_IDS;
  }
  batches.push({
    batch: meta.id,
    level: meta.level,
    count,
    draftFile: `pipeline/reader/drafts/${meta.id}.js`,
    topics: texts,
    grammarTargets: targets,
    grammarFocus: focus,
    chars: meta.chars,
    lines: meta.lines,
    grammarCount: meta.g,
    vocabCount: meta.v,
  });
}
// dedupe grammar targets across L5-L8 while keeping 8 each
const seenReview = new Set();
let reviewCursor = 0;
for (const b of batches.filter(x => x.level >= 5)) {
  const arr = [];
  while (arr.length < 8 && reviewCursor < ALL_IDS.length * 3) {
    const id = ALL_IDS[reviewCursor % ALL_IDS.length];
    reviewCursor++;
    if (!seenReview.has(id) || arr.length < 8) {
      arr.push(id);
      seenReview.add(id);
    }
    if (seenReview.size >= ALL_IDS.length && reviewCursor >= ALL_IDS.length) {
      // all covered; continue cycling for remaining batches
      while (arr.length < 8) arr.push(ALL_IDS[(reviewCursor++) % ALL_IDS.length]);
    }
  }
  b.grammarTargets = [...new Set(arr)];
}

// ---------------- write reference files ----------------
const outDir = __dirname;
// grammar_ref.md
const lines = ['# TOPIK I 阅读库：语法点参考（112 项）', '', '每个语法点含 ID、句型、中文说明与例句。写文章时用 `[[表面形式|g:ID]]` 标注。', ''];
const byUnit = {};
GRAMMAR.forEach(g => { (byUnit[g.unit] = byUnit[g.unit] || []).push(g); });
for (const u of window.GRAMMAR_UNITS) {
  lines.push(`## ${u.id} ${u.title}（${u.subtitle || ''}）`, '');
  for (const g of byUnit[u.id] || []) {
    lines.push(`### ${g.id} · ${g.pattern} · ${g.title}`);
    lines.push(`- 说明：${g.summary || ''}`);
    if (g.formation && g.formation.length) lines.push(`- 形态：${g.formation.join(' / ')}`);
    if (g.examples && g.examples.length) {
      lines.push(`- 例句：${g.examples.slice(0, 2).map(e => `${e[0]}（${e[1]}）`).join(' ｜ ')}`);
    }
    lines.push('');
  }
}
fs.writeFileSync(path.join(outDir, 'grammar_ref.md'), lines.join('\n'));

// vocab_ref.tsv
const vs = ['id\tword\tmeaning_zh\thanja'];
VOCAB.forEach(v => vs.push([v.id, v.word, v.meaning_zh, v.hanja_simplified || v.hanja || ''].join('\t')));
fs.writeFileSync(path.join(outDir, 'vocab_ref.tsv'), vs.join('\n') + '\n');

// batches.json
fs.writeFileSync(path.join(outDir, 'batches.json'), JSON.stringify({
  levels: LEVELS,
  grammarSets: { 1: L1, 2: L2, 3: L3, 4: L4 },
  existingGrammarCovered: [...existingGrammar],
  existingVocab: [...new Set(EXISTING.flatMap(t => t.vocab || []))],
  totalTexts: EXISTING.length + batches.reduce((n, b) => n + b.count, 0),
  batches,
}, null, 2));

// level plan for the app (static JS data)
const levelPlan = LEVELS.map(lv => ({
  ...lv,
  grammarIds: lv.id <= 4 ? LEVEL_SETS[lv.id] : ALL_IDS,
}));
fs.writeFileSync(path.join(outDir, 'level_plan.json'), JSON.stringify(levelPlan, null, 2));

console.log('grammar items', GRAMMAR.length, 'vocab', VOCAB.length, 'existing texts', EXISTING.length);
console.log('new batches', batches.length, 'new texts', batches.reduce((n, b) => n + b.count, 0), 'total', EXISTING.length + batches.reduce((n, b) => n + b.count, 0));
for (const lv of [1, 2, 3, 4]) console.log('level', lv, 'new grammar targets:', newByLevel[lv].length, newByLevel[lv].join(','));
for (const b of batches) console.log(b.batch, 'L' + b.level, b.count, 'texts', b.topics.map(t => t.titleHint).join('、'), '| targets', b.grammarTargets.join(','));
