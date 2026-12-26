/** 评分框架与评分表统计（确定性计算）：五维质量评分流程 + 创新偏离度/回滚/数据质量统一规则目录、统计汇总与 Excel 导出。 */
import { randomUUID } from 'node:crypto'
import { DEVIATION_DIMENSIONS, ROLLBACK_DIMENSIONS, ROLLBACK_PROFILES, ROLLBACK_REDLINES } from './innovation.js'
import { DATA_TASK_TYPES, DATA_DOC_RULES } from './data-quality.js'
import { buildXlsxBuffer, planVerticalMerges } from './excel-io.js'
import { normalizeChineseTypography, normalizeTableTypography, EXPORT_READABILITY_RULES, formatExportReadabilityRules } from './typography.js'
import { FIVE_GENRE_PROFILES, resolveScoringProfile, extractEvidenceQuotes, locateEvidenceQuote, precheckText, PRECHECK_DISCLAIMER } from './scoring-audit.js'

const round = (n, d = 2) => { const p = 10 ** d; return Math.round((n + Number.EPSILON) * p) / p }
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const text = (v) => String(v ?? '').trim()
const s_text = text

export const FIVE_DIMENSIONS = Object.freeze([
  { key: 'evidence', label: '真实性／证据', max: 30, description: '事实、数据、案例与引文真实可核；证据充分且与观点匹配。' },
  { key: 'logic', label: '逻辑性', max: 25, description: '论点明确、层次清晰、推理有效、无明显逻辑谬误。' },
  { key: 'language', label: '语言连贯性与标点', max: 20, description: '行文连贯、标点规范、表达准确、语体得体。' },
  { key: 'form', label: '体例规范', max: 15, description: '文体、结构、标题与体例要素规范。' },
  { key: 'completeness', label: '资料完备性', max: 10, description: '材料、论证与必要说明完整，充分回应任务要求。' },
])
export const FIVE_GRADE_BANDS = Object.freeze([{ min: 90, grade: '优秀' }, { min: 75, grade: '良好' }, { min: 60, grade: '合格' }, { min: 0, grade: '不合格' }])
export const FIVE_PASS_SCORE = 60
export const FIVE_REDLINES = Object.freeze({
  offTask: { label: '完全偏题或未完成指定任务' },
  fabricatedEvidence: { label: '伪造事实、数据、案例或文献来源' },
  seriousFactError: { label: '关键事实或数据与原始材料严重不符、引文严重失实' },
  plagiarism: { label: '抄袭、洗稿或侵占他人成果' },
  illegalContent: { label: '违反法律法规、公序良俗或泄露未公开敏感信息' },
})
export const FIVE_STEPS = Object.freeze(['start 创建会话（可传 runId/passScore）', '按材料逐维评分并填证据/扣分理由，调用 score 计算总分、等级与红线否决', '未通过按低分维度修订后重新 score（保留历次记录）；status 查看，stats 统计', '通过后交付并如实附分数、等级、红线与扣分理由；export 可导出评分统计 Excel'])

export function fiveGradeOf(total) { for (const b of FIVE_GRADE_BANDS) if (total >= b.min) return b.grade; return '不合格' }

