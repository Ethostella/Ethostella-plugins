// 第一轮：核心模块与名录/设置/AI 率单元测试。
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = async name => import('../' + name)

test('包身份、版本与当前兼容基线声明', async () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-fangqiu-forge')
  assert.equal(pkg.version, '0.6.3')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.engines.dsh, '>=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1')
  for (const key of ['./client', './genres', './writers', './ai-rate', './package.json']) assert.ok(pkg.exports[key], key)
  assert.equal(pkg.exports['./scoring'], './scoring.js')
  assert.ok(pkg.files.includes('scoring.js'))
  assert.ok(pkg.files.includes('file-policy.js'))
  assert.ok(pkg.files.includes('tool-utils.js'))
  assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '3.20.1')
  for (const file of pkg.files) assert.ok(existsSync(join(root, file)), 'files 条目应存在: ' + file)
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))
  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: fangqiu/)
  assert.match(patch, /name: 'dsh-fangqiu-forge'/)
  const log = readFileSync(join(root, 'CHANGELOG.md'), 'utf8')
  assert.match(log, /## 0\.3\.0/)
  assert.match(log, /三轮测试/)
  assert.match(log, /## 0\.2\.0/)
})

test('现行运行代码与新界面资源不再使用旧标识', async () => {
  const active = ['index.js', 'provider.js', 'auto.js', 'config.js', 'settings.js', 'client.js', 'scripts/client-app.js', 'package.json', 'cordis.patch.yml', 'icon.jpg', 'locale/zh.json', 'locale/en.json', 'skills/fangqiu-workflow/SKILL.md']
  for (const file of active) {
    const text = readFileSync(join(root, file), 'utf8')
    assert.doesNotMatch(text, /shizhi|SHIZHI|史志编撰|史志设置/, file)
  }
  assert.equal(existsSync(join(root, 'skills', 'shizhi-workflow')), false)
  const zh = JSON.parse(readFileSync(join(root, 'locale/zh.json'), 'utf8'))
  assert.equal(zh.meta.title, '方遒工坊（Fangqiu Forge）')
})

test('现代文 7 大类 42 文体（含议论文、说明文与文学写作 4 体）与 12 项属性完整且唯一', async () => {
  const g = await load('genres.js')
  assert.equal(g.MODERN_CATEGORIES.length, 7)
  assert.equal(g.MODERN_GENRES.length, 42)
  assert.equal(new Set(g.MODERN_GENRES.map(x => x.key)).size, 42)
  const counts = {}
  for (const item of g.MODERN_GENRES) { counts[item.category] = (counts[item.category] || 0) + 1; assert.ok(g.MODERN_ATTRIBUTE_LABELS, 'labels') }
  assert.deepEqual(Object.values(counts), [9, 7, 6, 5, 6, 5, 4])
  const keys = ['purpose', 'reader', 'expression', 'structure', 'logic', 'evidence', 'norms', 'register', 'tone', 'density', 'title', 'caution']
  for (const item of g.MODERN_GENRES) {
    assert.equal(g.MODERN_GENRE_MAP[item.key], item)
    for (const key of keys) { assert.equal(typeof item[key], 'string', item.key + '.' + key); assert.ok(item[key].length >= 2, item.key + '.' + key + ' 非空') }
  }
  assert.equal(Object.keys(g.MODERN_ATTRIBUTE_LABELS).length, 12)
  assert.equal(g.MODERN_GENRE_MAP.tongzhi.label, '通知')
  assert.equal(g.MODERN_GENRE_MAP.lunwen.label, '学术论文')
  assert.equal(g.MODERN_GENRE_MAP.yilunwen.label, '议论文')
  assert.equal(g.MODERN_GENRE_MAP.yilunwen.category, 'argument')
  assert.equal(g.MODERN_GENRE_MAP.shuomingwen.label, '说明文')
  assert.equal(g.MODERN_GENRE_MAP.shuomingwen.category, 'explain')
  assert.equal(g.MODERN_GENRE_MAP.jianli.label, '简历')
  assert.equal(g.MODERN_GENRE_MAP.xiaoshuo.label, '小说')
  assert.equal(g.MODERN_GENRE_MAP.sanwen.label, '散文')
  assert.equal(g.MODERN_GENRE_MAP.shige.label, '诗歌')
  assert.equal(g.MODERN_GENRE_MAP.juben.label, '剧本')
  assert.deepEqual([...g.LITERATURE_GENRE_KEYS], ['xiaoshuo', 'sanwen', 'shige', 'juben'])
  for (const item of g.MODERN_CATEGORIES) assert.ok(counts[item.key] > 0, item.key + ' 分组非空')
})

