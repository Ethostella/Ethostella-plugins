// 0.5.0 安全回归：路径边界、资源上限、CSV 公式中和、并发独占/原子覆盖、ZIP 完整性与授权口径。
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, readdir, writeFile, mkdir, symlink, rm, stat } from 'node:fs/promises'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'
import { readZip, writeZip, crc32 } from '../zip.js'
import { rowsToCsv, parseDelimited, neutralizeCsvFormula } from '../table-io.js'
import { writeOutput, writeImplicitOutput, checkOoxmlCompatibility } from '../tool-utils.js'
import { buildDocxFromMarkdown } from '../document-io.js'

const STORE = join(tmpdir(), 'dsh-lit-security-sessions-' + process.pid + '-' + Date.now())
process.env.DSH_LITERATURE_SESSIONS_FILE = join(STORE, 'sessions.json')
process.on('exit', () => { try { rmSync(STORE, { recursive: true, force: true }) } catch {} })
function mount() {
  const tools = new Map()
  const ctx = { logger: { warn() {}, info() {} }, tools: { register(t) { tools.set(t.name, t) } }, commands: { register() {} }, skills: { registerProvider() {} }, inject(deps, cb) { cb(ctx) } }
  apply(ctx, {})
  return name => tools.get(name)
}
function sessionExec(cwd) { return { agent: { session: { cwd }, ctx: { get(name) { return name === 'workingDirectory' ? { get: () => cwd } : undefined } } } } }
async function sandbox() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-lit-security-'))
  const ws = join(root, 'workspace'), outside = join(root, 'outside')
  await mkdir(ws, { recursive: true }); await mkdir(outside, { recursive: true })
  await writeFile(join(ws, '输入.csv'), '项目,数值\n甲,1\n乙,2\n', 'utf8')
  await writeFile(join(outside, 'secret.txt'), 'TOP_SECRET', 'utf8')
  await writeFile(join(outside, 'secret.csv'), '项目,数值\n机密,9\n', 'utf8')
  return { root, ws, outside, exec: sessionExec(ws), cleanup: () => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) }
}

test('F-01/F-07 输入输出仅限会话目录，拒绝绝对、上级、UNC、ADS、符号链接；缺会话上下文失败关闭', async () => {
  const t = await sandbox()
  try {
    const tool = mount()('literature_table')
    for (const inputPath of [join(t.outside, 'secret.csv'), t.outside + '/secret.csv', '\\\\server\\share\\secret.csv', '../outside/secret.csv', '..\\outside\\secret.csv', '输入.csv:secret', '输入.csv::$DATA', 'bad\u0000.csv']) {
      const r = await tool.execute({ action: 'read', inputPath }, t.exec)
      assert.equal(r.ok, false, '应拒绝读取 ' + JSON.stringify(inputPath)); assert.match(r.error, /相对路径|上级目录|控制字符|空字符|ADS|冒号|UNC|当前会话/); assert.equal(JSON.stringify(r).includes('TOP_SECRET'), false)
    }
    for (const outputPath of [join(t.outside, 'leak.xlsx'), '../outside/leak.xlsx', '\\\\host\\share\\leak.xlsx', '结果.xlsx:ads', '结果.xlsx\u0000']) {
      const r = await tool.execute({ action: 'convert', inputPath: '输入.csv', outputPath }, t.exec)
      assert.equal(r.ok, false, '应拒绝输出 ' + JSON.stringify(outputPath)); assert.equal(existsSync(join(t.outside, 'leak.xlsx')), false)
    }
    for (const args of [{ action: 'read', inputPath: '输入.csv' }, { action: 'convert', inputPath: '输入.csv' }]) {
      assert.equal((await tool.execute(args)).ok, false); const r = await tool.execute(args, {}); assert.equal(r.ok, false); assert.match(r.error, /会话工作目录/)
      const r2 = await tool.execute(args, { agent: { ctx: { get: () => undefined } } }); assert.equal(r2.ok, false); assert.match(r2.error, /会话工作目录/)
    }
    const doc = mount()('literature_document')
    assert.equal((await doc.execute({ content: '# 标题\n\n正文' })).ok, false)
    assert.equal((await doc.execute({ content: '# 标题\n\n正文', outputPath: join(t.ws, 'a.docx') }, t.exec)).ok, false)
    await symlink(t.outside, join(t.ws, 'escape'), process.platform === 'win32' ? 'junction' : 'dir')
    const linkedRead = await tool.execute({ action: 'read', inputPath: 'escape/secret.csv' }, t.exec); assert.equal(linkedRead.ok, false); assert.match(linkedRead.error, /符号链接|联接/); assert.equal(linkedRead.tables, undefined)
    const linkedOut = await tool.execute({ action: 'convert', inputPath: '输入.csv', outputPath: 'escape/leak.csv' }, t.exec); assert.equal(linkedOut.ok, false); assert.match(linkedOut.error, /符号链接|联接/); assert.equal(existsSync(join(t.outside, 'leak.csv')), false)
    const linkedDoc = await doc.execute({ content: '# 标题\n\n正文', outputPath: 'escape/leak.docx' }, t.exec); assert.equal(linkedDoc.ok, false); assert.match(linkedDoc.error, /符号链接|联接/); assert.equal(existsSync(join(t.outside, 'leak.docx')), false)
    const linkedDir = await tool.execute({ action: 'convert', inputPath: '输入.csv', outputDir: 'escape' }, t.exec); assert.equal(linkedDir.ok, false); assert.match(linkedDir.error, /符号链接|联接/); assert.deepEqual(await readdir(t.outside), ['secret.csv', 'secret.txt'])
    const research = mount()('literature_research'); const rr = await research.execute({ action: 'inspect_files', files: ['../outside/secret.txt', 'escape/secret.csv', '输入.csv'] }, t.exec)
    assert.equal(rr.ok, true, rr.error); assert.equal(rr.files[0].status, 'rejected'); assert.equal(rr.files[1].status, 'rejected'); assert.equal(rr.files[2].status, 'preflight_ok')
    const scoring = mount()('literature_scoring'); const sc = await scoring.execute({ action: 'export', outputDir: '交付' }); assert.equal(sc.ok, false); assert.match(sc.error, /会话工作目录/)
  } finally { await t.cleanup() }
})

