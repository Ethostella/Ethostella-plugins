/** 角度创新：内置任务卡、工作台、偏离度7维评分，以及可审计的5轮+续5轮状态机。 */
import { randomUUID } from 'node:crypto'
import { assessText } from './ai-rate.js'
export const INNOVATION_RISK_NOTICE = '【角度创新风险声明】开启创新模式后，生成的角度、主旨或论点可能偏离主题，由此产生的偏离风险及使用后果由用户自行承担。本插件只负责规则提示、门槛校验与回滚检查，不保证观点必然新颖、正确或被采纳。'
export const INNOVATION_TASK_CARD = Object.freeze({
  coreQuestion: '本次要回应的核心问题是什么（原题、原意，不得偷换）。',
  primaryAudience: '第一受众是谁；读后应能采取或改变什么具体动作。',
  occasionAndGenre: '使用场合、文种与传播渠道。',
  mustInclude: '必须包含的事实、数据、政策依据及来源；未提供的资料不得虚构。',
  forbidden: '不得编造事实/数据/政策依据，不得越权承诺，不得引用或泄露内部未公开信息。',
  innovationBudget: '最多改变3个角度维度；超过3个应判为偏离并否决。',
})
export const ANGLE_DIMENSIONS = Object.freeze(['对象','尺度','立场','机制','边界','时间'])
export const WORKBENCH_FIELDS = Object.freeze([
  '一句话角度', '改变的维度', '与常规看法的差异（执行末端/成本承担者/失败条件/时间变化/反方最强理由/机制而非态度）', '所需证据', '适用边界', '可能风险', '偏离度评分',
])
export const DEVIATION_DIMENSIONS = Object.freeze([
  { key: 'topic', label: '主题相关性', question: '是否仍回答核心问题？', low: '转移到另一个题目' },
  { key: 'audience', label: '受众适配', question: '第一受众是否关心？', low: '对领导讲执行细节，对执行者讲宏观' },
  { key: 'purpose', label: '目的适配', question: '能否触发预期动作？', low: '该请示写成评论' },
  { key: 'genre', label: '文种适配', question: '是否符合文体结构？', low: '报告写成杂文' },
  { key: 'evidence', label: '证据支撑', question: '素材能否撑住？', low: '角度很大，材料很少' },
  { key: 'compliance', label: '合规风险', question: '是否有越权或敏感表述，承诺能否兑现？', low: '承诺无法兑现' },
  { key: 'innovation', label: '创新有效性', question: '是否真增加解释力？', low: '只造新词' },
])
const round2 = n => Math.round(n * 100) / 100
/** 单个候选评估：返回通过/否决、总分百分比、警告与原因。硬边界默认主题、合规；证据/创新<3只警告。 */
export function evaluateDeviationCandidate(candidate, options = {}) {
  const hard = Array.isArray(options.hardBoundaries) ? options.hardBoundaries : ['topic', 'compliance']
  const relaxed = options.relaxed === true
  const requiredAverage = relaxed ? (Number.isFinite(options.relaxPassAverage) ? options.relaxPassAverage : 2.5) : 3.5
  const thresholdPercent = relaxed ? round2(requiredAverage / 5 * 100) : 70
  const errors = []
  const warnings = []
  const rejectReasons = []
  const c = candidate && typeof candidate === 'object' ? candidate : {}
  const thesis = String(c.thesis ?? '').trim()
  const angle = String(c.angle ?? '').trim()
  for (const [key, label] of [['thesis','thesis（主旨或论点）'],['angle','angle（一句话角度）'],['difference','difference（与常规看法的差异）'],['evidenceNeeded','evidenceNeeded（所需证据）'],['boundary','boundary（适用边界）'],['risks','risks（可能风险）']]) {
    if (!c[key] || String(c[key]).trim() === '') errors.push('缺少工作台字段：' + label)
  }
  const dims = Array.isArray(c.changedDimensions) ? [...new Set(c.changedDimensions)] : []
  if (dims.length === 0) errors.push('changedDimensions 必须至少列出1个改变的维度')
  const invalidDims = dims.filter(d => !ANGLE_DIMENSIONS.includes(d))
  if (invalidDims.length > 0) errors.push('changedDimensions 含未知维度：' + invalidDims.join('、'))
  if (dims.length > 3) rejectReasons.push('创新预算超限：改变了 ' + dims.length + ' 个维度（最多3个）')
  const sc = c.scores && typeof c.scores === 'object' ? c.scores : {}
  const scores = {}
  for (const dim of DEVIATION_DIMENSIONS) {
    const value = sc[dim.key]
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > 5) errors.push('scores.' + dim.key + ' 必须是0–5的整数')
    else scores[dim.key] = value
  }
  const validScores = errors.length === 0
  const total = validScores ? Object.values(scores).reduce((a, b) => a + b, 0) : null
  const average = validScores ? round2(total / DEVIATION_DIMENSIONS.length) : null
  const percent = validScores ? round2(total / (DEVIATION_DIMENSIONS.length * 5) * 100) : null
  if (validScores) {
    for (const key of hard) if (scores[key] === 0) rejectReasons.push('硬边界“' + (DEVIATION_DIMENSIONS.find(d => d.key === key)?.label || key) + '”为0分：直接否决')
    if (total < requiredAverage * DEVIATION_DIMENSIONS.length) rejectReasons.push('总评约 ' + percent + '%（平均 ' + average + '/5），低于' + (relaxed ? '放宽后' : '') + '门槛 ' + thresholdPercent + '%')
    if (scores.evidence < 3) warnings.push('证据支撑仅 ' + scores.evidence + '/5（<3）：证据偏薄，仍可作为候选选项，但须向用户显著警告。')
    if (scores.innovation < 3) warnings.push('创新有效性仅 ' + scores.innovation + '/5（<3）：判定为伪创新，仍可作为候选选项，但须向用户显著警告。')
  }
  return {
    ok: errors.length === 0, candidateId: typeof c.id === 'string' && c.id ? c.id : '', thesis, angle, changedDimensions: dims,
    scores, total, maxTotal: 35, average, percent, thresholdPercent, requiredAverage,
    passed: validScores && rejectReasons.length === 0, pseudoInnovation: validScores && scores.innovation < 3,
    warnings, errors, rejectReasons,
  }
}
const clone = v => JSON.parse(JSON.stringify(v))
export class InnovationManager {
  constructor(now = () => new Date()) { this.now = now; this.sessions = new Map() }
  start({ runId = '', task = '', settings } = {}) {
    const policy = settings?.innovation || {}
    const id = 'inv-' + randomUUID().slice(0, 8)
    const session = {
      id, runId: runId || '', task: String(task || '').slice(0, 4000), createdAt: this.now().toISOString(), state: 'collecting',
      round: 0, roundsLimit: Math.min(5, policy.maxRounds === 5 ? 5 : 10), relaxed: false, maxRounds: policy.maxRounds === 5 ? 5 : 10, hardBoundaries: ['topic', 'compliance'], candidatesPerRound: Math.min(8, Math.max(1, Math.floor(policy.candidatesPerRound || 3))), relaxPassAverage: Math.max(2.5, Number(policy.relaxPassAverage) || 2.5),
      lastRound: null, offer: [], selected: null, lastRollback: null, rollbackAttempts: 0, rollbackHistory: [], candidateHistory: [], history: [], revision: 0,
    }
    this.sessions.set(id, session)
    return this.view(session)
  }
  get(sessionId) {
    const s = this.sessions.get(sessionId)
    if (!s) throw new Error('角度创新会话不存在或已过期：请先用 literature_run（开启角度创新模式）或 literature_innovation action=start 开始。')
    return s
  }
  latestForRun(runId) { for (const s of [...this.sessions.values()].reverse()) if (s.runId === runId) return s; return null }
  view(s) {
    return { sessionId: s.id, state: s.state, round: s.round, roundsLimit: s.roundsLimit, relaxed: s.relaxed, candidatesPerRound: s.candidatesPerRound, hardBoundaries: clone(s.hardBoundaries), relaxPassAverage: s.relaxPassAverage, lastRound: clone(s.lastRound), offeredCount: s.offer.length, selected: clone(s.selected), lastRollback: clone(s.lastRollback), rollbackAttempts: s.rollbackAttempts }
  }
  submitRound(sessionId, candidates) {
    const s = this.get(sessionId)
    if (s.state !== 'collecting') throw new Error('当前会话状态为 ' + s.state + '，不能提交新一轮候选。请先按状态提示询问用户选择或处理放宽确认。')
    if (s.round >= s.roundsLimit) throw new Error('候选轮次已用尽，不能继续提交。')
    if (!Array.isArray(candidates) || candidates.length === 0) throw new Error('candidates 必须是非空数组。')
    if (candidates.length !== s.candidatesPerRound) throw new Error('本轮必须恰好提交 ' + s.candidatesPerRound + ' 个候选，实际 ' + candidates.length + ' 个；请补足或删减后再提交。')
    if (candidates.length > 8) throw new Error('单轮候选不得超过8个。')
    s.round++
    const evaluated = candidates.map((c, i) => {
      const r = evaluateDeviationCandidate(c, { hardBoundaries: s.hardBoundaries, relaxed: s.relaxed, relaxPassAverage: s.relaxPassAverage })
      return { ...r, ref: s.round + '-' + (i + 1), thesis: r.thesis || '（未提供主旨，无效候选）' }
    })
    const qualified = evaluated.filter(e => e.passed)
    s.lastRound = { round: s.round, candidates: evaluated }
    s.history.push({ round: s.round, count: evaluated.length, passed: qualified.length })
    s.candidateHistory.push(...evaluated.map(e => ({ ...e, round: s.round })))
    s.revision++
    if (qualified.length > 0) {
      s.state = 'awaiting_selection'; s.offer = clone(qualified); s.relaxedOffer = false
    } else if (s.round >= s.roundsLimit) {
      s.state = s.relaxed ? 'exhausted' : (s.roundsLimit > 5 ? 'exhausted' : 'awaiting_relax_consent')
      s.offer = []
    } else { s.state = 'collecting'; s.offer = [] }
    return { ...this.view(s), evaluation: { round: s.round, evaluated, qualified: qualified.map(e => e.ref) }, nextAction: s.state === 'awaiting_selection' ? 'ask_user_select' : s.state === 'awaiting_relax_consent' ? 'ask_user_relax_consent' : s.state === 'collecting' ? 'retry_next_round' : 'report_failure', message: this.messageFor(s) }
  }
  messageFor(s) {
    if (s.state === 'collecting') return '第 ' + s.round + '/' + s.roundsLimit + ' 轮没有合格候选。必须重跑下一轮，重新生成 ' + s.candidatesPerRound + ' 个候选并调用 submit_round；不得直接开始写文章。'
    if (s.state === 'awaiting_selection') return '本轮有 ' + s.offer.length + ' 个可提供的候选。先向用户展示每个候选的主旨/论点、一句话角度、评分、警告（证据<3/伪创新必须显著警告）及自定义选项，等待用户选择；调用 select 记录选择前不得撰写正文。'
    if (s.state === 'awaiting_relax_consent') return '已连续5轮没有合格候选。现在必须询问用户：是否同意降低要求、提高发散性，并明确告知可在不合格候选中选择或自定义。用户同意→调用 relax agree=true；不同意→调用 relax agree=false 继续5轮。'
    if (s.state === 'exhausted') return '已用完允许的全部轮次仍无合格候选。立即向用户提交失败报告（已试轮次、各轮主要否决原因、风险与可选下一步），停止；不得输出文章，也不得继续无限重跑。'
    return ''
  }
  relax(sessionId, agree) {
    const s = this.get(sessionId)
    if (s.state !== 'awaiting_relax_consent') throw new Error('当前不在放宽确认阶段。')
    if (typeof agree !== 'boolean') throw new Error('relax 需要 agree=true（同意放宽）或 false（不同意并续跑5轮）。')
    s.revision++
    if (agree) {
      s.relaxed = true; s.state = 'relaxed_offer'; s.offer = clone(s.lastRound.candidates.filter(e => e.candidateId || e.thesis !== '（未提供主旨，无效候选）')); s.relaxedOffer = true
      if (s.offer.length === 0) { s.state = 'exhausted'; return { ...this.view(s), nextAction: 'report_failure', message: '上一轮候选缺少可展示的主旨。只能如实报告失败或询问用户提供自定义主旨；不得编造。' } }
      return { ...this.view(s), offeredCandidates: clone(s.offer), nextAction: 'ask_user_select_relaxed', message: '用户已同意降低要求、提高发散性。以下是放宽门槛后仍不合格的候选（总评门槛 ' + s.relaxPassAverage + '/5，硬边界仍不得为0；证据<3或创新<3的警告继续保留）。请展示全部候选及不合格原因/警告，并再次询问用户选择其中一个或自定义主旨/论点，等待答复后调用 select。不得把不合格候选说成合格。' }
    }
    s.roundsLimit = Math.min(s.maxRounds, s.round + 5); s.state = 'collecting'; s.offer = []
    return { ...this.view(s), nextAction: 'continue_five_rounds', message: '用户不同意放宽。继续生成候选：还可再试 ' + (s.roundsLimit - s.round) + ' 轮（总轮次上限 ' + s.roundsLimit + '）。全部仍失败后必须停止并报告。' }
  }
  select(sessionId, { choiceIndex, customThesis } = {}) {
    const s = this.get(sessionId)
    if (!['awaiting_selection', 'relaxed_offer'].includes(s.state)) throw new Error('当前不能选择主旨：尚未得到可提供候选，或已经选择。')
    const custom = typeof customThesis === 'string' ? customThesis.trim() : ''
    let selected
    if (custom !== '') selected = { ref: 'custom', custom: true, thesis: custom, angle: '用户自定义主旨或论点', qualified: false, warnings: ['自定义主旨未经偏离度门槛测试；由用户选择并自行承担偏离风险。'] }
    else {
      if (!Number.isInteger(Number(choiceIndex)) || Number(choiceIndex) < 1 || Number(choiceIndex) > s.offer.length) throw new Error('choiceIndex 必须是从1开始的候选序号（1–' + s.offer.length + '），或传 customThesis。')
      const chosen = s.offer[Number(choiceIndex) - 1]
      selected = { ref: chosen.ref, custom: false, thesis: chosen.thesis, angle: chosen.angle, qualified: chosen.passed === true && !s.relaxedOffer, passedUnderRelaxation: s.relaxedOffer && chosen.passed === true, scores: chosen.scores, total: chosen.total, percent: chosen.percent, warnings: chosen.warnings, pseudoInnovation: chosen.pseudoInnovation }
    }
    if (s.relaxedOffer && !selected.custom) selected.warning = '该候选是在用户同意放宽后提供的不合格选项；请保留其不合格原因与警告。'
    s.selected = selected; s.state = 'selected'; s.revision++
    return { ...this.view(s), nextAction: 'write_then_rollback', message: '已记录用户选择的主旨/论点。现在按所选主旨与当前任务设置撰写完整文章；完成后必须调用 literature_innovation action=rollback 对全文回滚评分。红灯须按建议修订并复评；绿灯或黄灯才可交付（黄灯需附低分项警告）。' }
  }
  recordRollback(sessionId, result) {
    const s = this.get(sessionId)
    if (!s.selected) throw new Error('尚未由用户选定主旨/论点，不能进入回滚评分。')
    s.lastRollback = clone(result); s.rollbackAttempts++; s.rollbackHistory.push({ attempt: s.rollbackAttempts, at: this.now().toISOString(), total: result.total, verdict: result.verdict, redlineTriggers: clone(result.redlineTriggers || []), warnings: clone(result.warnings || []), dimensions: clone(result.dimensions || []) }); s.revision++
    if (result.verdict === 'red') s.state = 'needs_revision'
    else { s.state = 'ready_to_output' }
    return this.view(s)
  }
  finalize(sessionId, finalText) {
    const s = this.get(sessionId)
    if (!s.selected) throw new Error('尚未选定主旨/论点，不能交付。')
    if (!s.lastRollback) throw new Error('尚未完成回滚评分，不能交付。')
    if (!['ready_to_output', 'delivered'].includes(s.state)) throw new Error('最后一次回滚评分为红灯，未达标；必须修订并重新评分后才能输出。')
    const rb = s.lastRollback
    const ai = assessText(finalText)
    const lines = ['## 质量与风险说明（非正文）', '', '> 以下为交付附带说明，不属于文章正文。', '', '### 最后一次回滚评分', '', '- 结论：' + (rb.verdict === 'green' ? '绿灯（通过）' : '黄灯（按用户确认口径可输出，附低分项警告）'), '- 总分：' + rb.total + '/100', ...rb.dimensions.map(d => '- ' + d.label + '维度：' + d.score + '/100'), '- 红线触发：' + (rb.redlineTriggers.length === 0 ? '无' : rb.redlineTriggers.join('；')), '- 评分依据：各指标得分及证据位置以本次回滚评分记录为准。']
    if (rb.warnings && rb.warnings.length > 0) lines.push('', '### 回滚低分与警告', '', ...rb.warnings.map(w => '- ' + w))
    lines.push('', '### 风险提示', '', '- ' + INNOVATION_RISK_NOTICE, '- 创新观点须由用户核对事实、政策依据与适用边界；不得把候选角度当作已核实结论。')
    if (s.relaxedOffer) lines.push('- 本次最终选择发生在用户同意降低要求之后，候选可能不合格或偏离原要求，请自行承担风险。')
    if (s.selected.warnings && s.selected.warnings.length > 0) {
      lines.push('', '### 所选主旨的警告', '')
      for (const w of s.selected.warnings) lines.push('- ' + w)
    }
    lines.push('', '### AI率（交付时）', '', '- 本次附件评估：约 ' + ai.score + '%（' + ai.level + '；' + ai.confidence + '）。' + ai.disclaimer + '。', '- 该数值只反映本地可解释文本特征，不是知网、维普、Turnitin 等任何第三方官方检测，不保证第三方结果；正式提交前请人工复核。')
    const appendix = lines.join('\n')
    const finalMarkdown = String(finalText || '').replace(/\s+$/, '') + '\n\n---\n\n' + appendix + '\n'
    s.state = 'delivered'; s.finalMarkdown = finalMarkdown; s.revision++
    return { sessionId: s.id, ok: true, verdict: rb.verdict, rollback: clone(rb), selected: clone(s.selected), ai: { score: ai.score, level: ai.level, confidence: ai.confidence, disclaimer: ai.disclaimer, reasons: ai.reasons }, riskNotice: INNOVATION_RISK_NOTICE, appendix, finalMarkdown, message: '回滚最新结果不是红灯，可交付。默认导出时把 finalMarkdown 完整传给 literature_document，并传 innovationSessionId；对话中附简版最后一次回滚评分、风险提示与AI率。' }
  }
}
/** 回滚评分表：18指标、三档通过线、红线与证据约束。 */
export const ROLLBACK_DIMENSIONS = Object.freeze([
  { key: 'theme', label: '主题', weight: 0.4, indicators: [
    { key: 'coreQuestion', label: '核心问题回应', weight: 25 },
    { key: 'thesisConsistency', label: '中心论点一致性', weight: 20 },
    { key: 'evidenceService', label: '论据服务性', weight: 20 },
    { key: 'innovationConstraint', label: '创新角度约束', weight: 15 },
    { key: 'conclusionLanding', label: '结论落点', weight: 20 },
  ] },
  { key: 'audience', label: '受众', weight: 0.3, indicators: [
    { key: 'identification', label: '第一受众识别', weight: 20 },
    { key: 'concerns', label: '关心点覆盖', weight: 20 },
    { key: 'actionMatch', label: '读后动作匹配', weight: 20 },
    { key: 'toneDetail', label: '语气详略', weight: 15 },
    { key: 'interfaceResponsibility', label: '接口责任信息', weight: 15 },
    { key: 'ambiguityControl', label: '歧义控制', weight: 10 },
  ] },
  { key: 'scene', label: '场景', weight: 0.3, indicators: [
    { key: 'genreFit', label: '文种体裁匹配', weight: 20 },
    { key: 'formality', label: '场合正式度', weight: 15 },
    { key: 'channelFit', label: '传播渠道适配', weight: 15 },
    { key: 'archivalTrace', label: '留痕归档要素', weight: 15 },
    { key: 'processDeadline', label: '流程节点与时限', weight: 15 },
    { key: 'formatCompleteness', label: '格式要素齐全', weight: 10 },
    { key: 'complianceTone', label: '口径合规', weight: 10 },
  ] },
])
export const ROLLBACK_REDLINES = Object.freeze({
  wrongQuestion: { dimension: 'theme', label: '主题回答错问题' },
  offTopicConclusion: { dimension: 'theme', label: '核心结论与问题无关或偷换题目' },
  fabricatedFact: { dimension: 'theme', label: '编造事实、数据或政策依据' },
  unauthorizedPromise: { dimension: 'theme', label: '越权承诺' },
  wrongAudience: { dimension: 'audience', label: '受众完全错位' },
  missingKeyAction: { dimension: 'audience', label: '关键读后动作缺失' },
  internalLeak: { dimension: 'audience', label: '泄露内部未公开口径' },
  wrongGenre: { dimension: 'scene', label: '文种错误影响办理流程' },
  informalOfficial: { dimension: 'scene', label: '正式公文或对外材料使用口语化表达' },
  seriousArchiveLoss: { dimension: 'scene', label: '归档要素严重缺失' },
  complianceViolation: { dimension: 'scene', label: '违反合规、保密或审批要求' },
})
export const ROLLBACK_PROFILES = Object.freeze({
  strict: { label: '严格场景', total: 88, theme: 88, audience: 85, scene: 85 },
  standard: { label: '常规场景', total: 85, theme: 85, audience: 80, scene: 80 },
  relaxed: { label: '内部日常宽线', total: 80, theme: 75, audience: 75, scene: 75 },
})
/** 从场合/文种推断建议档位；也允许显式传 profile 覆盖。 */
export function suggestRollbackProfile(context = {}) {
  const text = [context.genre, context.occasion, context.useScene, context.audience, context.purpose].filter(Boolean).join(' ')
  if (/正式公文|对外发布|审计归档|归档审计|对外公共|公告|新闻稿|请示|批复|制度|办法|客户函/.test(text)) return 'strict'
  if (/日常办公|线上协作|内部|邮件|群通知|便签|周报|交接|催办/.test(text)) return 'relaxed'
  return 'standard'
}
/** 对18指标与证据、红线进行确定性评分。scores: {indicator:{score:0..5,evidence:'段落/位置+原文依据'}}。 */
export function scoreRollback(input = {}) {
  const errors = []
  const warnings = []
  const profileKey = input.profile || suggestRollbackProfile(input.context || {})
  if (!ROLLBACK_PROFILES[profileKey]) errors.push('未知回滚场景档位：' + profileKey)
  const scores = input.scores && typeof input.scores === 'object' ? input.scores : {}
  const redInput = Array.isArray(input.redlines) ? input.redlines : []
  const redlineTriggers = []
  for (const r of redInput) {
    const code = typeof r === 'string' ? r : r?.code
    const info = ROLLBACK_REDLINES[code]
    if (!info) { errors.push('未知红线代码：' + String(code)); continue }
    const evidence = typeof r === 'object' && r ? String(r.evidence ?? '').trim() : ''
    if (typeof r === 'string' || evidence === '') { errors.push('红线 ' + code + ' 必须提供触发证据'); continue }
    redlineTriggers.push(info.label + '（' + evidence + '）')
  }
  const dimensions = []
  for (const dim of ROLLBACK_DIMENSIONS) {
    let weighted = 0
    const details = []
    for (const ind of dim.indicators) {
      const entry = scores[ind.key]
      const score = entry && typeof entry === 'object' ? entry.score : undefined
      const evidence = entry && typeof entry === 'object' ? String(entry.evidence ?? '').trim() : ''
      if (!Number.isFinite(score) || !Number.isInteger(score) || score < 0 || score > 5) { errors.push(dim.label + '·' + ind.label + '（' + ind.key + '）必须给0–5整数分'); continue }
      if (evidence === '') errors.push(ind.key + ' 缺少证据段落/位置；无证据不得给分（更不得高于3分）')
      const evidenceMissing = /^(无|暂无|没有|未提供|不详|无法定位|缺失)$/.test(evidence)
      if ((evidence === '' || evidenceMissing) && score > 3) errors.push(ind.key + ' 无证据时不得高于3分，当前 ' + score + ' 分')
      if (score <= 3) warnings.push(dim.label + '·' + ind.label + '：' + score + '/5，建议加强并给出可定位证据。')
      weighted += score / 5 * ind.weight
      details.push({ key: ind.key, label: ind.label, score, weight: ind.weight, evidence })
    }
    dimensions.push({ key: dim.key, label: dim.label, weight: dim.weight, score: round2(weighted), indicators: details })
  }
  const compliance = scores.complianceTone?.score
  if (compliance === 0 && !redlineTriggers.some(t => t.startsWith(ROLLBACK_REDLINES.complianceViolation.label))) redlineTriggers.push(ROLLBACK_REDLINES.complianceViolation.label + '（口径合规指标为0分）')
  if (errors.length > 0) return { ok: false, errors, warnings, redlineTriggers }
  const byKey = Object.fromEntries(dimensions.map(d => [d.key, d]))
  const total = round2(byKey.theme.score * 0.4 + byKey.audience.score * 0.3 + byKey.scene.score * 0.3)
  const profile = ROLLBACK_PROFILES[profileKey]
  const meetsGreen = redlineTriggers.length === 0 && total >= profile.total && byKey.theme.score >= profile.theme && byKey.audience.score >= profile.audience && byKey.scene.score >= profile.scene
  const red = redlineTriggers.length > 0 || total < 75 || dimensions.some(d => d.score < 70)
  const verdict = meetsGreen ? 'green' : red ? 'red' : 'yellow'
  const low = dimensions.filter(d => d.score < 80).map(d => d.label + '（' + d.score + '）')
  if (verdict === 'yellow') warnings.push('黄灯：' + (low.length ? '低分维度：' + low.join('、') + '。' : '未达到绿灯线但未触红线。') + '按用户确认口径可修改低分项复评；如交付必须附本评分、低分项和风险提示。')
  if (verdict === 'red') warnings.push(redlineTriggers.length ? '红灯：触发红线，必须回滚重写或放弃当前角度，不得输出成稿。' : '红灯：总分低于75或任一维度低于70，必须回滚重写低分部分并重新评分，不得输出成稿。')
  return {
    ok: true, profile: profileKey, profileLabel: profile.label, thresholds: profile, total, verdict, pass: verdict !== 'red', dimensions,
    redlineTriggers, warnings, evidenceCount: dimensions.reduce((n, d) => n + d.indicators.filter(i => i.evidence !== '').length, 0),
    instructions: verdict === 'green' ? '绿灯：达标，可按规则输出。' : verdict === 'yellow' ? '黄灯：可按用户选择输出，但必须附最后一次回滚评分、低分项警告、偏离风险与AI率；也可先修订低分项再复评。' : '红灯：禁止输出成稿。按红线/低分项回滚修订（调整角度、补证、改文种或恢复常规稳妥论点），然后重新调用评分。',
  }
}
export function formatInnovationKit() {
  return ['【角度创新任务卡】', ...Object.entries(INNOVATION_TASK_CARD).map(([k, v]) => '- ' + ({ coreQuestion: '核心问题', primaryAudience: '第一受众及读后动作', occasionAndGenre: '使用场合与文种', mustInclude: '必须包含', forbidden: '禁止', innovationBudget: '创新预算' }[k] || k) + '：' + v), '', '【角度工作台】每个候选必须填写：' + WORKBENCH_FIELDS.join('；') + '。改变的维度只能是：' + ANGLE_DIMENSIONS.join('、') + '，最多3个。', '', '【偏离度评分器】每维0–5整数：', ...DEVIATION_DIMENSIONS.map(d => '- ' + d.label + '（' + d.key + '）：' + d.question + '；低分表现：' + d.low), '', '【硬门槛】总分=7维平均；满分35，总评低于70%否决；硬边界固定为主题相关性、合规风险两项，任一为0否决（不得经配置移除）；证据支撑<3警告仍可提供；创新有效性<3判为伪创新、警告仍可提供；最多改变3个角度维度。'].join('\n')
}