test('名家名录 30 位（古代 12 / 现代 18），每位 5 篇不重复学习清单与风格卡', async () => {
  const w = await load('writers.js')
  assert.equal(w.WRITERS.length, 30)
  assert.equal(new Set(w.WRITERS.map(x => x.id)).size, 30)
  assert.equal(w.WRITERS.filter(x => x.branch === 'ancient').length, 12)
  assert.equal(w.WRITERS.filter(x => x.branch === 'modern').length, 18)
  for (const item of w.WRITERS) {
    assert.equal(w.WRITER_MAP[item.id], item)
    assert.ok(w.STYLE_GROUPS.includes(item.styleGroup) || item.styleGroup.length > 0, item.id + ' 风格组')
    assert.equal(item.works.length, 5, item.id + ' works')
    assert.equal(new Set(item.works).size, 5, item.id + ' works 不重复')
    for (const work of item.works) assert.ok(typeof work === 'string' && work.length >= 2)
    assert.ok(item.forms.length >= 1 && item.forms.every(x => typeof x === 'string' && x.length > 0))
    assert.ok(item.logic.length >= 20, item.id + ' logic')
    assert.ok(item.peakNote.length >= 8)
    assert.ok(item.styleCard.length >= 2 && item.styleCard.every(x => x.length >= 8))
    assert.ok(item.techniques.length >= 2)
    assert.equal(typeof item.copyright, 'string')
    if (item.branch === 'ancient') { assert.ok(item.excerpts.length >= 1); for (const e of item.excerpts) assert.ok(e.text.length > 0 && e.source.length > 0) }
    else assert.equal(item.excerpts.length, 0, '现代作家不内嵌原文')
  }
})

test('默认设置与只读安全底线', async () => {
  const s = await load('settings.js')
  const d = s.DEFAULT_SETTINGS
  assert.equal(d.schemaVersion, 4)
  assert.equal(d.branch, 'ancient')
  assert.equal(d.autoDetect, true)
  assert.equal(d.autoExecute, true)
  assert.equal(d.aiRate.targetMax, 10)
  assert.equal(d.aiRate.showHint, true)
  assert.equal(d.aiRate.autoReduceOnRequest, true)
  assert.equal(d.ancient.genre, '志书')
  assert.equal(d.modern.genre, 'baogao')
  assert.equal(Object.values(d.ancient.template).reduce((a, b) => a + b, 0), 100)
  assert.ok(d.ancient.principles.items.length >= 10)
  assert.match(d.ancient.outline.styleReference, /文风示例|非史料/)
  assert.ok(s.SAFETY_FLOOR.length >= 5)
  assert.equal(d.table.strictSource, true)
  assert.equal(s.CUSTOM_STYLE_MIN_CHARS, 500)
  assert.equal(s.AI_RATE_DISCLAIMER, '本地启发式估计，非第三方官方检测')
})