/** 五维质量评分：满分合计100；证据不足不得给正分；非满分必须写扣分原因；硬否决独立于总分。 */
export function scoreFiveDimensions(input = {}) {
  const errors = [], warnings = []
  const profile = resolveScoringProfile(input.genre ?? input.profile)
  if (profile.warning) warnings.push(profile.warning)
  const dims = FIVE_DIMENSIONS.map(d => ({ ...d, max: profile.max[d.key] }))
  const sourceText = typeof (input.text ?? input.sourceText) === 'string' && String(input.text ?? input.sourceText).trim() !== '' ? String(input.text ?? input.sourceText) : null
  const audit = []
  const checkQuote = (item, label) => {
    if (!sourceText) return null
    const quotes = extractEvidenceQuotes(item)
    if (quotes.length === 0) { errors.push(label + '：提供原文核对时，得分>0或红线依据须用 quote 字段或成对引号给出连续原文片段（工具只做字面回对，不核验语义）。'); return [] }
    const checked = quotes.map(q => { const hit = locateEvidenceQuote(sourceText, q); if (!hit.found) errors.push(label + '：引文「' + q + '」未在原文中逐字找到；请给出连续原文片段或修正引文。'); return { quote: q, found: hit.found, normalizedIndex: hit.index } }); audit.push({ target: label, quotes: checked }); return checked
  }
  const raw = input && typeof input === 'object' ? (input.scores ?? input.dimensions ?? {}) : {}
  const rawRed = Array.isArray(input.redlines) ? input.redlines : []
  const passScore = Number.isFinite(Number(input.passScore)) ? clamp(round(Number(input.passScore), 2), 0, 100) : FIVE_PASS_SCORE
  const entries = new Map()
  const list = Array.isArray(raw) ? raw : Object.entries(raw || {}).map(([key, v]) => ({ key, ...(v && typeof v === 'object' && !Array.isArray(v) ? v : { score: v }) }))
  for (const e of list) {
    if (!e || typeof e !== 'object') { errors.push('评分项必须是对象。'); continue }
    const dim = dims.find(d => d.key === e.key || d.key === e.name || d.label === e.key || d.label === e.name)
    if (!dim) { errors.push('未知评分项：' + String(e.key ?? e.name ?? '未命名')); continue }
    if (entries.has(dim.key)) { errors.push('评分项重复：' + dim.label); continue }
    entries.set(dim.key, e)
  }
  const redlines = []
  for (const r of rawRed) {
    if (r && typeof r === 'object' && (r.triggered === false || r.triggered === 'false')) continue
    const code = typeof r === 'string' ? r : (r?.code ?? r?.key)
    const info = FIVE_REDLINES[code] || Object.values(FIVE_REDLINES).find(x => x.label === code)
    const key = FIVE_REDLINES[code] ? code : Object.keys(FIVE_REDLINES).find(k => FIVE_REDLINES[k].label === code)
    if (!key) { errors.push('未知硬否决项：' + String(code)); continue }
    const evidence = typeof r === 'object' && r ? text(r.evidence) : ''
    if (evidence === '' || /^(无|暂无|没有|未提供|不适用|N\/A)$/i.test(evidence)) { errors.push('硬否决 ' + code + ' 必须提供触发证据（evidence）；未触发的红线不要传入。'); continue }
    const quoteChecked = checkQuote(r, '硬否决 ' + key)
    redlines.push({ key, label: info.label, evidence, ...(quoteChecked && quoteChecked.length ? { quote: quoteChecked[0].quote, quoteFound: quoteChecked[0].found } : {}) })
  }
  const dimensions = []
  for (const dim of dims) {
    const e = entries.get(dim.key)
    if (!e) { errors.push('缺少评分项：' + dim.label + '（' + dim.key + '）'); continue }
    const score = typeof e.score === 'number' ? e.score : (typeof e.score === 'string' && e.score.trim() !== '' ? Number(e.score) : NaN)
    const evidence = text(e.evidence ?? e.basis ?? e.evidenceLocation)
    const reason = text(e.deductionReason ?? e.reason ?? e.deduction_reason)
    const comment = text(e.comment ?? e.suggestion ?? '')
    if (!Number.isFinite(score) || score < 0 || score > dim.max) { errors.push(dim.label + '：score 必须是0–' + dim.max + '的数字'); continue }
    if (score < dim.max && reason === '') errors.push(dim.label + '：非满分必须写扣分原因与依据（deductionReason）')
    if (score > 0 && (evidence === '' || /^(无|暂无|没有|未提供|不详|无法定位)$/.test(evidence))) errors.push(dim.label + '：得分>0必须提供可核查的证据/位置（evidence），无证据不得给分')
    if (comment.length > 0 || score === dim.max) { /* 满分须有证据，已在上面校验 */ }
    const rounded = round(score, 2)
    let quoteChecked = null
    if (rounded > 0) quoteChecked = checkQuote({ ...e, evidence }, dim.label)
    else if (sourceText && e && e.quote) checkQuote({ ...e, evidence }, dim.label)
    dimensions.push({ key: dim.key, label: dim.label, max: dim.max, score: rounded, ratio: round(rounded / dim.max, 4), evidence, ...(quoteChecked && quoteChecked.length ? { quote: quoteChecked[0].quote, quoteFound: quoteChecked[0].found } : {}), deductionReason: reason, comment })
  }
  if (errors.length > 0) return { ok: false, feature: 'five_dimension_scoring', errors, warnings }
  const total = round(dimensions.reduce((n, d) => n + d.score, 0), 2)
  const grade = fiveGradeOf(total)
  const vetoed = redlines.length > 0
  const passed = !vetoed && total >= passScore
  const low = dimensions.filter(d => d.ratio < 0.6).map(d => d.label + '（' + d.score + '/' + d.max + '）')
  for (const d of dimensions) if (d.ratio < 0.6) warnings.push('低分维度 ' + d.label + '：' + d.score + '/' + d.max + '，建议按扣分原因修订后重评。')
  const instructions = passed
    ? '通过：总分达到合格线且未触发硬否决。可交付并如实附五维得分、等级、证据与扣分理由；不得把本评分称为官方认证。'
    : vetoed
      ? '不通过：触发硬否决（' + redlines.map(r => r.label).join('、') + '），无论总分高低均不得判定为通过；必须核实/改写或放弃当前成果后重评。'
      : '不通过：总分' + total + '低于合格线' + passScore + '。按低分维度修改并补足证据后重新评分，不得冒充通过。'
  return { ok: true, feature: 'five_dimension_scoring', engine: 'deterministic-arithmetic-v1', profile: profile.key, profileLabel: profile.label, weightNote: profile.note, total, maxTotal: dims.reduce((n, d) => n + d.max, 0), grade, passScore, passed, vetoed, verdict: passed ? 'pass' : 'fail', dimensions, redlines, redlineCount: redlines.length, warnings, lowDimensions: low, instructions, evidenceAudit: sourceText ? { verifiedExact: true, method: '每个得分>0的维度与列出依据的红线须有 quote 或 evidence 成对引号；去除空白、Markdown 标记与引号差异后回对原文连续子串；仅证明引文逐字存在于所给文本，不证明事实真实或引用恰当。', textChars: sourceText.replace(/\s/g, '').length, checked: audit, allFound: audit.every(a => a.quotes.every(q => q.found)) } : { verifiedExact: false, reason: '本次未传原文 text，仅校验了证据/理由非空；未做原文逐字回对。' } }
}