test('F-02/F-08 ZIP：默认上限拒绝炸弹/加密/多卷/ZIP64/重名/非法名/异常解压长度', () => {
  const zeros = Buffer.alloc(1024 * 1024)
  const bomb = writeZip([{ name: 'zeros.bin', data: zeros }])
  assert.ok(bomb.length < zeros.length / 100, '测试输入应高度压缩')
  assert.throws(() => readZip(bomb), /压缩比异常/)
  assert.throws(() => readZip(bomb, { maxEntryUncompressedBytes: 100, maxCompressionRatio: 1000000 }), /单项上限/)
  assert.throws(() => readZip(bomb, { maxTotalUncompressedBytes: 1000, maxCompressionRatio: 1000000 }), /声明解压总量/)
  const two = writeZip([{ name: 'a.txt', data: 'a' }, { name: 'b.txt', data: 'b' }])
  assert.throws(() => readZip(two, { maxEntries: 1 }), /条目数超过上限/)
  assert.throws(() => readZip(two, { maxInputBytes: two.length - 1 }), /输入超过/)
  const dup = writeZip([{ name: 'same.txt', data: 'a' }, { name: 'same.txt', data: 'b' }])
  assert.throws(() => readZip(dup), /重名条目/)
  for (const bad of ['../x', 'x\\yx', '/abcd', 'a/../']) {
    const originalName = 'sample'.slice(0, bad.length).padEnd(bad.length, 'z')
    const z = writeZip([{ name: originalName, data: 'hello' }]); const cd = z.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    z.write(bad, 30, 'utf8'); z.write(bad, cd + 46, 'utf8')
    const short = bad.slice(0, originalName.length)
    if (bad.length === originalName.length) assert.throws(() => readZip(z), /名称非法|不允许上级目录|名称非法/)
  }
  assert.throws(() => readZip(Buffer.from('not a zip file, too short')), /不是有效|长度不足/)
  // 加密标志：本地与中央保持一致，解析阶段即拒绝，不会尝试解密。
  const enc = Buffer.from(two); let cd = enc.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); enc.writeUInt16LE(enc.readUInt16LE(6) | 1, 6); enc.writeUInt16LE(enc.readUInt16LE(cd + 8) | 1, cd + 8); assert.throws(() => readZip(enc), /已加密/)
  // 未知压缩方法。
  const method = Buffer.from(two); cd = method.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); method.writeUInt16LE(12, 8); method.writeUInt16LE(12, cd + 10); assert.throws(() => readZip(method), /不支持的 ZIP 压缩方式/)
  // 本地头方法被篡改，与中央目录不一致。
  const inconsistent = Buffer.from(two); inconsistent.writeUInt16LE(0, 8); assert.throws(() => readZip(inconsistent), /本地文件头与中央目录不一致/)
  // 声明 ZIP64 条目总数；多卷标记。
  const z64 = Buffer.from(two); cd = z64.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); const eocd = z64.length - 22; z64.writeUInt16LE(0xffff, eocd + 10); z64.writeUInt16LE(0xffff, eocd + 8); assert.throws(() => readZip(z64), /ZIP64/)
  const multi = Buffer.from(two); multi.writeUInt16LE(1, multi.length - 18); assert.throws(() => readZip(multi), /多卷/)
  // 压缩数据 > 声明长度：惰性 get 受 maxOutputLength 限制，不按实际展开量无限分配。
  const rnd = randomBytes(2048); const zipLong = writeZip([{ name: 'random.bin', data: rnd }]); const shortDeclared = Buffer.from(zipLong); cd = shortDeclared.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); shortDeclared.writeUInt32LE(1024, 22); shortDeclared.writeUInt32LE(1024, cd + 24)
  // 同时调整声明 CRC 无关，长度限制应先于 CRC 检查报错。
  const archiveLong = readZip(shortDeclared); assert.throws(() => archiveLong.get('random.bin'), /解压|长度|上限|超过/)
  // 惰性：CRC 损坏在解析时通过，读取该条目才失败。
  const crcBad = Buffer.from(zipLong); crcBad.writeUInt32LE((crcBad.readUInt32LE(14) ^ 1) >>> 0, 14); crcBad.writeUInt32LE((crcBad.readUInt32LE(cd + 16) ^ 1) >>> 0, cd + 16)
  const lazy = readZip(crcBad); assert.equal(lazy.size, 1); assert.equal(lazy.has('random.bin'), true); assert.deepEqual([...lazy.keys()], ['random.bin']); assert.doesNotThrow(() => [...lazy.keys()]); assert.throws(() => lazy.get('random.bin'), /CRC32/)
})

