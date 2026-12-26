// 文学写作体裁与专项设置：名录、设置合并、Config、提示词协议注入与设置面板交互。
import test from 'node:test'
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, HELP_TEXT } from '../index.js'
import { Config } from '../config.js'
import { DEFAULT_SETTINGS, mergeSettings, formatSettings } from '../settings.js'
import {
  MODERN_CATEGORIES, MODERN_GENRES, MODERN_GENRE_MAP,
  LITERATURE_CATEGORY_KEY, LITERATURE_GENRE_KEYS, LITERATURE_DEFAULTS, LITERATURE_SETTING_LABELS, LITERATURE_OPTIONS, LITERARY_GUIDANCE, isLiteratureGenre,
} from '../genres.js'

const SETTING_KEYS = ['perspective', 'language', 'emotion', 'pacing', 'ending', 'poetryForm']
const ALL_AUTO = { perspective: 'auto', language: 'auto', emotion: 'auto', pacing: 'auto', ending: 'auto', poetryForm: 'auto' }
const TEST_STORE_DIR = join(tmpdir(), 'dsh-fangqiu-styles-' + process.pid + '-' + Date.now());
process.env.DSH_FANGQIU_SESSIONS_FILE = join(TEST_STORE_DIR, 'sessions.json');
process.on('exit', () => { try { rmSync(TEST_STORE_DIR, { recursive: true, force: true }); } catch {} });

test('文学写作专项设置：默认值、选项与标签完整且一致', () => {
  assert.equal(LITERATURE_CATEGORY_KEY, 'literature')
  assert.deepEqual(MODERN_CATEGORIES.map(item => item.key), ['official', 'affairs', 'argument', 'news', 'explain', 'workplace', 'literature'])
  const lit = MODERN_CATEGORIES[MODERN_CATEGORIES.length - 1]
  assert.equal(lit.label, '文学写作')
  assert.ok(lit.desc.length >= 10)
  assert.deepEqual([...LITERATURE_GENRE_KEYS], ['xiaoshuo', 'sanwen', 'shige', 'juben'])
  for (const [key, label] of [['xiaoshuo', '小说'], ['sanwen', '散文'], ['shige', '诗歌'], ['juben', '剧本']]) {
    assert.equal(MODERN_GENRE_MAP[key].label, label)
    assert.equal(MODERN_GENRE_MAP[key].category, 'literature')
    assert.equal(isLiteratureGenre(key), true, key)
    for (const field of Object.keys(MODERN_GENRE_MAP[key])) {
      if (['key', 'category', 'label'].includes(field)) continue
      assert.ok(MODERN_GENRE_MAP[key][field].length >= 8, key + '.' + field + ' 应为实质属性文本')
    }
  }
  for (const key of MODERN_GENRES.filter(item => item.category !== 'literature').map(item => item.key)) assert.equal(isLiteratureGenre(key), false, key)
  assert.equal(isLiteratureGenre('missing'), false)
  assert.equal(isLiteratureGenre(undefined), false)

  assert.deepEqual(Object.keys(LITERATURE_DEFAULTS), SETTING_KEYS)
  assert.deepEqual({ ...LITERATURE_DEFAULTS }, ALL_AUTO)
  assert.deepEqual(Object.keys(LITERATURE_SETTING_LABELS), SETTING_KEYS)
  assert.deepEqual(Object.keys(LITERATURE_OPTIONS), SETTING_KEYS)
  for (const key of SETTING_KEYS) {
    assert.equal(typeof LITERATURE_SETTING_LABELS[key], 'string')
    assert.ok(LITERATURE_SETTING_LABELS[key].length >= 2)
    const options = LITERATURE_OPTIONS[key]
    assert.ok(options.length >= 3, key + ' 选项数')
    const keys = options.map(item => item.key)
    assert.equal(new Set(keys).size, keys.length, key + ' 选项 key 唯一')
    assert.equal(keys[0], 'auto', key + ' 首项为自动')
    assert.ok(keys.includes(LITERATURE_DEFAULTS[key]), key + ' 默认值属于选项')
    for (const item of options) {
      assert.match(item.key, /^[a-z_]+$/, key + ' 选项 key 格式')
      assert.equal(typeof item.label, 'string')
      assert.ok(item.label.length >= 2, key + '.' + item.key + ' 标签')
    }
  }
  assert.equal(Object.isFrozen(LITERARY_GUIDANCE), true)
  assert.equal(LITERARY_GUIDANCE.length, 4)
  for (const item of LITERARY_GUIDANCE) assert.ok(item.length >= 20)
  const guidance = LITERARY_GUIDANCE.join('\n')
  assert.match(guidance, /合情合理的艺术想象与虚构/)
  assert.match(guidance, /不得把虚构内容冒充真实史料/)
  assert.match(guidance, /不伪造出处/)
  assert.match(guidance, /不抄袭/)
  assert.match(guidance, /专项设置与文体属性优先/)
  assert.match(guidance, /AI率提示、修订对照与默认 Word 导出沿用原流程/)
})

test('文学专项设置合并：旧配置补默认、非法值回退、白名单防污染且不污染默认', () => {
  assert.deepEqual({ ...DEFAULT_SETTINGS.modern.literature }, ALL_AUTO)
  const legacy = mergeSettings({ branch: 'modern', modern: { genre: 'baogao' } })
  assert.deepEqual(legacy.modern.literature, ALL_AUTO)
  assert.notEqual(legacy.modern.literature, DEFAULT_SETTINGS.modern.literature)
  assert.notEqual(legacy.modern.literature, LITERATURE_DEFAULTS)
  legacy.modern.literature.language = 'sharp'
  assert.equal(DEFAULT_SETTINGS.modern.literature.language, 'auto')
  assert.equal(LITERATURE_DEFAULTS.language, 'auto')

  const bad = mergeSettings({ modern: { genre: 'xiaoshuo', literature: { perspective: 'nonsense', language: 42, emotion: null, pacing: '', ending: 'nope', poetryForm: ['metrical'], extra: 'x' } } })
  assert.equal(bad.modern.genre, 'xiaoshuo')
  assert.deepEqual(bad.modern.literature, ALL_AUTO)
  assert.deepEqual(Object.keys(bad.modern.literature), SETTING_KEYS)
  const noObject = mergeSettings({ modern: { genre: 'juben', literature: 'oops' } })
  assert.equal(noObject.modern.genre, 'juben')
  assert.deepEqual(noObject.modern.literature, ALL_AUTO)
  const arrayLit = mergeSettings({ modern: { literature: ['first'] } })
  assert.deepEqual(arrayLit.modern.literature, ALL_AUTO)

  const full = { perspective: 'first', language: 'lyrical', emotion: 'nostalgic', pacing: 'slow', ending: 'imagery', poetryForm: 'metrical' }
  const good = mergeSettings({ branch: 'modern', modern: { genre: 'shige', literature: { ...full, unknownField: 'ignored' } } })
  assert.equal(good.branch, 'modern')
  assert.equal(good.modern.genre, 'shige')
  assert.deepEqual(good.modern.literature, full)
  assert.deepEqual(Object.keys(good.modern.literature), SETTING_KEYS)
  const partial = mergeSettings({ modern: { genre: 'sanwen', literature: { language: 'concise', ending: 'open' } } })
  assert.deepEqual(partial.modern.literature, { ...ALL_AUTO, language: 'concise', ending: 'open' })
  const defaultsAfter = mergeSettings({})
  assert.deepEqual(defaultsAfter.modern.literature, ALL_AUTO)
})

