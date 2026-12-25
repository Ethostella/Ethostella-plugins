// 集成测试：通过真实 apply() 注册到模拟 Cordis 上下文，再调用注册出来的工具、命令与技能提供者。
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, COMMANDS, HELP_TEXT } from '../index.js'
import { readTableFile } from '../table-io.js'

function mount(config = {}) {
  const tools = new Map(), commands = new Map(), logs = []
  let factory = null
  const ctx = {
    logger: { warn: message => logs.push(message), info() {} },
    tools: { register(tool) { if (tools.has(tool.name)) throw new Error('duplicate tool ' + tool.name); tools.set(tool.name, tool) } },
    commands: { register(command) { if (commands.has(command.name)) throw new Error('duplicate command ' + command.name); commands.set(command.name, command) } },
    skills: { registerProvider(create) { if (typeof create !== 'function') throw new Error('provider factory expected'); factory = create } },
    inject(deps, callback) { assert.deepEqual(deps, ['commands']); callback(ctx) },
  }
  apply(ctx, config)
  return { tools, commands, logs, config, provider: () => factory() }
}
const TEST_STORE_DIR = join(tmpdir(), 'dsh-literature-index-' + process.pid + '-' + Date.now());
process.env.DSH_LITERATURE_SESSIONS_FILE = join(TEST_STORE_DIR, 'sessions.json');
process.on('exit', () => { try { rmSync(TEST_STORE_DIR, { recursive: true, force: true }); } catch {} });
const sha = buf => createHash('sha256').update(buf).digest('hex')
function sessionExec(cwd) { return { agent: { session: { cwd }, ctx: { get(name) { return name === 'workingDirectory' ? { get: () => cwd } : undefined } } } } }

test('apply() 注册全部工具、十一个命令与技能提供者，不含旧名', () => {
  const m = mount()
  assert.deepEqual([...m.tools.keys()].sort(), ['literature_ai_rate', 'literature_data_quality', 'literature_document', 'literature_generation', 'literature_innovation', 'literature_research', 'literature_revision', 'literature_run', 'literature_scoring', 'literature_table'])
  assert.deepEqual([...m.commands.keys()], COMMANDS.map(c => c.name))
  assert.equal(m.commands.size, 11)
  for (const name of m.commands.keys()) { assert.match(name, /^literature(?:-[a-z]+)?$/); assert.ok(!name.includes('shizhi')) }
  assert.equal(m.provider().name, 'literature')
  assert.equal(typeof m.provider().list, 'function')
  assert.equal(typeof m.provider().get, 'function')
  for (const tool of m.tools.values()) {
    assert.equal(tool.parameters.type, 'object')
    assert.equal(typeof tool.execute, 'function')
    assert.equal(typeof tool.output.render, 'function')
  }
  assert.equal(m.tools.get('literature_run').presentCall().title, '文书工作模式')
  assert.equal(m.tools.get('literature_table').presentCall().kind, 'read')
  assert.match(m.tools.get('literature_ai_rate').description, /非第三方官方检测/)
  assert.match(m.tools.get('literature_document').description, /默认 Word 导出工具/)
  assert.match(m.tools.get('literature_document').description, /不覆盖已有文件/)
  assert.equal(typeof m.tools.get('literature_document').execute, 'function')
})