test('0.2.0 旧扁平配置自动迁移且保留自定义值', async () => {
  const s = await load('settings.js')
  const legacy = {
    schemaVersion: 2, autoDetect: false, autoExecute: true, branch: 'modern',
    template: { shu: 10, ji: 20, zhi: 55, zhuan: 10, tu: 2, biao: 2, lu: 1 },
    outline: { titleSource: 'self', useStyleReference: false, styleReference: '我的自定义示例', validate: false, validateStrictness: 'strict' },
    principles: { confirmBeforeUse: false, items: [{ id: 'mine', name: '我的自定义原则', weight: 77, scale: 'loose', custom: true }] },
  }
  const out = s.mergeSettings(legacy)
  assert.equal(out.schemaVersion, 4)
  assert.equal(out.branch, 'modern')
  assert.equal(out.autoDetect, false)
  assert.equal(out.ancient.template.zhi, 55)
  assert.equal(out.ancient.template.shu, 10)
  assert.equal(out.ancient.outline.titleSource, 'self')
  assert.equal(out.ancient.outline.useStyleReference, false)
  assert.equal(out.ancient.outline.styleReference, '我的自定义示例')
  assert.equal(out.ancient.outline.validateStrictness, 'strict')
  assert.equal(out.ancient.principles.confirmBeforeUse, false)
  assert.deepEqual(out.ancient.principles.items, [{ id: 'mine', name: '我的自定义原则', weight: 77, scale: 'loose', custom: true }])
  assert.equal(s.DEFAULT_SETTINGS.ancient.template.zhi, 30, '迁移不得污染默认值')
  const customNow = s.mergeSettings({ ancient: { template: { zhi: 40 } } })
  assert.equal(customNow.ancient.template.zhi, 40)
  assert.equal(customNow.ancient.template.shu, s.DEFAULT_SETTINGS.ancient.template.shu)
})

test('合并设置：边界清理、AI 目标取整、自定义文风 500 字门槛与文风选择校验', async () => {
  const s = await load('settings.js')
  const text500 = '文'.repeat(500)
  const styles = [
    { id: 'custom:a', name: '有效文风', branch: 'modern', styleGroup: '清议', text: '  ' + text500 + '\n' },
    { id: 'custom:b', name: '太短', branch: 'modern', text: '文'.repeat(499) },
    { id: 'custom:c', name: '', branch: 'ancient', text: text500 },
    { id: 'custom:d', name: '非法分支', branch: 'other', text: text500 },
    { id: 'custom:a', name: '重复编号', branch: 'ancient', text: text500 },
  ]
  const out = s.mergeSettings({ branch: 'bogus', modern: { genre: 'nope' }, aiRate: { targetMax: 250 }, style: { ancientWriterId: 'luxun', modernWriterId: 'custom:a', customStyles: styles } })
  assert.equal(out.branch, 'ancient')
  assert.equal(out.modern.genre, 'baogao')
  assert.equal(out.aiRate.targetMax, 100)
  assert.equal(out.style.customStyles.length, 2)
  assert.equal(out.style.customStyles[0].id, 'custom:a')
  assert.equal(out.style.customStyles[0].name, '有效文风')
  assert.equal(out.style.customStyles[0].text.replace(/\s/g, '').length, 500)
  assert.equal(out.style.ancientWriterId, '', '鲁迅是现当代作家，不能配给古文板块')
  assert.equal(out.style.modernWriterId, 'custom:a')
  assert.notEqual(out.style.customStyles[1].id, 'custom:a')
  assert.equal(s.mergeSettings({ aiRate: { targetMax: -3 } }).aiRate.targetMax, 0)
  assert.equal(s.mergeSettings({ aiRate: { targetMax: 7.6 } }).aiRate.targetMax, 8)
  assert.equal(s.mergeSettings({ aiRate: { targetMax: 'abc' } }).aiRate.targetMax, 10)
  assert.deepEqual(s.mergeSettings({ table: { strictSource: false, missingPlaceholder: '随便填' } }).table, { strictSource: true, missingPlaceholder: '待核实' })
})

