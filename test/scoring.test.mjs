// 0.4.1 评分代码化：五维确定性算术、红线否决、会话统计、多引擎汇总与 Excel 导出。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  FIVE_DIMENSIONS, FIVE_REDLINES, FIVE_PASS_SCORE, ScoreManager, scoreFiveDimensions, summarizeFiveRecords,
  getScoringCatalog, formatScoringRules, collectScoringStatistics, buildScoringWorkbook,
} from '../scoring.js'
import { InnovationManager, ROLLBACK_DIMENSIONS, scoreRollback } from '../innovation.js'
import { DataQualityManager } from '../data-quality.js'
import { mergeSettings } from '../settings.js'
import { createWorkspaceState, registerExtendedTools } from '../workspace-tools.js'
import { readTableFile } from '../table-io.js'

const NOW = '2026-03-04T05:06:07.000Z'
const fixedNow = () => new Date(NOW)

function fullScores() {
  return {
    evidence: { score: 30, evidence: '第1段：引用原始材料并逐条标注出处' },
    logic: { score: 25, evidence: '第2—3段：分论点与论据一一对应，无循环论证' },
    language: { score: 20, evidence: '全文：语句连贯，标点使用规范' },
    form: { score: 15, evidence: '全文：标题、段落、文体符合议论文要求' },
    completeness: { score: 10, evidence: '全文：五个要点均有展开，回应材料' },
  }
}

// 合计 22+14+12+7+4=59；逻辑、体例、资料完备三项得分率低于60%。
function weakScores() {
  return {
    evidence: { score: 22, evidence: '第1段：只引用了两则材料', deductionReason: '缺少数据核对，扣8分' },
    logic: { score: 14, evidence: '第2—3段：分论点与例子脱节', deductionReason: '论证跳跃、有循环论证，扣11分' },
    language: { score: 12, evidence: '全文：多处一逗到底', deductionReason: '标点误用较多，扣8分' },
    form: { score: 7, evidence: '全文：缺结尾段', deductionReason: '结构不完整，扣8分' },
    completeness: { score: 4, evidence: '全文：只回应了两个要点', deductionReason: '材料回应不全，扣6分' },
  }
}

function midScores() { // 合计 64，达到默认合格线 60，等级“合格”。
  return {
    evidence: { score: 20, evidence: '第1段：引用两则材料并注明来源', deductionReason: '证据还可以更充分，扣10分' },
    logic: { score: 18, evidence: '第2—3段：分论点清晰', deductionReason: '一处类比略牵强，扣7分' },
    language: { score: 12, evidence: '全文：语句通顺', deductionReason: '个别长句一逗到底，扣8分' },
    form: { score: 8, evidence: '全文：有标题和首尾段', deductionReason: '段落比例失衡，扣7分' },
    completeness: { score: 6, evidence: '全文：回应了材料的主要问题', deductionReason: '有一项要求只简单提及，扣4分' },
  }
}

function mountTools(state) {
  const map = new Map()
  registerExtendedTools({ tools: { register(t) { map.set(t.name, t); return () => {} } } }, () => mergeSettings({}), state)
  return { map, tool: name => map.get(name) }
}

function candidate(scores) {
  return { thesis: '以机制解释变化', angle: '从机制切入', difference: '由现象描述转为机制分析', evidenceNeeded: '原始记录与访谈', boundary: '不编造事实', risks: '可能超出材料范围', changedDimensions: ['机制'], scores }
}
const all = n => ({ topic: n, audience: n, purpose: n, genre: n, evidence: n, compliance: n, innovation: n })

function rollbackScores(score) {
  const s = {}; let i = 0
  for (const dim of ROLLBACK_DIMENSIONS) for (const ind of dim.indicators) { i++; s[ind.key] = { score, evidence: '正文第' + i + '处：可定位的评分依据' } }
  return s
}

function dataItems(score) {
  return Array.from({ length: 10 }, (_, i) => ({
    seq: i + 1, score, evidence: '源表第' + (i + 1) + '行',
    ...(score < 10 ? { deduction_reason: '依据不足：源表缺少核对记录，扣' + (10 - score) + '分' } : {}),
  }))
}

test('五维评分：满分=100优秀；缺扣分理由/证据拒绝；总分与等级确定性计算', () => {
  const full = scoreFiveDimensions({ scores: fullScores() })
  assert.equal(full.ok, true, full.errors?.join('；'))
  assert.equal(full.total, 100); assert.equal(full.maxTotal, 100); assert.equal(full.grade, '优秀')
  assert.equal(full.passed, true); assert.equal(full.vetoed, false); assert.equal(full.verdict, 'pass')
  assert.equal(full.passScore, FIVE_PASS_SCORE); assert.equal(full.dimensions.length, 5)
  assert.deepEqual(full.lowDimensions, []); assert.deepEqual(full.warnings, []); assert.deepEqual(full.redlines, [])
  assert.equal(full.engine, 'deterministic-arithmetic-v1')

  const noReason = fullScores(); noReason.logic = { score: 24, evidence: '第2段：有一处推理跳跃' }
  const r1 = scoreFiveDimensions({ scores: noReason })
  assert.equal(r1.ok, false); assert.equal(r1.total, undefined)
  assert.ok(r1.errors.some(e => e.includes('逻辑性') && e.includes('非满分必须写扣分原因')))

  const noEvidence = fullScores(); noEvidence.evidence = { score: 20, deductionReason: '证据偏少，扣10分', evidence: '无' }
  const r2 = scoreFiveDimensions({ scores: noEvidence })
  assert.equal(r2.ok, false); assert.ok(r2.errors.some(e => e.includes('真实性／证据') && e.includes('证据')))

  // 0 分不需要正向证据，但必须写扣分理由。
  const zero = fullScores(); zero.evidence = { score: 0, deductionReason: '全文未引用任何可核查材料，扣30分', evidence: '' }
  const rz = scoreFiveDimensions({ scores: zero })
  assert.equal(rz.ok, true, rz.errors?.join('；')); assert.equal(rz.total, 70); assert.equal(rz.grade, '合格'); assert.equal(rz.passed, true)
  assert.ok(rz.lowDimensions.some(x => x.includes('真实性／证据'))); assert.ok(rz.warnings.some(w => w.includes('低分维度 真实性／证据')))

  const weak = scoreFiveDimensions({ scores: weakScores() })
  assert.equal(weak.ok, true, weak.errors?.join('；')); assert.equal(weak.total, 59); assert.equal(weak.grade, '不合格')
  assert.equal(weak.passed, false); assert.equal(weak.verdict, 'fail')
  assert.equal(weak.lowDimensions.length, 3); assert.equal(weak.warnings.length, 3)
  assert.ok(weak.lowDimensions.some(x => x.includes('逻辑性'))); assert.ok(!weak.lowDimensions.some(x => x.includes('语言')));
  assert.match(weak.instructions, /低于合格线60/)

  const mid = scoreFiveDimensions({ scores: midScores() })
  assert.equal(mid.ok, true, mid.errors?.join('；')); assert.equal(mid.total, 64); assert.equal(mid.grade, '合格'); assert.equal(mid.passed, true)
  // 自设 70 分合格线：64 分等级仍是“合格”，但不得判定通过。
  const stricter = scoreFiveDimensions({ scores: midScores(), passScore: 70 })
  assert.equal(stricter.total, 64); assert.equal(stricter.grade, '合格'); assert.equal(stricter.passScore, 70); assert.equal(stricter.passed, false)
  assert.match(stricter.instructions, /低于合格线70/)
  // 自设 55 分合格线：59 分可过自设线，但等级仍是“不合格”，两者独立。
  const looser = scoreFiveDimensions({ scores: weakScores(), passScore: 55 })
  assert.equal(looser.passed, true); assert.equal(looser.grade, '不合格')
})

