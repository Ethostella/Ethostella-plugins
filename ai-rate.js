/**
 * 本地 AI 痕迹启发式评估与自然化改写辅助。
 * 重要：这里不是知网、维普、Turnitin 等第三方检测器，不训练、不联网；分数只是可解释的文本特征估计。
 * 外部 Word 规范通过 applyWordRules 适配器预留接口，见 docs/WORD_AI_RATE_INTERFACE.md。
 */
export const AI_RATE_ENGINE = 'dsh-literature-local-heuristic-v1'
export const AI_RATE_DISCLAIMER = '本地启发式估计，非第三方官方检测'
export const WORD_RULES_INTERFACE_VERSION = '0.1-draft'

const CONNECTORS = ['综上所述', '总而言之', '总的来说', '由此可见', '不难看出', '值得注意的是', '需要指出的是', '不可否认', '毋庸置疑', '众所周知', '与此同时', '在此基础上', '有鉴于此', '换言之', '首先', '其次', '再次', '最后', '一方面', '另一方面']
const CLICHES = ['随着时代的发展', '随着社会的发展', '随着科技的发展', '随着互联网的发展', '在当今社会', '在当今时代', '在这个信息爆炸的时代', '发挥了重要作用', '具有深远意义', '具有不可替代的作用', '注入新动能', '凝聚共识', '赋能', '抓手', '闭环', '多维度', '全方位', '深层次', '在一定程度上', '从某种意义上说', '从某种意义上讲', '提供了有力支撑', '奠定了坚实基础']
const CONNECTOR_RE = new RegExp(CONNECTORS.join('|'), 'g')
const CLICHE_RE = new RegExp(CLICHES.join('|'), 'g')
const BULLET_RE = /^\s*(?:[-*•·]|\d+[.、)）]|[（(]?[一二三四五六七八九十]+[)）、])\s*/

const round1 = n => Math.round(n * 10) / 10
function sentencesOf(text) { return text.split(/[。！？!?；;]+|\n+/).map(s => s.trim()).filter(s => s.replace(/\s/g, '').length > 0) }
function paragraphsOf(text) { return text.split(/\n+/).map(s => s.trim()).filter(s => s.length > 0) }
function cvOf(nums) {
  if (nums.length < 2) return 0
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length
  if (mean === 0) return 0
  const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length
  return Math.sqrt(variance) / mean
}
function countMatches(text, re) { const m = text.match(re); return m ? m.length : 0 }

