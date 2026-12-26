/** 0.4.2 会话持久化：五维评分 / 角度创新 / 数据质量会话与历次记录写入本机 JSON（原子替换、上限淘汰）。 */
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { mkdir, writeFile, rename, unlink, copyFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

export const SESSION_STORE_VERSION = 1
export const SESSION_STORE_KINDS = Object.freeze(['innovation', 'data', 'scoring'])
/** 默认 $DSH_HOME/dsh-fangqiu-forge/sessions.json；可用 DSH_FANGQIU_SESSIONS_FILE 覆盖。 */
export function defaultSessionStorePath(env = process.env) {
  if (env.DSH_FANGQIU_SESSIONS_FILE && env.DSH_FANGQIU_SESSIONS_FILE.trim()) return resolve(env.DSH_FANGQIU_SESSIONS_FILE.trim())
  const home = env.DSH_HOME && env.DSH_HOME.trim() ? resolve(env.DSH_HOME) : join(env.USERPROFILE || env.HOME || process.cwd(), '.dsh')
  return join(home, 'dsh-fangqiu-forge', 'sessions.json')
}
/** 0.6.0 改名前的只读兼容位置：未显式覆盖路径、新文件尚不存在时，首次加载旧会话；保存写入新路径，旧文件保留。 */
export function legacySessionStorePath(env = process.env) {
  if (env.DSH_FANGQIU_SESSIONS_FILE && env.DSH_FANGQIU_SESSIONS_FILE.trim()) return null
  const home = env.DSH_HOME && env.DSH_HOME.trim() ? resolve(env.DSH_HOME) : join(env.USERPROFILE || env.HOME || process.cwd(), '.dsh')
  return join(home, 'dsh-literature', 'sessions.json')
}
const stamp = (v) => { const t = Date.parse(v && v.createdAt); return Number.isFinite(t) ? t : 0 }
/** 每类按 createdAt 保留最新 maxSessions 个；同时间戳以原顺序靠后者视为更新。 */
export function pruneSessions(list, maxSessions = 100) {
  const arr = Array.isArray(list) ? list : []
  const limit = Number.isFinite(Number(maxSessions)) && Number(maxSessions) >= 1 ? Math.floor(Number(maxSessions)) : 100
  if (arr.length <= limit) return { kept: arr.slice(), dropped: [] }
  const ranked = arr.map((s, i) => ({ s, i })).sort((a, b) => stamp(b.s) - stamp(a.s) || b.i - a.i)
  const keep = new Set(ranked.slice(0, limit).map(x => x.i))
  return { kept: arr.filter((_, i) => keep.has(i)), dropped: arr.filter((_, i) => !keep.has(i)).map(s => s && s.id) }
}
export function serializeSessions(state) {
  const sessions = {}
  for (const kind of SESSION_STORE_KINDS) sessions[kind] = [...state[kind].sessions.values()]
  return sessions
}
export class SessionStore {
  constructor({ filePath, maxSessions = 100, logger = null, env = process.env } = {}) {
    const explicitPath = typeof filePath === 'string' && filePath.trim() !== ''
    this.filePath = resolve(explicitPath ? filePath : defaultSessionStorePath(env))
    this.legacyFilePath = explicitPath ? null : legacySessionStorePath(env)
    this.maxSessions = maxSessions
    this.logger = logger
    this.chain = Promise.resolve()
    this.lastLoad = { loaded: false, counts: {}, warnings: [], error: null }
    this.lastSave = null
  }
  /** 同步读取（插件 register 阶段无异步初始化钩子）；损坏文件不抛出、不删除，下次保存前由原子替换覆盖。 */
  load() {
    const info = { loaded: false, counts: { innovation: 0, data: 0, scoring: 0 }, warnings: [], error: null, path: this.filePath }
    // 仅从旧位置读取一次；下一次保存一定写新路径，不删除、不覆盖旧文件。
    const sourcePath = !existsSync(this.filePath) && this.legacyFilePath && existsSync(this.legacyFilePath) ? this.legacyFilePath : this.filePath
    if (!existsSync(sourcePath)) { this.lastLoad = info; return info }
    let parsed
    try { parsed = JSON.parse(readFileSync(sourcePath, 'utf8')) } catch (e) { info.error = '会话存储读取/解析失败：' + String(e && e.message || e); info.warnings.push(info.error + '。已按空会话启动；原文件保留至下次成功保存前。'); this.lastLoad = info; return info }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.sessions || typeof parsed.sessions !== 'object') { info.error = '会话存储格式不符（缺少 sessions 对象）。'; info.warnings.push(info.error + ' 已按空会话启动。'); this.lastLoad = info; return info }
    if (parsed.version !== SESSION_STORE_VERSION) info.warnings.push('会话存储版本为 ' + String(parsed.version) + '，当前期望 ' + SESSION_STORE_VERSION + '；将尽量兼容读取。')
    info.loaded = true; info.savedAt = parsed.savedAt || null; info.sourcePath = sourcePath; if (sourcePath !== this.filePath) info.migratedFrom = sourcePath
    for (const kind of SESSION_STORE_KINDS) {
      const raw = Array.isArray(parsed.sessions[kind]) ? parsed.sessions[kind] : []
      const seen = new Set(); const list = raw.filter(s => { if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id || seen.has(s.id)) return false; seen.add(s.id); return true })
      info.counts[kind] = list.length
      if (list.length !== raw.length) info.warnings.push(kind + '：忽略了 ' + (raw.length - list.length) + ' 条缺少 id 或重复的记录。')
      this['_loaded_' + kind] = list
    }
    this.lastLoad = info; return info
  }
  /** 将已加载会话装回三个管理器；每类超上限时按 createdAt 淘汰最旧。 */
  hydrate(state) {
    const report = { ...this.lastLoad, counts: { ...this.lastLoad.counts }, dropped: {}, warnings: [...this.lastLoad.warnings] }
    if (!report.loaded) return report
    for (const kind of SESSION_STORE_KINDS) {
      const list = this['_loaded_' + kind] || []; delete this['_loaded_' + kind]
      const { kept, dropped } = pruneSessions(list, this.maxSessions)
      if (dropped.length) report.warnings.push(kind + '：会话超过上限 ' + this.maxSessions + '，未载入最旧的 ' + dropped.length + ' 个。')
      report.dropped[kind] = dropped
      state[kind].sessions = new Map(kept.map(s => [s.id, s]))
    }
    this.lastLoad = report; return report
  }
  /** 排队原子写入；返回写入结果。失败只记录日志并返回 ok:false，不向业务抛出。 */
  save(snapshot) {
    const job = this.chain.catch(() => {}).then(() => this._write(snapshot))
    this.chain = job.catch(() => {})
    return job
  }
  async _write(snapshot) {
    const tmp = this.filePath + '.' + process.pid + '.' + Date.now() + '.' + Math.random().toString(36).slice(2, 8) + '.tmp'
    const payload = JSON.stringify({ version: SESSION_STORE_VERSION, savedAt: new Date().toISOString(), sessions: snapshot }, null, 2)
    try {
      await mkdir(dirname(this.filePath), { recursive: true })
      if (this.lastLoad && this.lastLoad.error && existsSync(this.filePath) && !this._corruptBackedUp) { await copyFile(this.filePath, this.filePath + '.corrupt-' + Date.now() + '.bak'); this._corruptBackedUp = true }
      await writeFile(tmp, payload, 'utf8')
      await rename(tmp, this.filePath)
      this.lastSave = { ok: true, path: this.filePath, bytes: Buffer.byteLength(payload, 'utf8'), savedAt: new Date().toISOString() }
      return this.lastSave
    } catch (e) {
      try { await unlink(tmp) } catch { /* 临时文件可能未生成 */ }
      const error = String(e && e.message || e); if (this.logger && typeof this.logger.warn === 'function') this.logger.warn('[dsh-fangqiu-forge] 会话持久化失败：' + error)
      this.lastSave = { ok: false, path: this.filePath, error }; return this.lastSave
    }
  }
  /** 等待所有已排队写入结束（测试与卸载前用）。 */
  async flush() { await this.chain.catch(() => {}); return this.lastSave }
}
/** 用持久化存储包装状态：save() 先按上限裁剪内存 Map，再排队原子写入。persist=false 时 save 为空操作。 */
export function attachSessionPersistence(state, { filePath, maxSessions = 100, env = process.env, logger = null } = {}) {
  const store = new SessionStore({ filePath, maxSessions, logger, env })
  state.store = store
  store.load()
  state.sessionPersistence = store.hydrate(state)
  state.save = async () => {
    const snapshot = {}
    for (const kind of SESSION_STORE_KINDS) {
      const list = [...state[kind].sessions.values()]
      const { kept, dropped } = pruneSessions(list, maxSessions)
      if (dropped.length) state[kind].sessions = new Map(kept.map(s => [s.id, s]))
      snapshot[kind] = kept
    }
    return store.save(snapshot)
  }
  return state
}
/** 汇总三类会话的持久化可发现信息（不含正文，防止长文本/隐私回显）。 */
export function listSessionHistory(state) {
  const row = (kind, s) => ({ kind, sessionId: s.id, title: s.title || s.task || '', runId: s.runId || '', createdAt: s.createdAt || '', state: s.state || '', attempts: kind === 'scoring' ? (s.records?.length || 0) : kind === 'data' ? (s.attempts?.length || 0) : (s.rollbackAttempts || 0), genre: s.genre || '', profile: s.profile || '' })
  const out = []
  for (const kind of SESSION_STORE_KINDS) for (const s of state[kind].sessions.values()) out.push(row(kind, s))
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}
