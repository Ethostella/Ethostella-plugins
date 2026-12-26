/** 0.6.0 改名回归：旧会话只读迁移、明确边界与当前身份，不把业务域 literature 误判成旧前缀。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createWorkspaceState } from '../workspace-tools.js'
import { defaultSessionStorePath, legacySessionStorePath } from '../session-store.js'
import { explicitMode } from '../auto.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixedNow = () => new Date('2026-03-04T05:06:07.000Z')
async function withHome(fn) { const dir = await mkdtemp(join(tmpdir(), 'dsh-fangqiu-rename-')); try { await fn(dir) } finally { await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) } }
const legacyPayload = (id = 'sc-legacy', title = '旧版评分会话') => ({ version: 1, savedAt: '2026-01-01T00:00:00.000Z', sessions: { innovation: [], data: [], scoring: [{ id, title, createdAt: '2026-01-01T00:00:00.000Z', state: 'scoring', records: [], rollbackHistory: [] }] } })
async function seedLegacy(home, payload = legacyPayload()) { const dir = join(home, 'dsh-literature'); await mkdir(dir, { recursive: true }); const path = join(dir, 'sessions.json'); const text = JSON.stringify(payload, null, 2); await writeFile(path, text, 'utf8'); return { path, text } }

test('0.6.0 会话迁移：默认读取旧会话，保存写新路径，旧文件逐字节保留，重启优先新文件', async () => withHome(async (home) => {
  const env = { DSH_HOME: home }
  const legacy = await seedLegacy(home)
  const newPath = join(home, 'dsh-fangqiu-forge', 'sessions.json')
  assert.equal(defaultSessionStorePath(env), newPath)
  assert.equal(legacySessionStorePath(env), legacy.path)
  const s1 = createWorkspaceState(fixedNow, { persist: true, env })
  assert.equal(s1.store.filePath, newPath)
  assert.equal(s1.sessionPersistence.loaded, true)
  assert.equal(s1.sessionPersistence.sourcePath, legacy.path)
  assert.equal(s1.sessionPersistence.migratedFrom, legacy.path)
  assert.equal(s1.sessionPersistence.counts.scoring, 1)
  assert.equal(s1.scoring.get('sc-legacy').title, '旧版评分会话')
  assert.equal(existsSync(newPath), false, '只加载、不改写位置')
  s1.scoring.get('sc-legacy').title = '迁移后的新标题'
  const saved = await s1.save()
  assert.equal(saved.ok, true, saved.error)
  assert.equal(saved.path, newPath)
  assert.equal(existsSync(newPath), true)
  assert.equal(await readFile(legacy.path, 'utf8'), legacy.text, '旧会话文件必须原样保留')
  const written = JSON.parse(await readFile(newPath, 'utf8'))
  assert.equal(written.sessions.scoring[0].title, '迁移后的新标题')
  const s2 = createWorkspaceState(fixedNow, { persist: true, env })
  assert.equal(s2.sessionPersistence.loaded, true)
  assert.equal(s2.sessionPersistence.sourcePath, newPath)
  assert.equal(s2.sessionPersistence.migratedFrom, undefined)
  assert.equal(s2.scoring.get('sc-legacy').title, '迁移后的新标题')
}))

test('0.6.0 会话迁移边界：显式路径或新 env 不暗读旧文件；新旧均存在时优先新文件', async () => withHome(async (home) => {
  const legacy = await seedLegacy(home)
  const explicitPath = join(home, 'explicit', 'sessions.json')
  const s1 = createWorkspaceState(fixedNow, { persist: true, env: { DSH_HOME: home }, filePath: explicitPath })
  assert.equal(s1.sessionPersistence.loaded, false)
  assert.equal(s1.sessionPersistence.migratedFrom, undefined)
  assert.equal((await s1.save()).path, explicitPath)
  assert.equal(existsSync(explicitPath), true)
  const override = join(home, 'override.json')
  const env2 = { DSH_HOME: home, DSH_FANGQIU_SESSIONS_FILE: override }
  assert.equal(legacySessionStorePath(env2), null, '显式 env 不得触发旧路径兼容读取')
  assert.equal(defaultSessionStorePath(env2), override)
  const s2 = createWorkspaceState(fixedNow, { persist: true, env: env2 })
  assert.equal(s2.sessionPersistence.loaded, false)
  assert.equal(s2.sessionPersistence.migratedFrom, undefined)
  assert.equal((await s2.save()).path, override)
  assert.equal(existsSync(override), true)
  assert.equal(await readFile(legacy.path, 'utf8'), legacy.text)
  const newPath = join(home, 'dsh-fangqiu-forge', 'sessions.json')
  await mkdir(join(home, 'dsh-fangqiu-forge'), { recursive: true })
  await writeFile(newPath, JSON.stringify(legacyPayload('sc-new', '新目录已有会话')), 'utf8')
  const s3 = createWorkspaceState(fixedNow, { persist: true, env: { DSH_HOME: home } })
  assert.equal(s3.sessionPersistence.sourcePath, newPath)
  assert.equal(s3.sessionPersistence.migratedFrom, undefined)
  assert.deepEqual([...s3.scoring.sessions.keys()], ['sc-new'])
  assert.equal(s3.scoring.sessions.get('sc-new').title, '新目录已有会话')
}))

test('0.6.0 入口更名：只识别 /fangqiu 命令，旧 literature 命令不享受别名，帮助与客户端身份为新名', async () => {
  for (const [text, expected] of [['执行 /fangqiu', 'task'], ['执行 /fangqiu-score 文章', 'score'], ['执行 /fangqiu-research 资料', 'research'], ['执行 /fangqiu-innovation 题目', 'innovation']]) assert.equal(explicitMode(text), expected, text)
  for (const text of ['执行 /literature', '执行 /literature-score 文章', '执行 /literature-research 资料', '执行 literature-innovation']) assert.equal(explicitMode(text), null, text)
  const { HELP_TEXT } = await import('../index.js')
  assert.ok(HELP_TEXT.includes('dsh-fangqiu-forge') && HELP_TEXT.includes('/fangqiu-help'))
  assert.ok(!HELP_TEXT.includes('dsh-literature') && !HELP_TEXT.includes('/literature-'))
  const client = readFileSync(join(root, 'client.js'), 'utf8')
  assert.ok(client.includes("served.configForms.get('fangqiu')"))
  assert.ok(client.includes('dsh-fangqiu-forge'))
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-fangqiu-forge')
  assert.equal(pkg.repository.url, 'git+https://github.com/Ethostella/dsh-fangqiu-forge.git')
  assert.equal(Object.hasOwn(pkg.repository, 'directory'), false)
  assert.equal(pkg.homepage, 'https://github.com/Ethostella/dsh-fangqiu-forge#readme')
  assert.equal(pkg.bugs.url, 'https://github.com/Ethostella/dsh-fangqiu-forge/issues')
})

test('0.6.0 说明：开发原因、起名由来、原致谢与再次命名致谢均在 README 可读出现', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8')
  for (const phrase of ['## 开发原因', '## 起名由来', '## 致谢', '父亲需要一个专门做文职工作的辅助工具', '身边一部分开发者', '可能隐含 bug 与不足', '欢迎批评指正', '最初未公开的版本叫 `dsh-wenshu`', '毛主席 133 周年诞辰当天', '《沁园春·长沙》', '书生意气，挥斥方遒', '末尾加上 `forge`', '感谢 [Sleeping-EN](https://github.com/Sleeping-EN) 和烬月（他的 ChatGPT）', '再次感谢在命名过程中提供灵感的 [Sleeping-EN](https://github.com/Sleeping-EN)、晟汐（Sleeping-EN 的 ds），以及 Ethos（我的 ds）。']) assert.ok(readme.includes(phrase), 'README 缺少: ' + phrase)
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8')
  assert.ok(/^## \d+\.\d+\.\d+ — /m.test(changelog), '更新日志应含带日期的版本标题')
  assert.ok(changelog.includes('## 0.6.0 —'), '0.6.0 首次更名记录应保留')
  assert.ok(changelog.indexOf('## 0.6.0 —') < changelog.indexOf('## 0.5.2 —'), '0.6.0 历史记录应位于 0.5.2 之前')
})