test('技能提供者：列出 literature-workflow，内容嵌入 README 与协议，文书模式关闭时停用', async () => {
  const m = mount({ autoDetect: true, autoExecute: true })
  const p = m.provider()
  const list = await p.list({ signal: undefined })
  assert.equal(list.length, 1)
  assert.equal(list[0].name, 'literature-workflow')
  assert.equal(list[0].provider, 'literature')
  assert.equal(list[0].source, 'bundled')
  assert.ok(list[0].description.length > 5)
  const got = await p.get(list[0], { signal: undefined })
  assert.equal(got.name, 'literature-workflow')
  assert.match(got.content, /# 文书工作|文书工作插件/)
  assert.match(got.content, /LITERATURE-WORKFLOW-PROTOCOL/)
  assert.match(got.content, /三轮测试/)
  assert.match(got.content, /非第三方官方检测|非官方/)
  m.config.autoExecute = false
  assert.deepEqual(await p.list({ signal: undefined }), [])
  assert.equal(await p.get(list[0], { signal: undefined }), undefined)
})

test('literature_run：自动识别、临时板块/文体覆盖、设置关闭拦截、帮助与未知模式', async () => {
  const m = mount({ branch: 'ancient', autoDetect: true, autoExecute: true })
  const run = m.tools.get('literature_run')
  const a = await run.execute({ task: '起草一份关于加强社区治理的通知' })
  assert.equal(a.mode, 'task')
  assert.equal(a.detected, true)
  assert.equal(a.branch, 'ancient')
  assert.match(a.protocol, /当前板块：古文写作；文体：志书/)
  assert.match(a.protocol, /# 文书工作插件启动/)
  assert.ok(a.styleDirectory.includes('鲁迅') && a.styleDirectory.includes('苏轼'))

  const b = await run.execute({ task: '帮我起草一份关于加强社区治理的通知', branch: 'modern', genre: '通知' })
  assert.equal(b.mode, 'task')
  assert.equal(b.branch, 'modern')
  assert.equal(b.genre, '通知')
  assert.match(b.protocol, /当前板块：现代文写作；文体：通知/)
  for (const key of ['写作目的', '读者对象', '表达方式', '结构', '逻辑推进', '事实证据要求', '规范约束', '语体', '情感语气', '篇幅密度', '标题样式', '慎用表达']) assert.ok(b.protocol.includes(key), '现代文体属性注入: ' + key)
  assert.match(b.settings, /当前大板块：现代文写作/)
  assert.match(b.settings, /现代文文体：通知/)
  assert.match(b.settings, /古文文体：志书/,'古文设置未被覆盖改动')
  assert.deepEqual(m.config, { branch: 'ancient', autoDetect: true, autoExecute: true }, '临时覆盖不写回配置')
  const after = await run.execute({ task: '今天天气不错' })
  assert.match(after.settings, /当前大板块：古文写作/)
  assert.match(after.settings, /古文文体：志书/)
  const c = await run.execute({ task: '把这段话改写一下，降低AI率', mode: 'auto' })
  assert.equal(c.mode, 'ai')
  assert.match(c.protocol, /literature_ai_rate/)
  assert.match(c.protocol, /10%/)
  assert.match(c.protocol, /非第三方官方检测|非官方/)
  const t = await run.execute({ task: '整理这个Excel表格', mode: 'auto' })
  assert.equal(t.mode, 'table')
  assert.match(t.protocol, /literature_table/)
  assert.match(t.protocol, /严禁补造/)
  const help = await run.execute({ task: '', mode: 'help' })
  assert.equal(help.protocol, HELP_TEXT)
  assert.match(help.protocol, /\/literature-table/)
  assert.match(help.protocol, /文书设置/)
  assert.ok(!help.protocol.includes('/shizhi'))
  const unknown = await run.execute({ task: '', mode: 'bogus' })
  assert.equal(unknown.mode, 'none')
  assert.equal(unknown.protocol, '')
  const empty = await run.execute({ task: '今天天气不错', mode: 'auto' })
  assert.equal(empty.mode, 'none')
  assert.equal(run.output.render({}, empty)[0].type, 'text')
  assert.ok(run.output.render({}, help)[0].text.length > 100)
  const s = await run.execute({ task: '', mode: 'settings' })
  assert.equal(s.mode, 'settings')
  assert.match(s.protocol, /安全底线/)
  m.config.autoDetect = false
  const closed = await run.execute({ task: '写一篇关于社区治理的通知' })
  assert.equal(closed.mode, 'none')
  assert.match(closed.message, /文书模式已关闭/)
  const explicit = await run.execute({ task: '执行 /literature 写一则通知' })
  assert.equal(explicit.mode, 'task', '显式命令不受自动检测关闭影响')
})

test('literature_run：选中名家/自定义文风后协议只注入对应风格', async () => {
  const m = mount({ branch: 'modern', modern: { genre: 'tongxun' }, style: { modernWriterId: 'luxun' }, aiRate: { targetMax: 7 } })
  const run = m.tools.get('literature_run')
  const res = await run.execute({ task: '写一篇社区志愿者的通讯' })
  assert.equal(res.mode, 'task')
  assert.equal(res.branch, 'modern')
  assert.equal(res.genre, '通讯')
  assert.match(res.protocol, /当前板块：现代文写作；文体：通讯/)
  assert.match(res.protocol, /狂人日记|呐喊|朝花夕拾|阿Q正传|药/, '鲁迅代表作清单注入')
  assert.match(res.protocol, /默认目标上限 7%/)
  assert.doesNotMatch(res.protocol, /鲁迅原句摘录/, '现代作家不注入原文')
  const ancient = await run.execute({ task: '写一则人物传记', branch: 'ancient', genre: '人物传记' })
  assert.match(ancient.protocol, /当前板块：古文写作；文体：人物传记/)
  assert.equal(ancient.genre, '人物传记')
})

test('literature_table 端到端：读取原件不改动，默认整理保真，写出 XLSX/DOCX/CSV/MD 并可回读', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-int-'))
  try {
    const m = mount()
    const table = m.tools.get('literature_table')
    const exec = sessionExec(tmp)
    const src = ['姓名,部门,备注,编号', ' 张三 ,办公室,,00123', '李四,综合科,,0007', '李四,综合科,,0007', ',,,', '王五,"宣传,文明办","含 ""引号""",10000000000000000001'].join('\r\n') + '\r\n'
    const input = join(tmp, '原始表.csv')
    await (await import('node:fs/promises')).writeFile(input, '\uFEFF' + src, 'utf8')
    const rawBefore = await readFile(input), hashBefore = sha(rawBefore)

    const read = await table.execute({ action: 'read', inputPath: '原始表.csv' }, exec)
    assert.equal(read.ok, true)
    assert.equal(read.action, 'read')
    assert.equal(read.format, 'csv')
    assert.equal(read.rowsBefore, 6)
    assert.equal(read.columns, 4)
    assert.deepEqual(read.rows[1], [' 张三 ', '办公室', '', '00123'], 'read 不改写原值')
    assert.equal(read.source.sha256, hashBefore)
    assert.match(read.markdown, /\| 姓名 \| 部门 \| 备注 \| 编号 \|/)
    assert.match(table.output.render({}, read)[0].text, /原表未被修改/)

    const outX = join(tmp, '整理结果.xlsx')
    const org = await table.execute({ action: 'organize', inputPath: '原始表.csv', outputPath: '整理结果.xlsx' }, exec)
    assert.equal(org.ok, true, org.error)
    assert.equal(org.rowsBefore, 6)
    assert.equal(org.rowsAfter, 5, '表头+4条非空数据行：仅删除全空行，重复行保留')
    assert.equal(org.stats.emptyRowsRemoved, 1)
    assert.equal(org.stats.duplicateRowsRemoved, 0)
    assert.equal(org.stats.cellsFilledMissing, 0)
    assert.deepEqual(org.rows[0], ['姓名', '部门', '备注', '编号'])
    assert.deepEqual(org.rows[1], ['张三', '办公室', '', '00123'])
    assert.deepEqual(org.rows[2], ['李四', '综合科', '', '0007'])
    assert.deepEqual(org.rows[3], ['李四', '综合科', '', '0007'])
    assert.deepEqual(org.rows[4], ['王五', '宣传,文明办', '含 "引号"', '10000000000000000001'])
    assert.equal(org.output.format, 'xlsx')
    assert.equal(org.output.path, outX)
    assert.equal(org.output.overwritten, false)
    assert.ok(sha(await readFile(input)) === hashBefore, '原件字节不得改变')
    const backX = await readTableFile(outX)
    assert.deepEqual(backX.tables[0].rows, org.rows, 'XLSX 回读必须与返回行一致')
    const bytesX1 = await readFile(outX)

    const noOverwrite = await table.execute({ action: 'organize', inputPath: '原始表.csv', outputPath: '整理结果.xlsx' }, exec)
    assert.equal(noOverwrite.ok, false)
    assert.match(noOverwrite.error, /输出文件已存在/)
    assert.ok(sha(await readFile(outX)) === sha(bytesX1), '未允许覆盖时不得改动已有输出')
    assert.equal((await readdir(tmp)).filter(n => n.includes('.bak-')).length, 0)

    const overwritten = await table.execute({ action: 'organize', inputPath: '原始表.csv', outputPath: '整理结果.xlsx', allowOverwrite: true }, exec)
    assert.equal(overwritten.ok, true, overwritten.error)
    assert.equal(overwritten.output.overwritten, true)
    assert.match(overwritten.output.backupPath, /\.bak-\d+$/)
    assert.ok(existsSync(overwritten.output.backupPath))
    assert.ok(sha(await readFile(overwritten.output.backupPath)) === sha(bytesX1), '备份应是覆盖前内容')
    assert.ok(sha(await readFile(input)) === hashBefore)

    const filled = await table.execute({ action: 'organize', inputPath: '整理结果.xlsx', fillMissing: true }, exec)
    assert.equal(filled.ok, true, filled.error)
    assert.deepEqual(filled.rows[1], ['张三', '办公室', '待核实', '00123'])
    assert.deepEqual(filled.rows[0], ['姓名', '部门', '备注', '编号'], '表头不填占位')
    assert.equal(filled.missingPlaceholder, '待核实')
    const filledCustom = await table.execute({ action: 'organize', markdown: '| 姓名 | 部门 | 备注 |\n|---|---|---|\n| 张三 | 办公室 | |\n| 李四 | | |', fillMissing: true, missingPlaceholder: '未提供', outputDir: '粘贴整理' }, exec)
    assert.equal(filledCustom.ok, true, filledCustom.error)
    assert.equal(filledCustom.output.format, 'xlsx')
    assert.equal(filledCustom.output.path, join(tmp, '粘贴整理', '整理结果.xlsx'))
    assert.deepEqual(filledCustom.rows, [['姓名', '部门', '备注'], ['张三', '办公室', '未提供'], ['李四', '未提供', '未提供']])

    const dedup = await table.execute({ action: 'organize', inputPath: '原始表.csv', dedupeRows: true }, exec)
    assert.equal(dedup.rowsAfter, 4) // 表头+张三+李四（去重后一条）+王五
    assert.equal(dedup.stats.duplicateRowsRemoved, 1)
    assert.equal(dedup.rows[1][2], '', '未启用 fillMissing 仍保持空白，不擅自补造')

    const outD = join(tmp, '整理结果.docx')
    const convD = await table.execute({ action: 'convert', inputPath: '整理结果.xlsx', outputPath: '整理结果.docx' }, exec)
    assert.equal(convD.ok, true, convD.error)
    assert.equal(convD.output.format, 'docx')
    const backD = await readTableFile(outD)
    assert.deepEqual(backD.tables[0].rows, org.rows, 'XLSX→DOCX 数据保真')

    const outC = join(tmp, '整理结果.csv')
    const convC = await table.execute({ action: 'convert', inputPath: '整理结果.docx', outputPath: '整理结果.csv' }, exec)
    assert.equal(convC.ok, true, convC.error)
    assert.deepEqual((await readTableFile(outC)).tables[0].rows, org.rows, 'DOCX→CSV 数据保真')

    const outM = join(tmp, '整理结果.md')
    const convM = await table.execute({ action: 'convert', inputPath: '整理结果.csv', outputPath: '整理结果.md' }, exec)
    assert.equal(convM.ok, true, convM.error)
    assert.deepEqual((await readTableFile(outM)).tables[0].rows, org.rows, 'CSV→MD 含引号/逗号/换行等数据保真')
    assert.ok(sha(await readFile(input)) === hashBefore)
    for (const tool of [read, org, filled, dedup, convD, convC, convM]) { assert.equal(typeof tool.summary, 'string'); assert.ok(Array.isArray(tool.warnings)) }
    assert.match(table.output.render({}, org)[0].text, /已输出 XLSX/)
    assert.match(table.output.render({}, noOverwrite)[0].text, /输出文件已存在/)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('literature_table：多工作表选择、错误路径、非法输出格式与只读失败不产生文件', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-int-err-'))
  try {
    const m = mount()
    const table = m.tools.get('literature_table')
    const exec = sessionExec(tmp)
    const markdown = '|  sheet甲  |\n|---|\n| A |\n\n| 项目 | 数值 |\n|---|---|\n| 工资 | 5000 |'
    const read2 = await table.execute({ action: 'read', markdown, tableIndex: 2 }, exec)
    assert.equal(read2.ok, true, read2.error)
    assert.equal(read2.source.totalTables, 2)
    assert.equal(read2.tableName, '表格2')
    assert.deepEqual(read2.rows, [['项目', '数值'], ['工资', '5000']])
    const byName = await table.execute({ action: 'read', markdown, tableName: '表格1' }, exec)
    assert.equal(byName.ok, true)
    assert.deepEqual(byName.rows, [['sheet甲'], ['A']])
    const badName = await table.execute({ action: 'read', markdown, tableName: '不存在' }, exec)
    assert.equal(badName.ok, false); assert.match(badName.error, /未找到名为/)
    const badIndex = await table.execute({ action: 'read', markdown, tableIndex: 9 }, exec)
    assert.equal(badIndex.ok, false); assert.match(badIndex.error, /超出范围/)
    const noSrc = await table.execute({}, exec)
    assert.equal(noSrc.ok, false); assert.match(noSrc.error, /缺少 inputPath 或 markdown/)
    const noMd = await table.execute({ markdown: '普通文本，没有表格' }, exec)
    assert.equal(noMd.ok, false); assert.match(noMd.error, /未能从 Markdown/)
    const noFile = await table.execute({ inputPath: '不存在.xlsx' }, exec)
    assert.equal(noFile.ok, false); assert.match(noFile.error, /不存在.*仅允许会话工作目录内的相对路径/)
    const badOut = await table.execute({ action: 'convert', markdown, outputPath: 'x.pdf' }, exec)
    assert.equal(badOut.ok, false); assert.match(badOut.error, /不支持的输出格式/)
    assert.equal(existsSync(join(tmp, 'x.pdf')), false)
    const oldOut = await table.execute({ action: 'convert', markdown, outputPath: 'x.xls' }, exec)
    assert.equal(oldOut.ok, false); assert.match(oldOut.error, /输出Path|outputPath|不支持的输出格式/)
    const longPh = await table.execute({ action: 'organize', markdown, fillMissing: true, missingPlaceholder: '缺'.repeat(41) }, exec)
    assert.equal(longPh.ok, false); assert.match(longPh.error, /过长/)
    const noInputCreated = await table.execute({ action: 'organize', markdown, outputPath: '正常.csv' }, exec)
    assert.equal(noInputCreated.ok, true, noInputCreated.error)
    assert.deepEqual((await readTableFile(join(tmp, '正常.csv'))).tables[0].rows, noInputCreated.rows)
    const pdf = join(tmp, '旧版.xls'); await (await import('node:fs/promises')).writeFile(pdf, 'legacy binary')
    const legacy = await table.execute({ inputPath: '旧版.xls' }, exec)
    assert.equal(legacy.ok, false); assert.match(legacy.error, /不支持旧版二进制/)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('literature_table：Word 表格提取、多表选择与公式/占位警告透传', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-int-docx-'))
  try {
    const m = mount()
    const table = m.tools.get('literature_table')
    const exec = sessionExec(tmp)
    const { buildDocxBuffer } = await import('../word-io.js')
    const docx = join(tmp, '多表.docx')
    await (await import('node:fs/promises')).writeFile(docx, buildDocxBuffer([{ rows: [['第一表']] }, { rows: [['姓名', '成绩'], ['甲', ''], ['乙', '95']] }]))
    const t2 = await table.execute({ action: 'organize', inputPath: '多表.docx', tableIndex: 2, fillMissing: true, outputPath: '第二表整理.docx' }, exec)
    assert.equal(t2.ok, true, t2.error)
    assert.equal(t2.tableName, '表格2')
    assert.deepEqual(t2.rows, [['姓名', '成绩'], ['甲', '待核实'], ['乙', '95']])
    assert.deepEqual((await readTableFile(join(tmp, '第二表整理.docx'))).tables[0].rows, t2.rows)
    const onlyOne = await table.execute({ action: 'read', inputPath: '多表.docx' }, exec)
    assert.equal(onlyOne.ok, true)
    assert.equal(onlyOne.source.totalTables, 2)
    assert.equal(onlyOne.source.tableIndex, 1)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})

test('literature_ai_rate：评估、默认/指定目标、改写复测、设置开关与 Word 规则接口', async () => {
  const m = mount({ aiRate: { showHint: true, targetMax: 10, autoReduceOnRequest: true } })
  const ai = m.tools.get('literature_ai_rate')
  const template = '随着时代的发展，数字化已经成为重要趋势。首先，我们要提高认识。其次，要加强协作。最后，要落实责任。综上所述，这项工作意义重大，我们要高度重视，共同推动。总而言之，只有多维度发力，才能为发展注入新动能。'
  const a = await ai.execute({ text: template })
  assert.equal(a.ok, true)
  assert.equal(a.action, 'assess')
  assert.ok(a.score >= 45)
  assert.equal(a.disclaimer, '本地启发式估计，非第三方官方检测')
  assert.equal(a.targetMax, 10)
  assert.equal(a.showHint, true)
  assert.match(a.notice, /^【AI率提示】/)
  assert.match(a.notice, /非第三方官方检测/)
  assert.match(a.notice, /默认目标上限为 10%/)
  assert.ok(a.reasons.length > 0)
  assert.ok(a.metrics.connectorHits > 0)
  assert.equal(ai.output.render({}, a)[0].text, a.notice)

  const strict = await ai.execute({ text: template, targetMax: 5 })
  assert.equal(strict.targetMax, 5)
  assert.equal(strict.meetsTarget, false)
  const loose = await ai.execute({ text: template, targetMax: 80 })
  assert.equal(loose.meetsTarget, true)
  assert.match(loose.notice, /80%/)

  const h = await ai.execute({ action: 'humanize', text: template })
  assert.equal(h.ok, true)
  assert.ok(h.score < h.beforeScore, '复测分数应下降')
  assert.ok(h.text !== template)
  assert.ok(h.applied.length > 0)
  assert.match(h.notice, /改写前约/)
  assert.match(h.notice, /改写前约 48% → 改写后约/) 
  assert.match(h.notice, /提示：任何引擎都无法保证第三方检测结果/) 
  assert.equal(h.targetMax, 10) 
  assert.equal(h.meetsTarget, true) 
  assert.equal(h.notice.includes('非第三方官方检测'), true)
  assert.match(h.notice, /非第三方官方检测/)
  assert.equal(h.text.includes('综上所述'), false)
  assert.equal(h.text.includes('今天'), false, '不得新增原文没有的事实细节')

  const rules = await ai.execute({ action: 'apply_word_rules', text: '首先明确目标。', wordSpec: { version: 'v', status: 'active', rules: [{ id: 'a', find: '首先', replace: '第一' }] } })
  assert.equal(rules.ok, true)
  assert.equal(rules.text, '第一明确目标。')
  assert.deepEqual(rules.applied, ['a'])
  assert.equal(rules.interfaceVersion, '0.1-draft')
  const pending = await ai.execute({ action: 'apply_word_rules', text: '首先明确目标。' })
  assert.equal(pending.ok, true)
  assert.equal(pending.text, '首先明确目标。')
  assert.match(pending.warnings.join(' '), /接口已预留/)

  const empty = await ai.execute({ text: '   ' })
  assert.equal(empty.ok, false)
  assert.match(empty.error, /缺少待评估文本/)
  assert.equal(ai.output.render({}, empty)[0].text, empty.error)

  const offReduce = mount({ aiRate: { autoReduceOnRequest: false, showHint: false, targetMax: 12 } })
  const ai2 = offReduce.tools.get('literature_ai_rate')
  const denied = await ai2.execute({ action: 'humanize', text: template })
  assert.equal(denied.ok, false)
  assert.match(denied.error, /已关闭/)
  const cfg = await ai2.execute({ text: template })
  assert.equal(cfg.ok, true)
  assert.equal(cfg.targetMax, 12)
  assert.equal(cfg.showHint, false)
  assert.equal(cfg.disclaimer, '本地启发式估计，非第三方官方检测')
})

test('斜杠命令处理器：注入协议并引导代理；/literature-help 只返回帮助', async () => {
  const m = mount({ branch: 'modern', modern: { genre: 'shuomingshu' } })
  const events = []
  const agent = { inject: msg => events.push(['inject', msg]), steer: msg => events.push(['steer', msg]) }
  const help = await m.commands.get('literature-help').handler({ agent, rawInput: '' })
  assert.equal(help.kind, 'success')
  assert.equal(help.text, HELP_TEXT)
  assert.equal(events.length, 0)

  const withTask = await m.commands.get('literature-table').handler({ agent, rawInput: '把 明细.xlsx 整理成新文件' })
  assert.equal(withTask.kind, 'success')
  assert.equal(events.length, 2)
  assert.equal(events[0][0], 'inject')
  assert.equal(events[1][0], 'steer')
  const injected = events[0][1]
  assert.equal(injected.role, 'user')
  assert.equal(injected.source.kind, 'literature')
  assert.match(injected.content[0].text, /literature_table/)
  assert.match(events[1][1].content[0].text, /明细\.xlsx/)
  assert.equal(events[1][1].source.kind, 'user')
  assert.match(withTask.text, /table/) 
  assert.equal(withTask.kind, 'success')

  events.length = 0
  const noTask = await m.commands.get('literature-ai').handler({ agent, rawInput: '' })
  assert.equal(noTask.kind, 'success')
  assert.equal(events.length, 1)
  assert.equal(events[0][0], 'steer')
  assert.match(events[0][1].content[0].text, /literature_ai_rate/)
  assert.equal(events[0][1].source.kind, 'literature')

  events.length = 0
  const broken = { inject() { throw new Error('代理不可用') }, steer() { throw new Error('代理不可用') } }
  const failed = await m.commands.get('literature').handler({ agent: broken, rawInput: '写一则通知' })
  assert.equal(failed.kind, 'error')
  assert.match(failed.text, /无法启动文书流程/)
})