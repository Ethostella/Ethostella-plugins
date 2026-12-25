/** 0.4.2 五维评分增强：分文体权重、确定性原文核对与文本规则预检。
 * 边界：只做字面/结构核对，不核验外部事实、不判断文学价值；独立盲评未接入。 */
export const FIVE_GENRE_PROFILES = Object.freeze({
  general: { label: '通用', max: { evidence: 30, logic: 25, language: 20, form: 15, completeness: 10 }, genres: [], note: '不指定文体时沿用原五维满分。' },
  argument: { label: '议论说理', max: { evidence: 34, logic: 28, language: 16, form: 12, completeness: 10 }, genres: ['yilunwen', 'lilun', 'shiping', 'zawen', 'yanjiang', 'xinwenpinglun', 'jianyi', 'jianghuagao'], note: '证据与逻辑优先，例证及分析应充分。' },
  expository: { label: '说明阐释', max: { evidence: 32, logic: 20, language: 22, form: 13, completeness: 13 }, genres: ['shuomingwen', 'shuomingshu', 'guanggao', 'cehua', 'changyishu', 'weiwenhe', 'chanpin'], note: '知识准确与语言表达并重，首尾段重文采或严谨性。' },
  official: { label: '公务事务', max: { evidence: 28, logic: 22, language: 18, form: 24, completeness: 8 }, genres: ['tongzhi', 'tongbao', 'baogao', 'qingshi', 'pifu', 'han', 'jiyao', 'jueding', 'yijian', 'jihua', 'zongjie', 'diaocha', 'jianbao', 'shuzhi'], note: '文种、格式体例与行文对象权重提高。' },
  workplace: { label: '职场商务', max: { evidence: 30, logic: 22, language: 20, form: 20, completeness: 8 }, genres: ['qiuzhixin', 'jianli', 'youjian', 'gongzuofangan'], note: '事实可核与体例规范并重。' },
  academic: { label: '学术论文', max: { evidence: 34, logic: 25, language: 14, form: 15, completeness: 12 }, genres: ['lunwen'], note: '实证证据权重最高，语言重准确克制。' },
  literature: { label: '文学写作', max: { evidence: 16, logic: 22, language: 30, form: 14, completeness: 18 }, genres: ['xiaoshuo', 'sanwen', 'shige', 'xiju'], note: '文学允许艺术虚构，不把情节虚构当作伪造证据；语言与形象性优先。' },
  news: { label: '新闻传播', max: { evidence: 30, logic: 20, language: 26, form: 14, completeness: 10 }, genres: ['xiaoxi', 'tongxun', 'texie', 'xinmeiti'], note: '事实与时效表达优先。' },
})
const PROFILE_KEYS = Object.freeze({ yilunwen: 'argument', lunwen: 'academic', lilun: 'argument', shiping: 'argument', zawen: 'argument', yanjiang: 'argument', xinwenpinglun: 'argument', jianyi: 'argument', jianghuagao: 'argument', shuomingwen: 'expository', shuomingshu: 'expository', guanggao: 'expository', cehua: 'expository', changyishu: 'expository', weiwenhe: 'expository', chanpin: 'expository', tongzhi: 'official', tongbao: 'official', baogao: 'official', qingshi: 'official', pifu: 'official', han: 'official', jiyao: 'official', jueding: 'official', yijian: 'official', jihua: 'official', zongjie: 'official', diaocha: 'official', jianbao: 'official', shuzhi: 'official', qiuzhixin: 'workplace', jianli: 'workplace', youjian: 'workplace', gongzuofangan: 'workplace', xiaoshuo: 'literature', sanwen: 'literature', shige: 'literature', xiju: 'literature', xiaoxi: 'news', tongxun: 'news', texie: 'news', xinmeiti: 'news' })
export const FIVE_GENRES = Object.freeze([...new Set(Object.values(PROFILE_KEYS))])
/** 解析分文体档；未知键返回 general 并在 warnings 说明。 */
export function resolveScoringProfile(genre) {
  const raw = String(genre ?? '').trim()
  if (!raw) return { ...FIVE_GENRE_PROFILES.general, key: 'general', warning: null }
  if (FIVE_GENRE_PROFILES[raw]) return { ...FIVE_GENRE_PROFILES[raw], key: raw, warning: null }
  const key = PROFILE_KEYS[raw] || Object.keys(FIVE_GENRE_PROFILES).find(k => FIVE_GENRE_PROFILES[k].label === raw)
  if (key) return { ...FIVE_GENRE_PROFILES[key], key, warning: null }
  return { ...FIVE_GENRE_PROFILES.general, key: 'general', warning: '未识别的文体/档位“' + raw + '”，五维沿用通用权重 30/25/20/15/10。' }
}