test('F-02/F-08 OOXML 预检真正解压校验：损坏 CRC 判 fail，合法新生成 DOCX 不误报', async () => {
  const built = buildDocxFromMarkdown('# 正常标题\n\n正文一段。', { title: '完整性测试' }).buffer
  const ok = checkOoxmlCompatibility(built, 'docx'); assert.equal(ok.status, 'pass'); assert.equal(ok.checks.find(c => c.item.includes('CRC32')).passed, true)
  const corrupt = Buffer.from(built); const cd = corrupt.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); assert.ok(cd > 0); corrupt.writeUInt32LE((corrupt.readUInt32LE(14) ^ 0x1) >>> 0, 14); corrupt.writeUInt32LE((corrupt.readUInt32LE(cd + 16) ^ 0x1) >>> 0, cd + 16)
  const bad = checkOoxmlCompatibility(corrupt, 'docx'); assert.equal(bad.status, 'fail'); assert.match(bad.error, /CRC32|校验失败/); assert.equal(bad.checks.find(c => c.item.includes('CRC32')).passed, false)
})

test('F-03 CSV 公式注入：常见触发前缀与前导空白统一中和；raw 仅显式关闭；工具导出默认启用', async () => {
  const dangerous = ['=1+1', '+SUM(A1)', '-2+3', '@SUM(1,2)', ' =1+1', '\t=1+1', '\u3000+1', '\u200b-1', '\ufeff@x', '\r=1', '\n=1', '\tplain']
  for (const v of dangerous) { const z = neutralizeCsvFormula(v); assert.ok(z.startsWith("'"), JSON.stringify(v) + ' 应加前缀'); assert.equal(z.slice(1), v); assert.equal(parseDelimited(rowsToCsv([[v], ['正常']]))[0][0], z) }
  for (const v of ['正常文本', '2026-12-24', 'a=b', '']) assert.equal(neutralizeCsvFormula(v), v)
  const raw = rowsToCsv([['=1+1']], ',', { neutralizeFormulas: false }); assert.equal(parseDelimited(raw)[0][0], '=1+1')
  assert.equal(parseDelimited(rowsToCsv([['=1+1"quoted', 'a,b'], ['=2']]))[0][0], "'=1+1\"quoted")
  const t = await sandbox(); try {
    await writeFile(join(t.ws, '危险.csv'), '公式,文本\n"=HYPERLINK(""http://example.invalid"",""点击"")",普通\n+1,2\n-1,"含,逗号"\n@evil,=2\n ,"空白前导"\n', 'utf8')
    const tool = mount()('literature_table'); const r = await tool.execute({ action: 'convert', inputPath: '危险.csv', outputPath: '安全输出.csv' }, t.exec); assert.equal(r.ok, true, r.error)
    const exported = await readFile(r.output.path, 'utf8'); assert.equal(exported.startsWith('\uFEFF'), true); const parsed = parseDelimited(exported)
    for (const row of parsed.slice(1)) for (const cell of row) if (/^[=+\-@]/.test(cell.trimStart())) assert.fail('导出的字段仍以危险前缀开头：' + cell)
    assert.equal(parsed[1][0], "'=HYPERLINK(\"http://example.invalid\",\"点击\")"); assert.equal(parsed[2][0], "'+1"); assert.equal(parsed[3][0], "'-1"); assert.equal(parsed[4][0], "'@evil"); assert.equal(parsed[4][1], "'=2")
  } finally { await t.cleanup() }
})