test('五维评分边界：缺项/重复/未知项/越界分均报错且不产出总分', () => {
  const missing = fullScores(); delete missing.form
  const a = scoreFiveDimensions({ scores: missing })
  assert.equal(a.ok, false); assert.ok(a.errors.some(e => e.includes('体例规范')))

  const over = fullScores(); over.evidence.score = 31
  const b = scoreFiveDimensions({ scores: over })
  assert.equal(b.ok, false); assert.ok(b.errors.some(e => e.includes('真实性／证据') && e.includes('0–30')))

  const negative = fullScores(); negative.language.score = -1
  assert.equal(scoreFiveDimensions({ scores: negative }).ok, false)

  const textScore = fullScores(); textScore.logic.score = '高分'
  assert.equal(scoreFiveDimensions({ scores: textScore }).ok, false)

  const unknown = fullScores(); unknown.extra = { score: 10, evidence: '不该存在' }
  const c = scoreFiveDimensions({ scores: unknown })
  assert.equal(c.ok, false); assert.ok(c.errors.some(e => e.includes('未知评分项：extra')))

  const dup = [...FIVE_DIMENSIONS.map(d => fullScores()[d.key]), fullScores().logic]
  const d = scoreFiveDimensions({ scores: dup.map((x, i) => ({ key: FIVE_DIMENSIONS[Math.min(i, 4)].key, ...x })) })
  assert.equal(d.ok, false); assert.ok(d.errors.some(e => e.includes('重复')))

  const empty = scoreFiveDimensions({})
  assert.equal(empty.ok, false); assert.equal(empty.errors.length, 5)
  assert.equal(fullScores().logic.score, 25, '输入对象不应被评分函数修改')
})

test('五维硬否决：满分也 vetoed；未知/无证据红线拒绝；triggered=false 不触发', () => {
  const vetoed = scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'fabricatedEvidence', evidence: '第3段引用的数据在原始材料中不存在' }] })
  assert.equal(vetoed.ok, true); assert.equal(vetoed.total, 100); assert.equal(vetoed.grade, '优秀')
  assert.equal(vetoed.vetoed, true); assert.equal(vetoed.passed, false); assert.equal(vetoed.verdict, 'fail')
  assert.equal(vetoed.redlineCount, 1); assert.equal(vetoed.redlines[0].key, 'fabricatedEvidence')
  assert.equal(vetoed.redlines[0].label, FIVE_REDLINES.fabricatedEvidence.label)
  assert.match(vetoed.instructions, /硬否决/)
  // 数组与 code 字符串两种红线写法.
  const alt = scoreFiveDimensions({ scores: fullScores(), redlines: [{ key: 'plagiarism', evidence: '第4段整段照搬他人已发表文章' }] })
  assert.equal(alt.vetoed, true); assert.equal(alt.redlines[0].key, 'plagiarism')
  assert.equal(scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'offTask', evidence: '全文写的是另一个主题，未回应任务' }] }).passed, false)
  assert.equal(scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'seriousFactError', evidence: '关键年份与原文不符' }] }).passed, false)
  assert.equal(scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'illegalContent', evidence: '含泄露未公开敏感信息的段落' }] }).passed, false)
  assert.equal(vetoed.dimensions.length, 5, '红线不影响五维原始得分')

  const noEv = scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'plagiarism', evidence: '暂无' }] })
  assert.equal(noEv.ok, false); assert.ok(noEv.errors.some(e => e.includes('plagiarism') && e.includes('触发证据')))
  const unknown = scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'notARealRule', evidence: '测试' }] })
  assert.equal(unknown.ok, false); assert.ok(unknown.errors.some(e => e.includes('未知硬否决项')))
  const skipped = scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'offTask', evidence: '与事实不符', triggered: false }] })
  assert.equal(skipped.ok, true); assert.equal(skipped.vetoed, false); assert.equal(skipped.passed, true)
})