export function summarizeFiveRecords(records = []) {
  const attempts = records.length
  const passedCount = records.filter(r => r.passed).length
  const totals = records.map(r => r.total)
  const dimensions = FIVE_DIMENSIONS.map(dim => {
    const hits = records.map(r => r.dimensions.find(d => d.key === dim.key)).filter(Boolean)
    const vals = hits.map(d => d.score).filter(Number.isFinite)
    const ratios = hits.map(d => Number.isFinite(d.ratio) ? d.ratio : (Number.isFinite(d.score) && Number.isFinite(d.max) && d.max > 0 ? d.score / d.max : NaN)).filter(Number.isFinite)
    const average = vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null
    const percent = ratios.length ? round(ratios.reduce((a, b) => a + b, 0) / ratios.length * 100, 1) : null
    const fullMarkRate = ratios.length ? round(average !== null ? average / dim.max : ratios.reduce((a, b) => a + b, 0) / ratios.length, 4) : null
    return { key: dim.key, label: dim.label, max: dim.max, average, scorePercent: percent, fullMarkRate, note: 'average 为原始得分均值（不同文体满分不同，跨档比较请看 scorePercent/fullMarkRate）；max 为通用基准满分。' }
  })
  const rated = dimensions.filter(d => d.average !== null)
  const weakest = rated.length ? [...rated].sort((a, b) => a.fullMarkRate - b.fullMarkRate)[0] : null
  return { attempts, passedCount, passRate: attempts ? round(passedCount / attempts * 100, 1) : null, averageTotal: attempts ? round(totals.reduce((a, b) => a + b, 0) / attempts, 2) : null, highestTotal: attempts ? Math.max(...totals) : null, lowestTotal: attempts ? Math.min(...totals) : null, latestTotal: attempts ? totals[attempts - 1] : null, latestPassed: attempts ? records[attempts - 1].passed : null, latestGrade: attempts ? records[attempts - 1].grade : null, redlineTriggeredAttempts: records.filter(r => r.vetoed).length, dimensionAverages: dimensions, weakestDimension: weakest ? weakest.key : null }
}

export class ScoreManager {
  constructor(now = () => new Date()) { this.now = now; this.sessions = new Map() }
  start({ runId = '', passScore, title = '', genre = '', text = '' } = {}) {
    const id = 'sc-' + randomUUID().slice(0, 8)
    const ps = Number.isFinite(Number(passScore)) && passScore !== undefined && passScore !== null && passScore !== '' ? clamp(round(Number(passScore), 2), 0, 100) : FIVE_PASS_SCORE
    const profile = resolveScoringProfile(genre)
    const s = { id, runId: s_text(runId), title: s_text(title), createdAt: this.now().toISOString(), passScore: ps, genre: s_text(genre), profile: profile.key, sourceText: typeof text === 'string' ? text : '', records: [], state: 'scoring' }
    this.sessions.set(id, s)
    return { ok: true, ...this.view(s), nextAction: 'score', message: '五维质量评分会话已开启（合格线' + ps + '，文体档' + profile.label + '，满分' + Object.values(profile.max).join('/') + '）。按材料逐维评分并提交 literature_scoring action=score；提供原文 text 时工具会逐字回对引文锚点；总分、等级、红线否决与统计由工具确定性计算。' + (profile.warning ? ' ' + profile.warning : '') }
  }
  get(id) { const s = this.sessions.get(id); if (!s) throw new Error('五维质量评分会话不存在或已过期：请先调用 literature_scoring action=start 开启。'); return s }
  view(s) { return { sessionId: s.id, runId: s.runId, title: s.title, passScore: s.passScore, genre: s.genre || '', profile: s.profile || 'general', sourceProvided: typeof s.sourceText === 'string' && s.sourceText.trim() !== '', state: s.state, attemptsUsed: s.records.length, createdAt: s.createdAt } }
  score(id, { title = '', scores, dimensions, redlines = [], passScore, genre, text } = {}) {
    const s = this.get(id); const seq = s.records.length + 1
    const sourceText = typeof text === 'string' && text.trim() !== '' ? text : s.sourceText
    const requestedGenre = typeof genre === 'string' && genre.trim() !== '' ? genre : ''
    if (requestedGenre) {
      const requested = resolveScoringProfile(requestedGenre)
      if (requested.key !== (s.profile || 'general')) return { ok: false, error: '评分会话的文体档已在 start 时固定为 ' + (s.profile || 'general') + '，本次传入的 genre 对应 ' + requested.key + '；不同权重档的分数不可直接同表比较，请新建会话。', attemptConsumed: false, ...this.view(s) }
    }
    const result = scoreFiveDimensions({ scores: scores ?? dimensions, redlines, passScore: passScore ?? s.passScore, genre: s.genre || s.profile, text: sourceText })
    if (!result.ok) return { ok: false, error: result.errors.join('；'), errors: result.errors, warnings: result.warnings, attemptConsumed: false, ...this.view(s) }
    const reviewText = sourceText || ''
    const record = { attempt: seq, title: s_text(title) || ('第' + seq + '次评分'), at: this.now().toISOString(), ...result, ...(reviewText ? { precheck: precheckText(reviewText, { genre: s.genre || s.profile }) } : {}) }
    s.records.push(record)
    s.state = result.passed ? 'passed' : 'scoring'
    const stats = summarizeFiveRecords(s.records)
    const nextAction = result.passed ? 'deliver' : 'revise_and_rescore'
    return { ok: true, ...this.view(s), current: record, stats, nextAction, attemptConsumed: true, message: result.instructions }
  }
  stats(id) { const s = this.get(id); return { sessionId: s.id, ...this.view(s), ...summarizeFiveRecords(s.records), records: s.records.map(r => ({ attempt: r.attempt, title: r.title, at: r.at, total: r.total, grade: r.grade, passed: r.passed, vetoed: r.vetoed, redlines: r.redlines.map(x => x.label) })) } }
  exportRecords(id) { return structuredClone(this.get(id).records) }
}

