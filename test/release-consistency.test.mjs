// 0.4.4 版本与产物一致性：横幅、帮助、协议、评分运行时、构建产物、兼容声明和文档不得各自漂移。
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { userInfo } from 'node:os'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = name => readFileSync(join(root, name), 'utf8')
const pkg = JSON.parse(read('package.json'))

test('0.4.4 版本单一数据源：包、帮助、协议与评分运行时一致', async () => {
  assert.equal(pkg.version, '0.6.3')
  const { PACKAGE_VERSION } = await import('../version.js')
  assert.equal(PACKAGE_VERSION, pkg.version)
  assert.ok(pkg.description.startsWith(`文书工作插件 ${pkg.version}：`), '包描述应声明当前版本')
  assert.ok(pkg.files.includes('version.js'), '运行时共享的版本模块必须随包发布')
  const { HELP_TEXT } = await import('../index.js')
  assert.equal(typeof HELP_TEXT, 'string')
  assert.equal(HELP_TEXT.split(/\r?\n/)[0], `文书工作（dsh-fangqiu-forge）${pkg.version} · 自动检测与显式指令`)
  const index = read('index.js')
  assert.match(index, /import \{ PACKAGE_VERSION \} from '\.\/version\.js'/)
  // 反向验证：检查当前帮助文本来源不再是旧版字面量，避免只断言新值而放过硬编码。
  assert.doesNotMatch(index, /HELP_TEXT\s*=\s*\[\s*['`]文书工作（dsh-fangqiu-forge）0\.4\./)
  const { SCORING_RUNTIME } = await import('../scoring-tool.js')
  assert.equal(SCORING_RUNTIME.packageVersion, pkg.version)
  assert.equal(SCORING_RUNTIME.contract, `scoring@${pkg.version}:five-dimension+quote-audit+precheck+history+export-typography`)
  assert.ok(SCORING_RUNTIME.features.includes('export-typography') && SCORING_RUNTIME.features.includes('rule-sync'), '规则同步需由运行时标记自证，防止旧模块冒充新版')
  const scoring = read('scoring-tool.js')
  assert.match(scoring, /import \{ PACKAGE_VERSION \} from '\.\/version\.js'/)
  assert.doesNotMatch(scoring, /new URL\('\.\/package\.json'/) 
  const protocolHead = read('docs/PROMPT_PROTOCOL.md').split(/\r?\n/).slice(0, 10).join('\n')
  assert.ok(protocolHead.includes(`协议版本：${pkg.version}`), '提示词协议头部应为当前版本')
})

test('0.4.4 产物与文档同步：设置面板、技能说明、README 与更新日志', () => {
  const template = read('scripts/client-app.js')
  const client = read('client.js')
  assert.ok(template.includes("'方遒工作台 v' + DATA.packageVersion"), '设置面板右上角徽标应读取构建注入的版本，而不是写死')
  assert.ok(client.includes("'方遒工作台 v' + DATA.packageVersion"), '生成后的客户端应保留动态徽标')
  assert.ok(!template.includes("'文书工作 v'"), '旧徽标文案不应残留')
  assert.ok(!client.includes("'文书工作 v'"), '生成产物不应残留旧徽标文案')
  assert.doesNotMatch(template, /'方遒工作台 v0\./)
  assert.doesNotMatch(client, /'方遒工作台 v0\./)
  const dataLine = client.split(/\r?\n/).find(line => line.trimStart().startsWith('const DATA = '))
  assert.ok(dataLine, 'client.js 应含注入的数据行')
  const data = JSON.parse(dataLine.slice(dataLine.indexOf('const DATA = ') + 'const DATA = '.length).replace(/;$/, ''))
  assert.equal(data.packageVersion, pkg.version, '重新运行构建脚本后 client.js 的版本应与包一致')
  assert.match(read('skills/fangqiu-workflow/SKILL.md').split(/\r?\n/).slice(0, 8).join('\n'), new RegExp('description: 文书工作流 ' + pkg.version.replaceAll('.', '\\.') + '：'))
  assert.ok(read('README.md').split(/\r?\n/).slice(0, 8).join('\n').includes(`当前版本：**${pkg.version}**`), 'README 卷首当前版本应与包一致')
  const latest = read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+) — /m)
  assert.ok(latest, '更新日志应含带日期的版本标题')
  assert.equal(latest[1], pkg.version, '更新日志置顶版本应与包一致')
})

test('0.5.2 兼容基线与使用者文档：rc.5 基线、停止适配 rc.4，rc.3 仅精确风险豁免可追溯', () => {
  assert.equal(pkg.engines.dsh, '>=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1', '声明基线必须为 rc.5；0.6.3 仅精确追加 0.4.0-rc.1，不泛化到整个 0.4.x')
  assert.equal(pkg.engines.node, '>=22')
  const agreement = read('docs/USAGE_AGREEMENT.md')
  const guide = read('docs/USER_GUIDE.md')
  const readme = read('README.md')
  const skill = read('skills/fangqiu-workflow/SKILL.md')
  assert.ok(pkg.files.includes('docs'), '使用者文档目录必须随包发布')
  for (const phrase of ['0.5.2', '自 **0.5.2** 起', '不再针对 DSH 0.3.0-rc.4 做适配', '自 0.4.4 起停止', '0.3.0-rc.3', '最低可尝试到 `0.3.0-rc.3`', '低于 rc.3 不支持', '不为 rc.3 预置或伪造', '不自动申请', '不会随插件包分发', '也不继承到', '不是兼容性修复', '风险自担', '备份', 'MIT License']) {
    assert.ok(agreement.includes(phrase), '使用协议应包含: ' + phrase)
  }
  for (const phrase of ['使用协议', '0.3.0-rc.3', '0.4.4', '强制豁免', 'sessions.json']) {
    assert.ok(guide.includes(phrase), '使用说明应包含: ' + phrase)
  }
  for (const link of ['docs/USAGE_AGREEMENT.md', 'docs/USER_GUIDE.md']) {
    assert.ok(readme.includes(link), 'README 应链接使用者文档: ' + link)
    assert.ok(skill.includes(link.replace('docs/', '../../docs/')), '技能说明应链接使用者文档: ' + link)
  }
  assert.ok(readme.includes('`engines.dsh` 为 `'+pkg.engines.dsh+'`'), 'README 应写明当前兼容范围')
  assert.ok(!/engines\.dsh` 为 `>=0\.3\.0-rc\.(?:3|4)/.test(readme), 'README 不得把旧的当前兼容范围写成现状')
  for (const phrase of ['自 0.5.2 起不再为 DSH 0.3.0-rc.4 做适配', '最低可尝试到 `0.3.0-rc.3`', '低于 rc.3 不支持', '不预置、不代授', '不会随插件或 DSH 升级继承', 'rc.3 不因豁免成为受支持']) {
    assert.ok(readme.includes(phrase), 'README 应写明 rc.5/rc.4/rc.3 政策: ' + phrase)
  }
  const prompt = read('docs/PROMPT_PROTOCOL.md')
  for (const phrase of ['0.5.2', '自 0.5.2 起不再为 DSH 0.3.0-rc.4 做适配', '你不得代替使用者授予豁免或绕过宿主版本检查']) assert.ok(prompt.includes(phrase), '提示词协议应同步版本政策: ' + phrase)
  assert.ok(!/0\.3\.0-rc\.4\s*<0\.4\.0-0/.test(read('skills/fangqiu-workflow/SKILL.md')), '技能说明不得残留旧的 rc.4 声明范围')
})

test('0.4.4 署名与嵌入材料归属：Ethostella 写明，用户已确认参考规则按 MIT 随项目分发', async () => {
  assert.equal(pkg.author, 'Ethostella')
  const { PACKAGE_AUTHOR } = await import('../version.js')
  assert.equal(PACKAGE_AUTHOR, 'Ethostella', '运行时共享署名应与 package.json 一致')
  assert.ok(pkg.files.includes('LICENSE'), '许可证必须随包发布')
  assert.match(read('LICENSE'), /^MIT License\s+Copyright \(c\) 2026 Ethostella\b/, 'MIT 版权行应写明 Ethostella')
  const template = read('scripts/client-app.js')
  assert.ok(template.includes("'© 2026 ' + DATA.packageAuthor"), '设置面板版权行应读取构建注入的署名')
  assert.doesNotMatch(template, /© 2026 Ethostella/, '模板不得把署名写死，避免与包元数据漂移')
  const client = read('client.js')
  const dataLine = client.split(/\r?\n/).find(line => line.trimStart().startsWith('const DATA = '))
  assert.ok(dataLine, 'client.js 应含构建注入的数据行')
  const data = JSON.parse(dataLine.slice(dataLine.indexOf('const DATA = ') + 'const DATA = '.length).replace(/;$/, ''))
  assert.equal(data.packageAuthor, 'Ethostella', '重建后的客户端应注入当前署名')
  assert.ok(client.includes("'© 2026 ' + DATA.packageAuthor"), '客户端应保留动态版权署名')
  const materials = read('docs/MATERIALS_ATTRIBUTION.md')
  for (const phrase of ['版权归 **Ethostella** 所有', '版权人有权限许可的部分', '因为这些是我用手机端ds生成或我自己写的', '用户明确选择“按 MIT 随项目分发（推荐）”', '按与项目相同的 [MIT License](../LICENSE) 授权', '不再标为“第三方授权待确认”']) {
    assert.ok(materials.includes(phrase), '归属说明缺少关键声明: ' + phrase)
  }
  assert.ok((materials.match(/已确认按 MIT 随项目分发/g) || []).length >= 2, '七份材料汇总行与 AI 条例行应记录确认后的许可')
  for (const name of ['audiences.txt', 'use-scenes.txt', 'innovation-deviation.txt', 'innovation-rollback.txt', 'data-procedure.txt', 'data-rules.txt', 'ai-reduction-requirements.txt']) {
    assert.ok(materials.includes('`' + name + '`'), '归属说明应逐项列出嵌入材料: ' + name)
  }
  assert.ok(!materials.includes('**目前不能确认的**'), '权利人确认后不得保留旧的待确认结论')
  assert.ok(read('README.md').includes('明确选择按与项目相同的 **MIT License'), 'README 应记录用户确认的许可')
  assert.ok(read('docs/USAGE_AGREEMENT.md').includes('已由权利人确认按 MIT 随项目分发'), '使用协议应同步许可确认')
  assert.ok(read('docs/USER_GUIDE.md').includes('确认按与项目相同的 MIT 许可'), '使用说明应同步许可确认')
  for (const doc of ['docs/USAGE_AGREEMENT.md', 'docs/USER_GUIDE.md']) {
    assert.ok(read(doc).includes('Ethostella'), doc + ' 应写明项目署名')
    assert.ok(read(doc).includes('MATERIALS_ATTRIBUTION.md'), doc + ' 应链接嵌入材料归属说明')
  }
  assert.ok(read('README.md').includes('reports/2026-12-24-office-wps-live-validation.md'), 'README 应链接最新实开验证记录')
})

test('0.5.0 安全发布治理：锁定测试依赖、最小权限 CI、安全模块随包与授权口径一致', () => {
  for (const file of ['file-policy.js', 'tool-utils.js', 'zip.js', 'package-lock.json', 'test/security-hardening.test.mjs']) assert.ok(existsSync(join(root, file)), '缺少发布文件: ' + file)
  for (const file of ['file-policy.js', 'tool-utils.js', 'zip.js']) assert.ok(pkg.files.includes(file), 'files 应含安全模块: ' + file)
  assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '3.20.1', '测试依赖版本应固定')
  const lock = JSON.parse(read('package-lock.json'))
  assert.equal(lock.lockfileVersion, 3)
  assert.equal(lock.packages[''].devDependencies['@deepseek-ai/schemastery'], '3.20.1')
  for (const dep of ['@deepseek-ai/schemastery', '@deepseek-ai/cosmokit', '@standard-schema/spec']) {
    const entry = lock.packages['node_modules/' + dep]
    assert.ok(entry && entry.dev === true && /^sha512-/.test(entry.integrity) && entry.resolved.startsWith('https://'), '锁定条目应含完整性哈希且仅开发用途: ' + dep)
  }
  // 仅当插件位于另一个 Git 仓库的子目录（历史 monorepo）时读取外层工作流；
  // 独立成库后根目录已有自己的 .git，即使被放在含 .github 的上层归档目录中也必须读包内工作流。
  const outerGit = existsSync(join(root, '..', '.git')) && !existsSync(join(root, '.git'))
  const repoCi = join(root, '..', '.github', 'workflows', 'test.yml')
  const ci = outerGit && existsSync(repoCi) ? readFileSync(repoCi, 'utf8') : read('.github/workflows/test.yml')
  if (outerGit && existsSync(repoCi)) {
    assert.match(ci, /working-directory: dsh-fangqiu-forge/, 'monorepo 生效工作流必须进入插件子目录')
    assert.match(ci, /cache-dependency-path: dsh-fangqiu-forge\/package-lock\.json/, 'monorepo CI 必须显式指向子目录锁文件')
  }
  assert.match(ci, /^permissions:\n  contents: read$/m, 'CI 应使用只读 contents 权限')
  assert.doesNotMatch(ci, /pull_request_target|write-all|contents: write/, 'CI 不应使用提权或危险触发')
  const uses = [...ci.matchAll(/uses:\s*([^\s#]+)/g)].map(m => m[1])
  assert.equal(uses.length, 2, '应仅使用两个已固定版本的官方 Actions')
  for (const ref of uses) assert.match(ref, /^actions\/(checkout|setup-node)@[0-9a-f]{40}$/, 'Actions 必须固定到完整提交 SHA: ' + ref)
  for (const cmd of ['npm ci --ignore-scripts --no-audit --no-fund', 'npm test', 'npm run build:client', 'git diff --exit-code -- client.js', 'npm pack --dry-run']) assert.ok(ci.includes(cmd), 'CI 缺少发布校验步骤: ' + cmd)
  assert.match(ci, /node-version: 22\b/, 'CI 应使用声明支持的 Node 22')
  const report = read('reports/2026-12-24-office-wps-live-validation.md')
  assert.ok(report.includes('口径更正（2026-12-24') && report.includes('初稿状态与后续确认'), '历史实开报告应明确区分初稿状态与后续许可确认')
  assert.ok(!report.includes('嵌入材料授权仍待确认') && !report.includes('嵌入材料授权尚需权利人确认'), '历史报告不得把已被确认的授权继续描述为当前待确认')
  for (const phrase of ['用户已说明参考材料是本人撰写或使用手机端 DeepSeek 生成', '按与项目相同的 MIT License 随项目分发', '不是独立版权鉴定']) assert.ok(report.includes(phrase), '报告应保留当前许可口径: ' + phrase)
  assert.ok(report.includes('../docs/MATERIALS_ATTRIBUTION.md'), '报告应指向权威归属说明')
  for (const [doc, phrases] of [
    ['docs/USAGE_AGREEMENT.md', ['工作区内读写与输出保护', 'NTFS 备用数据流', 'CRC32', '中和', '并发写入不会静默覆盖']],
    ['docs/USER_GUIDE.md', ['路径边界', 'allowOverwrite: true', 'CRC32', 'neutralizeFormulas: false']],
    ['docs/PROMPT_PROTOCOL.md', ['0.5.0 文件边界', '调用上下文', 'CRC32', '作为默认修复', '不覆盖']],
    ['skills/fangqiu-workflow/SKILL.md', ['0.6.3', '使用协议', '使用说明']],
  ]) { const text = read(doc); for (const phrase of phrases) assert.ok(text.includes(phrase), doc + ' 缺少安全口径: ' + phrase) }
})

test('0.5.0 npm 正式发布：公开元数据、官方 registry、安装说明与版本一致', () => {
  assert.equal(pkg.name, 'dsh-fangqiu-forge')
  assert.equal(pkg.version, '0.6.3')
  assert.ok(!pkg.private, '公开 npm 包不得声明 private')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'Ethostella')
  assert.equal(pkg.publishConfig?.registry, 'https://registry.npmjs.org/')
  assert.equal(pkg.publishConfig?.access, 'public')
  assert.ok(Array.isArray(pkg.keywords) && pkg.keywords.includes('dsh-plugin') && pkg.keywords.includes('deepseek-harness'))
  const lock = JSON.parse(read('package-lock.json'))
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].name, pkg.name)
  assert.equal(lock.packages[''].version, pkg.version)
  const readme = read('README.md')
  // 0.6.3 已正式发布到 npm 与 GitHub：安装说明、回执链接与当前运行状态三者分开。
  assert.ok(readme.includes('npm install dsh-fangqiu-forge@0.6.3 --save-exact'), 'README 应指向已发布的 npm 0.6.3 安装命令')
  assert.ok(readme.includes('latest=0.6.3') && readme.includes('已发布到 npm 与 GitHub main'), 'README 应回写官方 latest 与双渠道发布状态')
  assert.ok(!readme.includes('尚未发布到 npm'), 'README 当前版本说明不得残留未发布状态')
  assert.ok(readme.includes('不会自动安装') && readme.includes('不会自动重载'), 'README 应区分 npm 安装、DSH 启用与当前宿主加载')
  assert.ok(readme.includes('reports/2026-12-28-fangqiu-forge-0.6.3-publication-receipt.md'), 'README 应指向当前版本的实测发布回执')
  const guide = read('docs/USER_GUIDE.md')
  assert.ok(guide.includes('npm install dsh-fangqiu-forge@0.6.3 --save-exact'), '使用说明应指向已发布的 npm 0.6.3 安装入口')
  assert.ok(guide.includes('latest=0.6.3') && guide.includes('已正式发布并下载核验'), '使用说明应回写正式发布及下载核验')
  assert.ok(!guide.includes('尚未上传 npm'), '使用说明不得残留过时的未发布状态')
  assert.doesNotMatch(JSON.stringify(pkg), /_authToken|_auth\b|:_password|otp/i, '发布元数据不得包含凭据字段')
})

test('0.6.2 插件库图标：作者手书“方遒”原图随包导出且满足宿主格式与体积限制', () => {
  assert.equal(pkg.icon, undefined, '不应由顶层 icon 覆盖编辑器/插件库元数据')
  assert.equal(pkg.exports['./icon'], './icon.jpg')
  assert.ok(pkg.files.includes('icon.jpg'), '新图标必须随 npm 包发布')
  assert.ok(!pkg.files.includes('icon.svg'), '旧图标不再进入发布清单')
  assert.equal(existsSync(join(root, 'icon.svg')), false, '旧图标文件应移除')
  const icon = readFileSync(join(root, pkg.exports['./icon']))
  assert.equal(icon.length, 94187, '保留所供 JPEG 的原始字节数')
  assert.ok(icon.length <= 256 * 1024, '宿主插件图片上限为 256 KiB')
  assert.deepEqual([...icon.subarray(0, 3)], [0xff, 0xd8, 0xff], '必须是 JPEG（SOI 标记）')
  // 所供文件在 EOI（偏移 94161）之后还带 24 个非像素字节；原样保留，不把尾部字节当作图片内容。
  const eoi = icon.indexOf(Buffer.from([0xff, 0xd9]), 2)
  assert.ok(eoi > 0, 'JPEG 码流必须包含 EOI 结束标记')
  assert.equal(createHash('sha256').update(icon).digest('hex'), '71b4f37a046914e955dd4c0c007da88b7c4db2b5bf246163a05d93d67f88cf5a', '字画原图不得被无意替换、重编码或加白底')
})

test('0.4.4 发布文本隐私回归：不携带本机用户名、具体 Windows 用户目录或个人账号标识', () => {
  const files = []
  const visit = rel => {
    const abs = join(root, rel)
    if (!existsSync(abs)) return
    const st = statSync(abs)
    if (st.isFile()) { files.push(rel); return }
    if (!st.isDirectory()) return
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      visit(rel + '/' + entry.name)
    }
  }
  for (const entry of pkg.files) visit(entry)
  for (const required of ['README.md', 'CHANGELOG.md', 'LICENSE', 'client.js', 'scripts/client-app.js', 'docs/MATERIALS_ATTRIBUTION.md', 'reports/2026-12-24-office-wps-live-validation.md', 'test/release-consistency.test.mjs']) {
    assert.ok(files.includes(required), '隐私扫描必须覆盖发布文件: ' + required)
  }
  assert.ok(files.length > 65, '应递归覆盖 package.json 的发布清单，而不是只扫少数文件')
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const checks = [
    { code: 'wxid', re: /wxid_[A-Za-z0-9_-]{3,}/i },
    { code: 'windows-user-profile-path', re: /[A-Za-z]:\\(?:Users|Documents and Settings)\\(?![<$%{*]|用户名|user(?:name)?\b)[^\\\s"'<>|]+/i },
  ]
  // 不在源码里硬编码任何人的账号；用运行时的本机用户名检测回归泄漏。
  const username = userInfo().username
  if (username && username.length >= 4 && !['user', 'runner', 'admin', 'root', 'ubuntu', 'circleci'].includes(username.toLowerCase())) {
    checks.push({ code: 'local-username', re: new RegExp(escape(username), 'i') })
  }
  const hits = []
  for (const rel of files) {
    // 文本按 latin1 逐字节读；DOCX/XLSX 等归档同时扫原始字节，避免只看扩展名就跳过。
    const bytes = readFileSync(join(root, rel)).toString('latin1')
    for (const check of checks) if (check.re.test(bytes)) hits.push(rel + ' :: ' + check.code)
  }
  assert.deepEqual(hits, [], '发布物中检出隐私线索，应改为通用占位: ' + hits.join(', '))
})