test('summarizeFiveRecords：平均/最高/最低/通过率/最新值/最弱维；空记录安全', () => {
  const empty = summarizeFiveRecords([])
  assert.equal(empty.attempts, 0); assert.equal(empty.passedCount, 0); assert.equal(empty.passRate, null)
  assert.equal(empty.averageTotal, null); assert.equal(empty.highestTotal, null); assert.equal(empty.lowestTotal, null)
  assert.equal(empty.latestTotal, null); assert.equal(empty.latestPassed, null); assert.equal(empty.latestGrade, null)
  assert.equal(empty.weakestDimension, null); assert.equal(empty.dimensionAverages.length, 5); assert.ok(empty.dimensionAverages.every(d => d.average === null))

  const full = scoreFiveDimensions({ scores: fullScores() })
  const weak = scoreFiveDimensions({ scores: weakScores() })
  const veto = scoreFiveDimensions({ scores: fullScores(), redlines: [{ code: 'seriousFactError', evidence: '关键数据与原件严重不符' }] })
  const s = summarizeFiveRecords([full, weak, veto])
  assert.equal(s.attempts, 3); assert.equal(s.passedCount, 1); assert.equal(s.passRate, 33.3)
  assert.equal(s.averageTotal, 86.33); assert.equal(s.highestTotal, 100); assert.equal(s.lowestTotal, 59)
  assert.equal(s.latestTotal, 100); assert.equal(s.latestPassed, false); assert.equal(s.latestGrade, '优秀')
  assert.equal(s.redlineTriggeredAttempts, 1); assert.equal(s.weakestDimension, 'completeness')
  const avgs = Object.fromEntries(s.dimensionAverages.map(d => [d.key, d.average]))
  assert.deepEqual(avgs, { evidence: 27.33, logic: 21.33, language: 17.33, form: 12.33, completeness: 8 })
  const logicAvg = s.dimensionAverages.find(d => d.key === 'logic')
  assert.equal(logicAvg.scorePercent, 85.3); assert.equal(logicAvg.fullMarkRate, 0.8532)
})

test('ScoreManager：会话隔离、失败不耗次数、时钟记录、低分修订后通过', () => {
  let now = Date.parse('2026-01-01T00:00:00.000Z')
  const m = new ScoreManager(() => new Date(now))
  const a = m.start({ runId: 'run-a', title: 'A稿' })
  assert.match(a.sessionId, /^sc-[0-9a-f]{8}$/); assert.equal(a.ok, true); assert.equal(a.state, 'scoring')
  assert.equal(a.passScore, 60); assert.equal(a.runId, 'run-a'); assert.equal(a.title, 'A稿'); assert.equal(a.attemptsUsed, 0)
  assert.equal(a.createdAt, '2026-01-01T00:00:00.000Z'); assert.equal(a.nextAction, 'score')
  const sid = a.sessionId

  const bad = m.score(sid, { scores: { evidence: { score: 30, evidence: '第1段' } } })
  assert.equal(bad.ok, false); assert.equal(bad.attemptConsumed, false); assert.equal(bad.attemptsUsed, 0); assert.match(bad.error, /缺少评分项/)
  assert.equal(m.get(sid).records.length, 0)
  const badVeto = m.score(sid, { scores: fullScores(), redlines: [{ code: 'plagiarism' }] })
  assert.equal(badVeto.ok, false); assert.equal(badVeto.attemptConsumed, false); assert.equal(m.get(sid).records.length, 0)

  const first = m.score(sid, { title: '初稿', scores: weakScores() })
  assert.equal(first.ok, true, first.error); assert.equal(first.attemptConsumed, true); assert.equal(first.attemptsUsed, 1)
  assert.equal(first.current.attempt, 1); assert.equal(first.current.title, '初稿'); assert.equal(first.current.at, '2026-01-01T00:00:00.000Z')
  assert.equal(first.current.total, 59); assert.equal(first.current.passed, false); assert.equal(first.state, 'scoring'); assert.equal(first.nextAction, 'revise_and_rescore')
  assert.equal(first.stats.attempts, 1); assert.equal(first.stats.passedCount, 0); assert.equal(first.stats.averageTotal, 59)
  assert.match(first.message, /不通过/)

  now += 60000
  const second = m.score(sid, { title: '修订稿', scores: fullScores() })
  assert.equal(second.ok, true, second.error); assert.equal(second.attemptsUsed, 2); assert.equal(second.current.attempt, 2)
  assert.equal(second.current.at, '2026-01-01T00:01:00.000Z'); assert.equal(second.current.total, 100); assert.equal(second.current.passed, true)
  assert.equal(second.state, 'passed'); assert.equal(second.nextAction, 'deliver'); assert.match(second.message, /通过/)
  assert.equal(second.stats.attempts, 2); assert.equal(second.stats.passedCount, 1); assert.equal(second.stats.passRate, 50)
  assert.equal(second.stats.averageTotal, 79.5); assert.equal(second.stats.highestTotal, 100); assert.equal(second.stats.lowestTotal, 59)
  assert.equal(second.stats.latestTotal, 100); assert.equal(second.stats.latestPassed, true); assert.equal(second.stats.latestGrade, '优秀');
  assert.equal(second.stats.weakestDimension, 'completeness'); assert.ok(second.stats.averageTotal !== undefined && !Number.isNaN(second.stats.averageTotal))

  const st = m.stats(sid)
  assert.equal(st.sessionId, sid); assert.equal(st.attempts, 2); assert.equal(st.passedCount, 1); assert.equal(st.records.length, 2)
  assert.deepEqual(st.records.map(r => r.title), ['初稿', '修订稿']); assert.equal(st.records[0].passed, false); assert.equal(st.records[1].passed, true)
  assert.equal(st.attemptsUsed, 2)
  assert.equal(m.exportRecords(sid).length, 2); assert.notEqual(m.exportRecords(sid), m.get(sid).records)

  // 另一会话不受影响，且可自设合格线。
  const b = m.start({ title: 'B稿', passScore: 55 })
  assert.notEqual(b.sessionId, sid); assert.equal(b.passScore, 55)
  const rb = m.score(b.sessionId, { scores: weakScores() })
  assert.equal(rb.ok, true); assert.equal(rb.current.passed, true); assert.equal(rb.nextAction, 'deliver'); assert.equal(rb.state, 'passed')
  assert.equal(m.stats(sid).attempts, 2); assert.equal(m.stats(b.sessionId).attempts, 1)
  assert.equal(m.exportRecords(b.sessionId)[0].passScore, 55)
  assert.throws(() => m.stats('sc-missing'), /不存在|过期/); assert.throws(() => m.score('sc-missing', { scores: fullScores() }), /不存在|过期/)
})

