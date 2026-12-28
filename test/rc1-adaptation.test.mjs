// 0.6.3：DSH 0.4.0-rc.1 定向适配的静态回归。真实宿主契约探针另行保存，不在离线 npm test 中冒充宿主运行。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = name => readFileSync(join(root, name), 'utf8')
const pkg = JSON.parse(read('package.json'))
const lock = JSON.parse(read('package-lock.json'))
const RANGE = '>=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1'

test('0.6.3 仅精确追加 0.4.0-rc.1：包、锁与运行时版本一致，不泛化到其他 0.4.x', async () => {
  assert.equal(pkg.version, '0.6.3')
  assert.equal(pkg.engines.dsh, RANGE, '旧 rc.5 基线区间与精确 rc.1 必须同时保留')
  assert.equal(pkg.engines.node, '>=22')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(lock.packages[''].engines.dsh, RANGE)
  assert.doesNotMatch(pkg.engines.dsh, /0\.4\.x|>=0\.4\b|\^0\.4|~0\.4|\*/, '不得用宽范围误收其他 0.4.x 候选或正式版')
  // 反向验证：范围内只允许 rc.5 起的 0.3 区间和字面精确 0.4.0-rc.1，不能出现 rc.2、正式版或更高版本。
  const orParts = pkg.engines.dsh.split(' || ')
  assert.deepEqual(orParts, ['>=0.3.0-rc.5 <0.4.0-0', '0.4.0-rc.1'])
  const { PACKAGE_VERSION } = await import('../version.js')
  assert.equal(PACKAGE_VERSION, pkg.version)
  assert.ok(pkg.description.includes('适配 DSH 0.3.0-rc.5，0.6.3 新增适配 DSH 0.4.0-rc.1'))
  assert.ok(pkg.description.includes('自 0.5.2 起不再为 rc.4 适配'))
})

test('0.6.3 说明书与政策同步精确范围、历史政策及已发布到 npm 与 GitHub 的状态', () => {
  const readme = read('README.md')
  const guide = read('docs/USER_GUIDE.md')
  const agreement = read('docs/USAGE_AGREEMENT.md')
  const protocol = read('docs/PROMPT_PROTOCOL.md')
  const skill = read('skills/fangqiu-workflow/SKILL.md')
  const materials = read('docs/MATERIALS_ATTRIBUTION.md')
  for (const [name, text] of [['README.md', readme], ['USER_GUIDE.md', guide], ['USAGE_AGREEMENT.md', agreement]]) {
    assert.ok(text.includes('`'+RANGE+'`'), name + ' 应写出完整的新兼容范围')
    assert.ok(text.includes('0.6.3'), name + ' 应说明 0.6.3 的适配')
    assert.ok(text.includes('0.4.0-rc.1'), name + ' 应写明精确追加的 rc.1')
    assert.match(text, /不包含 0\.4\.0 正式版|不包含 `0\.4\.0` 正式版|不含 0\.4\.0 正式版/, name + ' 应排除 0.4.0 正式版')
    assert.ok(text.includes('不保证') || text.includes('不承诺'), name + ' 应保留验证与服务边界')
  }
  for (const text of [protocol, skill]) {
    assert.ok(text.includes('0.6.3') && text.includes('0.4.0-rc.1'), '协议与技能应写入 rc.1 定向适配')
    assert.ok(text.includes('不包含 0.4.0 正式版或其他 0.4.x 预发布版'), '协议与技能应排除其余 0.4.x')
    assert.ok(text.includes('自 0.5.2 起不再为 DSH 0.3.0-rc.4 做适配') || text.includes('不再为 0.3.0-rc.4 适配'), '不得移除历史 rc.4 政策')
  }
  assert.ok(materials.includes('适用版本：**0.6.3**'))
  assert.ok(agreement.includes('自 **0.5.2** 起，本插件**不再针对 DSH 0.3.0-rc.4 做适配'))
  assert.ok(agreement.includes('rc.3 仅风险自担') && agreement.includes('最低可尝试到 rc.3'))
  assert.ok(readme.includes('已发布到 npm 与 GitHub main') && readme.includes('不会自动重载正在运行的 DSH'), 'README 应说明正式发布且安装/发布不等于已运行宿主重载')
  assert.ok(guide.includes('latest=0.6.3') && guide.includes('已正式发布并下载核验'), '使用说明应回写 npm 正式发布与官方下载核验')
  assert.ok(!readme.includes('但尚未发布到 npm') && !guide.includes('尚未上传 npm'), '当前使用文档不应残留未发布状态')
  const changelog = read('CHANGELOG.md')
  assert.ok(changelog.includes('正式发布与完整性（2026-12-28）') && changelog.includes('52190118158'), '更新日志应记录正式发布并保留 GitHub Actions 证据')
  assert.ok(changelog.includes('已发布归档不可覆盖'), '更新日志应保留 npm 不可变归档的口径')
  assert.ok(readme.includes('npm install dsh-fangqiu-forge@0.6.3 --save-exact'))
  assert.ok(guide.includes('npm install dsh-fangqiu-forge@0.6.3 --save-exact'))
  const receipt = read('reports/2026-12-28-fangqiu-forge-0.6.3-publication-receipt.md')
  for (const value of ['622394', '90', '1646340', '4f389421582104f8a59542aa5e156c7ef06ec527', 'eb89fc8bf56266509539fbb19f638b3e55632728d01751ef1f64492c0d2ed903', 'R/nkpRjzObVmbKlD2jxFkizXAqMnmhuHC2qMgaC9UV/jq4X5G6lyl6kU7KxIu0B7e+Nrcvxl+GcG1oFBm4Yt6g==', '127 通过、0 失败', '补锁验证副本', '已发布归档不可覆盖']) assert.ok(receipt.includes(value), '发布回执应保留实测值或边界: ' + value)
  assert.ok(read('CHANGELOG.md').startsWith('# 更新日志'), '更新日志应保留标题')
  assert.ok(readme.includes('（[0.6.1 界面命名回执](reports/2026-12-26-fangqiu-forge-0.6.1-publication-receipt.md)、[0.6.0 首次独立发布回执](reports/2026-12-26-fangqiu-forge-0.6.0-publication-receipt.md)保留）'), '历史发布回执链接应保留')
})
