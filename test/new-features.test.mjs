// 0.4.0 新增能力测试：角度创新门槛与回滚、数据评分、冻结快照、模块审阅、修改对照、调研预检、导入导出门禁。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'
import { mergeSettings, DEFAULT_SETTINGS } from '../settings.js'
import { evaluateDeviationCandidate, scoreRollback, InnovationManager, ROLLBACK_DIMENSIONS, INNOVATION_RISK_NOTICE } from '../innovation.js'
import { TaskRuntime, ModuleManager, countWords, checkWordCount } from '../task-runtime.js'
import { DataQualityManager, DATA_TASK_TYPES, scoreDataTask } from '../data-quality.js'
import { createWorkspaceState, checkOoxmlCompatibility, resolveTaskSettings } from '../workspace-tools.js'
import { buildDocxFromMarkdown } from '../document-io.js'
import { buildXlsxBuffer } from '../excel-io.js'
import { readTableFile } from '../table-io.js'
import { readZip } from '../zip.js'

const TEST_STORE_DIR = join(tmpdir(), 'dsh-literature-features-' + process.pid + '-' + Date.now());
process.env.DSH_LITERATURE_SESSIONS_FILE = join(TEST_STORE_DIR, 'sessions.json');
process.on('exit', () => { try { rmSync(TEST_STORE_DIR, { recursive: true, force: true }); } catch {} });
function mount(config = {}) {
  const tools = new Map(), commands = new Map()
  const ctx = { logger: { warn() {}, info() {} }, tools: { register(t) { tools.set(t.name, t) } }, commands: { register(c) { commands.set(c.name, c) } }, skills: { registerProvider() {} }, inject(deps, cb) { cb(ctx) } }
  apply(ctx, config)
  return { tools, commands, tool: name => tools.get(name), config }
}
function sessionExec(cwd) { return { agent: { session: { cwd }, ctx: { get(name) { return name === 'workingDirectory' ? { get: () => cwd } : undefined } } } } }
function candidate(overrides = {}) {
  return { thesis: '以协同机制解释社区服务变化', angle: '从协同机制切入', difference: '从流程描述改为机制分析', evidenceNeeded: '会议记录与访谈', boundary: '不涉及敏感信息', risks: '可能超出原任务范围', changedDimensions: ['机制'], scores: { topic: 4, audience: 4, purpose: 4, genre: 4, evidence: 4, compliance: 4, innovation: 4 }, ...overrides }
}
function evidenceScores(score = 5) {
  const s = {}
  for (const dim of ROLLBACK_DIMENSIONS) for (const ind of dim.indicators) s[ind.key] = { score, evidence: '正文第' + (Object.keys(s).length + 1) + '段：可定位原文依据' }
  return s
}
const qualifiedRollback = (scores = evidenceScores(5)) => ({ profile: 'standard', scores })
function dataItems(score, evidence = '源表可定位依据') {
  return Array.from({ length: 10 }, (_, i) => ({ seq: i + 1, score, evidence, ...(score < 10 ? { deduction_reason: '具体扣分：第' + (i + 1) + '项材料不足' } : {}) }))
}
function results(dataType = 'report', score = 10) { return [{ dataType, scores: dataItems(score) }] }

test('偏离度评分：7维整数、70%否决、硬边界0否决、证据/创新低分只警告、放宽≥2.5仍守硬边界', () => {
  const base = { hardBoundaries: ['topic', 'compliance'] }
  const ok = evaluateDeviationCandidate(candidate(), base)
  assert.equal(ok.ok, true); assert.equal(ok.passed, true); assert.equal(ok.total, 28); assert.equal(ok.percent, 80); assert.deepEqual(ok.warnings, [])
  const low = evaluateDeviationCandidate(candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 3, innovation: 3 } }), base)
  assert.equal(low.ok, true); assert.equal(low.total, 21); assert.equal(low.passed, false); assert.equal(low.percent, 60)
  const hard = evaluateDeviationCandidate(candidate({ scores: { topic: 0, audience: 5, purpose: 5, genre: 5, evidence: 5, compliance: 5, innovation: 5 } }), base)
  assert.equal(hard.total, 30); assert.equal(hard.passed, false); assert.ok(hard.rejectReasons.some(x => /硬边界|主题|合规/.test(x)))
  const warn = evaluateDeviationCandidate(candidate({ scores: { topic: 5, audience: 5, purpose: 5, genre: 5, evidence: 2, compliance: 5, innovation: 2 } }), base)
  assert.equal(warn.passed, true); assert.equal(warn.total, 29); assert.equal(warn.warnings.length, 2); assert.ok(warn.warnings.some(x => /证据/.test(x))); assert.ok(warn.warnings.some(x => /伪创新/.test(x)))
  const relaxedLow = candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 2, innovation: 2 } })
  assert.equal(evaluateDeviationCandidate(relaxedLow, { ...base, relaxed: true }).passed, true, '放宽后平均19/7≥2.5可选，且保留低证据/伪创新警告')
  assert.equal(evaluateDeviationCandidate(relaxedLow, { ...base, relaxed: true }).total, 19)
  assert.equal(evaluateDeviationCandidate(candidate({ scores: { topic: 2, audience: 5, purpose: 5, genre: 5, evidence: 5, compliance: 0, innovation: 5 } }), { ...base, relaxed: true }).passed, false, '放宽后硬边界0仍否决')
  assert.equal(evaluateDeviationCandidate(candidate({ scores: { topic: 2, audience: 2, purpose: 2, genre: 2, evidence: 2, compliance: 2, innovation: 2 } }), { ...base, relaxed: true }).total, 14)
  const tooMany = evaluateDeviationCandidate(candidate({ changedDimensions: ['机制', '对象', '尺度', '时间'] }), base); assert.equal(tooMany.ok, true, '候选字段合法，评分后因创新预算超限被否决'); assert.equal(tooMany.passed, false); assert.ok(tooMany.rejectReasons.some(x => /最多3个/.test(x)))
  assert.equal(evaluateDeviationCandidate(candidate({ scores: { ...candidate().scores, topic: 6 } }), base).ok, false)
  assert.equal(evaluateDeviationCandidate(candidate({ evidenceNeeded: '' }), base).ok, false)
})