test('名家和自定义文风的选中结果与提示词注入', async () => {
  const s = await load('settings.js')
  const w = await load('writers.js')
  const modern = s.mergeSettings({ branch: 'modern', modern: { genre: 'tongxun' }, style: { modernWriterId: 'sushi' } })
  assert.equal(modern.style.modernWriterId, '', '苏轼是古代作家，不能配给现代文板块')
  const lu = s.mergeSettings({ branch: 'modern', modern: { genre: 'tongxun' }, style: { modernWriterId: 'luxun' }, aiRate: { targetMax: 7, showHint: false } })
  assert.equal(lu.style.modernWriterId, 'luxun')
  assert.equal(s.selectedWriter(lu).name, '鲁迅')
  assert.equal(s.selectedWriter(lu).works.length, 5)
  assert.equal(s.selectedWriter(lu).excerpts.length, 0)
  const txt = s.formatSettings(lu)
  assert.match(txt, /现代文写作/)
  assert.match(txt, /当前板块：现代文写作|当前大板块：现代文写作/)
  assert.match(txt, /现代文文体：通讯/)
  for (const g of w.WRITER_MAP.luxun.works) assert.ok(txt.includes(g), '应注入代表作: ' + g)
  assert.ok(txt.includes(w.WRITER_MAP.luxun.logic))
  assert.match(txt, /默认目标上限 7%/)
  assert.match(txt, /本地启发式估计，非第三方官方检测/)
  assert.match(txt, /安全底线/)
  assert.doesNotMatch(txt, /莎士比亚/, '未选中的作家不应注入其全文')
  const custom = s.mergeSettings({ style: { ancientWriterId: 'custom:mine', customStyles: [{ id: 'custom:mine', name: '我的古风', branch: 'ancient', text: '古'.repeat(500) }] } })
  const card = s.formatStyleLibrary(custom)
  assert.match(card.join('\n'), /自定义文风「我的古风」/)
  assert.ok(card.join('\n').includes('古'.repeat(500)))
  assert.equal(s.selectedWriter(custom).kind, 'custom')
  const none = s.formatStyleLibrary(s.mergeSettings({}))
  assert.match(none.join('\n'), /未选择/)
})

test('AI率：模板化文本高痕迹、自然化改写复测、默认提示与免责声明', async () => {
  const a = await load('ai-rate.js')
  const template = '随着时代的发展，数字化已经成为重要趋势。首先，我们要提高认识。其次，要加强协作。最后，要落实责任。综上所述，这项工作意义重大，我们要高度重视，共同推动。总而言之，只有多维度发力，才能为发展注入新动能。'
  const first = a.assessText(template)
  // 评分是启发式启发区间：短样本封顶在“中痕迹”，高密度套话达到 42 分加成即可
  assert.ok(first.score >= 45 && first.score <= 60, '高密度套话短样本应为中高痕迹，实际 ' + first.score)
  assert.equal(first.level, '中痕迹')
  assert.equal(first.disclaimer, a.AI_RATE_DISCLAIMER)
  assert.match(first.disclaimer, /非第三方官方检测/)
  assert.ok(first.reasons.length > 0)
  assert.ok(first.metrics.clicheHits > 0 || first.metrics.templateHits > 0)
  const h = a.humanizeText(template)
  assert.ok(h.applied.length > 0)
  const after = a.assessText(h.text)
  assert.ok(after.score < first.score, '复测应低于改写前')
  assert.ok(!h.text.includes('综上所述'))
  const natural = a.assessText('清晨六点半，巷口的早点摊已经支起来了。老周把蒸笼一层层码好，抬头看了看天色，说今天大概要下雨。买菜的人还没来，他先给隔壁修车铺的老李留了两个包子。')
  assert.ok(natural.score >= 0 && natural.score <= 100)
  assert.ok(natural.score < first.score, '自然叙事应低于套话模板，实际 ' + natural.score + ' vs ' + first.score)
  assert.equal(a.assessText('太短').score, 0)
  const n1 = a.formatNotice(first, { target: 10, hintReduce: true })
  assert.match(n1, /^【AI率提示】/)
  assert.match(n1, /非第三方官方检测/)
  assert.match(n1, /默认目标上限为 10%/)
  const n2 = a.formatNotice(after, { target: 10, before: first, rewritten: true })
  assert.match(n2, /改写前约/)
  assert.match(n2, /目标上限 10%/)
  assert.match(n2, /人工复核/)
})