/** 所有评分框架目录：直接引用各已实现模块的权重/评分项，不维护第二份评分表。 */
export function getScoringCatalog(settings) {
  return {
    fiveDimension: { key: 'fiveDimension', label: '五维质量评分', engine: 'arithmetic', tool: 'literature_scoring', scale: '各维0–该档满分；分文体权重合计100', dimensions: FIVE_DIMENSIONS, genreProfiles: FIVE_GENRE_PROFILES, defaultProfile: 'general', grades: FIVE_GRADE_BANDS, defaultPassScore: FIVE_PASS_SCORE, redlines: FIVE_REDLINES, workflow: FIVE_STEPS, evidenceRule: '得分>0须给证据/位置；非满分须写扣分原因+依据；硬否决须提供触发证据。传原文 text 时，每个得分>0维度与所列红线另须用 quote 字段或 evidence 成对引号标出连续原文；工具去空白/Markdown标记后逐字回对，失败即拒绝本次评分。', precheck: 'literature_scoring action=precheck 可先做确定性文本规则预检（字数、段落、标点成对、例证词面线索、说明文首尾文采/严谨性线索）；只作提示，不核验外部事实。' },
    innovationDeviation: { key: 'innovationDeviation', label: '角度创新·候选偏离度评分', engine: 'arithmetic', tool: 'literature_innovation', scale: '7维各0–5整数，总分35', dimensions: DEVIATION_DIMENSIONS.map(d => ({ key: d.key, label: d.label, question: d.question, low: d.low, max: 5 })), passRules: { standardPercent: 70, relaxedAverage: settings?.innovation?.relaxAverage ?? 2.5, hardBoundaries: ['topic', 'compliance'], warningsBelow: ['evidence', 'innovation'], warningThreshold: 3 }, workflow: ['start', 'submit_round（每轮固定候选数）', '用户明确选择 select/customThesis', '成稿后 rollback'] },
    innovationRollback: { key: 'innovationRollback', label: '角度创新·成稿18指标回滚', engine: 'weighted-arithmetic', tool: 'literature_innovation', scale: '各指标0–5整数，须逐项给证据', dimensions: ROLLBACK_DIMENSIONS, profiles: ROLLBACK_PROFILES, redlines: ROLLBACK_REDLINES, verdictRule: '绿灯=无红线且达档；红灯=触红线或总分<75或任一维<70；其余黄灯。红灯禁止输出，黄灯可输出但须附警告。', workflow: ['rollback', '红灯→修订重评', '黄/绿灯→finalize→document 门禁导出'] },
    dataQuality: { key: 'dataQuality', label: '信息与数据整理质量评分', engine: 'arithmetic', tool: 'literature_data_quality', scale: '四类各10项，每项0–10或说明性N/A，单类折算100', taskTypes: Object.fromEntries(Object.entries(DATA_TASK_TYPES).map(([k, v]) => [k, { label: v.label, items: v.items }])), grades: [{ min: 90, grade: '优秀' }, { min: 75, grade: '良好' }, { min: 60, grade: '合格' }, { min: 0, grade: '不合格' }], defaultPassScore: settings?.infoData?.passScore ?? 80, defaultMaxAttempts: settings?.infoData?.maxAttempts ?? 3, docRules: DATA_DOC_RULES, workflow: ['start', 'score（一次可评多类）', '未全过→仅重跑失败类别', '用尽→如实报告未达标'] },
    aiRate: { key: 'aiRate', label: 'AI痕迹本地启发式评估（非官方检测）', engine: 'heuristic-not-scoring-verdict', tool: 'literature_ai_rate', note: '属于文本特征估计，不计入上述质量评分总分，不参与通过/否决判定。' },
    exportReadability: { key: 'exportReadability', label: '导出排版与可读性规则', engine: 'deterministic-export', tools: ['literature_document', 'literature_scoring'], rules: EXPORT_READABILITY_RULES, note: '规则与导出实现共用同一数据源，并注入运行时写作协议、设置说明与评分规则文本；只作用于展示副本与新导出版式。静态回读与自动测试不等同于真实Office/WPS实开。' },
  }
}

