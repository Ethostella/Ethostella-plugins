/** 信息与数据整理：四类任务各10项评分规则与数据处理文档规则的内置实现。 */
import { randomUUID } from 'node:crypto'
const items = (...pairs) => pairs.map(([label, criterion], i) => ({ seq: i + 1, key: 'i' + (i + 1), label, criterion, max: 10 }))
export const DATA_TASK_TYPES = Object.freeze({
  query: { label: '查询统计表', items: items(
    ['查询需求明确','查询对象、范围、条件、时间、统计口径清晰'],['数据来源可靠','来源系统/表/字段明确，取数权限合规'],['统计口径一致','指标定义、去重规则、时间粒度统一'],['字段完整规范','必填字段齐全，命名、格式、单位统一'],['统计逻辑正确','筛选、分组、汇总、计算逻辑无误'],['数据校验充分','总量与明细、异常值、交叉校验有记录'],['结果可追溯','保留查询条件、SQL/脚本、数据快照或版本'],['展示清晰','表头、单位、排序、筛选、备注清楚'],['时效满足','按约定时间交付，更新频率明确'],['安全合规','敏感数据脱敏、权限控制、共享范围合规']) },
  report: { label: '报表整理', items: items(
    ['模板规范','使用统一模板和指定版本'],['指标完整','核心指标、同比环比、异常说明齐全'],['数据准确','与源数据、统计表结果一致'],['口径统一','跨表、跨期统计口径一致'],['汇总校验','合计、分项、勾稽关系校验通过'],['异常标注','异常值、缺失值、口径变化有说明'],['版本清楚','版本号、日期、修订记录完整'],['可读性','层级、单位、图表、结论摘要清晰'],['按时交付','按频率和时点提交，无无故延迟'],['归档可查','文件命名、存储路径、权限、留存符合要求']) },
  minutes: { label: '纪要整理', items: items(
    ['要素完整','时间、地点、参会人、议题完整'],['议题对应','讨论要点与议题逐项对应'],['结论明确','决议或结论明确、可执行'],['行动项闭环','事项、责任人、时限、完成标准齐全'],['归纳准确','不曲解原意，不遗漏关键意见'],['术语规范','人名、职务、机构名称、专业术语准确'],['审核签发','审核人、签发或确认记录完整'],['分发范围','知悉对象、保密要求、分发范围明确'],['版本控制','版本号、修订记录、修订人清楚'],['归档可溯','附件、原始记录、归档路径可追溯']) },
  fragments: { label: '碎片化信息采集与梳理', items: items(
    ['来源记录','来源、时间、采集人、链接或凭证完整'],['去重合并','重复信息识别并合并，避免重复计数'],['分类标签','主题、对象、时间、地域、状态标签规范'],['事实观点分离','事实、推测、观点分别标注'],['可信度分级','来源可信度、交叉验证、可信等级明确'],['时间线梳理','事件时间顺序和关键节点清楚'],['关联关系','人、事、地、物、政策关联关系清晰'],['完整性检查','关键要素缺失有提示和补采记录'],['更新机制','增量更新、状态变更、责任人明确'],['合规安全','隐私、敏感信息、授权与脱敏符合要求']) },
})
export function resolveDataType(value) {
  const text = String(value ?? '').trim()
  if (DATA_TASK_TYPES[text]) return text
  for (const [key, def] of Object.entries(DATA_TASK_TYPES)) if (def.label === text) return key
  return null
}
export const DATA_DOC_RULES = Object.freeze([
  { id: 'trigger', title: '触发条件与边界', text: '收到“评分、打分、质量评估、按标准检查”且输入包含任务类型与待评材料时启用；任务类型仅限查询统计表、报表整理、纪要整理、碎片化信息采集与梳理，其他类型不支持。评分模块只评分，不替代采集、撰写、审批、归档；不改变插件其他功能。' },
  { id: 'scoring', title: '评分规则', text: '仅按对应类型10项评分项，每项满分10分，单类满分100；不增删改评分项或分值。单项可0—10分或null；不适用项填N/A并说明理由。扣分必须写“扣分原因+依据”，不得空泛；证据不足不得给满分，不得编造证据、版本、审批记录；材料不足对应项写“材料不足，无法判断”并保守评分。' },
  { id: 'calculation', title: '计算和等级', text: '总分=适用项得分合计÷适用项满分合计×100，保留1位小数；N/A不计入分母。等级90—100优秀、75—89良好、60—74合格、60以下不合格（按保留1位小数后的总分）。多类分别独立评分，跨类汇总为各类折算分算术平均；未提供某类材料写“未评估”，不强行评分。注意：等级“良好”不等同于插件自设合格线，合格线默认80分。' },
  { id: 'output', title: '输出格式', text: '评分结果使用结构化事项：feature固定为“task_quality_scoring”，包含task_type、items（每项含seq、name、max_score、score、applicable、deduction_reason、evidence）、total_score、grade、summary；不输出解释性前后缀或Markdown表格（本插件工具结果中的summary用于向用户说明）。缺少任务类型→“缺少任务类型”；缺材料→“缺少待评材料”；不支持→“不支持的评分类型”。' },
  { id: 'security', title: '隐私与安全', text: '敏感信息必须脱敏后再输出，不泄露内部未公开数据，不虚构证据、版本或审批记录。' },
])
export function gradeOf(total) { return total >= 90 ? '优秀' : total >= 75 ? '良好' : total >= 60 ? '合格' : '不合格' }
/** 计算一类评分：N/A 不计入分母；缺项/越界/无依据不静默通过。 */
export function scoreDataTask(dataType, entries) {
  const key = resolveDataType(dataType)
  if (!key) return { ok: false, error: '不支持的评分类型：“' + String(dataType ?? '') + '”。仅支持查询统计表、报表整理、纪要整理、碎片化信息采集与梳理。' }
  const def = DATA_TASK_TYPES[key]
  const list = Array.isArray(entries) ? entries : Object.entries(entries || {}).map(([name, v]) => ({ name, ...(typeof v === 'object' && v ? v : { score: v }) }))
  const errors = [], warnings = [], resultItems = []
  const byName = new Map()
  for (const e of list) {
    if (!e || typeof e !== 'object') continue
    let idx = -1
    if (Number.isInteger(e.seq) && e.seq >= 1 && e.seq <= 10) idx = e.seq - 1
    else if (Number.isInteger(e.index) && e.index >= 1 && e.index <= 10) idx = e.index - 1
    else idx = def.items.findIndex(i => i.label === e.name || i.key === e.name)
    if (idx < 0) { errors.push('未知评分项：' + (e.name || e.seq || '未命名')); continue }
    if (byName.has(idx)) { errors.push('评分项重复：' + def.items[idx].label); continue }
    byName.set(idx, e)
  }
  let earned = 0, possible = 0, applicableCount = 0
  for (let i = 0; i < def.items.length; i++) {
    const item = def.items[i], e = byName.get(i)
    if (!e) { errors.push('缺少评分项：' + item.label); continue }
    const applicable = e.applicable !== false
    const reason = String(e.deduction_reason ?? e.reason ?? '').trim()
    const evidence = String(e.evidence ?? '').trim()
    if (e.score === null || e.score === 'N/A' || applicable === false) {
      if (applicable !== false) errors.push(item.label + '：score=null 时必须 applicable=false（N/A）并说明理由')
      if (reason === '') errors.push(item.label + '：不适用项必须写理由')
      else if (!/不适用|N\/A/i.test(reason)) errors.push(item.label + '：不适用理由须明确说明为何不适用')
      if (applicable !== false) errors.push(item.label + '：不适用时必须 applicable=false')
      if (reason.length < 2) errors.push(item.label + '：不适用理由过短')
      resultItems.push({ seq: item.seq, name: item.label, max_score: 10, score: null, applicable: false, deduction_reason: reason, evidence })
      continue
    }
    if (!Number.isFinite(e.score) || e.score < 0 || e.score > 10) { errors.push(item.label + '：score 必须为0–10数字或null（不适用）'); continue }
    if (e.score < 10 && reason === '') errors.push(item.label + '：扣分必须写“扣分原因+依据”（deduction_reason）')
    if (evidence === '') {
      if (e.score === 10) errors.push(item.label + '：没有证据位置不得给满分10分；请补证或按材料不足保守评分。')
      else warnings.push(item.label + '：未填证据位置（evidence），不得编造；请补充可核查依据。')
    }
    earned += e.score; possible += 10; applicableCount++; resultItems.push({ seq: item.seq, name: item.label, max_score: 10, score: e.score, applicable: true, deduction_reason: reason, evidence })
  }
  if (errors.length > 0) return { ok: false, error: '评分输入不完整或不规范：' + errors.join('；'), errors, warnings }
  if (applicableCount === 0) return { ok: false, error: '全部评分项为N/A，无法计算总分；材料不足不能当作全部不适用。', warnings }
  const total = Math.round(earned / possible * 1000) / 10
  return { ok: true, feature: 'task_quality_scoring', dataType: def.label, dataTypeKey: key, items: resultItems, totalScore: total, rawEarned: earned, maxApplicable: possible, applicableCount, naCount: resultItems.length - applicableCount, grade: gradeOf(total), warnings }
}
export class DataQualityManager {
  constructor(now = () => new Date()) { this.now = now; this.sessions = new Map() }
  start({ runId = '', settings } = {}) {
    const policy = settings?.infoData || {}
    const id = 'dq-' + randomUUID().slice(0, 8)
    const s = { id, runId, createdAt: this.now().toISOString(), passScore: Number.isFinite(policy.passScore) ? Math.min(100, Math.max(0, policy.passScore)) : 80, maxAttempts: Number.isFinite(policy.maxAttempts) ? Math.min(3, Math.max(1, Math.floor(policy.maxAttempts))) : 3, attempts: [], state: 'scoring' }
    this.sessions.set(id, s)
    return this.view(s)
  }
  get(id) { const s = this.sessions.get(id); if (!s) throw new Error('信息与数据整理评分会话不存在或已过期。请调用 literature_run 或 literature_data_quality action=start 开启。'); return s }
  view(s) { return { sessionId: s.id, passScore: s.passScore, maxAttempts: s.maxAttempts, attemptsUsed: s.attempts.length, attempts: s.attempts.map(a => ({ attempt: a.attempt, evaluations: a.evaluations.map(e => ({ dataType: e.dataType, totalScore: e.totalScore, grade: e.grade, passed: e.totalScore >= s.passScore })), averagePassed: a.averagePassed, averageScore: a.averageScore })), state: s.state, exhausted: s.state === 'exhausted', bestAttempt: s.bestAttempt || null } }
  /** 一次评分可同时包含多类（各类独立100分，平均为总结果）；消耗1次评分机会。 */
  score(id, { results }) {
    const s = this.get(id)
    if (s.attempts.length >= s.maxAttempts) throw new Error('本会话已用完 ' + s.maxAttempts + ' 次评分机会；不得继续评分或谎称已达标，应报告未达标项目、现象与下一步。')
    if (!Array.isArray(results) || results.length === 0) throw new Error('results 必须是非空数组，每项包含 dataType 与 scores（该类10项）。')
    const evaluations = []
    for (const r of results) {
      if (!r || typeof r !== 'object') throw new Error('results 每项必须是对象。')
      const ev = scoreDataTask(r.dataType, r.scores ?? r.items)
      if (!ev.ok) return { ok: false, error: ev.error, errors: ev.errors || [ev.error], warnings: ev.warnings || [], attemptConsumed: false, ...this.view(s) }
      evaluations.push({ ...ev, passed: ev.totalScore >= s.passScore })
    }
    const averageScore = Math.round(evaluations.reduce((n, e) => n + e.totalScore, 0) / evaluations.length * 10) / 10
    const averagePassed = evaluations.every(e => e.passed)
    const attempt = s.attempts.length + 1
    const record = { attempt, evaluations, averagePassed, averageScore }
    s.attempts.push(record)
    const previousBest = s.bestAttempt
    if (!previousBest || averageScore > previousBest.averageScore) s.bestAttempt = { attempt, averageScore, records: evaluations.map(e => ({ dataType: e.dataType, totalScore: e.totalScore, grade: e.grade })) }
    if (!averagePassed && attempt >= s.maxAttempts) s.state = 'exhausted'
    const view = this.view(s)
    let nextAction, message
    if (averagePassed) { nextAction = 'continue_delivery'; message = '本次全部评分类别均达到自设合格线 ' + s.passScore + ' 分，可按要求输出，并在交付说明中如实附本次质量评分与未填证据等警告。' }
    else if (attempt < s.maxAttempts) { nextAction = 'rerun_failed_parts'; message = '本次有类别未达到 ' + s.passScore + ' 分（第 ' + attempt + '/' + s.maxAttempts + ' 次评分）。请针对未过线类别实际重做/补证后重评；已是其他数据形式的保持原形式，不要擅自改成文章或其他格式。剩余 ' + (s.maxAttempts - attempt) + ' 次评分机会。' }
    else { nextAction = 'report_below_target'; message = '已用完 ' + s.maxAttempts + ' 次评分机会，仍有类别未达到 ' + s.passScore + ' 分。停止重评分，报告未达标事实、各轮分数、最大扣分项与尚缺材料/权限；如交付应明确标注未达标，不得冒充合格。' }
    return { ok: true, ...view, current: record, nextAction, message, attemptConsumed: true }
  }
  formatRules() {
    const lines = ['【信息与数据整理内置规则】', '', '一、资料与数据处理.xlsx 四类任务各10项，每项10分；只在同类适用项内计分，不增删改。']
    for (const def of Object.values(DATA_TASK_TYPES)) { lines.push('', '◆ ' + def.label); for (const i of def.items) lines.push(i.seq + '. ' + i.label + '（10分）：' + i.criterion) }
    lines.push('', '二、数据处理.docx 评分规程（内置为规则，不依赖原附件文件路径）')
    for (const r of DATA_DOC_RULES) lines.push('- ' + r.title + '：' + r.text)
    lines.push('', '三、插件自设合格线与重跑：默认80分、最多3次评分；合格线可在设置修改。未过线时针对低分实际重跑并保持其他数据形式；到上限停止评分，如实报告未达标。')
    return lines.join('\n')
  }
}