test('回滚评分：18指标、缺证据/缺扣分错误、合规红线、绿黄红三色及档位阈值', () => {
  const green = scoreRollback(qualifiedRollback())
  assert.equal(green.ok, true); assert.equal(green.verdict, 'green'); assert.equal(green.total, 100); assert.equal(green.dimensions.reduce((n, d) => n + d.indicators.length, 0), 18); assert.equal(green.evidenceCount, 18)
  const yellow = scoreRollback(qualifiedRollback(evidenceScores(4)))
  assert.equal(yellow.ok, true); assert.equal(yellow.verdict, 'yellow'); assert.equal(yellow.total, 80); assert.equal(yellow.pass, true); assert.ok(yellow.warnings.some(x => /黄灯/.test(x)))
  const red = scoreRollback(qualifiedRollback(evidenceScores(3)))
  assert.equal(red.ok, true); assert.equal(red.verdict, 'red'); assert.equal(red.total, 60); assert.equal(red.pass, false)
  const s = evidenceScores(5); s.coreQuestion = { score: 5, evidence: '' }
  const missing = scoreRollback(qualifiedRollback(s)); assert.equal(missing.ok, false); assert.ok(missing.errors.some(x => /coreQuestion|缺少证据/.test(x)))
  const s2 = evidenceScores(5); s2.complianceTone.score = 0
  const rl = scoreRollback(qualifiedRollback(s2)); assert.equal(rl.verdict, 'red'); assert.ok(rl.redlineTriggers.length >= 1); assert.equal(rl.pass, false)
  const s3 = evidenceScores(5); s3.complianceTone.score = 0; s3.complianceTone.evidence = '正文出现越权承诺表述'
  assert.equal(scoreRollback(qualifiedRollback(s3)).verdict, 'red')
  const strictish = scoreRollback({ profile: 'strict', scores: evidenceScores(5), redlines: [{ code: 'fabricatedFact', evidence: '正文第3段引用不存在的数据' }] })
  assert.equal(strictish.verdict, 'red'); assert.ok(strictish.redlineTriggers.some(x => /编造/.test(x)))
  assert.equal(scoreRollback({ profile: 'bogus', scores: evidenceScores(5) }).ok, false)
})

test('角度创新会话：每轮3候选，5轮全败询问放宽；同意后展示不合格项且选择须标明；不同意续5轮仍败只报告', () => {
  const settings = mergeSettings({ innovation: { enabled: true, candidatesPerRound: 3, maxRounds: 10, hardBoundaries: [], relaxPassAverage: 0 } })
  assert.deepEqual(settings.innovation.hardBoundaries, ['topic', 'compliance'], '配置不能移除或扩展硬边界'); assert.equal(settings.innovation.relaxPassAverage, 2.5)
  const m = new InnovationManager()
  const v = m.start({ runId: 'run-a', task: '社区治理', settings }); const sid = v.sessionId
  assert.equal(v.roundsLimit, 5); assert.equal(v.candidatesPerRound, 3); assert.equal(v.state, 'collecting')
  const bad = () => candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 3, innovation: 3 } })
  assert.throws(() => m.submitRound(sid, [bad()]), /恰好|3/)
  for (let i = 1; i <= 5; i++) { const r = m.submitRound(sid, [bad(), bad(), bad()]); assert.equal(r.evaluation.round, i); assert.equal(r.state, i < 5 ? 'collecting' : 'awaiting_relax_consent') }
  const offered = m.relax(sid, true); assert.equal(offered.state, 'relaxed_offer'); assert.ok(offered.offeredCandidates.length >= 1); assert.ok(offered.offeredCandidates.every(c => c.passed === false)); assert.equal(offered.nextAction, 'ask_user_select_relaxed')
  const chosen = m.select(sid, { choiceIndex: 1 }); assert.equal(chosen.state, 'selected'); assert.match(chosen.selected.warning, /放宽.*不合格选项/); assert.match(chosen.selected.warning, /不合格原因|警告/)
  const m2 = new InnovationManager(); const s2 = m2.start({ runId: 'run-b', task: '社区治理', settings }).sessionId
  for (let i = 1; i <= 5; i++) m2.submitRound(s2, [bad(), bad(), bad()])
  const again = m2.relax(s2, false); assert.equal(again.nextAction, 'continue_five_rounds'); assert.equal(again.roundsLimit, 10); assert.equal(again.state, 'collecting')
  let last; for (let i = 6; i <= 10; i++) last = m2.submitRound(s2, [bad(), bad(), bad()])
  assert.equal(last.state, 'exhausted'); assert.equal(last.nextAction, 'report_failure'); assert.throws(() => m2.submitRound(s2, [bad(), bad(), bad()]))
  const m3 = new InnovationManager(); const s3 = m3.start({ runId: 'run-c', task: '社区治理', settings }).sessionId
  const good = m3.submitRound(s3, [candidate(), bad(), bad()]); assert.equal(good.state, 'awaiting_selection'); assert.equal(good.nextAction, 'ask_user_select')
  const custom = m3.select(s3, { customThesis: '自定义的稳妥主旨' }); assert.equal(custom.selected.custom, true); assert.equal(custom.selected.qualified, false); assert.ok(custom.selected.warnings.length > 0)
})