export function formatScoringRules(settings) {
  const c = getScoringCatalog(settings); const lines = ['【评分流程与评分表统计（代码内置，工具确定性计算）】', '']
  lines.push('一、五维质量评分（literature_scoring；非官方认证）')
  for (const d of c.fiveDimension.dimensions) lines.push('- ' + d.label + '（' + d.key + '，满分 ' + d.max + '）：' + d.description)
  lines.push('通用权重：真实性/证据30、逻辑25、语言20、体例15、资料完备10。分文体档（start 时传 genre，也可传档位键）——' + Object.entries(FIVE_GENRE_PROFILES).map(([k, v]) => k + ' ' + v.label + '：' + Object.values(v.max).join('/')).join('；') + '。各档合计100；未指定用通用档。')
  lines.push('总分=五维得分之和（满分100）；等级：≥90优秀、≥75良好、≥60合格、<60不合格（默认合格线60，可按用户要求调整）；硬否决：' + Object.values(FIVE_REDLINES).map(r => r.label).join('；') + '。任一项触发即不通过，与总分无关。')
  lines.push('证据规则：' + c.fiveDimension.evidenceRule + ' 总分、等级、加权统计与通过判定必须调用工具，不得自行口算。流程：' + FIVE_STEPS.join(' → ') + '。')
  lines.push('预检与限制：' + c.fiveDimension.precheck + ' ' + PRECHECK_DISCLAIMER + ' 独立盲评未实现：同一评分调用内工具无法隔离评分者身份或隐藏前次分数，不得声称已做盲评。')
  lines.push('', '二、角度创新·候选偏离度（literature_innovation submit_round）', '7维0–5整数：' + c.innovationDeviation.dimensions.map(d => d.label + '（' + d.key + '）').join('、') + '；满分35。常规总评≥70%；主题相关性、合规风险任一为0直接否决；证据支撑<3或创新有效性<3显著警告。')
  lines.push('', '三、角度创新·成稿回滚（literature_innovation rollback）')
  for (const d of ROLLBACK_DIMENSIONS) lines.push('- ' + d.label + '（权重 ' + Math.round(d.weight * 100) + '%）：' + d.indicators.map(i => i.label + '（' + i.key + '，' + i.weight + '%）').join('、'))
  lines.push('各项0–5整数且必须给证据位置；维度分=Σ(得分/5×指标权重)，总分=主题×40%+受众×30%+场景×30%。档位：严格 总分≥88/主题≥88/受众≥85/场景≥85；常规 总分≥85/主题≥85/受众≥80/场景≥80；宽松 总分≥80/主题≥75/受众≥75/场景≥75。红线：' + Object.entries(ROLLBACK_REDLINES).map(([k, v]) => k + '=' + v.label).join('；') + '。触红线或总分<75或任一维<70=红灯；无红线且达档=绿灯；其余黄灯。红灯禁止输出。')
  lines.push('', '四、信息与数据整理质量评分（literature_data_quality）')
  for (const [k, def] of Object.entries(c.dataQuality.taskTypes)) lines.push('- ' + def.label + '（' + k + '）：' + def.items.map(i => i.seq + '.' + i.label).join(' '))
  lines.push('每项0–10或N/A（须理由，不计分母）；非满分须扣分原因+依据；无证据不得满分。单类分=得分合计/适用满分合计×100，保留1位小数；等级：90优秀/75良好/60合格/<60不合格；多类算术平均、每类均≥合格线才通过；默认80分、最多3次。')
  lines.push('', '五、统计与导出：literature_scoring action=stats 汇总五维历次记录（最高/最低/平均/通过率/各维均分/最弱维），并汇总全部轮次的创新候选偏离度（7维均分/平均总分/通过率）、回滚三色分布与各维均分、数据质量各类均分；action=export 导出评分统计 Excel（评分规则/综合统计/五维评分记录/五维分项明细/创新评分记录/数据质量记录）。AI率是本地启发式估计，不计入质量评分总分。')
  lines.push('', '六、导出排版与可读性（代码内置，与实现同步）', formatExportReadabilityRules())
  return normalizeChineseTypography(lines.join('\n'))
}

function flatten(obj, prefix, out) { for (const [k, v] of Object.entries(obj || {})) { const key = prefix + k; if (v === null || v === undefined) out.push([key, '']); else if (Array.isArray(v)) { if (v.every(x => typeof x !== 'object' || x === null)) out.push([key, v.join('；')]); else out.push([key, JSON.stringify(v)]); } else if (typeof v === 'object') flatten(v, key + '.', out); else out.push([key, v]) } return out }