test('Config schema：modern.literature 默认、自定义与非法值拒绝', () => {
  assert.equal(Config.meta.volatile, true)
  const modern = Config.dict.modern
  assert.equal(typeof modern, 'function')
  const def = modern()
  assert.equal(def.genre, 'baogao')
  assert.deepEqual(def.literature, ALL_AUTO)
  assert.deepEqual(Object.keys(def.literature), SETTING_KEYS)
  const custom = modern({ genre: 'shige', literature: { perspective: 'first', poetryForm: 'metrical' } })
  assert.equal(custom.genre, 'shige')
  assert.deepEqual(custom.literature, { perspective: 'first', language: 'auto', emotion: 'auto', pacing: 'auto', ending: 'auto', poetryForm: 'metrical' })
  const partial = modern({ genre: 'juben', literature: { ending: 'twist' } })
  assert.deepEqual(partial.literature, { ...ALL_AUTO, ending: 'twist' })
  for (const key of SETTING_KEYS) {
    assert.throws(() => modern({ literature: { [key]: 'bogus-option' } }), new RegExp('literature\\.' + key), key + ' 非法选项应被 schema 拒绝')
  }
  for (const key of SETTING_KEYS) assert.ok(modern.dict.literature.dict[key], key + ' 在 schema 中声明')
  assert.doesNotThrow(() => modern({ literature: { extra: 'x' } }), 'schemastery 默认忽略未知字段')
})

test('formatSettings：文学写作文体注入专项设置与边界，非文学及诗歌特例', () => {
  const nonLit = formatSettings({ branch: 'modern', modern: { genre: 'tongzhi', literature: { perspective: 'first', poetryForm: 'metrical' } } })
  assert.match(nonLit, /现代文文体：通知/)
  assert.doesNotMatch(nonLit, /文学写作专项设置|文学写作创作边界|诗体形式|诗歌专项提示|抒情主体与叙事视角/)
  assert.match(nonLit, /写作目的：/)
  const ancient = formatSettings({ branch: 'ancient' })
  assert.doesNotMatch(ancient, /文学写作专项设置|文学写作创作边界/)

  const novel = formatSettings({ branch: 'modern', modern: { genre: 'xiaoshuo', literature: { perspective: 'first', language: 'vivid', emotion: 'passionate', pacing: 'fast', ending: 'twist', poetryForm: 'rhymed' } } })
  assert.match(novel, /现代文文体：小说/)
  assert.match(novel, /文学写作专项设置（仅文学写作文体生效；与文体属性或文风库有出入时以本次专项设置与文体属性为准）：/)
  assert.match(novel, /- 叙事视角：第一人称（“我／我们”亲历或见证）/)
  assert.match(novel, /- 语言风格：华美丰赡/)
  assert.match(novel, /- 情感基调：激昂热烈/)
  assert.match(novel, /- 节奏与篇幅：明快推进/)
  assert.match(novel, /- 收束方式：意外反转/)
  assert.doesNotMatch(novel, /诗体形式|押韵诗|自由诗|散文诗|诗歌专项提示|抒情主体与叙事视角/, '小说不启用诗体形式')
  assert.match(novel, /文学写作创作边界：/)
  for (const item of LITERARY_GUIDANCE) assert.ok(novel.includes('- ' + item), '边界逐条注入')

  const poem = formatSettings({ branch: 'modern', modern: { genre: 'shige', literature: { perspective: 'multiple', poetryForm: 'prose_poem' } } })
  assert.match(poem, /现代文文体：诗歌/)
  assert.match(poem, /- 抒情主体与叙事视角：多重视角（有限视角交替）/)
  assert.match(poem, /- 诗体形式：散文诗（诗化语体、散文句式）/)
  assert.match(poem, /诗歌专项提示：抒情主体与叙事视角按诗体灵活处理，不强套小说式叙事人称。/)
  assert.match(poem, /- 语言风格：自动（贴合题材与文种）/)
  assert.match(poem, /文学写作创作边界：/)
  assert.doesNotMatch(poem, /- 叙事视角：/, '诗歌视角标签改为抒情主体与叙事视角')

  const drama = formatSettings({ branch: 'modern', modern: { genre: 'juben', literature: { ending: 'open' } } })
  assert.match(drama, /现代文文体：剧本/)
  assert.match(drama, /- 收束方式：留白余韵/)
  assert.match(drama, /- 叙事视角：自动（依文种与题材选择）/)
  assert.doesNotMatch(drama, /诗体形式|诗歌专项提示/)

  for (const key of ['xiaoshuo', 'sanwen', 'shige', 'juben']) {
    const text = formatSettings({ branch: 'modern', modern: { genre: key } })
    assert.match(text, /文学写作专项设置/, key + ' 未选专项时仍注入默认专项说明')
    assert.match(text, /- 语言风格：自动（贴合题材与文种）/)
    assert.match(text, /文学写作创作边界：/)
  }
  const essay = formatSettings({ branch: 'modern', modern: { genre: 'sanwen' } })
  assert.doesNotMatch(essay, /诗体形式|诗歌专项提示/)
})