test('F-05 输出并发：隐式命名唯一、显式独占不覆盖、用户确认覆盖串行备份且原子替换', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-lit-atomic-')); try {
    const dir = join(root, '输出'); const jobs = Array.from({ length: 24 }, (_, i) => writeImplicitOutput(dir, '报告', '.txt', Buffer.from('内容-' + i)))
    const done = await Promise.all(jobs); const names = done.map(x => x.path); assert.equal(new Set(names).size, 24); assert.ok(names.every(x => x.startsWith(dir))); assert.equal(names.includes(join(dir, '报告.txt')), true); assert.equal(names.includes(join(dir, '报告-24.txt')), true); assert.equal(done.every(x => x.overwritten === false && x.defaulted === true), true)
    for (const x of done) assert.equal(await readFile(x.path, 'utf8'), '内容-' + done.indexOf(x))
    const exclusive = join(dir, '独占.txt'); const race = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => writeOutput(exclusive, Buffer.from('win-' + i), false)))
    assert.equal(race.filter(x => x.status === 'fulfilled').length, 1); assert.equal(race.filter(x => x.status === 'rejected').length, 7); const winner = race.findIndex(x => x.status === 'fulfilled'); assert.equal(await readFile(exclusive, 'utf8'), 'win-' + winner)
    const overwrite = join(dir, '定稿.txt'); const first = await writeOutput(overwrite, Buffer.from('初始')); assert.equal(first.overwritten, false)
    const updates = ['甲', '乙', '丙', '丁', '戊'];
    const written = await Promise.all(updates.map(x => writeOutput(overwrite, Buffer.from(x), true)))
    assert.equal(written.every(x => x.overwritten === true), true); assert.equal(new Set(written.map(x => x.backupPath)).size, updates.length)
    assert.equal(await readFile(overwrite, 'utf8'), '戊'); const history = []; for (const x of written) { assert.equal(x.backupPath.startsWith(overwrite + '.bak-'), true); history.push(await readFile(x.backupPath, 'utf8')) }
    assert.equal(history.includes('初始'), true); assert.deepEqual(history.slice().sort(), ['丁', '丙', '乙', '甲', '初始'].sort())
    assert.equal((await readdir(dir)).filter(x => x.endsWith('.tmp')).length, 0)
    await assert.rejects(writeOutput(dir, Buffer.from('x'), true), /不是普通文件/); assert.equal((await stat(dir)).isDirectory(), true)
  } finally { await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) }
})