const strip = (v) => String(v ?? '').normalize('NFKC').replace(/[\s*_`#>~]/g, '').replace(/["'“”‘’]/g, '').toLowerCase()
/** 从评分项提取显式 quote 或 evidence 中成对引号内的连续原文。 */
export function extractEvidenceQuotes(item) {
  const out = []
  const add = (s) => { const t = String(s ?? '').trim(); if (t && !out.includes(t)) out.push(t) }
  if (item && typeof item === 'object') { for (const q of Array.isArray(item.quotes) ? item.quotes : [item.quote]) add(q) }
  const ev = String((item && typeof item === 'object' ? item.evidence ?? item.basis ?? item.evidenceLocation : item) ?? '')
  const re = /“([^”]+)”|「([^」]+)」|『([^』]+)』|"([^"]+)"/g; let m
  while ((m = re.exec(ev))) add(m[1] ?? m[2] ?? m[3] ?? m[4])
  return out
}
/** 回对原文：去空白、Markdown 强调符与引号差异后必须为连续子串。 */
export function locateEvidenceQuote(sourceText, quote) {
  const src = strip(sourceText), q = strip(quote)
  if (!src || !q) return { found: false, index: -1 }
  const index = src.indexOf(q)
  return { found: index >= 0, index }
}

/** 无原附件时的启发式文本预检：标点/结构/例证词面线索，不是内容真伪或质量判定。 */
export function precheckText(text, { genre = '' } = {}) {
  const raw = String(text ?? '').replace(/\r\n?/g, '\n')
  const warnings = [], errors = []
  if (raw.trim() === '') return { ok: false, errors: ['text 不能为空。'], warnings, disclaimer: PRECHECK_DISCLAIMER }
  const clean = raw.replace(/^\s*```.*$/gm, '').replace(/^\s*#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/^\s*---\s*$/gm, '').replace(/[*_`]/g, '')
  const paragraphs = clean.split(/\n\s*\n+/).map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p && /[\p{L}\p{N}]/u.test(p))
  const flat = paragraphs.join('\n')
  const chineseChars = (flat.match(/[\u3400-\u9fff]/g) || []).length
  const nonSpaceChars = flat.replace(/\s/g, '').length
  const sentences = flat.split(/[。！？!?；;]+/).map(s => s.trim()).filter(s => s.length >= 2).length
  const pairs = [['中文双引号“”', /“/g, /”/g], ['中文单引号‘’', /‘/g, /’/g], ['直角引号「」', /「/g, /」/g], ['书名号《》', /《/g, /》/g], ['圆括号（）', /（/g, /）/g]]
  const punctuation = pairs.map(([name, open, close]) => { const o = (flat.match(open) || []).length, c = (flat.match(close) || []).length; return { name, open: o, close: c, balanced: o === c } })
  for (const p of punctuation) if (!p.balanced) warnings.push('标点可能不成对：' + p.name + ' 开 ' + p.open + ' / 闭 ' + p.close + '（原文分行或跨段引用可能造成误报，请人工核对）。')
  const paragraphsAll = raw.split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean)
  const first = paragraphsAll[0] || '', last = paragraphsAll.length > 1 ? paragraphsAll[paragraphsAll.length - 1] : ''
  const profile = resolveScoringProfile(genre); if (profile.warning) warnings.push(profile.warning)
  const clueRe = /例如|比如|譬如|举例|据[^，。；]{0,12}(?:报道|统计|显示|数据)|数据显示|研究表明|调查显示|统计显示|《[^》]{2,40}》|\d+(?:\.\d+)?\s*%|百分之[一二三四五六七八九十百零点]+|\d{4}年|案例|实验中|史料记载|据记载|reported|cited/gi
  const paras = paragraphs.map((p, i) => ({ index: i + 1, chars: p.length, clues: (p.match(clueRe) || []).length }))
  const totalClues = paras.reduce((n, p) => n + p.clues, 0), parasWithClues = paras.filter(p => p.clues > 0).length
  const body = paragraphs.slice(1, -1)
  const bodyWithClues = paras.slice(1, -1).filter(p => p.clues > 0).length
  const bodyRatio = body.length ? Math.round(bodyWithClues / body.length * 1000) / 1000 : null
  const expositoryCraftRe = /[，,、；;。！？!?]|[如同似犹像若宛若仿佛好比恰似不仅是还是更是既又]|(?:^|[。！？；])(?:所谓|首先|其次|再次|综上|总之|由此可见|据.{0,8}(?:统计|研究|数据)|定义|概念|是指|指的是|即)/ 
  const literaryRe = /如同|仿佛|宛如|犹如|好比|恰似|似一|像一|将.{1,12}比作|拟人|通感|[，,]?排比|对偶|骈散|意象|摇曳|低语|呢喃|呢哝|沉睡|苏醒|呼吸|脉搏|筋骨|灵魂|岁月|时光的长河|岁月的长河|四季|春风|秋雨|落霞|孤鹜|星子|月光|灯火/
  const rigorousRe = /所谓|定义为|是指|概念|界定|研究表明|数据显示|据统计|根据.{0,16}(?:研究|报告|标准)|原则上|通常|一般而言|在.{0,12}条件下|限定|范畴|机理|原理|变量|样本|证据/
  const craft = { applied: profile.key === 'expository', firstParagraphChars: first.length, lastParagraphChars: last.length, firstLiteraryCues: (first.match(new RegExp(literaryRe.source, 'g')) || []).length, lastLiteraryCues: (last.match(new RegExp(literaryRe.source, 'g')) || []).length, firstRigorousCues: (first.match(new RegExp(rigorousRe.source, 'g')) || []).length, lastRigorousCues: (last.match(new RegExp(rigorousRe.source, 'g')) || []).length }
  if (paragraphs.length === 1 && nonSpaceChars > 300) warnings.push('全文仅有 1 个段落，未见分段。')
  const longParas = paragraphsAll.map((p, i) => ({ i: i + 1, len: p.replace(/\s/g, '').length })).filter(p => p.len > 800); if (longParas.length) warnings.push('以下段落超过 800 字符，建议检查层次：第 ' + longParas.map(p => p.i).join('、') + ' 段。')
  if (sentences === 0) warnings.push('未识别到完整句末标点（。！？；），请核对断句与标点。')
  const longClauses = []
  for (const line of clean.split('\n')) for (const clause of line.split(/[。！？!?；;]+/)) { const n = clause.replace(/\s/g, '').length; if (n > 150) longClauses.push(n) }
  if (longClauses.length) warnings.push('存在 ' + longClauses.length + ' 处分句超过 150 字符仍未用句末/分号标点断开，请核对标点使用（不计算逗号）。')
  if (profile.key === 'argument') {
    if (paragraphs.length < 3) warnings.push('议论说理档：少于 3 个自然段，无法区分首尾与主体段；请检查是否完整展开论点。')
    if (body.length > 0 && bodyRatio < 1 / 3) warnings.push('议论说理档：主体段中含例证/数据线索的段落为 ' + bodyWithClues + '/' + body.length + '，低于三分之一的词面提示线；例证密度可能不足（仅关键词/数字线索，不保证举例恰当，也不等同于已核验例证篇幅）。')
    if (totalClues === 0) warnings.push('议论说理档：未检出例证、数据或引文线索；请核对是否通篇空泛说理（关键词启发式，可能漏检）。')
  }
  if (profile.key === 'expository') {
    for (const [pos, txt, lit, rig] of [['首段', first, craft.firstLiteraryCues, craft.firstRigorousCues], ['末尾段', last, craft.lastLiteraryCues, craft.lastRigorousCues]]) {
      if (!txt) continue
      if (lit + rig === 0) warnings.push('说明阐释档：' + pos + '未见明显的文青式意象/修辞或严谨性表述词面线索；请人工检查是否白描式平铺。')
      else if (txt.length < 30) warnings.push('说明阐释档：' + pos + '仅 ' + txt.length + ' 字符，可能未充分经营引入/收束（按文体需要人工判断）。')
    }
  }
  return { ok: true, genre: genre || '', profile: profile.key, profileLabel: profile.label, charCount: nonSpaceChars, chineseCharCount: chineseChars, paragraphCount: paragraphs.length, sentenceCount: sentences, punctuation, longParagraphs: longParas, evidenceClues: { total: totalClues, paragraphsWithClues: parasWithClues, paragraphCount: paragraphs.length, per1000ChineseChars: chineseChars ? Math.round(totalClues / chineseChars * 1000 * 100) / 100 : null, bodyParagraphs: body.length, bodyParagraphsWithClues: bodyWithClues, bodyParagraphRatio: bodyRatio, method: '例证/数据/引文词面线索（含例如、比如、据统计、研究表明、《》书名、年份、百分比、案例等正则）；不核验事实、不计例证篇幅、不替代人工判断。' }, craft, checks: [{ item: '文本非空', passed: true, detail: '去空白 ' + nonSpaceChars + ' 字符，其中汉字 ' + chineseChars + ' 字；文数按字符估算，不替代 Word 字数统计。' }, ...punctuation.map(p => ({ item: p.name + '成对', passed: p.balanced, detail: p.open + ' 开 / ' + p.close + ' 闭' }))], warnings, disclaimer: PRECHECK_DISCLAIMER }
}
export const PRECHECK_DISCLAIMER = '本预检仅为本地确定性规则：统计字符、结构、标点与例证/文采关键词线索，不核验外部事实、不判断论证质量、文学价值或作者身份；所有 warnings 均需人工复核。'