function mount(config = {}) {
  const tools = new Map(), commands = new Map()
  let factory = null
  const ctx = {
    logger: { warn() {}, info() {} },
    tools: { register(tool) { if (tools.has(tool.name)) throw new Error('duplicate tool ' + tool.name); tools.set(tool.name, tool) } },
    commands: { register(command) { if (commands.has(command.name)) throw new Error('duplicate command ' + command.name); commands.set(command.name, command) } },
    skills: { registerProvider(create) { factory = create } },
    inject(deps, callback) { callback(ctx) },
  }
  apply(ctx, config)
  return { tools, commands, config, provider: () => factory() }
}

test('fangqiu_run：文学写作文体的中文名/键覆盖、专项设置与创作边界注入且不写回配置', async () => {
  const litConfig = { perspective: 'third_limited', language: 'lyrical', emotion: 'nostalgic', pacing: 'slow', ending: 'imagery', poetryForm: 'free' }
  const m = mount({ branch: 'ancient', autoDetect: true, autoExecute: true, modern: { genre: 'baogao', literature: { ...litConfig } } })
  const run = m.tools.get('fangqiu_run')

  const novel = await run.execute({ task: '写一个关于海边旧书店的短篇故事', mode: 'task', branch: 'modern', genre: '小说' })
  assert.equal(novel.mode, 'task')
  assert.equal(novel.branch, 'modern')
  assert.equal(novel.genre, '小说')
  assert.match(novel.protocol, /当前板块：现代文写作；文体：小说。/)
  assert.match(novel.settings, /现代文文体：小说（literature）/)
  assert.match(novel.settings, /- 叙事视角：第三人称限知（聚焦一至数个人物）/)
  assert.match(novel.settings, /- 语言风格：细腻抒情（通感、意象、长句舒展）/)
  assert.match(novel.settings, /- 情感基调：怀旧怅惘/)
  assert.match(novel.settings, /- 节奏与篇幅：舒缓铺陈（重氛围与细节）/)
  assert.match(novel.settings, /- 收束方式：以景或意象收束（画面感作结）/)
  assert.doesNotMatch(novel.settings, /诗体形式|自由诗|押韵诗|格律诗|散文诗|诗歌专项提示/, '小说不输出诗体形式')
  assert.match(novel.settings, /文学写作专项设置（仅文学写作文体生效/)
  assert.match(novel.settings, /文学写作创作边界：/)
  assert.match(novel.protocol, /二、本次为文学写作：按文体属性与文学写作专项设置创作，允许合情合理的想象与虚构；但不得把虚构内容冒充真实史料、新闻或学术来源/)
  assert.doesNotMatch(novel.protocol, /二、关键事实必须能指回真实来源/)
  assert.match(novel.protocol, /九、文学写作专项设置只对文学写作文体生效/)
  assert.match(novel.protocol, /虚构属性不取消 AI率提示、修订对照与默认 Word 导出/)

  const poem = await run.execute({ task: '写一首关于秋天的现代诗', mode: 'task', branch: 'modern', genre: '诗歌' })
  assert.equal(poem.genre, '诗歌')
  assert.match(poem.protocol, /当前板块：现代文写作；文体：诗歌。/)
  assert.match(poem.settings, /- 抒情主体与叙事视角：第三人称限知（聚焦一至数个人物）/)
  assert.match(poem.settings, /- 诗体形式：自由诗（不强制押韵，重意象与内在节奏）/)
  assert.match(poem.settings, /诗歌专项提示：抒情主体与叙事视角按诗体灵活处理，不强套小说式叙事人称。/)
  assert.match(poem.protocol, /二、本次为文学写作：/)
  assert.doesNotMatch(poem.protocol, /二、关键事实必须能指回真实来源/)

  const drama = await run.execute({ task: '写一幕发生在清晨菜市场的独幕剧', mode: 'task', branch: 'modern', genre: 'juben' })
  assert.equal(drama.genre, '剧本')
  assert.match(drama.protocol, /当前板块：现代文写作；文体：剧本。/)
  assert.match(drama.settings, /- 收束方式：以景或意象收束（画面感作结）/)
  assert.doesNotMatch(drama.settings, /诗体形式|自由诗|押韵诗|格律诗|散文诗|诗歌专项提示/, '剧本不输出诗体形式')
  assert.match(drama.protocol, /二、本次为文学写作：/)

  const notice = await run.execute({ task: '写一则社区停水通知', mode: 'task', branch: 'modern', genre: '通知' })
  assert.equal(notice.genre, '通知')
  assert.match(notice.protocol, /当前板块：现代文写作；文体：通知。/)
  assert.doesNotMatch(notice.settings, /文学写作专项设置|文学写作创作边界/)
  assert.match(notice.protocol, /二、关键事实必须能指回真实来源/)
  assert.doesNotMatch(notice.protocol, /二、本次为文学写作：/)
  assert.doesNotMatch(notice.protocol, /九、文学写作专项设置只对文学写作文体生效/)

  assert.deepEqual(m.config, { branch: 'ancient', autoDetect: true, autoExecute: true, modern: { genre: 'baogao', literature: { ...litConfig } } }, '临时板块/文体覆盖不得写回配置')
  const back = await run.execute({ task: '', mode: 'settings' })
  assert.match(back.settings, /古文文体：志书/)
  assert.match(back.settings, /现代文文体：报告/)
  assert.doesNotMatch(back.settings, /文学写作专项设置|文学写作创作边界/)

  const help = await run.execute({ task: '', mode: 'help' })
  assert.match(help.protocol, /7 大类 42 文体/)
  assert.match(help.protocol, /含议论文、说明文、文学写作：小说、散文、诗歌、剧本/)
  assert.match(help.protocol, /文学写作：小说、散文、诗歌、剧本/)
  assert.match(HELP_TEXT, /文学写作专项设置|文学写作/)
  assert.ok(run.description.includes('文学作品（小说/散文/诗歌/剧本）'), '工具描述应列出文学四体')
  assert.match(run.parameters.properties.genre.description, /xiaoshuo\/sanwen\/shige\/juben/)
  assert.match(run.parameters.properties.genre.description, /小说\/散文\/诗歌\/剧本/)
  assert.match(run.parameters.properties.genre.description, /yilunwen\/shuomingwen/)
  assert.match(run.parameters.properties.genre.description, /议论文\/说明文/)
})