test('评分框架目录与规则文本：直接引用各引擎权重/维度，不维护第二份评分表', () => {
  const settings = mergeSettings({})
  const c = getScoringCatalog(settings)
  assert.deepEqual(Object.keys(c), ['fiveDimension', 'innovationDeviation', 'innovationRollback', 'dataQuality', 'aiRate', 'exportReadability'])
  assert.equal(c.fiveDimension.dimensions, FIVE_DIMENSIONS); assert.equal(c.fiveDimension.defaultPassScore, 60)
  assert.deepEqual(c.fiveDimension.redlines, FIVE_REDLINES); assert.equal(c.fiveDimension.engine, 'arithmetic')
  assert.equal(c.innovationDeviation.dimensions.length, 7); assert.equal(c.innovationRollback.dimensions, ROLLBACK_DIMENSIONS)
  assert.equal(c.innovationRollback.engine, 'weighted-arithmetic'); assert.equal(Object.keys(c.dataQuality.taskTypes).length, 4)
  assert.equal(c.dataQuality.defaultPassScore, settings.infoData.passScore)
  assert.equal(c.dataQuality.defaultMaxAttempts, settings.infoData.maxAttempts)
  assert.match(c.aiRate.note, /不计入.*总分/)
  assert.equal(c.aiRate.engine, 'heuristic-not-scoring-verdict')
  const rules = formatScoringRules(settings)
  for (const s of ['五维质量评分', '真实性／证据', '逻辑性', '体例规范', '资料完备性', '角度创新·候选偏离度', '角度创新·成稿回滚', '主题', '受众', '场景', '信息与数据整理质量评分', '评分统计', '不计入质量评分总分']) assert.ok(rules.includes(s), '规则文本缺少：' + s)
  assert.ok(rules.includes('各维0–5整数') || rules.includes('7维0–5整数'))
  assert.ok(c.innovationDeviation.scale.includes('35'))
})

