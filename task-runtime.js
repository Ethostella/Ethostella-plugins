/** 并线运行快照、字数估算与逻辑模块生成状态机。 */
import { createHash, randomUUID } from 'node:crypto'
import { formatSettings } from './settings.js'
function deepFreeze(v) { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const val of Object.values(v)) deepFreeze(val) } return v }
const clone = v => JSON.parse(JSON.stringify(v))
/** 每次任务启动捕获设置并编号；后续其他任务的设置修改不会影响这个快照。 */
export class TaskRuntime {
  constructor(now = () => new Date()) { this.now = now; this.runs = new Map() }
  create({ settings, task = '', mode = 'task', kind = '' } = {}) {
    const frozen = deepFreeze(clone(settings))
    const settingsJson = JSON.stringify(frozen)
    const id = 'run-' + randomUUID().slice(0, 8)
    const record = deepFreeze({ runId: id, createdAt: this.now().toISOString(), kind, task: String(task || '').slice(0, 4000), settings: frozen, settingsText: formatSettings(frozen), settingsHash: createHash('sha256').update(settingsJson).digest('hex').slice(0, 16), schemaVersion: frozen.schemaVersion })
    this.runs.set(id, record)
    return record
  }
  get(runId) { const r = this.runs.get(runId); if (!r) throw new Error('运行快照不存在或已过期：请使用本次 literature_run 返回的 runId；不要用其他线的 runId。'); return r }
  view(record) { return { runId: record.runId, createdAt: record.createdAt, mode: record.kind, task: record.task, settingsHash: record.settingsHash, schemaVersion: record.schemaVersion, frozen: true, settings: clone(record.settings) } }
  snapshotText(record) { return ['【并线设置快照 ' + record.runId + '】', '以下为本任务启动时冻结的全部设置快照（hash ' + record.settingsHash + '，schema v' + record.schemaVersion + '；运行中其他任务修改设置不影响本快照）：', record.settingsText].join('\n') }
}
/** 大致字数：中日韩表意文字逐字计，连续拉丁字母/数字按词计；不含空白与标点。属本地估算，不等同于 Word/WPS 厂商精确计数。 */
export function countWords(text) {
  const src = String(text ?? '')
  const cjk = (src.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length
  const words = (src.match(/[A-Za-z0-9\u00c0-\u024f]+(?:[._'-][A-Za-z0-9\u00c0-\u024f]+)*/g) || []).length
  return { count: cjk + words, cjk, latinWords: words }
}
export function checkWordCount(text, writing = {}) {
  const target = Number.isFinite(Number(writing.targetWords)) ? Math.max(0, Math.round(Number(writing.targetWords))) : 0
  const tolerancePercent = Number.isFinite(Number(writing.tolerancePercent)) ? Math.max(0, Math.min(50, Number(writing.tolerancePercent))) : 10
  const measured = countWords(text)
  if (target === 0) return { limited: false, targetWords: 0, tolerancePercent, count: measured.count, breakdown: measured, withinRange: true, message: '字数目标为0：不限字数（仅报告估算字数）。' }
  // 用百分比分子计算并用极小容差抵消二进制浮点误差（如 100×1.1 得 110.00000000000001），避免边界多算 1 字。
  const min = Math.floor((target * (100 - tolerancePercent)) / 100 + 1e-9), max = Math.ceil((target * (100 + tolerancePercent)) / 100 - 1e-9)
  const withinRange = measured.count >= min && measured.count <= max
  const delta = measured.count - target
  return { limited: true, targetWords: target, tolerancePercent, minWords: min, maxWords: max, count: measured.count, breakdown: measured, delta, withinRange, message: withinRange ? '估算字数 ' + measured.count + '，落在目标 ' + target + ' 上下浮动 ' + tolerancePercent + '% 的区间 [' + min + ', ' + max + '] 内。' : '估算字数 ' + measured.count + '，' + (measured.count < min ? '低于下限 ' : '高于上限 ') + '[' + min + ', ' + max + ']（差值 ' + delta + '）。请在不改变已核实事实的前提下调整，再复测；不要凑无依据内容。' }
}
/** 逻辑模块生成：每个模块必须经用户明确批准后才允许提交下一个；全部批准才可整合。 */
export class ModuleManager {
  constructor(now = () => new Date()) { this.now = now; this.sessions = new Map() }
  start({ runId = '', task = '', title = '', settings } = {}) {
    const id = 'mod-' + randomUUID().slice(0, 8)
    const s = { id, runId, task: String(task || '').slice(0, 4000), title: String(title || '').trim(), createdAt: this.now().toISOString(), phase: 'planning', modules: [], currentIndex: null, revision: 0 }
    this.sessions.set(id, s)
    return this.view(s)
  }
  get(id) { const s = this.sessions.get(id); if (!s) throw new Error('模块生成会话不存在或已过期：请在设置选择“按逻辑模块生成”，通过 literature_run 或 literature_generation action=start 开启。'); return s }
  view(s) { return { sessionId: s.id, phase: s.phase, title: s.title, currentIndex: s.currentIndex, modules: s.modules.map((m, i) => ({ index: i + 1, title: m.title, brief: m.brief, status: m.status, feedback: m.feedback || '', wordCount: m.wordCount || 0, content: m.content || '' })), approvedCount: s.modules.filter(m => m.status === 'approved').length, total: s.modules.length, readyToIntegrate: s.phase === 'ready_to_integrate' } }
  plan(id, modules) {
    const s = this.get(id)
    if (s.phase !== 'planning') throw new Error('模块计划已锁定（已经开始生成或审阅）。如确需重排，请如实向用户说明并新建会话；不要静默改计划。')
    if (!Array.isArray(modules) || modules.length === 0) throw new Error('modules 必须是非空数组，每项包含 title（逻辑模块标题）与可选 brief（写作要点）。')
    if (modules.length > 40) throw new Error('模块数量最多40个，请合并过细模块。')
    const seen = new Set()
    s.modules = modules.map((m, i) => {
      if (!m || typeof m !== 'object' || !String(m.title || '').trim()) throw new Error('第 ' + (i + 1) + ' 个模块缺少标题 title。')
      let title = String(m.title).trim(); if (seen.has(title)) throw new Error('模块标题重复：' + title + '。请改为可区分的标题。'); seen.add(title)
      return { title, brief: String(m.brief || '').trim(), status: 'pending', content: '', feedback: '', wordCount: 0, history: [] }
    })
    s.phase = 'writing'; s.currentIndex = 0; s.revision++
    return { ...this.view(s), nextAction: 'write_current_module_then_submit', message: '模块计划已登记。请只生成第1个模块，提交供用户审阅；未获用户批准前不要生成/呈现下一个模块，更不要整合输出。' }
  }
  submit(id, { moduleIndex, content, title } = {}) {
    const s = this.get(id)
    if (s.phase !== 'writing') throw new Error(s.phase === 'awaiting_user_review' ? '上一个模块正在等待用户审阅；未获用户明确批准前不能提交下一个或重复提交。' : s.phase === 'ready_to_integrate' ? '全部模块已获批准，请直接整合输出。' : '请先登记逻辑模块计划（action=plan）。')
    if (!title && s.currentIndex === null) throw new Error('当前没有待写模块。')
    const idx = moduleIndex === undefined && title ? s.modules.findIndex(m => m.title === String(title).trim()) : (moduleIndex !== undefined ? Number(moduleIndex) - 1 : s.currentIndex)
    if (!Number.isInteger(idx) || idx < 0 || idx >= s.modules.length) throw new Error('moduleIndex 超出范围。')
    const m = s.modules[idx]
    if (idx !== s.currentIndex) throw new Error('一次只处理当前模块（第 ' + (s.currentIndex + 1) + ' 个“' + s.modules[s.currentIndex].title + '”）。请等待该模块审阅通过后再继续。')
    if (m.status === 'approved') throw new Error('该模块已经批准，不能覆盖已确认内容。')
    if (m.status === 'awaiting_review') throw new Error('该模块已提交，正在等待用户审阅；收到明确反馈后再调用 review。')
    const text = String(content ?? '')
    if (text.trim() === '') throw new Error('模块正文不能为空。')
    m.history.push({ at: this.now().toISOString(), content: text })
    m.content = text; m.wordCount = countWords(text).count; m.status = 'awaiting_review'; m.feedback = ''; s.phase = 'awaiting_user_review'; s.revision++
    return { ...this.view(s), pendingReview: { index: idx + 1, title: m.title }, nextAction: 'wait_for_user_review', message: '第 ' + (idx + 1) + ' 个模块“' + m.title + '”已提交。现在请把该模块内容（或完整保存路径）呈现给用户审阅，并询问是否批准继续；在用户明确同意前停止后续模块生成。用户要求修改→按反馈重写后 action=submit；用户同意→action=review decision=approve。' }
  }
  review(id, { moduleIndex, decision, feedback = '' } = {}) {
    const s = this.get(id)
    if (s.phase !== 'awaiting_user_review') throw new Error('当前没有等待用户审阅的模块。')
    const idx = moduleIndex === undefined ? s.currentIndex : Number(moduleIndex) - 1
    if (idx !== s.currentIndex) throw new Error('只能审阅当前待审模块（第 ' + (s.currentIndex + 1) + ' 个）。')
    if (!['approve', 'revise', 'reject'].includes(decision)) throw new Error('decision 必须是 approve（用户批准通过）、revise（用户要求修改）或 reject（用户拒绝并要求重写）。')
    const m = s.modules[idx]
    if (m.status !== 'awaiting_review') throw new Error('该模块当前不在待审状态。')
    m.feedback = String(feedback || '').trim(); m.reviewedAt = this.now().toISOString()
    if (decision === 'approve') {
      m.status = 'approved'; s.revision++
      const next = s.modules.findIndex((x, j) => j > idx && x.status !== 'approved')
      if (next === -1) { s.phase = 'ready_to_integrate'; s.currentIndex = null; return { ...this.view(s), nextAction: 'integrate_then_export', message: '全部 ' + s.modules.length + ' 个模块均已获用户批准。现在调用 action=integrate 整合全文，再按默认 Word 规则导出；不得在整合时悄悄加入未经审阅的新事实或新模块。' } }
      s.currentIndex = next; s.phase = 'writing'
      return { ...this.view(s), nextAction: 'write_next_module', message: '用户已批准第 ' + (idx + 1) + ' 个模块。现在只生成下一个模块（第 ' + (next + 1) + ' 个“' + s.modules[next].title + '”），写入后调用 submit，再次等待用户审阅。' }
    }
    m.status = 'needs_revision'; s.phase = 'writing'; s.revision++
    return { ...this.view(s), nextAction: 'revise_current_module', message: '用户未批准第 ' + (idx + 1) + ' 个模块（' + (decision === 'reject' ? '拒绝，需重写' : '要求修改') + '）。反馈：' + (m.feedback || '（用户未补充，请先询问具体修改点）') + '。仅修改该模块，完成后重新 submit 等用户审阅；不要继续下一模块。' }
  }
  integrate(id) {
    const s = this.get(id)
    if (s.phase !== 'ready_to_integrate') throw new Error('尚有模块未获用户批准，不能整合输出。当前进度 ' + s.modules.filter(m => m.status === 'approved').length + '/' + s.modules.length + '。')
    const lines = []
    if (s.title) lines.push('# ' + s.title, '')
    for (const m of s.modules) {
      const body = m.content.trim()
      if (!/^#{1,6}\s/.test(body)) lines.push('## ' + m.title, '')
      else if (s.title) lines.push('## ' + m.title, '')
      lines.push(body, '')
    }
    const finalMarkdown = lines.join('\n').replace(/\s+$/, '') + '\n'
    s.finalMarkdown = finalMarkdown
    s.phase = 'integrated'; s.revision++
    return { ...this.view(s), finalMarkdown, wordCount: countWords(finalMarkdown).count, message: '已按用户批准的模块与顺序整合全文（保留各模块已审内容，补上标题层级）。请导出 Word（literature_document，传 moduleSessionId）并按用户要求附修改对照/AI率；对话中说明整合稿字数与任何警告。' }
  }
}