test('fangqiu_run：设置预设为文学体裁时自动检测任务按文学协议执行', async () => {
  const m = mount({ branch: 'modern', autoDetect: true, autoExecute: true, modern: { genre: 'shige', literature: { perspective: 'first', language: 'lyrical', emotion: 'warm', pacing: 'balanced', ending: 'imagery', poetryForm: 'rhymed' } } })
  const run = m.tools.get('fangqiu_run')
  const res = await run.execute({ task: '帮我写一首关于故乡春天的现代诗' })
  assert.equal(res.mode, 'task')
  assert.equal(res.branch, 'modern')
  assert.equal(res.genre, '诗歌')
  assert.match(res.settings, /- 诗体形式：押韵诗（句末押大致韵、节奏鲜明）/)
  assert.match(res.settings, /- 情感基调：温暖明亮/)
  assert.match(res.protocol, /二、本次为文学写作：/)
  assert.equal(m.config.modern.genre, 'shige')
  assert.equal(m.config.modern.literature.poetryForm, 'rhymed')
})

test('议论文与说明文：归类、12 项属性、协议注入正确且不启用文学专项设置', async () => {
  const arg = MODERN_GENRE_MAP.yilunwen
  const exp = MODERN_GENRE_MAP.shuomingwen
  assert.equal(arg.label, '议论文')
  assert.equal(arg.category, 'argument')
  assert.equal(exp.label, '说明文')
  assert.equal(exp.category, 'explain')
  assert.equal(isLiteratureGenre('yilunwen'), false)
  assert.equal(isLiteratureGenre('shuomingwen'), false)
  const fields = ['purpose', 'reader', 'expression', 'structure', 'logic', 'evidence', 'norms', 'register', 'tone', 'density', 'title', 'caution']
  for (const item of [arg, exp]) for (const key of fields) { assert.equal(typeof item[key], 'string'); assert.ok(item[key].length >= 8, item.key + '.' + key + ' 应为实质属性文本') }
  assert.match(arg.expression, /议论为主/)
  assert.match(arg.structure, /引论.*本论.*结论/)
  assert.match(arg.evidence, /真实可靠.*出处可查/)
  assert.match(arg.caution, /忌/)
  assert.match(arg.evidence, /举例论证|例证比重/)
  assert.match(arg.logic, /每个核心分论点.*至少配1个/)
  assert.match(arg.evidence, /三分之?一/)
  assert.match(arg.structure, /典型事例/)
  assert.match(exp.expression, /说明为主/)
  assert.match(exp.expression, /文青式/)
  assert.match(exp.expression, /白描/)
  assert.match(exp.expression, /骈散结合/)
  assert.match(exp.register, /文青式.*严谨性表述/)
  assert.match(exp.structure, /首段.*末尾段/)
  assert.match(exp.caution, /白描/)
  assert.match(exp.structure, /说明对象/)
  assert.match(exp.evidence, /可靠依据/)
  assert.match(exp.caution, /忌/)
  const argumentSettings = formatSettings(mergeSettings({ branch: 'modern', modern: { genre: 'yilunwen' } }))
  assert.match(argumentSettings, /现代文文体：议论文（argument）/)
  assert.match(argumentSettings, /- 表达方式：议论为主/)
  assert.match(argumentSettings, /- 逻辑推进：论点统领分论点/)
  assert.doesNotMatch(argumentSettings, /文学写作专项设置|文学写作创作边界|诗体形式/)
  const explainSettings = formatSettings(mergeSettings({ branch: 'modern', modern: { genre: 'shuomingwen' } }))
  assert.match(explainSettings, /现代文文体：说明文（explain）/)
  assert.match(explainSettings, /- 表达方式：主体以说明为主/)
  assert.match(explainSettings, /- 事实证据要求：知识、数据、原理、名称须有可靠依据/)
  assert.doesNotMatch(explainSettings, /文学写作专项设置|文学写作创作边界|诗体形式/)
  const m = mount({ branch: 'ancient', autoDetect: true, autoExecute: true, modern: { genre: 'baogao' } })
  const run = m.tools.get('fangqiu_run')
  const essay = await run.execute({ task: '写一篇关于终身学习的议论文', mode: 'task', branch: 'modern', genre: '议论文' })
  assert.equal(essay.genre, '议论文')
  assert.match(essay.protocol, /当前板块：现代文写作；文体：议论文。/)
  assert.match(essay.settings, /现代文文体：议论文（argument）/)
  assert.match(essay.protocol, /二、关键事实必须能指回真实来源/)
  assert.match(essay.protocol, /## 专项规则：例证比重提升/)
  assert.match(essay.protocol, /例—析—结/)
  assert.doesNotMatch(essay.protocol, /## 专项规则：说明性文章首尾文采/)
  assert.doesNotMatch(essay.protocol, /二、本次为文学写作：/)
  assert.doesNotMatch(essay.protocol, /九、文学写作专项设置只对文学写作文体生效/)
  assert.doesNotMatch(essay.settings, /文学写作专项设置|文学写作创作边界|诗体形式/)
  const explain = await run.execute({ task: '说明一下潮汐的成因', mode: 'task', branch: 'modern', genre: 'shuomingwen' })
  assert.equal(explain.genre, '说明文')
  assert.match(explain.protocol, /当前板块：现代文写作；文体：说明文。/)
  assert.match(explain.settings, /现代文文体：说明文（explain）/)
  assert.match(explain.protocol, /二、关键事实必须能指回真实来源/)
  assert.match(explain.protocol, /## 专项规则：说明性文章首尾文采/)
  assert.match(explain.protocol, /文青病式表达或严谨性表述/)
  assert.match(explain.protocol, /骈文形式/)
  assert.doesNotMatch(explain.protocol, /## 专项规则：例证比重提升/)
  assert.doesNotMatch(explain.protocol, /二、本次为文学写作：/)
  assert.doesNotMatch(explain.settings, /文学写作专项设置|文学写作创作边界|诗体形式/)
  assert.equal(m.config.modern.genre, 'baogao', '临时文体覆盖不写回配置')
})
// ---------- 客户端：用最小 React stub 加载构建产物 client.js 并驱动设置面板 ----------
let loadedDef = null
async function loadClientDef() {
  if (loadedDef) return loadedDef
  let def = null
  const prev = globalThis.window
  globalThis.window = { __ModuleLoader__: { load(value) { def = value } } }
  try {
    await import('../client.js?fangqiu-ui-test=' + Date.now())
  } finally {
    if (prev === undefined) delete globalThis.window
    else globalThis.window = prev
  }
  assert.ok(def && typeof def.factory === 'function', 'client.js 应通过 __ModuleLoader__.load 注册 factory')
  assert.equal(def.id, 'dsh-fangqiu-forge')
  loadedDef = def
  return def
}

function walk(node, out = []) {
  if (Array.isArray(node)) { for (const item of node) walk(item, out); return out }
  if (!node || typeof node !== 'object') return out
  if ('type' in node) out.push(node)
  if (Array.isArray(node.children)) walk(node.children, out)
  return out
}
function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object') return textOf(node.children)
  return ''
}

async function mountPanel(snapshot) {
  let hooks = [], cursor = 0
  const ReactStub = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(init) {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = typeof init === 'function' ? init() : init
      return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value }]
    },
    useEffect() {},
  }
  const expand = node => {
    if (Array.isArray(node)) return node.map(expand)
    if (!node || typeof node !== 'object') return node
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return { ...node, children: Array.isArray(node.children) ? node.children.map(expand) : [] }
  }
  const def = await loadClientDef()
  const plugin = def.factory(name => { if (name === 'react') return ReactStub; throw new Error('unexpected require: ' + name) })
  const mutations = []
  const form = {
    getSnapshot: () => snapshot,
    subscribe() { return () => {} },
    async mutate(ops, revision) { mutations.push({ ops, revision }); return true },
  }
  let mainComponent = null
  const registrations = []
  const served = {
    configForms: { get(name) { assert.equal(name, 'fangqiu'); return form } },
    slots: {
      inject(name, register) { register() },
      register(meta, component) { registrations.push(meta); if (meta.name === 'main') mainComponent = component },
    },
  }
  plugin.apply({ inject(deps, callback) { callback(served) } })
  assert.equal(typeof mainComponent, 'function')
  return {
    plugin, mutations, registrations,
    render() { cursor = 0; return expand(mainComponent()) },
  }
}

