// 回归：AI率humanize带runId的返回契约，以及 literature_scoring 的实时契约标记与功能。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, stat, rm, writeFile } from 'node:fs/promises'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'
import { readTableFile } from '../table-io.js'
import { SCORING_RUNTIME } from '../scoring-tool.js'

const STORE_DIR = join(tmpdir(), 'dsh-literature-regressions-' + process.pid + '-' + Date.now())
process.env.DSH_LITERATURE_SESSIONS_FILE = join(STORE_DIR, 'sessions.json')
process.on('exit', () => { try { rmSync(STORE_DIR, { recursive: true, force: true }) } catch {} })

function mount(config = {}) {
  const tools = new Map()
  const ctx = {
    logger: { warn() {}, info() {} },
    tools: { register(tool) { if (tools.has(tool.name)) throw new Error('duplicate tool ' + tool.name); tools.set(tool.name, tool) } },
    commands: { register() {} },
    skills: { registerProvider() {} },
    inject(_deps, callback) { callback(ctx) },
  }
  apply(ctx, config)
  return { tools, tool: name => tools.get(name) }
}

// 只支持本插件输出契约用到的 JSON Schema 子集；遇到未声明字段/缺必填/类型不符就返回错误。
function schemaErrors(schema, value, path = '$') {
  if (!schema || typeof schema !== 'object') return []
  const errors = []
  const type = schema.type
  if (type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return [path + ': 应为 object']
    for (const key of schema.required || []) if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(path + '.' + key + ': 缺必填字段')
    const props = schema.properties || {}
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!Object.prototype.hasOwnProperty.call(props, key)) errors.push(path + '.' + key + ': 未声明字段')
    for (const [key, child] of Object.entries(props)) if (Object.prototype.hasOwnProperty.call(value, key)) errors.push(...schemaErrors(child, value[key], path + '.' + key))
  } else if (type === 'array') {
    if (!Array.isArray(value)) return [path + ': 应为 array']
    if (schema.items) value.forEach((item, index) => errors.push(...schemaErrors(schema.items, item, path + '[' + index + ']')))
  } else if (type === 'string' && typeof value !== 'string') errors.push(path + ': 应为 string')
  else if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) errors.push(path + ': 应为 number')
  else if (type === 'boolean' && typeof value !== 'boolean') errors.push(path + ': 应为 boolean')
  if (schema.enum && !schema.enum.includes(value)) errors.push(path + ': 不在 enum 中')
  return errors
}

function cwdExec(cwd) {
  return { agent: { session: undefined, ctx: { get: key => key === 'workingDirectory' ? { get: () => cwd } : undefined } } }
}

test('literature_ai_rate humanize 带 runId：revision 通过输出 schema，文本可用且只写一份对照表', async () => {
  const work = await mkdtemp(join(tmpdir(), 'lit-ai-runid-'))
  try {
    const m = mount({ aiRate: { showHint: true, targetMax: 10, autoReduceOnRequest: true } })
    const ai = m.tool('literature_ai_rate')
    const run = await m.tool('literature_run').execute({ task: '把这段话改写一下，降低AI率', mode: 'ai' })
    assert.equal(run.mode, 'ai')
    assert.match(run.runId, /^run-/)
    const template = '随着时代的发展，数字化已经成为重要趋势。首先，我们要提高认识。其次，要加强协作。最后，要落实责任。综上所述，这项工作意义重大，我们要高度重视，共同推动。总而言之，只有多维度发力，才能为发展注入新动能。'
    const h = await ai.execute({ action: 'humanize', text: template, runId: run.runId }, cwdExec(work))
    assert.equal(h.ok, true, h.error)
    assert.equal(h.action, 'humanize')
    assert.equal(h.runId, run.runId)
    assert.equal(typeof h.text, 'string')
    assert.ok(h.text.length > 0 && h.text !== template, '应返回改写文本而不是只写文件')
    assert.equal(schemaErrors(ai.output.schema, h).join('\n'), '', '带 revision 的成功结果必须通过声明的输出契约')
    // 反向验证：校验器确实会拒绝旧契约里的未声明字段，不能是永远通过的橡皮图章。
    assert.ok(schemaErrors(ai.output.schema, { ...h, unexpected: true }).some(e => /unexpected.*未声明字段/.test(e)))
    const legacySchema = { ...ai.output.schema, properties: { ...ai.output.schema.properties } }
    delete legacySchema.properties.revision
    assert.match(schemaErrors(legacySchema, h).join('\n'), /revision: 未声明字段/, '修复前的输出契约必须无法接受带 revision 的返回值')
    assert.ok(schemaErrors(ai.output.schema, { ok: true, action: 'humanize', runId: 'run-x', revision: { output: { path: 1, format: 'xlsx', bytes: 1, defaulted: true } } }).some(e => /output\.path/.test(e)))
    assert.ok(h.revision && !h.revision.error, '应生成修改对照工作簿：' + JSON.stringify(h.revision))
    assert.deepEqual(schemaErrors(ai.output.schema.properties.revision, h.revision), [])
    assert.equal(h.revision.output.path, join(work, 'output', 'AI率降低改写-修改对照.xlsx'))
    assert.equal((await stat(h.revision.output.path)).size, h.revision.output.bytes)
    assert.equal(h.revision.output.format, 'xlsx')
    assert.equal(h.revision.output.defaulted, true)
    assert.equal(typeof h.revision.summary, 'string')
    assert.equal(typeof h.revision.stats.changedParagraphs, 'number')
    assert.deepEqual(await readdir(join(work, 'output')), ['AI率降低改写-修改对照.xlsx'], '成功调用不得遗留 -2 孤儿文件')
    const parsed = await readTableFile(h.revision.output.path)
    assert.deepEqual(parsed.tables.map(t => t.name), ['修订对照', '段级对照', '句级对照', '修改前全文', '修改后全文', '修订摘要'])
  } finally { await rm(work, { recursive: true, force: true }) }
})