/** 汇总运行期全部评分会话（五维/创新/数据质量）的统计；filter 可限定某会话。 */
export function collectScoringStatistics(state, { sessionId = '' } = {}, now = () => new Date()) {
  const scSessions = [...state.scoring.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const invSessions = [...state.innovation.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const dqSessions = [...state.data.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const fiveRecords = scSessions.flatMap(s => s.records.map(r => ({ ...r, sessionId: s.id, passScore: s.passScore })))
  const five = summarizeFiveRecords(fiveRecords)
  const cands = invSessions.flatMap(s => Array.isArray(s.candidateHistory) ? s.candidateHistory.map(c => ({ ...c, sessionId: s.id })) : (s.lastRound?.candidates || []).map(c => ({ ...c, sessionId: s.id, round: s.round })))
  const avgOf = (vals, digits = 2) => vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, digits) : null
  const devAvg = Object.fromEntries(DEVIATION_DIMENSIONS.map(d => [d.key, avgOf(cands.map(c => c.scores?.[d.key]).filter(Number.isFinite))]))
  const candTotals = cands.map(c => c.total).filter(Number.isFinite)
  const candPercents = cands.map(c => Number.isFinite(c.percent) ? c.percent : (Number.isFinite(c.total) ? c.total / 35 * 100 : null)).filter(Number.isFinite)
  const candPassed = cands.filter(c => c.passed).length
  const rollbacks = invSessions.flatMap(s => Array.isArray(s.rollbackHistory) ? s.rollbackHistory.map(r => ({ ...r, sessionId: s.id })) : (s.lastRollback ? [{ ...s.lastRollback, sessionId: s.id, attempt: s.rollbackAttempts }] : []))
  const verdictCounts = { green: 0, yellow: 0, red: 0 }; for (const r of rollbacks) if (verdictCounts[r.verdict] !== undefined) verdictCounts[r.verdict]++
  const rollbackAvgs = Object.fromEntries(ROLLBACK_DIMENSIONS.map(d => { const vals = rollbacks.map(r => r.dimensions?.find(x => x.key === d.key)?.score).filter(Number.isFinite); return [d.key, vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null] }))
  const scored = rollbacks.map(r => r.total).filter(Number.isFinite)
  const innovation = { sessions: invSessions.length, rounds: invSessions.reduce((n, s) => n + (Array.isArray(s.history) ? s.history.length : (s.round || 0)), 0), candidatesEvaluated: cands.length, candidatesPassed: candPassed, candidatePassRate: cands.length ? round(candPassed / cands.length * 100, 1) : null, candidateAverageTotal: avgOf(candTotals), candidateAveragePercent: avgOf(candPercents, 1), candidateDimensionAverages: devAvg, rollbackAttempts: rollbacks.length, rollbackVerdicts: verdictCounts, averageRollbackTotal: avgOf(scored), rollbackDimensionAverages: rollbackAvgs }
  const evals = dqSessions.flatMap(s => s.attempts.flatMap(a => a.evaluations.map(e => ({ ...e, attempt: a.attempt, sessionId: s.id }))))
  const byType = {}
  for (const e of evals) { const typeKey = e.dataTypeKey || e.dataType; const t = byType[typeKey] || { dataType: typeKey, label: DATA_TASK_TYPES[typeKey]?.label || String(e.dataType), evaluations: 0, passed: 0, averageScore: 0, highest: null, lowest: null, itemTotals: {} }; t.evaluations++; if (e.passed) t.passed++; t.averageScore += e.totalScore; t.highest = t.highest === null ? e.totalScore : Math.max(t.highest, e.totalScore); t.lowest = t.lowest === null ? e.totalScore : Math.min(t.lowest, e.totalScore); for (const it of e.items || []) { if (it.score === null) continue; const x = t.itemTotals[it.name] || { name: it.name, sum: 0, count: 0 }; x.sum += it.score; x.count++; t.itemTotals[it.name] = x } byType[typeKey] = t }
  const taskTypes = Object.values(byType).map(t => ({ dataType: t.dataType, label: t.label, evaluations: t.evaluations, passed: t.passed, averageScore: round(t.averageScore / t.evaluations, 1), highest: t.highest, lowest: t.lowest, itemAverages: Object.values(t.itemTotals).map(i => ({ name: i.name, average: round(i.sum / i.count, 2) })) }))
  const dataQuality = { sessions: dqSessions.length, attempts: dqSessions.reduce((n, s) => n + s.attempts.length, 0), evaluations: evals.length, passedEvaluations: evals.filter(e => e.passed).length, averageScore: evals.length ? round(evals.reduce((n, e) => n + e.totalScore, 0) / evals.length, 1) : null, taskTypes }
  return { generatedAt: now().toISOString(), sessionFilter: sessionId || null, fiveDimension: { sessions: scSessions.length, ...five }, innovation, dataQuality }
}

/** 生成评分统计工作簿的四张明细表；规则与综合统计另由 buildScoringWorkbook 拼装。 */
export function buildScoringWorkbook(state, { sessionId = '', settings } = {}, now = () => new Date()) {
  const overview = collectScoringStatistics(state, { sessionId }, now)
  const show = (v) => normalizeChineseTypography(v)
  const scSessions = [...state.scoring.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const invSessions = [...state.innovation.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const dqSessions = [...state.data.sessions.values()].filter(s => !sessionId || s.id === sessionId)
  const ruleRows = [['评分框架', '项目/维度', '满分或权重', '说明']]
  for (const d of FIVE_DIMENSIONS) ruleRows.push(['五维质量评分', d.label + '（' + d.key + '）', d.max, d.description + '另：证据>0必填，非满分必写扣分理由。'])
  for (const [k, r] of Object.entries(FIVE_REDLINES)) ruleRows.push(['五维硬否决', k, '一票否决', r.label])
  ruleRows.push(['五维等级与合格线', '总分100', '默认合格线' + FIVE_PASS_SCORE, '≥90优秀；≥75良好；≥60合格；<60不合格；硬否决独立生效'])
  for (const d of ROLLBACK_DIMENSIONS) for (const i of d.indicators) ruleRows.push(['创新回滚·' + d.label, i.label + '（' + i.key + '）', i.weight + '%（0–5整数）', '维度权重' + Math.round(d.weight * 100) + '%'])
  for (const d of DEVIATION_DIMENSIONS) ruleRows.push(['创新偏离度', d.label + '（' + d.key + '）', '0–5整数', d.question])
  for (const [k, p] of Object.entries(ROLLBACK_PROFILES)) ruleRows.push(['创新回滚档位', p.label + '（' + k + '）', '总分/主题/受众/场景', [p.total, p.theme, p.audience, p.scene].join('/')])
  for (const [k, r] of Object.entries(ROLLBACK_REDLINES)) ruleRows.push(['创新回滚红线', k, '红灯', r.label])
  for (const [k, t] of Object.entries(DATA_TASK_TYPES)) { ruleRows.push(['数据质量', t.label + '（' + k + '）', '10项各10分', '总分=得分/适用满分×100']); for (const i of t.items) ruleRows.push(['数据质量·' + t.label, i.seq + '.' + i.label, i.max, i.criterion]) }
  for (const r of DATA_DOC_RULES) ruleRows.push(['数据处理规程', r.title, r.id, r.text])
  const summaryRows = [['评分系统', '统计项', '数值']]
  const f = overview.fiveDimension
  for (const [k, v] of [['会话数', f.sessions], ['评分次数', f.attempts], ['通过次数', f.passedCount], ['通过率%', f.passRate ?? ''], ['平均总分', f.averageTotal ?? ''], ['最高总分', f.highestTotal ?? ''], ['最低总分', f.lowestTotal ?? ''], ['红线触发次数', f.redlineTriggeredAttempts]]) summaryRows.push(['五维质量评分', k, v ?? ''])
  for (const d of f.dimensionAverages) summaryRows.push(['五维质量评分', d.label + '·均分/满分' + d.max, d.average ?? ''])
  const rateStartRow = summaryRows.length + 1
  const hasFiveRecords = f.dimensionAverages.some(d => d.scorePercent !== null && d.scorePercent !== undefined)
  for (const d of f.dimensionAverages) summaryRows.push(['五维质量评分', d.label + '·平均得分率%', d.scorePercent ?? ''])
  const iv = overview.innovation
  for (const [k, v] of Object.entries({ '会话数': iv.sessions, '候选轮次数': iv.rounds, '已评候选数': iv.candidatesEvaluated, '合格候选数': iv.candidatesPassed, '候选通过率%': iv.candidatePassRate ?? '', '候选平均总分/35': iv.candidateAverageTotal ?? '', '候选平均百分比%': iv.candidateAveragePercent ?? '', '回滚评分次数': iv.rollbackAttempts, '回滚平均总分': iv.averageRollbackTotal ?? '', '绿灯次数': iv.rollbackVerdicts.green, '黄灯次数': iv.rollbackVerdicts.yellow, '红灯次数': iv.rollbackVerdicts.red })) summaryRows.push(['角度创新·统计', k, v])
  for (const d of DEVIATION_DIMENSIONS) summaryRows.push(['角度创新·全部候选偏离度均分', d.label + '·平均分/5', iv.candidateDimensionAverages[d.key] ?? ''])
  for (const d of ROLLBACK_DIMENSIONS) summaryRows.push(['角度创新·回滚维度均分', d.label + '·平均分/100', iv.rollbackDimensionAverages[d.key] ?? ''])
  const dq = overview.dataQuality
  for (const [k, v] of Object.entries({ '会话数': dq.sessions, '评分轮次数': dq.attempts, '类别评分记录数': dq.evaluations, '类别通过记录数': dq.passedEvaluations, '类别平均分': dq.averageScore ?? '' })) summaryRows.push(['数据质量整理', k, v])
  for (const t of dq.taskTypes) { summaryRows.push(['数据质量·' + (t.label || t.dataType), '平均分', t.averageScore]); summaryRows.push(['数据质量·' + (t.label || t.dataType), '通过数/评估数', t.passed + '/' + t.evaluations]) }
  const attemptRows = [['会话ID', '轮次', '标题/版本', '时间', '总分', '等级', '合格线', '是否通过', '是否触发红线', '红线触发', '低分维度', '工具结论']]
  const dimRows = [['会话ID', '轮次', '维度键', '维度', '得分', '满分', '得分率%', '证据/位置', '扣分原因与依据', '修改建议']]
  const invRows = [['记录类型', '会话ID', '轮次/序号', '候选编号/回合', '状态/结论', '总分', '满分/百分比', '是否通过/红线警告', '主旨或维度/证据摘要']]
  const dqRows = [['会话ID', '尝试轮次', '任务类型', '得分', '等级', '是否过线', '原始得分合计', '适用满分合计', 'N/A项数', '警告']]
  for (const s of scSessions) for (const r of s.records) { attemptRows.push([s.id, r.attempt, r.title, r.at, r.total, r.grade, r.passScore, r.passed ? '通过' : '不通过', r.vetoed ? '是' : '否', r.redlines.map(x => x.label + '：' + x.evidence).join('；'), r.lowDimensions.join('；'), r.instructions]); for (const d of r.dimensions) dimRows.push([s.id, r.attempt, d.key, d.label, d.score, d.max, round(d.score / d.max * 100, 1), d.evidence, d.deductionReason, d.comment]) }
  for (const s of invSessions) {
    const cs = Array.isArray(s.candidateHistory) ? s.candidateHistory : (s.lastRound?.candidates || []).map(c => ({ ...c, round: s.round }))
    let wrote = false
    for (const c of cs) { wrote = true; const dims = DEVIATION_DIMENSIONS.map(d => d.label + '=' + (c.scores?.[d.key] ?? '')).join('；'); const notes = [dims, ...(c.warnings || []), ...(c.rejectReasons || [])].filter(Boolean).join('；'); invRows.push(['候选偏离度', s.id, c.round, c.ref || c.candidateId || '', c.passed ? '合格' : '不合格', c.total ?? '', '35（' + (c.percent ?? '') + '%）', c.passed ? '通过' : '不通过', (c.thesis || '') + '｜' + notes]) }
    const rbs = Array.isArray(s.rollbackHistory) && s.rollbackHistory.length > 0 ? s.rollbackHistory : (s.lastRollback ? [{ attempt: s.rollbackAttempts, ...s.lastRollback }] : [])
    for (const rb of rbs) { wrote = true; const dims = ROLLBACK_DIMENSIONS.map(d => d.label + '=' + (rb.dimensions?.find(x => x.key === d.key)?.score ?? '')).join('；'); const notes = [dims, ...(rb.redlineTriggers || []), ...(rb.warnings || [])].filter(Boolean).join('；'); invRows.push(['成稿回滚', s.id, rb.attempt ?? '', '回滚评分', rb.verdict || '', rb.total ?? '', '100', rb.verdict || '', notes]) }
    if (!wrote) invRows.push(['会话概况', s.id, s.round || 0, '', s.state || '', '', '', '', '尚无评分记录'])
  }
  for (const s of dqSessions) for (const a of s.attempts) for (const e of a.evaluations) dqRows.push([s.id, a.attempt, e.dataType, e.totalScore, e.grade, e.passed ? '是' : '否', e.rawEarned, e.maxApplicable, e.naCount, (e.warnings || []).join('；')])
  const scoreScale = (col, rows) => rows.length > 1 ? [{ type: 'colorScale', range: col + '2:' + col + rows.length, min: 0, mid: 60, max: 100, colors: ['FFF8696B', 'FFFFEB84', 'FF63BE7B'] }] : []
  // 六表首列均居中（含未合并的单行标签），避免合并标签居中、单行标签左对齐的同列混排。
  const baseSheet = { autoFilter: true, freezeRows: 1, centerColumns: [0] }
  // 展示层中文排版规范化：只处理写入工作簿的字符串副本。连续相同的首列纵向合并；
  // 分项明细的“轮次”、创新记录的“会话ID”、数据质量记录的“尝试轮次”仅在各自上级分组内合并，避免跨会话误并。
  const sheets = [
    { ...baseSheet, name: '评分规则', rows: normalizeTableTypography(ruleRows), mergeColumns: [0] },
    { ...baseSheet, name: '综合统计', rows: normalizeTableTypography(summaryRows), mergeColumns: [0] },
    { ...baseSheet, name: '五维评分记录', rows: normalizeTableTypography(attemptRows), mergeColumns: [0], conditionalFormatting: scoreScale('E', attemptRows) },
    { ...baseSheet, name: '五维分项明细', rows: normalizeTableTypography(dimRows), mergeColumns: [0, 1], conditionalFormatting: scoreScale('G', dimRows) },
    { ...baseSheet, name: '创新评分记录', rows: normalizeTableTypography(invRows), mergeColumns: [0, 1] },
    { ...baseSheet, name: '数据质量记录', rows: normalizeTableTypography(dqRows), mergeColumns: [0, 1], conditionalFormatting: scoreScale('D', dqRows) },
  ]
  const rateEndRow = rateStartRow + f.dimensionAverages.length - 1
  const chart = {
    sheetIndex: 1, anchor: { fromCol: 9, fromRow: 1, toCol: 19, toRow: 22 },
    title: show('五维质量评分·各维平均得分率（满分折算为100）'), seriesName: '平均得分率%',
    legend: false, axisMin: 0, axisMax: 100,
    series: [{ categories: 'B' + rateStartRow + ':B' + rateEndRow, values: 'C' + rateStartRow + ':C' + rateEndRow, title: '平均得分率%' }],
    caches: {
      // 没有任何评分记录时，缓存保持空序列（<c:ptCount val="0"/>），不用 0 分占位伪造柱形数据。
      ['B' + rateStartRow + ':B' + rateEndRow]: hasFiveRecords ? f.dimensionAverages.map(d => d.label + '·平均得分率%') : [],
      ['C' + rateStartRow + ':C' + rateEndRow]: hasFiveRecords ? f.dimensionAverages.map(d => d.scorePercent ?? 0) : [],
    },
    dataRange: { sheetName: '综合统计', categoryRange: 'B' + rateStartRow + ':B' + rateEndRow, valueRange: 'C' + rateStartRow + ':C' + rateEndRow },
  }
  const buffer = buildXlsxBuffer({ sheets, chart })
  const verticalMerges = sheets.map(s => ({ sheet: s.name, ranges: planVerticalMerges(s.rows, s.mergeColumns).map(m => m.ref) })).filter(x => x.ranges.length > 0)
  const excelFeatures = { autoFilter: true, freezeHeaderRow: true, verticalMerges, centerColumns: sheets.map(s => ({ sheet: s.name, columns: ['A'] })), conditionalFormatting: sheets.filter(s => s.conditionalFormatting?.length).map(s => ({ sheet: s.name, type: 'colorScale3', ranges: s.conditionalFormatting.map(r => r.range), thresholds: [0, 60, 100] })), chart: { type: 'column', title: chart.title, anchorSheet: sheets[1].name, anchorCell: 'J2', source: chart.dataRange, cachedPoints: f.dimensionAverages.map(d => ({ label: d.label, scorePercent: d.scorePercent })) }, totalRow: false, pivotTable: false, actualExcelOpened: false, note: '图表为原生 DrawingML barChart（柱状图），内嵌分类与数值缓存供预览，数据源指向「综合统计」的单元格引用；未在 Microsoft Excel/WPS 中实机渲染验证。' }
  return { ok: true, buffer, sheets: sheets.map(s => s.name), rowCounts: Object.fromEntries(sheets.map(s => [s.name, s.rows.length - 1])), statistics: overview, excelFeatures }
}