test('client 设置面板：标题、右上角徽标与导航标签统一为方遒工作台，仍使用动态版本与 fangqiu 插槽', async () => {
  const snapshot = { status: 'ready', writable: true, revision: 7, value: { schemaVersion: 4, branch: 'modern', modern: { genre: 'shige', literature: { ...ALL_AUTO } } } }
  const panel = await mountPanel(snapshot)
  const { DATA } = panel.plugin._internals
  const tree = panel.render()
  const headings = walk(tree).filter(node => node.type === 'h2').map(textOf)
  assert.ok(headings.includes('方遒工作台'), '设置面板主标题应为方遒工作台')
  const badges = walk(tree).filter(node => node.props && node.props.className === 'lit-badge').map(textOf)
  const versionBadges = badges.filter(text => /^方遒工作台 v\d+\.\d+\.\d+$/.test(text))
  assert.deepEqual(versionBadges, ['方遒工作台 v' + DATA.packageVersion], '右上角应只显示一个当前版本的方遒工作台徽标')
  assert.ok(badges.includes('7 大类 · 42 文体 · 12 项属性'), '原有动态数量徽章应保留')
  assert.equal(DATA.packageVersion, '0.6.1')
  assert.ok(!textOf(tree).includes('文书设置'), '正常设置面板不应残留旧标题')
  assert.ok(!textOf(tree).includes('文书工作 v'), '正常设置面板不应残留旧徽标')
  const sidebar = panel.registrations.find(meta => meta.name === 'sidebar.panellist')
  assert.equal(sidebar.label, '方遒工作台')
  assert.equal(sidebar.id, 'fangqiu')
  assert.equal(panel.registrations.find(meta => meta.name === 'main').key, 'fangqiu')

  // 加载中/不可用分支同样显示新名称，不回退旧文案。
  for (const status of ['loading', 'unavailable']) {
    const other = await mountPanel({ status, writable: false, revision: 0, value: {} })
    const otherHeadings = walk(other.render()).filter(node => node.type === 'h2').map(textOf)
    assert.deepEqual(otherHeadings, ['方遒工作台'], status)
  }
})

function findLitBlock(tree) { return walk(tree).find(node => node.props && node.props['data-fangqiu-settings'] === 'true') }
function findSelect(tree, ariaLabel) { return walk(tree).find(node => node.type === 'select' && node.props['aria-label'] === ariaLabel) }
function findGenreSelect(tree) { return walk(tree).find(node => node.type === 'select' && node.props['aria-label'] === undefined && node.props.value && walk(node).length > 1) }
function labelTexts(tree) { return walk(tree).filter(node => node.props && node.props.className === 'lit-label').map(textOf) }