test('Word 降AI 预留接口：空规范不改动、字面/正则规则可应用、错误隔离', async () => {
  const a = await load('ai-rate.js')
  assert.equal(a.WORD_RULES_INTERFACE_VERSION, '0.1-draft')
  const src = '首先我们要明确目标。Moreover 需要协作。'
  const pending = a.applyWordRules(src, null)
  assert.equal(pending.text, src)
  assert.deepEqual(pending.applied, [])
  assert.match(pending.warnings.join(' '), /接口已预留/)
  const res = a.applyWordRules(src, { version: 'test-1', status: 'active', rules: [
    { id: 'r1', find: '首先', replace: '第一' },
    { id: 'r2', regex: true, pattern: '\\bMoreover\\b', replacement: '此外' },
    { id: 'bad', regex: true, pattern: '(', replacement: 'x' },
  ] })
  assert.equal(res.text, '第一我们要明确目标。此外 需要协作。')
  assert.deepEqual(res.applied, ['r1', 'r2'])
  assert.equal(res.warnings.length, 1)
  assert.match(res.warnings[0], /规则 bad 无法应用/)
})

test('意图路由：古文/现代文写作、表格、AI率、报告与显式命令', async () => {
  const auto = await load('auto.js')
  assert.equal(auto.detectMode('写一篇关于章惠与钱仓的专题史志文章'), 'task')
  assert.equal(auto.detectMode('帮我起草一份关于加强社区治理的通知'), 'task')
  assert.equal(auto.detectMode('整理这个Excel表格'), 'table')
  assert.equal(auto.detectMode('帮我查一下这段话的AI率有多少'), 'ai')
  assert.equal(auto.detectMode('降低AI率到8%以下'), 'ai')
  assert.equal(auto.detectMode('把这段话改写一下，降低AI率'), 'ai', '改写+降AI率应走 AI 率模式')
  assert.equal(auto.detectMode('帮我润色这段文字并查一下AI痕迹'), 'ai')
  assert.equal(auto.detectMode('写一段话并降低AI率'), 'task', '新建文稿仍走写作')
  assert.equal(auto.detectMode('帮我写一封关于社区治理的通知'), 'task')
  assert.equal(auto.detectMode('给这篇报告评分'), 'score')
  assert.equal(auto.detectMode('帮我写调研报告'), 'task')
  assert.equal(auto.detectMode('整理这个docx文件里的表格'), 'table')
  assert.equal(auto.detectMode('为本轮任务生成撰写报告'), 'report')
  assert.equal(auto.detectMode('给本轮正文评分'), 'score')
  assert.equal(auto.detectMode('复核本轮来源与逻辑'), 'check')
  assert.equal(auto.detectMode('把本轮读取写入记忆'), 'memory')
  assert.equal(auto.detectMode('执行 /fangqiu-table'), 'table')
  assert.equal(auto.detectMode('执行 /fangqiu-ai'), 'ai')
  assert.equal(auto.detectMode('执行 /fangqiu-check'), 'check')
  assert.equal(auto.detectMode('执行 /fangqiu-score'), 'score')
  assert.equal(auto.detectMode('执行 /fangqiu'), 'task')
  assert.equal(auto.detectMode('执行 /shizhi-score'), null, '旧命令不再被识别')
  assert.equal(auto.detectMode('查看方遒工作台'), 'settings', '新界面名称应路由到设置查询')
  assert.equal(auto.detectMode('读取当前方遒工作台'), 'settings')
  assert.equal(auto.detectMode('查看文书设置'), 'settings', '旧设置说法保留兼容')
  assert.equal(auto.detectMode('你好'), null)
  assert.equal(auto.normalizeMode(undefined), 'auto')
  assert.equal(auto.normalizeMode('table'), 'table')
  assert.equal(auto.normalizeMode('bogus'), undefined)
  assert.equal(auto.explicitMode('执行 /fangqiu-report'), 'report')
  assert.equal(auto.explicitMode('写一段诗'), null)
})

test('Config 为 volatile，且 schema 声明新旧字段', async () => {
  const { Config } = await load('config.js')
  assert.equal(Config.meta.volatile, true)
  const dict = JSON.stringify(Object.keys(Config.dict || {}))
  for (const key of ['branch', 'autoDetect', 'autoExecute', 'ancient', 'modern', 'aiRate', 'style', 'table', 'template', 'outline', 'principles']) assert.ok(dict.includes(key), 'schema key ' + key)
  assert.equal(typeof Config({}), 'object')
})