/** 评估文本 AI 痕迹，返回 0–100 的估计分（不是官方检测通过率）。 */
export function assessText(text) {
  const source = typeof text === 'string' ? text.replace(/\r\n/g, '\n') : ''
  const compact = source.replace(/\s/g, '')
  const chars = compact.length
  const sentences = sentencesOf(source)
  const paragraphList = paragraphsOf(source)
  const lengths = sentences.map(s => s.replace(/\s/g, '').length)
  const avgSentenceLength = lengths.length > 0 ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0
  const sentenceCv = cvOf(lengths)
  const paragraphLengths = paragraphList.map(s => s.length)
  const paragraphCv = cvOf(paragraphLengths)
  const connectorCounts = {}
  for (const m of source.match(CONNECTOR_RE) || []) connectorCounts[m] = (connectorCounts[m] || 0) + 1
  const clicheCounts = {}
  for (const m of source.match(CLICHE_RE) || []) clicheCounts[m] = (clicheCounts[m] || 0) + 1
  const connectorHits = Object.values(connectorCounts).reduce((a, b) => a + b, 0)
  const clicheHits = Object.values(clicheCounts).reduce((a, b) => a + b, 0)
  const templateHits = connectorHits + clicheHits
  const per100 = chars > 0 ? templateHits / (chars / 100) : 0
  const lines = source.split(/\n/).map(s => s.trim()).filter(Boolean)
  const bulletRatio = lines.length > 0 ? lines.filter(s => BULLET_RE.test(s)).length / lines.length : 0
  const chineseChars = (source.match(/[\u3400-\u9fff]/g) || [])
  const uniqueChinese = new Set(chineseChars).size
  const charDiversity = chineseChars.length > 10 ? uniqueChinese / chineseChars.length : 0
  const commas = countMatches(source, /[，,]/g)
  const commaPerSentence = sentences.length > 0 ? commas / sentences.length : 0
  const longRatio = lengths.length > 0 ? lengths.filter(n => n >= 45).length / lengths.length : 0
  const dashCount = countMatches(source, /[—–]/g)
  let score = 6
  const reasons = []
  if (chars < 30) {
    return { score: 0, level: '样本过短，无法可靠估计', confidence: 'low', disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE, metrics: { chars, sentences: sentences.length, paragraphs: paragraphList.length }, reasons: ['文本不足 30 字，不给出有意义的估计；请对完整正文评估。'] }
  }
  if (templateHits > 0) {
    const add = Math.min(42, Math.round(per100 * 11 + Math.min(templateHits, 5) * 1.5))
    score += add
    reasons.push(`套话/程式化连接词 ${templateHits} 处（每百字 ${round1(per100)} 处），加 ${add} 分：${[...Object.keys(connectorCounts), ...Object.keys(clicheCounts)].slice(0, 8).join('、')}`)
  }
  if (sentences.length >= 3) {
    if (sentenceCv < 0.18) { score += 15; reasons.push(`句长过于均匀（变异系数 ${round1(sentenceCv * 100) / 100}），加 15 分`) }
    else if (sentenceCv < 0.3) { score += 9; reasons.push(`句长变化偏少（变异系数 ${Math.round(sentenceCv * 100) / 100}），加 9 分`) }
    else if (sentenceCv > 0.55) { score -= 3; reasons.push(`句长节奏变化较丰富（变异系数 ${Math.round(sentenceCv * 100) / 100}），减 3 分`) }
    if (avgSentenceLength >= 36) { score += 4; reasons.push(`平均句长 ${Math.round(avgSentenceLength)} 字偏长，加 4 分`) }
    if (longRatio > 0.4) { score += 4; reasons.push(`45 字以上长句占比 ${Math.round(longRatio * 100)}%，加 4 分`) }
    if (commaPerSentence > 3.2) { score += 4; reasons.push(`平均每句逗号 ${Math.round(commaPerSentence * 10) / 10} 个，句子切分偏少，加 4 分`) }
  }
  if (paragraphList.length >= 3 && paragraphCv < 0.25) { score += 7; reasons.push(`段落长度过于整齐（变异系数 ${Math.round(paragraphCv * 100) / 100}），加 7 分`) }
  if (bulletRatio >= 0.45 && lines.length >= 4) { score += 5; reasons.push(`条目符号行占 ${Math.round(bulletRatio * 100)}%，列表化明显，加 5 分`) }
  if (charDiversity > 0 && chars > 120 && charDiversity < 0.33) { score += 4; reasons.push(`用字重复度偏高（单字多样性 ${Math.round(charDiversity * 100) / 100}），加 4 分`) }
  if (dashCount >= 4 && chars < 600) { score += 3; reasons.push(`破折号使用 ${dashCount} 处较密，加 3 分`) }
  score = Math.max(0, Math.min(96, Math.round(score)))
  const level = score >= 60 ? '高痕迹' : score >= 30 ? '中痕迹' : score >= 10 ? '偏低痕迹' : '低痕迹'
  const confidence = chars >= 300 && sentences.length >= 8 ? 'medium' : 'low'
  return { score, level, confidence, disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE, metrics: { chars, sentences: sentences.length, paragraphs: paragraphList.length, avgSentenceLength: Math.round(avgSentenceLength * 10) / 10, sentenceCv: Math.round(sentenceCv * 100) / 100, paragraphCv: Math.round(paragraphCv * 100) / 100, connectorHits, clicheHits, templateHits, templatePer100: round1(per100), bulletRatio: Math.round(bulletRatio * 100) / 100, commaPerSentence: round1(commaPerSentence), charDiversity: Math.round(charDiversity * 100) / 100, connectorCounts, clicheCounts }, reasons }
}

const SAFE_REPLACEMENTS = [
  ['综上所述，', '总的看，'], ['综上所述', '总的看'], ['总而言之，', '可以说，'], ['总而言之', '可以说'], ['总的来说，', '大致看，'], ['总的来说', '大致看'],
  ['由此可见，', '这样看，'], ['由此可见', '这样看'], ['不难看出，', '可见，'], ['不难看出', '可见'], ['值得注意的是，', ''], ['值得注意的是', ''],
  ['需要指出的是，', '还要看到，'], ['需要指出的是', '还要看到'], ['不可否认，', '确实，'], ['毋庸置疑，', ''], ['毋庸置疑', ''], ['众所周知，', ''], ['众所周知', ''],
  ['与此同时，', '同时，'], ['与此同时', '同时'], ['在此基础上，', '据此，'], ['在此基础上', '据此'], ['有鉴于此，', '因此，'], ['有鉴于此', '因此'],
  ['换言之，', '也就是说，'], ['换言之', '也就是说'], ['首先，', '先看，'], ['首先', '先看'], ['其次，', '再看，'], ['其次', '再看'], ['再次，', '进一步看，'], ['再次', '进一步看'], ['最后，', '最终，'], ['最后', '最终'],
  ['随着时代的发展，', '这些年，'], ['随着社会的发展，', '这些年，'], ['随着科技的发展，', '技术在变，'], ['随着互联网的发展，', '互联网普及后，'],
  ['在当今社会，', '眼下，'], ['在当今时代，', '眼下，'], ['在这个信息爆炸的时代，', ''],
  ['发挥了重要作用', '起了作用'], ['具有深远意义', '影响不小'], ['具有不可替代的作用', '难以替代'], ['提供了有力支撑', '给了支撑'], ['奠定了坚实基础', '打了底子'], ['注入新动能', '带来新动力'],
  ['在一定程度上，', '某种程度上，'], ['在一定程度上', '某种程度上'], ['从某种意义上说，', '换个角度看，'], ['从某种意义上讲，', '换个角度看，'], ['从某种意义上说', '换个角度看'], ['从某种意义上讲', '换个角度看'],
  ['赋能', '助力'], ['抓手', '切入点'], ['闭环', '完整回路'], ['多维度', '多方面'], ['全方位', '全面'], ['深层次', '深层'], ['凝聚共识', '形成共识'],
]