test('revision 写盘失败时仅返回 error，仍通过输出 schema 且不伪造 output', async () => {
  const work = await mkdtemp(join(tmpdir(), 'lit-ai-runid-fail-'))
  try {
    const m = mount({ aiRate: { showHint: true, targetMax: 10, autoReduceOnRequest: true } })
    const ai = m.tool('literature_ai_rate')
    await writeFile(join(work, 'output'), '以同名文件阻塞 output 目录创建')
    const run = await m.tool('literature_run').execute({ task: '降低AI率', mode: 'ai' })
    const template = '随着时代的发展，数字化已经成为重要趋势。首先，我们要提高认识。其次，要加强协作。最后，要落实责任。综上所述，这项工作意义重大，我们要高度重视，共同推动。总而言之，只有多维度发力，才能为发展注入新动能。'
    const h = await ai.execute({ action: 'humanize', text: template, runId: run.runId }, cwdExec(work))
    assert.equal(h.ok, true, h.error)
    assert.equal(typeof h.text, 'string')
    assert.equal(h.revision.output, undefined)
    assert.match(h.revision.error, /本轮未生成修改对照 Excel/)
    assert.equal(schemaErrors(ai.output.schema, h).join('\n'), '')
  } finally { await rm(work, { recursive: true, force: true }) }
})

const SOURCE = '守正不是守旧，而是在变化中把住根本。\n\n譬如，老手艺借新渠道传播，守的是匠心，变的是方法。'
function argumentFull() {
  return {
    evidence: { score: 34, evidence: '第1段：“守正不是守旧，而是在变化中把住根本。”提出总论点' },
    logic: { score: 28, evidence: '第2段的事例支撑了分论点', quote: '老手艺借新渠道传播' },
    language: { score: 16, evidence: '全文表达清楚', quote: '在变化中把住根本' },
    form: { score: 12, evidence: '首尾呼应', quote: '守的是匠心，变的是方法' },
    completeness: { score: 10, evidence: '第2段用老手艺为例完成论证', quote: '守的是匠心' },
  }
}

test('literature_scoring 工具契约：携带运行时版本标记，rules/precheck/history/分档评分/引文回对均可用', async () => {
  const work = await mkdtemp(join(tmpdir(), 'lit-scoring-regression-'))
  try {
    const m = mount()
    const tool = m.tool('literature_scoring')
    const exec = cwdExec(work)
    assert.deepEqual(tool.parameters.properties.action.enum, [...SCORING_RUNTIME.actions])
    const rules = await tool.execute({ action: 'rules' }, exec)
    assert.equal(rules.ok, true, rules.error)
    assert.deepEqual(rules.runtime, SCORING_RUNTIME)
    assert.equal(rules.runtime.packageVersion, '0.5.1')
    assert.equal(rules.catalog.fiveDimension.genreProfiles.argument.max.logic, 28)
    assert.equal(rules.catalog.fiveDimension.genreProfiles.general.max.evidence, 30)
    assert.match(rules.markdown, /分文体|议论文/)
    const precheck = await tool.execute({ action: 'precheck', text: SOURCE, genre: 'yilunwen' }, exec)
    assert.equal(precheck.ok, true, precheck.error)
    assert.equal(precheck.precheck.profile, 'argument')
    assert.deepEqual(precheck.runtime, SCORING_RUNTIME)
    const started = await tool.execute({ action: 'start', title: '实时契约回归', genre: 'yilunwen', text: SOURCE }, exec)
    assert.equal(started.ok, true, started.error)
    assert.equal(started.profile, 'argument')
    assert.equal(started.sourceProvided, true)
    assert.deepEqual(started.runtime, SCORING_RUNTIME)
    const graded = await tool.execute({ action: 'score', sessionId: started.sessionId, text: SOURCE, scores: argumentFull() }, exec)
    assert.equal(graded.ok, true, graded.error)
    assert.equal(graded.current.profile, 'argument')
    assert.deepEqual(graded.current.dimensions.map(d => d.max), [34, 28, 16, 12, 10])
    assert.equal(graded.current.total, 100)
    assert.equal(graded.current.passed, true)
    assert.equal(graded.current.evidenceAudit.verifiedExact, true)
    assert.deepEqual(graded.runtime, SCORING_RUNTIME)
    const badScores = argumentFull()
    badScores.evidence = { score: 30, deductionReason: '例证展开不足，扣4分', evidence: '第1段提出总论点', quote: '守旧就等于守正' }
    const fake = await tool.execute({ action: 'score', sessionId: started.sessionId, text: SOURCE, scores: badScores }, exec)
    assert.equal(fake.ok, false)
    assert.match(fake.error, /守旧就等于守正.*未在原文中逐字找到/)
    assert.equal(fake.attemptConsumed, false)
    assert.deepEqual(fake.runtime, SCORING_RUNTIME)
    const history = await tool.execute({ action: 'history', kind: 'scoring' }, exec)
    assert.equal(history.ok, true, history.error)
    assert.equal(history.sessions.some(s => s.sessionId === started.sessionId), true)
    assert.deepEqual(history.runtime, SCORING_RUNTIME)
    assert.equal(history.persistence.enabled, true)
    assert.equal(history.persistence.path, process.env.DSH_LITERATURE_SESSIONS_FILE)
  } finally { await rm(work, { recursive: true, force: true }) }
})