test('任务设置冻结：A线后改全局不影响A；新B线读取新值；未知runId拒绝', () => {
  const state = createWorkspaceState()
  let live = { writing: { targetWords: 100, tolerancePercent: 10 }, context: { useScene: 'meeting', audience: 'executor' } }
  const a = state.runs.create({ settings: mergeSettings(live), task: 'A线任务', mode: 'task', kind: 'task' })
  live.writing.targetWords = 900; live.writing.tolerancePercent = 50; live.context.useScene = 'archive'
  const read = () => mergeSettings(live)
  assert.equal(resolveTaskSettings(state, read, a.runId).settings.writing.targetWords, 100); assert.equal(resolveTaskSettings(state, read, a.runId).settings.context.useScene, 'meeting'); assert.equal(resolveTaskSettings(state, read, a.runId).frozen, true)
  const b = state.runs.create({ settings: read(), task: 'B线任务', mode: 'task', kind: 'task' })
  assert.equal(resolveTaskSettings(state, read, b.runId).settings.writing.targetWords, 900); assert.equal(resolveTaskSettings(state, read, a.runId).settings.writing.targetWords, 100); assert.throws(() => resolveTaskSettings(state, read, 'run-missing'))
  assert.throws(() => { a.settings.writing.targetWords = 1 }, TypeError)
})

test('字数统计与大致限制：中英混合计数、默认±10%、0不限', () => {
  assert.equal(countWords('你好，world 2026！').count, 4); assert.equal(countWords('你好，world 2026！').cjk, 2)
  const c = checkWordCount('字'.repeat(90), { targetWords: 100, tolerancePercent: 10 }); assert.equal(c.withinRange, true); assert.equal(c.limited, true); assert.equal(c.minWords, 90); assert.equal(c.maxWords, 110)
  assert.equal(checkWordCount('字'.repeat(89), { targetWords: 100, tolerancePercent: 10 }).withinRange, false)
  assert.equal(checkWordCount('字'.repeat(111), { targetWords: 100, tolerancePercent: 10 }).withinRange, false)
  assert.equal(checkWordCount('任意短句', { targetWords: 0, tolerancePercent: 10 }).withinRange, true)
  assert.equal(checkWordCount('字'.repeat(15), { targetWords: 100, tolerancePercent: 0 }).maxWords, 100)
})

