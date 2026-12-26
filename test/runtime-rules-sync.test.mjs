// 2026-12-26 规则同步：导出排版与可读性规则来自同一数据源，注入真实运行时协议、设置说明、评分目录与工具响应。
import test from 'node:test'
import assert from 'node:assert/strict'
import { EXPORT_READABILITY_RULES, formatExportReadabilityRules } from '../typography.js'
import { buildProtocol } from '../index.js'
import { formatSettings, mergeSettings } from '../settings.js'
import { getScoringCatalog, formatScoringRules } from '../scoring.js'
import { SCORING_RUNTIME } from '../scoring-tool.js'
import { createWorkspaceState, registerExtendedTools } from '../workspace-tools.js'
import { PACKAGE_VERSION } from '../version.js'

const ASCII_QUOTE = String.fromCharCode(34)
const SPACED = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff][ \t\u00a0\u3000]+\d|\d[ \t\u00a0\u3000]+[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/
const count = (haystack, needle) => haystack.split(needle).length - 1

test('排版规则单一数据源：六条冻结规则同时覆盖Word对齐、Excel合并/对齐、中文展示、只改副本与验收边界', () => {
  assert.equal(EXPORT_READABILITY_RULES.length, 6)
  assert.ok(Object.isFrozen(EXPORT_READABILITY_RULES))
  assert.ok(EXPORT_READABILITY_RULES.every(x => Object.isFrozen(x)))
  assert.deepEqual(EXPORT_READABILITY_RULES.map(x => x.key), ['word-align', 'excel-merge', 'excel-align', 'chinese-display', 'display-copy', 'compatibility'])
  const required = [
    ['w:jc=left', '标题保持居中', 'both', '分散对齐', '新导出的版式'],
    ['六表', '第2行', '连续相同且非空', '前置分组非空且一致', '左上角值', 'mergeColumns'],
    ['首列', '未合并的单行标签', '水平居中、垂直居中并自动换行', '默认文字左对齐', '垂直顶端对齐', 'centerColumns'],
    ['Unicode U+0022', '中文弯双引号', '英寸符号', '不换行阿拉伯数字', '保留换行', '总分78低于合格线'],
    ['不改写用户原文', '引文回对依据', '会话存储', '调用方传入对象', '不减少证据要求'],
    ['自动筛选之后', '条件格式', '冻结首行', '红黄绿色阶', '原生柱状图', 'OOXML静态回读与自动测试不等于'],
  ]
  const text = formatExportReadabilityRules()
  assert.equal(text.split('\n').length, 6)
  assert.ok(!text.includes(ASCII_QUOTE), '规则本体只使用中文标点，避免规范化误改代码记号')
  assert.ok(!SPACED.test(text), '规则文本本身不留汉字与数字间多余空格')
  EXPORT_READABILITY_RULES.forEach((item, i) => {
    assert.ok(text.includes(item.label + '：' + item.rule), item.key + ' 规则正文完整输出')
    assert.ok(text.split('\n')[i].startsWith('一二三四五六'[i] + '、'), item.key + ' 按顺序编号')
    for (const token of required[i]) assert.ok(item.rule.includes(token), item.key + ' 缺少约定：' + token)
  })
})

test('运行时协议全模式注入规则块；设置说明追加规则但保留用户已有设置字面', async () => {
  const s = mergeSettings({ aiRate: { targetMax: 7, showHint: false }, writing: { targetWords: 850 } })
  const rules = formatExportReadabilityRules()
  const settingsText = formatSettings(s)
  assert.ok(settingsText.includes('导出排版与可读性规则（代码内置、与导出实现同步；仅规范展示副本与新导出版式）：\n' + rules))
  assert.equal(count(settingsText, rules), 1, '设置说明只注入一次完整规则块')
  assert.match(settingsText, /默认目标上限 7%/, '追加规则不改写既有设置文本')
  assert.ok(settingsText.includes('850 字'))
  const modes = ['task', 'memory', 'table', 'ai', 'data', 'research', 'report', 'innovation', 'check', 'score']
  for (const mode of modes) {
    const protocol = await buildProtocol(mode, '规则同步探针任务', s)
    const heading = '## 导出排版与可读性规则（代码内置，优先落实；与导出实现及规则目录同源）'
    assert.equal(count(protocol, heading), 1, mode + ' 应注入一次独立规则块，不依赖评分模式')
    assert.ok(protocol.includes(rules), mode + ' 应附完整同源规则原文')
    assert.ok(protocol.slice(protocol.indexOf(heading)).includes(rules), mode + ' 独立规则块应直接跟随完整规则原文')
    assert.ok(protocol.includes('规则同步探针任务'))
  }
  const settingsMode = await buildProtocol('settings', '', s)
  assert.ok(settingsMode.includes(rules), 'settings 模式返回同源设置规则')
})

test('评分目录与格式规则复用同源常量；评分工具 rules 真实响应附带新版运行时指纹', async () => {
  const s = mergeSettings({})
  const text = formatExportReadabilityRules()
  const catalog = getScoringCatalog(s)
  assert.equal(catalog.exportReadability.rules, EXPORT_READABILITY_RULES, '目录引用同一冻结常量而非手抄副本')
  assert.equal(catalog.exportReadability.engine, 'deterministic-export')
  assert.deepEqual(catalog.exportReadability.tools, ['literature_document', 'literature_scoring'])
  const rules = formatScoringRules(s)
  assert.ok(rules.includes('六、导出排版与可读性（代码内置，与实现同步）\n' + text))
  assert.equal(count(rules, text), 1)
  assert.ok(!rules.includes(ASCII_QUOTE), '评分规则文本不含英文直双引号')
  assert.ok(!SPACED.test(rules), '评分规则文本不含汉字数字间多余空格')
  assert.equal(SCORING_RUNTIME.packageVersion, PACKAGE_VERSION)
  assert.ok(SCORING_RUNTIME.contract.endsWith(':five-dimension+quote-audit+precheck+history+export-typography'))
  for (const feature of ['export-typography', 'rule-sync']) assert.ok(SCORING_RUNTIME.features.includes(feature))
  const state = createWorkspaceState(() => new Date('2026-12-26T02:00:00.000Z'))
  const map = new Map()
  registerExtendedTools({ tools: { register(t) { map.set(t.name, t); return () => {} } } }, () => s, state)
  const tool = map.get('literature_scoring')
  assert.ok(tool, 'literature_scoring 应已注册')
  const response = await tool.execute({ action: 'rules' }, { cwd: process.cwd() })
  assert.equal(response.ok, true, response.error)
  assert.equal(response.runtime.contract, SCORING_RUNTIME.contract)
  assert.ok(response.runtime.features.includes('export-typography') && response.runtime.features.includes('rule-sync'))
  assert.equal(response.catalog.exportReadability.rules, EXPORT_READABILITY_RULES)
  assert.ok(response.markdown.includes(text) && response.summary === response.markdown)
  assert.equal(count(response.markdown, text), 1)
  assert.ok(!SPACED.test(response.markdown) && !response.markdown.includes(ASCII_QUOTE))
})
