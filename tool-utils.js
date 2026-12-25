/** 工具层共享 I/O：严格会话目录解析、独占写/原子覆盖与 OOXML 静态预检。 */
import { open, stat, copyFile, rename, unlink, mkdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { readZip } from './zip.js'
import { resolveSessionCwd } from './file-policy.js'
export { resolveSessionCwd }

export function cleanStem(name, fallback) {
  let stem = String(name || '').replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim()
  if (!stem) stem = fallback
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(stem)) stem = '_' + stem
  return stem
}
export async function exists(p) { try { await stat(p); return true } catch { return false } }
/** @deprecated 仅用于只读命名建议；写入必须用 writeImplicitOutput 的 open('wx') 独占分配，避免先查后写竞态。 */
export async function nextAvailable(dir, stem, ext) { let p = join(dir, stem + ext); let n = 2; while (await exists(p)) { p = join(dir, stem + '-' + n + ext); n++ } return p }

/** 独占创建并写入（wx），文件已存在则抛 EEXIST；失败清理半成品。 */
async function writeExclusive(filePath, buffer) {
  let handle
  try {
    handle = await open(filePath, 'wx')
    await handle.writeFile(buffer)
    await handle.sync()
    await handle.close(); handle = null
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    if (error && error.code !== 'EEXIST') await unlink(filePath).catch(() => {})
    throw error
  }
}

/** 隐式默认输出：在会话目录内循环用 wx 抢名（stem、stem-2、…），并发调用各自得到唯一文件，绝不覆盖。 */
export async function writeImplicitOutput(dir, stem, ext, buffer, maxAttempts = 10000) {
  await mkdir(dir, { recursive: true })
  for (let n = 1; n <= maxAttempts; n++) {
    const filePath = join(dir, n === 1 ? stem + ext : stem + '-' + n + ext)
    try {
      await writeExclusive(filePath, buffer)
      return { path: filePath, bytes: buffer.length, overwritten: false, defaulted: true }
    } catch (error) { if (error && error.code === 'EEXIST') continue; throw error }
  }
  throw new Error('同名输出过多，无法为隐式默认输出分配新文件名：' + stem + ext)
}

const overwriteQueues = new Map()
function withPathLock(key, task) {
  const previous = overwriteQueues.get(key) || Promise.resolve()
  const run = previous.catch(() => {}).then(task)
  const guard = run.catch(() => {})
  overwriteQueues.set(key, guard)
  return run.finally(() => { if (overwriteQueues.get(key) === guard) overwriteQueues.delete(key) })
}

async function uniqueBackupPath(filePath) {
  const base = filePath + '.bak-' + Date.now()
  for (let n = 1; n < 10000; n++) {
    const candidate = n === 1 ? base : base + '-' + n
    try {
      await copyFile(filePath, candidate, constants.COPYFILE_EXCL)
      return candidate
    } catch (error) { if (error && error.code === 'EEXIST') continue; throw error }
  }
  throw new Error('无法分配唯一的备份文件名：' + base)
}