test('按逻辑模块生成：逐模块提交审阅、修改重提、全部批准才整合，导出门禁不可绕过', async () => {
  const settings = mergeSettings({ writing: { generationMode: 'module', targetWords: 100, tolerancePercent: 50 } })
  const mm = new ModuleManager()
  const v = mm.start({ runId: 'r', task: '调研报告', title: '社区调研', settings }); const sid = v.sessionId
  mm.plan(sid, [{ title: '现状', brief: '事实' }, { title: '建议', brief: '措施' }])
  assert.throws(() => mm.plan(sid, [{ title: '重复计划' }]), /planning|登记|计划/)
  const first = mm.submit(sid, { content: '第一模块初稿。' }); assert.equal(first.phase, 'awaiting_user_review'); assert.equal(first.pendingReview.index, 1)
  assert.throws(() => mm.submit(sid, { content: '擅自写第二块' }), /等待用户审阅|上一个模块/)
  const rev = mm.review(sid, { decision: 'revise', feedback: '补充依据' }); assert.equal(rev.phase, 'writing'); assert.equal(rev.currentIndex, 0)
  mm.submit(sid, { content: '第一模块按反馈修订。' }); mm.review(sid, { decision: 'approve' })
  assert.throws(() => mm.integrate(sid), /批准|ready|审阅/)
  mm.submit(sid, { content: '第二模块建议。' }); const second = mm.review(sid, { decision: 'approve' }); assert.equal(second.phase, 'ready_to_integrate'); assert.equal(second.currentIndex, null)
  const integrated = mm.integrate(sid); assert.equal(integrated.phase, 'integrated'); assert.match(integrated.finalMarkdown, /第一模块按反馈修订。[\s\S]*第二模块建议。/); assert.equal(integrated.finalMarkdown.indexOf('修订'), integrated.finalMarkdown.indexOf('修订'))
  const m = mount({ writing: { generationMode: 'module', targetWords: 100, tolerancePercent: 10 } }); const run = await m.tool('literature_run').execute({ task: '请写一篇社区治理调研报告', mode: 'task' }); assert.equal(run.mode, 'task')
  const gen = m.tool('literature_generation'); const runId = run.runId
  const g = await gen.execute({ action: 'start', runId, task: run.protocol.length > 0 ? '社区治理' : '' }); assert.equal(g.ok, true, g.error); const gid = g.sessionId
  assert.equal((await gen.execute({ action: 'submit', sessionId: gid, runId, content: '未登记计划就写' })).ok, false)
  assert.equal((await gen.execute({ action: 'plan', sessionId: gid, runId, modules: [{ title: '一', brief: 'a' }, { title: '二', brief: 'b' }] })).ok, true)
  const s1 = await gen.execute({ action: 'submit', sessionId: gid, runId, content: '第一块正文内容。' }); assert.equal(s1.ok, true, s1.error); assert.equal(s1.wordCountCheck.limited, true); assert.equal(s1.wordCountCheck.withinRange, false); assert.ok(s1.wordCountCheck.count < s1.wordCountCheck.minWords)
  const doc = m.tool('literature_document'); const tmp = await mkdtemp(join(tmpdir(), 'lit-module-test-')); const exec = sessionExec(tmp);
  try {
    const early = await doc.execute({ content: '第一块正文内容。', moduleSessionId: gid, runId, outputDir: '交付' }, exec); assert.equal(early.ok, false); assert.match(early.error, /尚未|未经|integrate/)
    const wrongRun = await m.tool('literature_run').execute({ task: '另一线写通知', mode: 'task' }); assert.notEqual(wrongRun.runId, runId)
    const cross = await gen.execute({ action: 'status', sessionId: gid, runId: wrongRun.runId }); assert.equal(cross.ok, false); assert.match(cross.error, /不属于本轮|跨任务/)
    assert.equal((await gen.execute({ action: 'review', sessionId: gid, runId, decision: 'approve' })).ok, true)
    assert.equal((await gen.execute({ action: 'submit', sessionId: gid, runId, content: '第二块正文内容。' })).ok, true)
    assert.equal((await gen.execute({ action: 'integrate', sessionId: gid, runId })).ok, false)
    assert.equal((await gen.execute({ action: 'review', sessionId: gid, runId, decision: 'approve' })).ok, true)
    const fin = await gen.execute({ action: 'integrate', sessionId: gid, runId }); assert.equal(fin.ok, true, fin.error); assert.match(fin.finalMarkdown, /第一块正文内容[\s\S]*第二块正文内容/)
    const spoof = await doc.execute({ content: fin.finalMarkdown + '\n偷偷追加', moduleSessionId: gid, runId, outputDir: '交付' }, exec); assert.equal(spoof.ok, false); assert.match(spoof.error, /finalMarkdown|一致/)
    const okdoc = await doc.execute({ content: fin.finalMarkdown, moduleSessionId: gid, runId, outputDir: '交付', title: '社区治理模块稿' }, exec); assert.equal(okdoc.ok, true, okdoc.error); assert.equal(okdoc.output.format, 'docx'); assert.equal(okdoc.compatibility.status, 'pass'); assert.equal(okdoc.compatibility.actualOfficeOpened, false); assert.ok(okdoc.stats.paragraphs > 0)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('信息与数据整理评分：四类各10项、证据/扣分/不适用、80分线最多3次、未过重跑、不跨run', async () => {
  assert.deepEqual(Object.keys(DATA_TASK_TYPES), ['query', 'report', 'minutes', 'fragments'])
  for (const def of Object.values(DATA_TASK_TYPES)) assert.equal(def.items.length, 10)
  const full = scoreDataTask('查询统计表', dataItems(10)); assert.equal(full.ok, true); assert.equal(full.totalScore, 100); assert.equal(full.grade, '优秀')
  const noEvidence = dataItems(10); noEvidence[0].evidence = ''; const bad1 = scoreDataTask('report', noEvidence); assert.equal(bad1.ok, false); assert.ok(bad1.errors.some(x => /证据/.test(x)))
  const noReason = dataItems(9); delete noReason[2].deduction_reason; assert.equal(scoreDataTask('report', noReason).ok, false)
  const na = dataItems(10); na[4] = { seq: 5, score: null, applicable: false, deduction_reason: '不适用：本任务无该项字段', evidence: '规则说明' }; const naR = scoreDataTask('report', na); assert.equal(naR.ok, true); assert.equal(naR.maxApplicable, 90); assert.equal(naR.totalScore, 100); assert.equal(naR.naCount, 1)
  const noReasonNa = dataItems(10); noReasonNa[4] = { seq: 5, score: null, applicable: false }; assert.equal(scoreDataTask('report', noReasonNa).ok, false)
  const allNa = dataItems(10).map((_, i) => ({ seq: i + 1, score: null, applicable: false, deduction_reason: '不适用：无' })); assert.equal(scoreDataTask('report', allNa).ok, false)
  assert.equal(scoreDataTask('不支持', dataItems(10)).ok, false)
  const m = mount({ infoData: { passScore: 80, maxAttempts: 9 } }); const run = await m.tool('literature_run').execute({ task: '请帮我整理报表数据', mode: 'auto' }); assert.equal(run.mode, 'data'); assert.match(run.protocol, /合格线 80 分，最多 3 次评分/); assert.match(run.protocol, /查询需求明确|查询统计表/)
  const t = m.tool('literature_data_quality'); const st = await t.execute({ action: 'start', runId: run.runId }); assert.equal(st.ok, true); assert.equal(st.maxAttempts, 3); assert.equal(st.passScore, 80); const sid = st.sessionId
  const invalid = await t.execute({ action: 'score', runId: run.runId, sessionId: sid, results: [{ dataType: 'report', scores: [{ seq: 1, score: 7, deduction_reason: '缺项' }] }] }); assert.equal(invalid.ok, false); assert.equal(invalid.attemptConsumed, false); assert.equal(invalid.attemptsUsed, 0)
  const first = await t.execute({ action: 'score', runId: run.runId, sessionId: sid, results: results('report', 7) }); assert.equal(first.attemptConsumed, true); assert.equal(first.current.averageScore, 70); assert.equal(first.nextAction, 'rerun_failed_parts'); assert.equal(first.attemptsUsed, 1)
  const second = await t.execute({ action: 'score', runId: run.runId, sessionId: sid, results: results('report', 9) }); assert.equal(second.current.averageScore, 90); assert.equal(second.nextAction, 'continue_delivery'); assert.equal(second.attemptsUsed, 2)
  const m2 = mount(); const run2 = await m2.tool('literature_run').execute({ task: '会议纪要整理', mode: 'data' }); const t2 = m2.tool('literature_data_quality'); const s2 = (await t2.execute({ action: 'start', runId: run2.runId })).sessionId
  const cross = await t2.execute({ action: 'status', runId: run.runId, sessionId: s2 }); assert.equal(cross.ok, false)
  for (let i = 0; i < 3; i++) { const r = await t2.execute({ action: 'score', runId: run2.runId, sessionId: s2, results: results('minutes', 7) }); assert.equal(r.ok, true, r.error); assert.equal(r.attemptsUsed, i + 1); if (i < 2) assert.equal(r.nextAction, 'rerun_failed_parts'); else { assert.equal(r.nextAction, 'report_below_target'); assert.equal(r.state, 'exhausted'); assert.equal(r.exhausted, true) } }
  const fourth = await t2.execute({ action: 'score', runId: run2.runId, sessionId: s2, results: results('minutes', 7) }); assert.equal(fourth.ok, false); assert.match(fourth.error, /用完|3 次/)
  const multi = mount(); const rMany = await multi.tool('literature_run').execute({ task: '报表整理', mode: 'data' }); const tm = multi.tool('literature_data_quality'); const sm = (await tm.execute({ action: 'start', runId: rMany.runId })).sessionId
  const mm = await tm.execute({ action: 'score', runId: rMany.runId, sessionId: sm, results: [{ dataType: 'query', scores: dataItems(10) }, { dataType: 'report', scores: dataItems(7) }] }); assert.equal(mm.ok, true); assert.equal(mm.current.evaluations.length, 2); assert.equal(mm.current.averagePassed, false); assert.equal(mm.current.averageScore, 85); assert.equal(mm.nextAction, 'rerun_failed_parts')
})

test('角度创新端到端：显式入口临时启用、风险声明、候选→选定→回滚红灯禁出→绿灯finalize→导出含非正文附录，篡改/跨线拒绝', async () => {
  const m = mount({ innovation: { enabled: false } }); const tmp = await mkdtemp(join(tmpdir(), 'lit-innovation-test-')); const exec = sessionExec(tmp);
  try {
    const run = await m.tool('literature_run').execute({ task: '围绕社区治理写一篇通知，使用角度创新模式', mode: 'auto' }); assert.equal(run.mode, 'innovation'); assert.equal(run.innovationTemporaryEnable, true); assert.equal(run.riskNotice, INNOVATION_RISK_NOTICE); assert.match(run.riskNotice, /可能偏离主题|可能偏离原主题/); assert.match(run.riskNotice, /风险.*自行承担/); assert.match(run.protocol, /主题相关性/); assert.match(run.protocol, /18指标|18 指标|18项|18 项/); assert.match(run.protocol, /降AI率要求条例/); assert.equal(m.tools.get('literature_innovation').name, 'literature_innovation')
    const it = m.tool('literature_innovation'); const runId = run.runId
    const started = await it.execute({ action: 'start', runId, task: '社区治理通知' }); assert.equal(started.ok, true, started.error); const sid = started.sessionId; assert.equal(started.riskNotice, INNOVATION_RISK_NOTICE); assert.ok(started.taskCard.length > 50)
    const bads = [candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 3, innovation: 3 } }), candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 3, innovation: 3 } }), candidate({ scores: { topic: 3, audience: 3, purpose: 3, genre: 3, evidence: 3, compliance: 3, innovation: 3 } })]
    assert.equal((await it.execute({ action: 'submit_round', runId, sessionId: sid, candidates: bads })).state, 'collecting')
    const qualified = [candidate(), candidate({ thesis: '从流程再造解释变化', angle: '流程再造' }), candidate({ thesis: '从参与结构解释变化', angle: '参与结构' })]
    const sub = await it.execute({ action: 'submit_round', runId, sessionId: sid, candidates: qualified }); assert.equal(sub.state, 'awaiting_selection'); assert.equal(sub.evaluation.qualified.length, 3); assert.equal(sub.nextAction, 'ask_user_select')
    const sel = await it.execute({ action: 'select', runId, sessionId: sid, choiceIndex: 1 }); assert.equal(sel.state, 'selected'); assert.equal(sel.selected.ref, sub.evaluation.evaluated[0].ref)
    const draft = '各社区要坚持以人民为中心，完善协同机制，把服务做实做细。\n\n请对照会议记录核验具体数据。'
    const redRb = await it.execute({ action: 'rollback', runId, sessionId: sid, profile: 'standard', scores: evidenceScores(3) }); assert.equal(redRb.ok, true, redRb.error); assert.equal(redRb.verdict, 'red'); assert.equal(redRb.nextAction, 'revise_then_rescore')
    const blocked = await it.execute({ action: 'finalize', runId, sessionId: sid, finalText: draft }); assert.equal(blocked.ok, false); assert.match(blocked.error, /红灯|回滚|修订/)
    const doc = m.tool('literature_document'); const early = await doc.execute({ title: '社区治理通知', content: draft, runId, innovationSessionId: sid, outputDir: '交付' }, exec); assert.equal(early.ok, false); assert.match(early.error, /finalize|最终交付|回滚/)
    const greenRb = await it.execute({ action: 'rollback', runId, sessionId: sid, profile: 'standard', scores: evidenceScores(5) }); assert.equal(greenRb.ok, true, greenRb.error); assert.equal(greenRb.verdict, 'green'); assert.equal(greenRb.nextAction, 'proceed_to_finalize')
    const fin = await it.execute({ action: 'finalize', runId, sessionId: sid, finalText: draft }); assert.equal(fin.ok, true, fin.error); assert.equal(fin.verdict, 'green'); assert.match(fin.appendix, /质量与风险说明（非正文）/); assert.match(fin.appendix, /最后一次回滚评分/); assert.match(fin.appendix, /非第三方官方检测|非官方/); assert.match(fin.finalMarkdown, /^〔?各社区|^各社区/); assert.ok(fin.ai.score >= 0 && fin.ai.score <= 100); assert.equal(fin.finalMarkdown.includes('质量与风险说明（非正文）'), true)
    const tampered = await doc.execute({ title: '社区治理通知', content: draft, runId, innovationSessionId: sid, outputDir: '交付' }, exec); assert.equal(tampered.ok, false); assert.match(tampered.error, /finalMarkdown|一致/)
    const cross = await doc.execute({ title: '社区治理通知', content: fin.finalMarkdown, runId, innovationSessionId: 'nonexistent', outputDir: '交付' }, exec); assert.equal(cross.ok, false)
    const ok = await doc.execute({ title: '社区治理通知', content: fin.finalMarkdown, runId, innovationSessionId: sid, outputDir: '交付' }, exec); assert.equal(ok.ok, true, ok.error); assert.equal(ok.output.format, 'docx'); assert.equal(ok.compatibility.status, 'pass'); assert.equal(ok.innovation.verdict, 'green'); const xml = (await readZip(await readFile(ok.output.path))).get('word/document.xml').toString('utf8'); assert.match(xml, /质量与风险说明/); assert.match(xml, /最后一次回滚评分/)
    const other = await m.tool('literature_run').execute({ task: '另一条线的通知', mode: 'task' }); assert.notEqual(other.runId, runId); const mix = await it.execute({ action: 'status', runId: other.runId, sessionId: sid }); assert.equal(mix.ok, false); assert.match(mix.error, /不属于本轮|跨任务/)
    assert.equal(m.config.innovation?.enabled ?? false, false, '显式模式只在本轮临时启用，不写回配置')
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('文稿修改对照 Excel：默认xlsx、六表、完整前后全文、换行+行高、节级/句级改动、避让与覆盖备份', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-revision-test-')); try {
    const m = mount(); const t = m.tool('literature_revision'); const exec = sessionExec(tmp)
    const before = '第一段旧内容，保持事实不变。\n\n第二段将删除。\n\n第三段保持不变。'
    const after = '第一段旧内容，保持事实不变。\n\n第二段新增说明，并补充一句。\n\n第三段保持不变。'
    const first = await t.execute({ beforeText: before, afterText: after, title: '社区通知', outputDir: '交付', notes: [{ before: '第二段将删除。', after: '第二段新增说明，并补充一句。', comment: '按用户要求改写', risk: '请核对新增事实', level: 'paragraph' }] }, exec); assert.equal(first.ok, true, first.error); assert.equal(first.output.format, 'xlsx'); assert.equal(first.output.defaulted, true); assert.equal(first.output.overwritten, false); assert.equal(first.title, '社区通知'); assert.deepEqual(first.sheets, ['修订对照', '段级对照', '句级对照', '修改前全文', '修改后全文', '修订摘要']); assert.ok(first.stats.changedParagraphs >= 1); assert.ok(first.stats.changedSentences >= 1); assert.equal(first.compatibility.status, 'pass'); assert.equal(first.compatibility.actualOfficeOpened, false)
    assert.match(first.output.path, /社区通知-修改对照\.xlsx$/)
    const archive = await readZip(await readFile(first.output.path)); const xml = archive.get('xl/worksheets/sheet1.xml').toString('utf8'); const styles = archive.get('xl/styles.xml').toString('utf8'); assert.match(styles, /<cellXfs\b[^>]*[\s\S]*?<alignment\b[^>]*wrapText="1"/); assert.match(xml, /<c r="E2" s="2"/); assert.match(xml, /customHeight="1"/); assert.match(xml, /按用户要求改写/); assert.match(xml, /请核对新增事实/)
    const parsed = await readTableFile(first.output.path); assert.deepEqual(parsed.tables.map(x => x.name), first.sheets); const fullAfter = parsed.tables.find(x => x.name === '修改后全文').rows.flat().join('\n'); assert.ok(fullAfter.includes('第二段新增说明，并补充一句。')); assert.ok(fullAfter.includes('第三段保持不变。')); const fullBefore = parsed.tables.find(x => x.name === '修改前全文').rows.flat().join('\n'); assert.ok(fullBefore.includes('第二段将删除。')); assert.ok(fullBefore.includes('第一段旧内容'))
    const second = await t.execute({ beforeText: before, afterText: after, title: '社区通知', outputDir: '交付' }, exec); assert.notEqual(second.output.path, first.output.path); assert.equal(second.output.defaulted, true)
    const explicit = await t.execute({ beforeText: before, afterText: after, outputPath: '交付/社区通知-修改对照.xlsx' }, exec); assert.equal(explicit.ok, false); assert.match(explicit.error, /allowOverwrite|已存在/)
    const shaBefore = (await readFile(first.output.path)).length; const overwritten = await t.execute({ beforeText: before, afterText: after, outputPath: '交付/社区通知-修改对照.xlsx', allowOverwrite: true }, exec); assert.equal(overwritten.ok, true, overwritten.error); assert.ok(overwritten.output.backupPath); assert.equal((await readFile(overwritten.output.backupPath)).length, shaBefore); assert.equal(overwritten.output.overwritten, true)
    const badExt = await t.execute({ beforeText: before, afterText: after, outputPath: '对照.docx' }, exec); assert.equal(badExt.ok, false); assert.match(badExt.error, /xlsx/)
    const empty = await t.execute({ beforeText: '', afterText: '' }, exec); assert.equal(empty.ok, false)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('调研预检与规则导出：不假装OCR/转写、文件大小/缺失/未知预检、默认导出Word含真实段落与静态兼容性', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-research-test-')); try {
    const m = mount(); const t = m.tool('literature_research'); const exec = sessionExec(tmp)
    const cap = await t.execute({ action: 'capabilities' }); assert.equal(cap.ok, true); for (const word of ['OCR', '录音转写', '多文件批读', '10 MB', '30 MB', '人工复核']) assert.ok(cap.markdown.includes(word), '能力说明应含 ' + word); assert.match(cap.markdown, /不内置 OCR|不内置 ASR|尚未|未接入|不表示本机已经安装/)
    const img = join(tmp, '扫描件.png'); await writeFile(img, 'not-real-pixels但仅预检'); const audio = join(tmp, '访谈录音.mp3'); await writeFile(audio, 'abc'); const unknown = join(tmp, '旧稿.xyz'); await writeFile(unknown, 'abc')
    const pre = await t.execute({ action: 'inspect_files', files: ['扫描件.png', '访谈录音.mp3', '旧稿.xyz', '不存在.docx'] }, exec); assert.equal(pre.ok, true, pre.error); assert.deepEqual(pre.files.map(x => x.status), ['preflight_ok', 'preflight_ok', 'unsupported', 'rejected']); assert.equal(pre.files[0].kind, 'image'); assert.match(pre.files[0].message, /仅预检|未自动识别/); assert.match(pre.files[1].message, /未转写/); assert.match(pre.message, /未执行 OCR/)
    const ex = await t.execute({ action: 'export_rules', outputDir: '交付' }, exec); assert.equal(ex.ok, true, ex.error); assert.equal(ex.output.format, 'docx'); assert.equal(ex.output.defaulted, true); assert.equal(ex.compatibility.status, 'pass'); assert.equal(ex.compatibility.actualWpsOpened, false); assert.match(ex.output.path, /调研资料处理条件与限制\.docx$/); assert.ok(ex.stats.blocks >= 15); assert.equal(ex.stats.paragraphs, 0, '全部说明内容由标题、列表和引用组成，不虚假计为普通段'); assert.ok(ex.stats.listItems >= 12); assert.ok(ex.stats.headings >= 4); const back = await readTableFile(ex.output.path); assert.equal(back.tables.length, 0, '规则文档无数据表，不能当表格读取正文'); const xml = (await readZip(await readFile(ex.output.path))).get('word/document.xml').toString('utf8'); assert.match(xml, /OCR 与图片识别/); assert.match(xml, /录音转写/); assert.match(xml, /不内置 OCR/)
    const second = await t.execute({ action: 'export_rules', outputDir: '交付' }, exec); assert.notEqual(second.output.path, ex.output.path); assert.ok(second.output.path.includes('-2.docx'))
    assert.equal((await t.execute({ action: 'inspect_files', files: [] }, exec)).ok, false)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('模式路由与协议：数据/调研/创新意图、自动检测数据开关、每轮冻结runId、场景对象注入、默认Word/Excel', async () => {
  const m = mount({ infoData: { enabled: false }, writing: { targetWords: 500, tolerancePercent: 10, generationMode: 'module' }, context: { useScene: 'meeting', audience: 'custom', customAudienceType: '', customAudienceFocus: '' } })
  const run = m.tool('literature_run')
  const off = await run.execute({ task: '帮我整理会议纪要', mode: 'auto' }); assert.equal(off.mode, 'none'); assert.match(off.message, /信息与数据整理自动检测已在设置中关闭/)
  const explicit = await run.execute({ task: '整理会议纪要', mode: 'data' }); assert.equal(explicit.mode, 'data'); assert.ok(explicit.runId); assert.match(explicit.protocol, /本轮 runId：/.source ? new RegExp(explicit.runId) : /x/, '协议含冻结runId'); assert.match(explicit.protocol, /查询统计表/); assert.match(explicit.protocol, /80 分，最多 3 次评分/); assert.match(explicit.protocol, /会议场合/); assert.match(explicit.protocol, /面向对象：自定义对象；人群类别：未填写/); assert.match(explicit.protocol, /目标字数：500 字/); assert.match(explicit.protocol, /按逻辑模块生成/); assert.doesNotMatch(explicit.protocol, /## 降AI率要求条例/, '数据整理任务不强行注入文字降AI率条例'); assert.match(explicit.protocol, /使用场景：会议场合/); assert.match(explicit.protocol, /面向对象：自定义对象/); assert.match(explicit.settings, /默认交付格式：文字\/文书成果及报告为 Word（\.docx），数据报表、表格整理与成果对照为 Excel（\.xlsx）/); assert.match(explicit.protocol, /保持其他数据形式|其他数据形式保持不变|保持其他数据形式/)
  const auto2 = mount({ infoData: { enabled: true } }); const r2 = await auto2.tool('literature_run').execute({ task: '请按社区治理角度创新模式给我几个主旨', mode: 'auto' }); assert.equal(r2.mode, 'innovation'); assert.ok(r2.riskNotice); assert.match(r2.protocol, /可能偏离主题|可能偏离原主题/); assert.match(r2.protocol, /2\.5/); assert.match(r2.protocol, /降AI率要求条例/)
  assert.equal((await run.execute({ task: '调研OCR图片识别和录音转写的条件和限制', mode: 'auto' })).mode, 'research')
  assert.equal((await run.execute({ task: '把这段话改写一下，降低AI率', mode: 'auto' })).mode, 'ai')
  assert.equal((await run.execute({ task: '整理这个Excel表格', mode: 'auto' })).mode, 'table')
  assert.equal((await run.execute({ task: '请生成调研资料处理条件说明并导出Word', mode: 'auto' })).mode, 'research')
})

test('静态 OOXML 兼容性预检：真实生成docx/xlsx通过，损坏或伪装包失败，明确不等同实机', () => {
  const doc = buildDocxFromMarkdown('# 兼容性测试\n\n这是一段正文。', { title: '兼容性测试' }); const xls = buildXlsxBuffer([{ name: '数据', rows: [['姓名', '成绩'], ['张三', 95]] }]);
  const d = checkOoxmlCompatibility(doc.buffer, 'docx'); assert.equal(d.status, 'pass'); assert.equal(d.actualOfficeOpened, false); assert.equal(d.actualWpsOpened, false); assert.match(d.note, /静态|Office|WPS/); assert.ok(d.checks.length >= 4)
  const x = checkOoxmlCompatibility(xls, 'xlsx'); assert.equal(x.status, 'pass'); assert.equal(x.actualWpsOpened, false)
  assert.equal(checkOoxmlCompatibility(Buffer.from('这不是ZIP'), 'docx').status, 'fail'); assert.equal(checkOoxmlCompatibility(Buffer.from('bad'), 'xlsx').status, 'fail')
  const noStyles = buildDocxFromMarkdown('正文', {}); const zip = readZip(noStyles.buffer); assert.ok(zip.has('word/styles.xml'))
})