test('client 客户端：7 大类 42 文体与文学数据注入完整，normalizeSettings 校验专项设置', async () => {
  const def = await loadClientDef()
  const stub = { createElement() {}, useState() {}, useEffect() {} }
  const plugin = def.factory(() => stub)
  const { normalizeSettings, DATA } = plugin._internals
  assert.equal(DATA.categories.length, 7)
  assert.equal(DATA.genres.length, 42)
  assert.equal(Object.keys(DATA.genreMap).length, 42)
  assert.equal(DATA.genreMap.yilunwen.label, '议论文')
  assert.equal(DATA.genreMap.yilunwen.category, 'argument')
  assert.equal(DATA.genreMap.shuomingwen.label, '说明文')
  assert.equal(DATA.genreMap.shuomingwen.category, 'explain')
  assert.equal(DATA.categories[6].key, 'literature')
  assert.equal(DATA.categories[6].label, '文学写作')
  assert.equal(DATA.literatureCategoryKey, 'literature')
  assert.equal(DATA.genres.filter(item => item.category === 'literature').length, 4)
  assert.deepEqual(DATA.literatureDefaults, ALL_AUTO)
  assert.deepEqual(DATA.literatureLabels, { ...LITERATURE_SETTING_LABELS })
  assert.deepEqual(Object.keys(DATA.literatureOptions), SETTING_KEYS)
  for (const key of SETTING_KEYS) assert.deepEqual(DATA.literatureOptions[key], JSON.parse(JSON.stringify(LITERATURE_OPTIONS[key])))
  assert.equal(DATA.literaryGuidance.length, 4)
  assert.deepEqual(DATA.defaultSettings.modern, { genre: 'baogao', literature: ALL_AUTO })

  const fresh = normalizeSettings({})
  assert.deepEqual(fresh.modern, { genre: 'baogao', literature: ALL_AUTO })
  fresh.modern.literature.language = 'sharp'
  assert.equal(DATA.defaultSettings.modern.literature.language, 'auto', '规范化结果不得污染默认值')

  const legacy = normalizeSettings({ schemaVersion: 4, branch: 'modern', modern: { genre: 'baogao' } })
  assert.deepEqual(legacy.modern, { genre: 'baogao', literature: ALL_AUTO })
  const bad = normalizeSettings({ branch: 'modern', modern: { genre: 'not-a-genre', literature: { perspective: 'nonsense', language: 'lyrical', emotion: 7, pacing: 'slow', ending: 'open', poetryForm: 'metrical', extra: 'x' } } })
  assert.equal(bad.modern.genre, 'baogao')
  assert.deepEqual(bad.modern.literature, { perspective: 'auto', language: 'lyrical', emotion: 'auto', pacing: 'slow', ending: 'open', poetryForm: 'metrical' })
  assert.deepEqual(Object.keys(bad.modern.literature), SETTING_KEYS)
  const noObject = normalizeSettings({ branch: 'modern', modern: { genre: 'sanwen', literature: 'oops' } })
  assert.equal(noObject.modern.genre, 'sanwen')
  assert.deepEqual(noObject.modern.literature, ALL_AUTO)
  const full = { perspective: 'first', language: 'concise', emotion: 'serene', pacing: 'compact', ending: 'twist', poetryForm: 'metrical' }
  const custom = normalizeSettings({ schemaVersion: 4, branch: 'modern', modern: { genre: 'shige', literature: full } })
  assert.equal(custom.modern.genre, 'shige')
  assert.deepEqual(custom.modern.literature, full)
})

test('client 设置面板：文学专项设置随文体显隐、切换保留选择、保存写回并可重置', async () => {
  const initialLit = { perspective: 'first', language: 'lyrical', emotion: 'nostalgic', pacing: 'slow', ending: 'imagery', poetryForm: 'free' }
  const snapshot = { status: 'ready', writable: true, revision: 7, value: { schemaVersion: 4, branch: 'modern', modern: { genre: 'shige', literature: { ...initialLit } } } }
  const panel = await mountPanel(snapshot)
  let tree = panel.render()

  // 初始为诗歌：动态计数、文学分组、六项专项设置齐全。
  const badges = walk(tree).filter(node => node.props && node.props.className === 'lit-badge').map(textOf)
  assert.ok(badges.includes('7 大类 · 42 文体 · 12 项属性'), '动态数量徽章')
  assert.ok(walk(tree).some(node => node.type === 'optgroup' && node.props.label === '文学写作（4）'), '文学写作分组')
  assert.ok(walk(tree).some(node => node.type === 'optgroup' && node.props.label === '议论说理（6）'), '议论说理分组含 6 种文体')
  assert.ok(walk(tree).some(node => node.type === 'optgroup' && node.props.label === '说明应用（6）'), '说明应用分组含 6 种文体')
  assert.ok(findLitBlock(tree), '诗歌应显示文学专项设置')
  assert.equal(findGenreSelect(tree).props.value, 'shige')
  assert.ok(labelTexts(tree).includes('抒情主体与叙事视角'), '诗歌视角标签')
  assert.ok(!labelTexts(tree).includes('叙事视角'))
  for (const [key, label, value] of [['perspective', '叙事视角', 'first'], ['language', '语言风格', 'lyrical'], ['emotion', '情感基调', 'nostalgic'], ['pacing', '节奏与篇幅', 'slow'], ['ending', '收束方式', 'imagery'], ['poetryForm', '诗体形式', 'free']]) {
    const select = findSelect(tree, label)
    assert.ok(select, '缺少专项设置下拉：' + label)
    assert.equal(select.props.value, value, key + ' 初始值')
    const optionValues = walk(select).filter(node => node.type === 'option').map(node => node.props.value)
    assert.deepEqual(optionValues, DATA_OPTIONS[key], key + ' 选项来自 DATA')
  }
  assert.match(textOf(findLitBlock(tree)), /文学写作专项设置（仅文学写作文体生效）/)
  assert.match(textOf(findLitBlock(tree)), /文学允许合情合理的艺术虚构/)

  // 修改三项专项设置。
  findSelect(tree, '叙事视角').props.onChange({ target: { value: 'third_omniscient' } })
  tree = panel.render()
  assert.equal(findSelect(tree, '叙事视角').props.value, 'third_omniscient')
  findSelect(tree, '语言风格').props.onChange({ target: { value: 'vivid' } })
  tree = panel.render()
  assert.equal(findSelect(tree, '语言风格').props.value, 'vivid')
  findSelect(tree, '诗体形式').props.onChange({ target: { value: 'metrical' } })
  tree = panel.render()
  assert.equal(findSelect(tree, '诗体形式').props.value, 'metrical')

  // 切到小说：保留已选专项设置，诗体形式隐藏，视角标签变回叙事视角。
  findGenreSelect(tree).props.onChange({ target: { value: 'xiaoshuo' } })
  tree = panel.render()
  assert.equal(findGenreSelect(tree).props.value, 'xiaoshuo')
  assert.ok(findLitBlock(tree), '小说应显示文学专项设置')
  assert.equal(findSelect(tree, '叙事视角').props.value, 'third_omniscient', '切换文体后叙事视角应保留')
  assert.equal(findSelect(tree, '语言风格').props.value, 'vivid', '切换文体后语言风格应保留')
  assert.equal(findSelect(tree, '诗体形式'), undefined, '小说不显示诗体形式')
  assert.ok(labelTexts(tree).includes('叙事视角'))
  assert.ok(!labelTexts(tree).includes('抒情主体与叙事视角'))
  assert.ok(!labelTexts(tree).includes('诗体形式'))

  // 切到通知：文学专项设置整块隐藏。
  findGenreSelect(tree).props.onChange({ target: { value: 'tongzhi' } })
  tree = panel.render()
  assert.equal(findGenreSelect(tree).props.value, 'tongzhi')
  assert.equal(findLitBlock(tree), undefined, '非文学文体不显示文学专项设置')
  assert.equal(findSelect(tree, '叙事视角'), undefined)
  assert.equal(findSelect(tree, '语言风格'), undefined)
  assert.ok(walk(tree).some(node => node.props && node.props.className === 'lit-attr' && textOf(node).startsWith('写作目的：')), '非文学文体仍显示自身 12 项属性网格')

  // 切回诗歌：先前专项选择仍在，包括诗体形式。
  findGenreSelect(tree).props.onChange({ target: { value: 'shige' } })
  tree = panel.render()
  assert.ok(findLitBlock(tree))
  assert.equal(findSelect(tree, '叙事视角').props.value, 'third_omniscient')
  assert.equal(findSelect(tree, '语言风格').props.value, 'vivid')
  assert.equal(findSelect(tree, '诗体形式').props.value, 'metrical')
  assert.ok(labelTexts(tree).includes('抒情主体与叙事视角'))

  // 保存：modern 整组（genre + literature）写回，其余固定键照旧，并携带 revision。
  const saveButton = walk(tree).find(node => node.type === 'button' && textOf(node) === '确认并保存')
  await saveButton.props.onClick()
  tree = panel.render()
  assert.equal(panel.mutations.length, 1)
  assert.equal(panel.mutations[0].revision, 7)
  const ops = panel.mutations[0].ops
  const modernOp = ops.find(op => op.op === 'set' && op.path[0] === 'modern')
  assert.deepEqual(modernOp.value, { genre: 'shige', literature: { perspective: 'third_omniscient', language: 'vivid', emotion: 'nostalgic', pacing: 'slow', ending: 'imagery', poetryForm: 'metrical' } })
  assert.equal(ops.find(op => op.path[0] === 'schemaVersion').value, 4)
  assert.ok(ops.some(op => op.op === 'set' && op.path[0] === 'ancient'))
  assert.ok(ops.some(op => op.op === 'unset' && op.path[0] === 'template'))
  assert.ok(walk(tree).some(node => node.props && node.props.className === 'lit-status' && textOf(node).includes('已保存')))

  // 重置到默认值：回到古文默认页；再切回现代文，报告不带文学块，切到文学体裁时专项设置全部为自动。
  const resetButton = walk(tree).find(node => node.type === 'button' && textOf(node) === '恢复默认值')
  resetButton.props.onClick()
  tree = panel.render()
  assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === '古文写作设置'), '重置后默认古文页签')
  const modernTab = walk(tree).find(node => node.type === 'button' && textOf(node) === '现代文写作')
  assert.ok(modernTab)
  modernTab.props.onClick()
  tree = panel.render()
  assert.equal(findGenreSelect(tree).props.value, 'baogao')
  assert.equal(findLitBlock(tree), undefined)
  // 新增通用文种：议论说理的议论文、说明应用的说明文均可选且不显示文学专项设置。
  findGenreSelect(tree).props.onChange({ target: { value: 'yilunwen' } })
  tree = panel.render()
  assert.equal(findGenreSelect(tree).props.value, 'yilunwen')
  assert.equal(findLitBlock(tree), undefined)
  assert.ok(labelTexts(tree).includes('「议论文」写作属性（议论说理）'), '面板展示议论文属性')
  findGenreSelect(tree).props.onChange({ target: { value: 'shuomingwen' } })
  tree = panel.render()
  assert.equal(findGenreSelect(tree).props.value, 'shuomingwen')
  assert.equal(findLitBlock(tree), undefined)
  assert.ok(labelTexts(tree).includes('「说明文」写作属性（说明应用）'), '面板展示说明文属性')
  findGenreSelect(tree).props.onChange({ target: { value: 'juben' } })
  tree = panel.render()
  assert.ok(findLitBlock(tree))
  for (const [label, key] of [['叙事视角', 'perspective'], ['语言风格', 'language'], ['情感基调', 'emotion'], ['节奏与篇幅', 'pacing'], ['收束方式', 'ending']]) {
    assert.equal(findSelect(tree, label).props.value, 'auto', key + ' 重置后应为 auto')
  }
  assert.equal(findSelect(tree, '诗体形式'), undefined)
})

