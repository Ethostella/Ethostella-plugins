/** 会话工作目录隔离与有界读取：所有工具的文件参数只能是相对路径，符号链接/联接不得越出会话目录。 */
import { open, lstat, realpath, stat } from 'node:fs/promises'
import { resolve, relative, isAbsolute, sep, join } from 'node:path'

/** 从宿主会话上下文取得实际工作目录；缺失、异常或空值一律失败关闭，绝不回退 process.cwd()。 */
export function resolveSessionCwd(exec) {
  if (!exec || typeof exec !== 'object' || !exec.agent) throw new Error('无法确定会话工作目录：缺少宿主会话上下文，已拒绝访问本地文件。')
  let value
  try {
    const agent = exec.agent
    const service = agent.ctx && typeof agent.ctx.get === 'function' ? agent.ctx.get('workingDirectory') : undefined
    value = service && typeof service.get === 'function' ? service.get(agent.session) : undefined
  } catch (error) { throw new Error('无法确定会话工作目录：读取宿主工作目录失败（' + String(error && error.message || error) + '），已拒绝访问本地文件。') }
  if (typeof value !== 'string' || value.trim() === '') throw new Error('无法确定会话工作目录：宿主未返回有效的会话目录，已拒绝访问本地文件。')
  return resolve(value.trim())
}

/** 校验并规范化会话目录（解析根目录本身的链接），返回可审计上下文。 */
export async function openWorkspace(exec) {
  const requested = resolveSessionCwd(exec)
  let info
  try { info = await stat(requested) } catch (error) { throw new Error('会话工作目录不存在或无权访问：' + requested + '（' + String(error && error.code || error) + '）') }
  if (!info.isDirectory()) throw new Error('会话工作目录不是目录：' + requested)
  const cwd = await realpath(requested)
  return Object.freeze({ cwd, source: 'agent.workingDirectory', policy: 'session-workspace-confined' })
}
export function workspaceMeta(workspace) { return { cwd: workspace.cwd, source: workspace.source, policy: workspace.policy } }

function inside(root, target) {
  const rel = relative(root, target)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}
function checkedRaw(root, raw, label) {
  if (typeof raw !== 'string' || raw.trim() === '') throw new Error(label + '不能为空。')
  const value = raw.trim()
  if (value.includes('\0')) throw new Error(label + '包含非法空字符，已拒绝。')
  if (isAbsolute(value) || /^[A-Za-z]:/.test(value) || /^[\\/]{2}/.test(value)) throw new Error(label + '必须是从会话工作目录出发的相对路径，不接受绝对路径或 UNC 路径：' + value)
  if (value.split(/[\\/]+/).some(segment => segment === '..')) throw new Error(label + '不允许包含上级目录片段 ..，已拒绝：' + value)
  if (value.includes(':')) throw new Error(label + '不允许包含冒号或 NTFS 备用数据流语法，已拒绝：' + value)
  const candidate = resolve(root, value)
  if (!inside(root, candidate)) throw new Error(label + '越出会话工作目录，已拒绝：' + value)
  return { value, candidate }
}

/** 逐段检查已存在的输出路径：拒绝链接/联接和把父级当普通文件的路径。 */
async function walkOutput(root, candidate, label, kind) {
  const rel = relative(root, candidate)
  const parts = rel === '' ? [] : rel.split(sep).filter(Boolean)
  if (parts.length === 0 && kind === 'file') throw new Error(label + '必须指向会话工作目录内的文件，不能是目录根本身。')
  let cur = root
  for (let i = 0; i < parts.length; i++) {
    cur = join(cur, parts[i])
    let info
    try { info = await lstat(cur) } catch (error) { if (error && error.code === 'ENOENT') return candidate; throw new Error(label + '无法访问：' + cur + '（' + String(error && error.code || error) + '）') }
    if (info.isSymbolicLink()) throw new Error(label + '不允许经过符号链接或目录联接：' + cur)
    if (i < parts.length - 1) { if (!info.isDirectory()) throw new Error(label + '的上级路径不是目录：' + cur) } else if (kind === 'directory') { if (!info.isDirectory()) throw new Error(label + '已存在但不是目录：' + cur) } else if (!info.isFile()) throw new Error(label + '已存在但不是普通文件：' + cur)
  }
  const real = await realpath(candidate)
  if (!inside(root, real)) throw new Error(label + '经链接解析后越出会话工作目录，已拒绝：' + candidate)
  return candidate
}

/** 输入文件必须位于会话工作目录内；解析真实路径后再次验证，阻断符号链接/联接外指。 */
export async function resolveWorkspaceFile(workspace, raw, label = '文件路径') {
  const { value, candidate } = checkedRaw(workspace.cwd, raw, label)
  // 即使最终目标不存在，也先检查已存在前缀不含链接，避免把错误混成“文件不存在”。
  await walkOutput(workspace.cwd, candidate, label, 'file')
  let real
  try { real = await realpath(candidate) } catch (error) { if (error && error.code === 'ENOENT') throw new Error(label + '不存在：' + value + '（仅允许会话工作目录内的相对路径）'); throw new Error(label + '无法访问：' + value + '（' + String(error && error.code || error) + '）') }
  if (!inside(workspace.cwd, real)) throw new Error(label + '经链接解析后越出会话工作目录，已拒绝：' + value)
  const info = await stat(real)
  if (!info.isFile()) throw new Error(label + '不是普通文件：' + value)
  return real
}

/** 输出文件：词法检查 + 已存在前缀逐段 lstat，拒绝任何符号链接/联接与目录误用。 */
export async function resolveWorkspaceOutputFile(workspace, raw, label = '输出路径') {
  const { candidate } = checkedRaw(workspace.cwd, raw, label)
  return walkOutput(workspace.cwd, candidate, label, 'file')
}

/** 输出目录：同上但允许目录本身；缺省由调用方传相对 output 等。 */
export async function resolveWorkspaceDirectory(workspace, raw, label = '输出目录') {
  const { candidate } = checkedRaw(workspace.cwd, raw, label)
  return walkOutput(workspace.cwd, candidate, label, 'directory')
}

/** 通过已打开的句柄做有界读取：读取前 fstat、最多 maxBytes、读取中增长也拒绝，避免 stat→read 竞态。 */
export async function readFileLimited(filePath, maxBytes) {
  const handle = await open(filePath, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile()) throw new Error('不是普通文件：' + filePath)
    if (info.size > maxBytes) throw new Error('文件超过 ' + Math.round(maxBytes / 1024 / 1024) + 'MB 上限，未读取')
    const chunks = []
    let total = 0
    for (;;) {
      const want = Math.min(64 * 1024, maxBytes - total + 1)
      const chunk = Buffer.allocUnsafe(want)
      const { bytesRead } = await handle.read(chunk, 0, want, null)
      if (bytesRead === 0) break
      total += bytesRead
      if (total > maxBytes) throw new Error('文件超过 ' + Math.round(maxBytes / 1024 / 1024) + 'MB 上限，未读取')
      chunks.push(chunk.subarray(0, bytesRead))
    }
    return Buffer.concat(chunks, total)
  } finally { await handle.close() }
}