test('literature_scoring 工具：rules/start/score/status/stats/export 端到端 + 实际回读 Excel', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-scoring-'))
  try {
    const state = createWorkspaceState(fixedNow)
    const m = mountTools(state)
    assert.ok(m.map.has('literature_scoring')); const tool = m.tool('literature_scoring')
    assert.equal(tool.parameters.properties.action.enum.includes('score'), true); assert.equal(tool.parameters.additionalProperties, false)
    const exec = { agent: { session: { cwd: tmp }, ctx: { get: key => key === 'workingDirectory' ? { get: () => tmp } : undefined } } }

    const rules = await tool.execute({ action: 'rules' }, exec)
    assert.equal(rules.ok, true, rules.error); assert.ok(rules.catalog.fiveDimension); assert.ok(rules.markdown.includes('五维质量评分')); assert.equal(rules.summary, rules.markdown)

    const started = await tool.execute({ action: 'start', title: '集成测试稿' }, exec)
    assert.equal(started.ok, true, started.error); assert.match(started.sessionId, /^sc-/); assert.equal(started.state, 'scoring')
    assert.match(started.summary, /五维质量评分会话已开启/)
    const sid = started.sessionId
    assert.equal((await tool.execute({ action: 'score', scores: fullScores() }, exec)).ok, false, '缺 sessionId 必须报错')

    const noReason = fullScores(); noReason.logic = { score: 24, evidence: '第2段：推理略有跳跃' }
    const invalid = await tool.execute({ action: 'score', sessionId: sid, scores: noReason }, exec)
    assert.equal(invalid.ok, false); assert.equal(invalid.attemptConsumed, false); assert.equal(invalid.attemptsUsed, 0); assert.match(invalid.error, /扣分原因/)
    const st0 = await tool.execute({ action: 'status', sessionId: sid }, exec)
    assert.equal(st0.ok, true); assert.equal(st0.attempts, 0); assert.equal(st0.passedCount, 0); assert.equal(st0.latestTotal, null); assert.match(st0.summary, /已评分 0 次/)

    const first = await tool.execute({ action: 'score', sessionId: sid, title: '初稿', scores: weakScores() }, exec)
    assert.equal(first.ok, true, first.error); assert.equal(first.current.total, 59); assert.equal(first.current.passed, false); assert.equal(first.nextAction, 'revise_and_rescore')
    assert.match(first.summary, /五维质量评分 59\/100，等级不合格，不通过/); assert.match(first.summary, /第 1 次评分/)
    const second = await tool.execute({ action: 'score', sessionId: sid, title: '修订稿', scores: fullScores() }, exec)
    assert.equal(second.ok, true, second.error); assert.equal(second.current.total, 100); assert.equal(second.current.grade, '优秀'); assert.equal(second.current.passed, true); assert.equal(second.nextAction, 'deliver')
    assert.match(second.summary, /五维质量评分 100\/100，等级优秀，通过/); assert.match(second.summary, /历次平均 79\.5 分、通过率 50%/)

    const status = await tool.execute({ action: 'status', sessionId: sid }, exec)
    assert.equal(status.ok, true); assert.equal(status.attempts, 2); assert.equal(status.attemptsUsed, 2); assert.equal(status.passedCount, 1); assert.equal(status.averageTotal, 79.5)
    assert.equal(status.latestTotal, 100); assert.equal(status.latestGrade, '优秀'); assert.equal(status.records.length, 2); assert.match(status.summary, /通过 1 次/)
    assert.equal((await tool.execute({ action: 'status' }, exec)).ok, false)
    const sessionStats = await tool.execute({ action: 'stats', sessionId: sid }, exec)
    assert.equal(sessionStats.ok, true); assert.equal(sessionStats.scope, 'session'); assert.equal(sessionStats.attempts, 2); assert.equal(sessionStats.averageTotal, 79.5); assert.equal(sessionStats.passRate, 50); assert.match(sessionStats.summary, /评分 2 次/)
    const onlyFive = await tool.execute({ action: 'stats' }, exec)
    assert.equal(onlyFive.ok, true); assert.equal(onlyFive.scope, 'all'); assert.equal(onlyFive.statistics.fiveDimension.attempts, 2); assert.equal(onlyFive.statistics.innovation.candidatesEvaluated, 0); assert.equal(onlyFive.statistics.innovation.rollbackAttempts, 0); assert.equal(onlyFive.statistics.dataQuality.evaluations, 0)
    assert.equal((await tool.execute({ action: 'unknown-action' }, exec)).ok, false)
    assert.equal((await tool.execute({ action: 'score', sessionId: 'sc-missing', scores: fullScores() }, exec)).ok, false)

    // —— 写入角度创新真实流程：3 个候选（2 合格/1 不合格）+ 3 次回滚（绿/黄/红）。——
    const invSettings = mergeSettings({ innovation: { enabled: true, candidatesPerRound: 3, maxRounds: 10 } })
    const invStart = state.innovation.start({ runId: 'run-z', task: '评分统计集成', settings: invSettings }); const invSid = invStart.sessionId
    const candB = { topic: 4, audience: 4, purpose: 4, genre: 4, evidence: 2, compliance: 4, innovation: 3 } // 25/35=71.4%，合格但证据支撑低分警告
    const sub = state.innovation.submitRound(invSid, [candidate(all(4)), candidate(candB), candidate(all(3))])
    assert.equal(sub.evaluation.round, 1); assert.equal(sub.evaluation.evaluated.length, 3); assert.equal(sub.evaluation.qualified.length, 2)
    assert.equal(sub.state, 'awaiting_selection')
    assert.equal(state.innovation.select(invSid, { choiceIndex: 1 }).state, 'selected')
    const green = scoreRollback({ profile: 'standard', scores: rollbackScores(5) }); assert.equal(green.ok, true, green.errors?.join('；')); assert.equal(green.verdict, 'green'); assert.equal(green.total, 100)
    const yellow = scoreRollback({ profile: 'standard', scores: rollbackScores(4) }); assert.equal(yellow.ok, true, yellow.errors?.join('；')); assert.equal(yellow.verdict, 'yellow'); assert.equal(yellow.total, 80)
    const red = scoreRollback({ profile: 'standard', scores: rollbackScores(5), redlines: [{ code: 'fabricatedFact', evidence: '测试数据：文中引用的数字无法溯源' }] }); assert.equal(red.ok, true, red.errors?.join('；')); assert.equal(red.verdict, 'red'); assert.equal(red.total, 100)
    state.innovation.recordRollback(invSid, green); state.innovation.recordRollback(invSid, yellow); const redView = state.innovation.recordRollback(invSid, red)
    assert.equal(redView.state, 'needs_revision')
    assert.deepEqual(state.innovation.get(invSid).candidateHistory.map(c => c.ref), ['1-1', '1-2', '1-3'])
    assert.equal(state.innovation.get(invSid).candidateHistory[1].warnings.length, 1)

    // —— 写入数据质量真实流程：1 轮 2 类，一类过线、一类未过线。——
    const dqStart = state.data.start({ runId: 'run-d' }); const dqSid = dqStart.sessionId
    const dq = state.data.score(dqSid, { results: [{ dataType: 'query', scores: dataItems(10) }, { dataType: 'report', scores: dataItems(7) }] })
    assert.equal(dq.ok, true, dq.error); assert.equal(dq.attemptsUsed, 1); assert.equal(dq.current.averageScore, 85); assert.equal(dq.current.averagePassed, false); assert.equal(dq.nextAction, 'rerun_failed_parts')

    const stats = await tool.execute({ action: 'stats' }, exec)
    assert.equal(stats.ok, true, stats.error); assert.equal(stats.scope, 'all')
    assert.match(stats.summary, /五维评分 2 次（平均 79\.5，通过 1 次）/)
    assert.match(stats.summary, /角度创新候选 3 个、回滚 3 次/)
    assert.match(stats.summary, /数据质量评估 2 条/);
    const stt = stats.statistics
    assert.equal(stt.fiveDimension.sessions, 1); assert.equal(stt.fiveDimension.attempts, 2); assert.equal(stt.fiveDimension.passedCount, 1); assert.equal(stt.fiveDimension.passRate, 50); assert.equal(stt.fiveDimension.averageTotal, 79.5); assert.equal(stt.fiveDimension.highestTotal, 100); assert.equal(stt.fiveDimension.lowestTotal, 59); assert.equal(stt.fiveDimension.latestTotal, 100); assert.equal(stt.fiveDimension.weakestDimension, 'completeness')
    const iv = stt.innovation
    assert.equal(iv.sessions, 1); assert.equal(iv.rounds, 1); assert.equal(iv.candidatesEvaluated, 3); assert.equal(iv.candidatesPassed, 2)
    assert.equal(iv.candidatePassRate, 66.7); assert.equal(iv.candidateAverageTotal, 24.67); assert.equal(iv.candidateAveragePercent, 70.5)
    assert.deepEqual(iv.candidateDimensionAverages, { topic: 3.67, audience: 3.67, purpose: 3.67, genre: 3.67, evidence: 3, compliance: 3.67, innovation: 3.33 })
    assert.equal(iv.rollbackAttempts, 3); assert.deepEqual(iv.rollbackVerdicts, { green: 1, yellow: 1, red: 1 }); assert.equal(iv.averageRollbackTotal, 93.33)
    assert.deepEqual(iv.rollbackDimensionAverages, { theme: 93.33, audience: 93.33, scene: 93.33 })
    const dqStats = stt.dataQuality
    assert.equal(dqStats.sessions, 1); assert.equal(dqStats.attempts, 1); assert.equal(dqStats.evaluations, 2); assert.equal(dqStats.passedEvaluations, 1); assert.equal(dqStats.averageScore, 85)
    assert.equal(dqStats.taskTypes.length, 2)
    const byType = Object.fromEntries(dqStats.taskTypes.map(t => [t.dataType, t]))
    assert.equal(byType.query.evaluations, 1); assert.equal(byType.query.passed, 1); assert.equal(byType.query.averageScore, 100); assert.equal(byType.query.highest, 100); assert.equal(byType.query.lowest, 100); assert.equal(byType.query.itemAverages.length, 10); assert.ok(byType.query.itemAverages.every(x => x.average === 10))
    assert.equal(byType.report.evaluations, 1); assert.equal(byType.report.passed, 0); assert.equal(byType.report.averageScore, 70); assert.equal(byType.report.highest, 70); assert.equal(byType.report.lowest, 70); assert.equal(byType.report.itemAverages.length, 10); assert.ok(byType.report.itemAverages.every(x => x.average === 7))
    assert.equal(stt.generatedAt, NOW); assert.equal(stt.sessionFilter, null)

    // 直接调用汇总/工作簿 API 与工具返回一致（同源但可确认导出前统计没有丢字段）。
    const direct = collectScoringStatistics(state, {}, fixedNow)
    assert.deepEqual(direct, stt)
    const wb = buildScoringWorkbook(state, { settings: mergeSettings({}) }, fixedNow)
    assert.equal(wb.ok, true); assert.deepEqual(wb.sheets, ['评分规则', '综合统计', '五维评分记录', '五维分项明细', '创新评分记录', '数据质量记录'])
    assert.equal(wb.rowCounts['五维评分记录'], 2); assert.equal(wb.rowCounts['五维分项明细'], 10); assert.equal(wb.rowCounts['创新评分记录'], 6); assert.equal(wb.rowCounts['数据质量记录'], 2)
    assert.ok(wb.rowCounts['评分规则'] > 30); assert.ok(wb.rowCounts['综合统计'] > 20)

    const exported = await tool.execute({ action: 'export', outputDir: '交付', fileName: '评分统计' }, exec)
    assert.equal(exported.ok, true, exported.error); assert.equal(exported.output.format, 'xlsx'); assert.equal(exported.compatibility.status, 'pass')
    assert.equal(exported.output.path, join(tmp, '交付', '评分统计.xlsx'))
    assert.deepEqual(exported.sheets, wb.sheets); assert.deepEqual(exported.rowCounts, wb.rowCounts)
    assert.equal(exported.output.bytes > 1000, true)

    const parsed = await readTableFile(exported.output.path)
    assert.deepEqual(parsed.tables.map(t => t.name), wb.sheets)
    for (const t of parsed.tables) assert.equal(t.rows.length - 1, wb.rowCounts[t.name], t.name + ' 实际行数应与 rowCounts 一致')
    const rowsOf = name => parsed.tables.find(t => t.name === name).rows

    const ruleRows = rowsOf('评分规则')
    assert.deepEqual(ruleRows[0], ['评分框架', '项目/维度', '满分或权重', '说明'])
    const ruleText = ruleRows.map(r => r.join('|')).join('\n')
    for (const dim of FIVE_DIMENSIONS) assert.ok(ruleText.includes(dim.label + '（' + dim.key + '）'), '规则表缺五维：' + dim.label)
    for (const k of Object.keys(FIVE_REDLINES)) assert.ok(ruleText.includes('五维硬否决|' + k + '|一票否决'), '规则表缺红线：' + k)
    assert.ok(ruleText.includes('创新回滚·主题')); assert.ok(ruleText.includes('创新偏离度')); assert.ok(ruleText.includes('数据质量'))

    const sumRows = rowsOf('综合统计'); assert.deepEqual(sumRows[0], ['评分系统', '统计项', '数值'])
    const sum = (sys, item) => { const r = sumRows.find(x => x[0] === sys && x[1] === item); assert.ok(r, '综合统计缺：' + sys + '/' + item); return r[2] }
    assert.equal(String(sum('角度创新·统计', '已评候选数')), '3'); assert.equal(String(sum('角度创新·统计', '合格候选数')), '2'); assert.equal(String(sum('角度创新·统计', '候选通过率%')), '66.7'); assert.equal(String(sum('角度创新·统计', '候选平均总分/35')), '24.67'); assert.equal(String(sum('角度创新·统计', '候选平均百分比%')), '70.5')
    assert.equal(String(sum('角度创新·统计', '绿灯次数')), '1'); assert.equal(String(sum('角度创新·统计', '黄灯次数')), '1'); assert.equal(String(sum('角度创新·统计', '红灯次数')), '1'); assert.equal(String(sum('角度创新·统计', '回滚评分次数')), '3'); assert.equal(String(sum('角度创新·统计', '回滚平均总分')), '93.33')
    assert.equal(String(sum('角度创新·全部候选偏离度均分', '证据支撑·平均分/5')), '3'); assert.equal(String(sum('角度创新·全部候选偏离度均分', '创新有效性·平均分/5')), '3.33')
    assert.equal(String(sum('角度创新·回滚维度均分', '主题·平均分/100')), '93.33'); assert.equal(String(sum('角度创新·回滚维度均分', '受众·平均分/100')), '93.33'); assert.equal(String(sum('角度创新·回滚维度均分', '场景·平均分/100')), '93.33')
    assert.equal(String(sum('数据质量整理', '类别评分记录数')), '2'); assert.equal(String(sum('数据质量整理', '类别平均分')), '85')
    assert.equal(String(sum('数据质量·查询统计表', '平均分')), '100'); assert.equal(String(sum('数据质量·报表整理', '平均分')), '70'); assert.equal(String(sum('数据质量·报表整理', '通过数/评估数')), '0/1')

    const attRows = rowsOf('五维评分记录'); assert.equal(attRows.length, 3)
    assert.equal(attRows[1][0], sid); assert.equal(String(attRows[1][1]), '1'); assert.equal(attRows[1][2], '初稿'); assert.equal(attRows[1][3], NOW); assert.equal(String(attRows[1][4]), '59'); assert.equal(attRows[1][5], '不合格'); assert.equal(String(attRows[1][6]), '60'); assert.equal(attRows[1][7], '不通过'); assert.equal(attRows[1][8], '否'); assert.ok(String(attRows[1][10]).includes('逻辑性')); assert.ok(String(attRows[1][11]).includes('低于合格线60'))
    assert.equal(String(attRows[2][1]), '2'); assert.equal(attRows[2][2], '修订稿'); assert.equal(String(attRows[2][4]), '100'); assert.equal(attRows[2][5], '优秀'); assert.equal(attRows[2][7], '通过'); assert.equal(attRows[2][10], '')

    const dimRows = rowsOf('五维分项明细'); assert.equal(dimRows.length, 11)
    const dimFirst = dimRows.find(r => String(r[1]) === '1' && r[2] === 'logic'); assert.ok(dimFirst)
    assert.equal(dimFirst[3], '逻辑性'); assert.equal(String(dimFirst[4]), '14'); assert.equal(String(dimFirst[5]), '25'); assert.equal(String(dimFirst[6]), '56'); assert.ok(String(dimFirst[7]).includes('分论点')); assert.ok(String(dimFirst[8]).includes('扣11分'))
    const dimSecond = dimRows.find(r => String(r[1]) === '2' && r[2] === 'logic'); assert.equal(String(dimSecond[4]), '25'); assert.equal(String(dimSecond[6]), '100'); assert.equal(String(dimSecond[8]), '')

    const invRows = rowsOf('创新评分记录'); assert.equal(invRows.length, 7)
    const candRows = invRows.filter(r => r[0] === '候选偏离度'); assert.equal(candRows.length, 3)
    assert.deepEqual(candRows.map(r => r[3]), ['1-1', '1-2', '1-3']); assert.deepEqual(candRows.map(r => String(r[4])), ['合格', '合格', '不合格'])
    assert.deepEqual(candRows.map(r => String(r[5])), ['28', '25', '21']); assert.deepEqual(candRows.map(r => String(r[6])), ['35（80%）', '35（71.43%）', '35（60%）'])
    assert.deepEqual(candRows.map(r => r[7]), ['通过', '通过', '不通过'])
    assert.ok(candRows.every(r => String(r[2]) === '1')); assert.ok(candRows.every(r => r[1] === invSid)); assert.ok(String(candRows[0][8]).includes('主题相关性=4'));
    assert.ok(String(candRows[1][8]).includes('证据支撑仅2/5'), '候选警告需写入明细表'); assert.ok(String(candRows[2][8]).includes('低于'), '不合格原因需写入明细表')
    const rbRows = invRows.filter(r => r[0] === '成稿回滚'); assert.equal(rbRows.length, 3)
    assert.deepEqual(rbRows.map(r => r[4]), ['green', 'yellow', 'red']); assert.deepEqual(rbRows.map(r => String(r[5])), ['100', '80', '100']); assert.deepEqual(rbRows.map(r => r[7]), ['green', 'yellow', 'red'])
    assert.ok(String(rbRows[0][8]).includes('主题=100')); assert.ok(String(rbRows[1][8]).includes('主题=80') && String(rbRows[1][8]).includes('场景=80')); assert.ok(String(rbRows[2][8]).includes('编造事实'))

    const dqRows = rowsOf('数据质量记录'); assert.equal(dqRows.length, 3)
    assert.equal(dqRows[1][0], dqSid); assert.equal(String(dqRows[1][1]), '1'); assert.equal(dqRows[1][2], '查询统计表'); assert.equal(String(dqRows[1][3]), '100'); assert.equal(dqRows[1][4], '优秀'); assert.equal(dqRows[1][5], '是'); assert.equal(String(dqRows[1][6]), '100'); assert.equal(String(dqRows[1][7]), '100'); assert.equal(String(dqRows[1][8]), '0')
    assert.equal(dqRows[2][2], '报表整理'); assert.equal(String(dqRows[2][3]), '70'); assert.equal(dqRows[2][4], '合格'); assert.equal(dqRows[2][5], '否'); assert.equal(String(dqRows[2][6]), '70'); assert.equal(String(dqRows[2][7]), '100'); assert.equal(String(dqRows[2][8]), '0')

    // 同名再导出自动避让，不覆盖先前文件；显式允许覆盖时才可覆盖。
    const again = await tool.execute({ action: 'export', outputDir: '交付', fileName: '评分统计' }, exec)
    assert.equal(again.ok, true, again.error); assert.notEqual(again.output.path, exported.output.path); assert.equal(again.output.path, join(tmp, '交付', '评分统计-2.xlsx')); assert.equal(again.output.overwritten, false); assert.equal(again.output.bytes > 1000, true)
    const backup = await tool.execute({ action: 'export', outputDir: tmp, fileName: '评分统计', outputPath: '交付/评分统计.xlsx', allowOverwrite: true }, exec)
    assert.equal(backup.ok, true, backup.error); assert.equal(backup.output.overwritten, true); assert.ok(backup.output.backupPath); assert.equal(backup.output.path, join(tmp, '交付', '评分统计.xlsx'))
    const stillReadable = await readTableFile(join(tmp, '交付', '评分统计.xlsx')); assert.equal(stillReadable.tables.length, 6)
    const badExport = await tool.execute({ action: 'export', outputDir: '交付', fileName: '错误格式', outputPath: '交付/错误格式.xls' }, exec)
    assert.equal(badExport.ok, false); assert.match(badExport.error, /只导出 Excel/)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('统计过滤、空状态与旧会话兼容：sessionId 仅匹配对应会话；无历史时表头仍在、均分为空', () => {
  const fresh = createWorkspaceState(fixedNow)
  const stats = collectScoringStatistics(fresh, {}, fixedNow)
  assert.equal(stats.fiveDimension.sessions, 0); assert.equal(stats.fiveDimension.attempts, 0); assert.equal(stats.fiveDimension.passRate, null); assert.equal(stats.fiveDimension.weakestDimension, null)
  assert.equal(stats.innovation.candidatesEvaluated, 0); assert.equal(stats.innovation.candidatePassRate, null); assert.equal(stats.innovation.candidateAverageTotal, null); assert.equal(stats.innovation.rollbackAttempts, 0); assert.deepEqual(stats.innovation.rollbackVerdicts, { green: 0, yellow: 0, red: 0 }); assert.equal(stats.innovation.averageRollbackTotal, null); assert.ok(Object.values(stats.innovation.candidateDimensionAverages).every(v => v === null)); assert.ok(Object.values(stats.innovation.rollbackDimensionAverages).every(v => v === null))
  assert.equal(stats.dataQuality.sessions, 0); assert.equal(stats.dataQuality.evaluations, 0); assert.equal(stats.dataQuality.averageScore, null); assert.deepEqual(stats.dataQuality.taskTypes, [])
  const emptyWb = buildScoringWorkbook(fresh, {}, fixedNow)
  assert.equal(emptyWb.ok, true); assert.equal(emptyWb.sheets.length, 6)
  assert.equal(emptyWb.rowCounts['五维评分记录'], 0); assert.equal(emptyWb.rowCounts['五维分项明细'], 0); assert.equal(emptyWb.rowCounts['数据质量记录'], 0); assert.equal(emptyWb.rowCounts['创新评分记录'], 0); assert.ok(emptyWb.rowCounts['评分规则'] > 0 && emptyWb.rowCounts['综合统计'] > 0)
  // 空数据表也必须有表头，避免导出成“无表”的工作簿。
  const emptyTables = emptyWb.sheets.map(n => ({ name: n }))
  assert.equal(emptyTables.length, 6)

  // 两个五维会话 + 两个创新会话：全量聚合为 3 次评分；按 sc 会话过滤只保留该会话，不串联其他引擎。
  let now = Date.parse('2026-02-01T00:00:00.000Z'); const state = createWorkspaceState(() => new Date(now))
  const a = state.scoring.start({ title: 'A' }).sessionId; state.scoring.score(a, { scores: fullScores() })
  now += 1000; const b = state.scoring.start({ title: 'B' }).sessionId; state.scoring.score(b, { scores: weakScores() }); state.scoring.score(b, { scores: midScores() })
  const settings = mergeSettings({ innovation: { enabled: true, candidatesPerRound: 3, maxRounds: 10 } })
  const i1 = state.innovation.start({ runId: 'r1', task: 'T1', settings }).sessionId; state.innovation.submitRound(i1, [candidate(all(4)), candidate(all(3)), candidate(all(2))]); state.innovation.select(i1, { choiceIndex: 1 });
  const green1 = scoreRollback({ profile: 'standard', scores: rollbackScores(5) })
  state.innovation.recordRollback(i1, green1)
  const i2 = state.innovation.start({ runId: 'r2', task: 'T2', settings }).sessionId; state.innovation.submitRound(i2, [candidate(all(4)), candidate(all(4)), candidate(all(3))]); const i2cands = state.innovation.get(i2).candidateHistory.length
  assert.equal(i2cands, 3)
  const aggregate = collectScoringStatistics(state, {}, () => new Date(now))
  assert.equal(aggregate.fiveDimension.sessions, 2); assert.equal(aggregate.fiveDimension.attempts, 3); assert.equal(aggregate.fiveDimension.passedCount, 2); assert.equal(aggregate.fiveDimension.averageTotal, 74.33); assert.equal(aggregate.fiveDimension.highestTotal, 100); assert.equal(aggregate.fiveDimension.lowestTotal, 59); assert.equal(aggregate.fiveDimension.passRate, 66.7)
  assert.equal(aggregate.innovation.sessions, 2); assert.equal(aggregate.innovation.rounds, 2); assert.equal(aggregate.innovation.candidatesEvaluated, 6); assert.equal(aggregate.innovation.candidatesPassed, 3); assert.equal(aggregate.innovation.candidateAverageTotal, 23.33); assert.equal(aggregate.innovation.candidatePassRate, 50); assert.equal(aggregate.innovation.rollbackAttempts, 1); assert.deepEqual(aggregate.innovation.rollbackVerdicts, { green: 1, yellow: 0, red: 0 })
  const onlyA = collectScoringStatistics(state, { sessionId: a }, () => new Date(now))
  assert.equal(onlyA.fiveDimension.sessions, 1); assert.equal(onlyA.fiveDimension.attempts, 1); assert.equal(onlyA.fiveDimension.averageTotal, 100); assert.equal(onlyA.fiveDimension.passRate, 100)
  assert.equal(onlyA.innovation.candidatesEvaluated, 0); assert.equal(onlyA.innovation.rollbackAttempts, 0); assert.equal(onlyA.dataQuality.sessions, 0); assert.equal(onlyA.sessionFilter, a)
  const onlyI2 = collectScoringStatistics(state, { sessionId: i2 }, () => new Date(now))
  assert.equal(onlyI2.fiveDimension.attempts, 0); assert.equal(onlyI2.innovation.sessions, 1); assert.equal(onlyI2.innovation.candidatesEvaluated, 3); assert.equal(onlyI2.innovation.candidatesPassed, 2); assert.equal(onlyI2.innovation.candidateAverageTotal, 25.67); assert.equal(onlyI2.innovation.rollbackAttempts, 0); assert.equal(onlyI2.innovation.averageRollbackTotal, null)
  const wbA = buildScoringWorkbook(state, { sessionId: a }, () => new Date(now))
  assert.equal(wbA.rowCounts['五维评分记录'], 1); assert.equal(wbA.rowCounts['五维分项明细'], 5); assert.equal(wbA.rowCounts['创新评分记录'], 0); assert.equal(wbA.rowCounts['数据质量记录'], 0)
})