test('client 设置面板：三大页签分区、折叠渐进呈现且全部设置仍可达', async () => {
  const snapshot = { status: 'ready', writable: true, revision: 11, value: { schemaVersion: 4, branch: 'modern', modern: { genre: 'yilunwen' } } }
  const panel = await mountPanel(snapshot)
  let tree = panel.render()
  const tabsOf = current => walk(current).filter(node => node.type === 'button' && node.props.role === 'tab')
  let tabs = tabsOf(tree)
  assert.deepEqual(tabs.map(textOf), ['古文写作', '现代文写作', '通用'])
  assert.ok(tabs.every(tab => !('tabIndex' in tab.props)), '三个页签都应自然进入 Tab 顺序')
  assert.equal(tabs[1].props['aria-selected'], true)
  assert.equal(tabs[0].props['aria-selected'], false)
  assert.ok(walk(tree).some(node => node.props && node.props.className === 'lit-body'), '内容区独立滚动')
  const footer = walk(tree).find(node => node.props && node.props.className === 'lit-footer-row')
  assert.ok(footer)
  const button = (current, label) => walk(current).find(node => node.type === 'button' && textOf(node) === label)
  assert.equal(button(footer, '确认并保存').props.disabled, true, '未修改时保存按钮不可用')
  assert.equal(button(footer, '恢复默认值').props.disabled, false)
  const statusOf = current => walk(current).find(node => node.props && node.props.className === 'lit-status')
  assert.match(textOf(statusOf(tree)), /设置已保存/)

  // 现代文页：12 项写作属性仍在 DOM 中，但默认折叠；文体与文风保持可见。
  const attrFold = walk(tree).find(node => node.type === 'details' && walk(node).some(child => child.props && child.props.className === 'lit-attrs'))
  assert.ok(attrFold)
  assert.notEqual(attrFold.props.open, true)
  assert.equal(walk(attrFold).filter(node => node.props && node.props.className === 'lit-attr').length, 12)
  assert.ok(labelTexts(tree).includes('「议论文」写作属性（议论说理）'))
  assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === '文体'))
  assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === '文风参考'))

  // 古文页：基础项直接可见，模板/原则/示例参考收进默认折叠的「进阶设置」。
  tabs[0].props.onClick()
  tree = panel.render()
  tabs = tabsOf(tree)
  assert.equal(tabs[0].props['aria-selected'], true)
  assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === '古文写作设置'))
  assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === '文风参考'))
  const ancientFold = walk(tree).find(node => node.type === 'details' && walk(node).some(child => child.type === 'summary' && textOf(child).startsWith('进阶设置')))
  assert.ok(ancientFold)
  assert.notEqual(ancientFold.props.open, true)
  assert.deepEqual(tabsOf(tree).map(textOf), ['古文写作', '现代文写作', '通用'])
  for (const label of ['古文示例文风参考', '体例模板偏向', '核心编写原则约束']) assert.match(textOf(ancientFold), new RegExp(label))
  assert.ok(walk(ancientFold).some(node => node.type === 'label' && node.props && node.props.className === 'lit-check' && textOf(node) === '启用示例文风参考文本'))
  assert.ok(walk(ancientFold).some(node => node.props && node.props['aria-label'] === '志权重'))
  assert.ok(walk(ancientFold).some(node => node.props && node.props['aria-label'] === '自定义原则名称'))

  // 通用页：高频模式置顶，说明较长的高级规则全部折叠但未丢弃。
  findTab(tabs, '通用').props.onClick()
  tree = panel.render()
  tabs = tabsOf(tree)
  assert.equal(findTab(tabs, '通用').props['aria-selected'], true)
  assert.equal(findTab(tabs, '现代文写作').props['aria-selected'], false)
  for (const title of ['写作模式', '写作生成', '使用场景与面向对象']) assert.ok(walk(tree).some(node => node.type === 'h3' && textOf(node) === title), title)
  const folds = walk(tree).filter(node => node.type === 'details' && String(node.props.className).includes('lit-fold'))
  assert.equal(folds.length, 4)
  assert.ok(folds.every(fold => fold.props.open !== true), '高级设置默认折叠')
  assert.deepEqual(folds.map(fold => textOf(walk(fold).find(child => child.type === 'summary')).replace(/(本地启发式|已启用|已关闭|强制 · 只读|只读 · 不可关闭)$/, '')), ['AI率提示与降低', '信息与数据整理（自动检测）', '表格整理规则', '安全底线'])
  const switches = walk(tree).filter(node => node.type === 'input' && node.props.role === 'switch')
  assert.equal(switches.length, 7)
  const tableLock = switches.find(node => node.props['aria-label'] === '严格依据原始文件')
  assert.equal(tableLock.props.checked, true)
  assert.equal(tableLock.props.disabled, true)
  assert.ok(walk(tree).some(node => node.props && node.props['aria-label'] === '默认AI率目标上限'))
  assert.ok(walk(tree).some(node => node.props && node.props['aria-label'] === '数据整理合格线（分）'))
  assert.ok(walk(tree).some(node => node.props && node.props['aria-label'] === '生成方式'))
  assert.equal(panel.mutations.length, 0)
})