/** 显式输出：默认 wx 独占；用户明确确认覆盖时在同目录先独占备份、再用临时文件 + rename 原子替换。 */
export async function writeOutput(filePath, buffer, allowOverwrite = false, implicit = false) {
  if (implicit) {
    // 兼容旧调用点：隐式输出仍走独占写，但不负责自动编号（生产代码应改用 writeImplicitOutput）。
    await mkdir(dirname(filePath), { recursive: true })
    try { await writeExclusive(filePath, buffer); return { path: filePath, bytes: buffer.length, overwritten: false, defaulted: true } }
    catch (error) { if (error && error.code === 'EEXIST') throw new Error('输出文件已存在：' + filePath + '。隐式输出不会覆盖，请改用 writeImplicitOutput 分配新名字。'); throw error }
  }
  if (!allowOverwrite) {
    await mkdir(dirname(filePath), { recursive: true })
    try { await writeExclusive(filePath, buffer); return { path: filePath, bytes: buffer.length, overwritten: false } }
    catch (error) {
      if (error && error.code === 'EEXIST') throw new Error('输出文件已存在：' + filePath + '。隐式默认输出自动编号；显式输出请换名，用户明确确认覆盖时再传 allowOverwrite=true（会先备份）。')
      throw error
    }
  }
  return withPathLock(filePath, async () => {
    await mkdir(dirname(filePath), { recursive: true })
    let existing = null
    try { existing = await stat(filePath) } catch (error) { if (!error || error.code !== 'ENOENT') throw error }
    if (!existing) {
      try { await writeExclusive(filePath, buffer); return { path: filePath, bytes: buffer.length, overwritten: false } }
      catch (error) { if (error && error.code === 'EEXIST') throw new Error('输出文件在覆盖过程中被其他写入者创建，请重试：' + filePath); throw error }
    }
    if (!existing.isFile()) throw new Error('输出路径已存在但不是普通文件，拒绝覆盖：' + filePath)
    let backupPath
    try { backupPath = await uniqueBackupPath(filePath) } catch (error) { throw new Error('覆盖前备份失败，原输出未改动：' + String(error && error.message || error)) }
    const backupInfo = await stat(backupPath)
    if (backupInfo.size !== existing.size) { await unlink(backupPath).catch(() => {}); throw new Error('覆盖前备份大小校验失败，原输出未改动：' + filePath) }
    const tempPath = join(dirname(filePath), '.' + randomBytes(8).toString('hex') + '.tmp')
    let handle
    try {
      handle = await open(tempPath, 'wx')
      await handle.writeFile(buffer); await handle.sync(); await handle.close(); handle = null
      await rename(tempPath, filePath)
    } catch (error) {
      if (handle) await handle.close().catch(() => {})
      await unlink(tempPath).catch(() => {})
      throw new Error('原子替换输出失败，原输出仍保留且备份为 ' + backupPath + '：' + String(error && error.message || error))
    }
    return { path: filePath, bytes: buffer.length, overwritten: true, backupPath }
  })
}
export function renderText(value, key) { return [{ type: 'text', text: String((value && (value[key] || value.summary || value.message || value.error)) || '') }] }

/** 只做 OOXML 包结构静态预检；不声称实际启动过 Office/WPS。 */
export function checkOoxmlCompatibility(buffer, format) {
  const required = format === 'docx' ? ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml'] : ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels']
  try {
    const entries = readZip(buffer)
    const missing = required.filter(n => !entries.has(n))
    const names = [...entries.keys()]
    const macro = names.some(n => /vbaProject\.bin$/i.test(n))
    const externalTemplates = names.some(n => /externalLink/i.test(n))
    // 不只查看文件名：逐项真正解压并校验长度/CRC32，使损坏的 OOXML 在静态预检即失败；归档仍保持有界惰性读取。
    let integrity = true
    try { for (const name of names) entries.get(name) } catch { integrity = false }
    const checks = [{ item: 'ZIP 包及目录完整', passed: true }, { item: '条目解压长度与 CRC32 校验', passed: integrity }, { item: '必需 OOXML 部件齐全', passed: missing.length === 0 }, { item: '无宏部件', passed: !macro }, { item: '无外部工作簿链接', passed: !externalTemplates }]
    return { status: !integrity ? 'fail' : missing.length === 0 && !macro && !externalTemplates ? 'pass' : 'warning', ...(integrity ? {} : { error: 'ZIP 条目解压、长度或 CRC32 校验失败' }), format, standard: 'Office Open XML（.docx/.xlsx）', checks, missing, actualOfficeOpened: false, actualWpsOpened: false, note: '静态预检只确认标准 OOXML 包结构，不等同于在 Microsoft Office 或 WPS 中实际打开、编辑或运行兼容性检查器；两软件实机验收未自动化。' }
  } catch (error) { return { status: 'fail', format, error: String(error && error.message || error), checks: [], actualOfficeOpened: false, actualWpsOpened: false } }
}