/**
 * 轻量自然化预改写：只做较保守的套话替换、空白/标点清理与去重复，不新增事实。
 * 长文与正式文体仍应由模型在保持原意的前提下逐段重写，并用 assessText 复测。
 */
export function humanizeText(text, options = {}) {
  let out = typeof text === 'string' ? text.replace(/\r\n/g, '\n') : ''
  const applied = []
  const enabled = options.replaceTemplates !== false
  if (enabled) {
    for (const [from, to] of SAFE_REPLACEMENTS) {
      if (!out.includes(from)) continue
      out = out.split(from).join(to)
      applied.push(`${from} → ${to === '' ? '[删去]' : to}`)
    }
  }
  out = out.replace(/[，,]{2,}/g, '，').replace(/。{2,}/g, '。').replace(/^[，、；]+/gm, '').replace(/，([。！？；])/g, '$1').replace(/^\s+/, '')
  if (options.varyPunctuation !== false) out = out.replace(/；/g, '；').replace(/,/g, '，')
  return { text: out, applied, summary: applied.length > 0 ? `保守替换 ${applied.length} 类套话/程式化表达并清理标点` : '未命中可安全替换的套话；如需进一步降低痕迹，由模型在保持原意下改写句式与段落节奏' }
}

export function formatNotice(assessment, options = {}) {
  const a = assessment || assessText('')
  const target = Number.isFinite(Number(options.target)) ? Math.min(100, Math.max(0, Number(options.target))) : 10
  const lines = [`【AI率提示】${a.disclaimer}：约 ${a.score}%（${a.level}${a.confidence === 'low' ? '，样本较短/置信度低' : ''}）。`]
  if (options.rewritten) {
    const before = options.before?.score, after = a.score
    lines.push(`本次已按要求进行降低 AI 痕迹的改写：改写前约 ${before}% → 改写后约 ${after}%（目标上限 ${target}%）。${after <= target ? '按本引擎估计已达到目标上限。' : '按本引擎估计仍高于目标上限，建议继续人工化改写并复测。'}提示：任何引擎都无法保证第三方检测结果，请以人工复核为准。`)
  } else if (options.hintReduce !== false) {
    lines.push(`本次仅检查并提示。如需降低 AI 率，默认目标上限为 ${target}%；可在任务中指定上限（如“降低 AI 率到 ${target}% 以下”）。`)
  }
  return lines.join('')
}

/**
 * 预留的 Word 规范适配接口：接收结构化规则集，不直接解析 .docx 规范文档。
 * spec: { version, name, status:'active', rules:[{id, description, pattern|find, replacement|replace, flags?, regex?}] }
 */
export function applyWordRules(text, spec) {
  let out = typeof text === 'string' ? text : ''
  const applied = []
  const warnings = []
  if (spec === undefined || spec === null || (typeof spec === 'object' && (spec.status === 'pending' || !Array.isArray(spec.rules)))) {
    return { text: out, applied, warnings: ['Word 规范接口已预留（' + WORD_RULES_INTERFACE_VERSION + '）：尚未收到可执行的 Word 规范规则集，未改动文本。'], interfaceVersion: WORD_RULES_INTERFACE_VERSION }
  }
  if (typeof spec !== 'object' || !Array.isArray(spec.rules)) throw new Error('wordSpec 必须是 {version,name,status,rules:[...]} 对象')
  if (spec.rules.length > 500) throw new Error('wordSpec 规则超过 500 条，请拆分规范')
  for (let index = 0; index < spec.rules.length; index++) {
    const rule = spec.rules[index]
    if (!rule || typeof rule !== 'object') continue
    const id = typeof rule.id === 'string' ? rule.id : `rule-${index + 1}`
    try {
      const flags = typeof rule.flags === 'string' ? rule.flags : ''
      const replacement = typeof rule.replacement === 'string' ? rule.replacement : (typeof rule.replace === 'string' ? rule.replace : '')
      if (rule.regex === true || flags !== '') {
        const pattern = typeof rule.pattern === 'string' ? rule.pattern : (typeof rule.find === 'string' ? rule.find : '')
        if (pattern === '') continue
        const safeFlags = flags.includes('g') ? flags : flags + 'g'
        const re = new RegExp(pattern, safeFlags)
        if (re.test(out)) { out = out.replace(re, replacement); applied.push(id) }
      } else {
        const find = typeof rule.find === 'string' ? rule.find : (typeof rule.pattern === 'string' ? rule.pattern : '')
        if (find !== '' && out.includes(find)) { out = out.split(find).join(replacement); applied.push(id) }
      }
    } catch (error) {
      warnings.push(`规则 ${id} 无法应用：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { text: out, applied, warnings, interfaceVersion: WORD_RULES_INTERFACE_VERSION }
}