test('client 设置面板：草稿改动提示、保存后状态清除与条件分区即时联动', async () => {
  const snapshot = { status: 'ready', writable: true, revision: 9, value: { schemaVersion: 4, branch: 'modern', modern: { genre: 'baogao' } } }
  const panel = await mountPanel(snapshot)
  let tree = panel.render()
  const findSwitch = (current, label) => walk(current).find(node => node.type === 'input' && node.props.role === 'switch' && node.props['aria-label'] === label)
  const saveButton = current => walk(current).find(node => node.type === 'button' && textOf(node) === '确认并保存')
  const statusOf = current => walk(current).find(node => node.props && node.props.className === 'lit-status')
  findTab(walk(tree).filter(node => node.type === 'button' && node.props.role === 'tab'), '通用').props.onClick()
  tree = panel.render()
  const autoDetect = '自动检测写作、表格与 AI率意图'
  assert.equal(findSwitch(tree, autoDetect).props.checked, true)
  assert.equal(saveButton(tree).props.disabled, true)

  // 改动草稿立即显示未保存；改回原值后恢复为已保存且按钮再次禁用。
  findSwitch(tree, autoDetect).props.onChange({ target: { checked: false } })
  tree = panel.render()
  assert.equal(findSwitch(tree, autoDetect).props.checked, false)
  assert.equal(textOf(statusOf(tree)), '有未保存的更改')
  assert.equal(saveButton(tree).props.disabled, false)
  findSwitch(tree, autoDetect).props.onChange({ target: { checked: true } })
  tree = panel.render()
  assert.equal(textOf(statusOf(tree)), '设置已保存')
  assert.equal(saveButton(tree).props.disabled, true)
  assert.equal(panel.mutations.length, 0)

  // 保存后显示已保存；继续编辑必须清除旧的已保存提示。
  findSwitch(tree, autoDetect).props.onChange({ target: { checked: false } })
  tree = panel.render()
  await saveButton(tree).props.onClick()
  tree = panel.render()
  assert.equal(panel.mutations.length, 1)
  assert.equal(panel.mutations[0].ops.find(op => op.op === 'set' && op.path[0] === 'autoDetect').value, false)
  assert.match(textOf(statusOf(tree)), /已保存。下次调用/)
  findSwitch(tree, '读取后直接执行低风险步骤').props.onChange({ target: { checked: false } })
  tree = panel.render()
  assert.equal(textOf(statusOf(tree)), '有未保存的更改')
  assert.equal(saveButton(tree).props.disabled, false)

  // 角度创新开关即时展开风险声明与参数；未保存前不产生第二次写入。
  assert.equal(findSwitch(tree, '角度创新模式').props.checked, false)
  findSwitch(tree, '角度创新模式').props.onChange({ target: { checked: true } })
  tree = panel.render()
  assert.equal(findSwitch(tree, '角度创新模式').props.checked, true)
  assert.match(textOf(tree), /可能偏离主题的风险由用户自行承担/)
  assert.ok(walk(tree).some(node => node.props && node.props['aria-label'] === '角度创新总轮次上限'))
  assert.equal(panel.mutations.length, 1)
})

function findTab(tabs, label) { const tab = tabs.find(node => textOf(node) === label); assert.ok(tab, '缺少页签：' + label); return tab }

const DATA_OPTIONS = Object.fromEntries(SETTING_KEYS.map(key => [key, LITERATURE_OPTIONS[key].map(item => item.key)]))
