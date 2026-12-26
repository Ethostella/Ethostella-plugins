/** literature_scoring 工具（从 workspace-tools.js 拆出）：规则、预检、五维评分、统计与导出。 */
import { extname, join } from 'node:path'
import { getScoringCatalog, formatScoringRules, collectScoringStatistics, buildScoringWorkbook } from './scoring.js'
import { precheckText, PRECHECK_DISCLAIMER } from './scoring-audit.js'
import { listSessionHistory, SESSION_STORE_KINDS } from './session-store.js'
import { cleanStem, writeImplicitOutput, writeOutput, checkOoxmlCompatibility, renderText } from './tool-utils.js'
import { openWorkspace, workspaceMeta, resolveWorkspaceOutputFile, resolveWorkspaceDirectory } from './file-policy.js'
import { PACKAGE_VERSION } from './version.js'

// 运行时自证标记：宿主热重载/缓存异常时，仅看磁盘源码无法确认实际加载的是哪版。
// 每个工具响应带回同一份契约与功能清单，回归测试和实时探针可据此拒绝旧模块。
export const SCORING_RUNTIME = Object.freeze({
  packageVersion: PACKAGE_VERSION,
  contract: `scoring@${PACKAGE_VERSION}:five-dimension+quote-audit+precheck+history+export-typography`,
  actions: Object.freeze(['rules', 'precheck', 'start', 'score', 'status', 'stats', 'history', 'export']),
  features: Object.freeze(['genre-profiles', 'quote-audit', 'precheck', 'history', 'structured-export', 'export-typography', 'rule-sync']),
})

async function persist(state, result) {
  if (!state || typeof state.save !== 'function') return result
  const saved = await state.save()
  return { ...result, persistence: saved.ok ? { saved: true, path: saved.path, savedAt: saved.savedAt } : { saved: false, error: saved.error || '会话写入失败' } }
}
export function registerScoringTool(ctx, readSettings, state, resolveTaskSettings) {
  const register = (tool) => { ctx.tools.register(tool) }
  const properties = {
    action: { type: 'string', enum: ['rules', 'precheck', 'start', 'score', 'status', 'stats', 'history', 'export'] },
    runId: { type: 'string', description: '可选：literature_run 返回的冻结快照 runId。' },
    sessionId: { type: 'string', description: '五维评分会话ID（start 返回，sc-开头）。' },
    title: { type: 'string', description: '会话或本次评分版本的标题。' },
    genre: { type: 'string', description: '可选：文体键（如 yilunwen/shuomingwen/lunwen）或分文体档 general/argument/expository/official/workplace/academic/literature/news；不传用 general（30/25/20/15/10）。start 时固定，score 时省略沿用会话档。' },
    text: { type: 'string', description: '待评原文（纯文本/Markdown）。start 或 score 时传入：启用引文逐字回对和规则预检，建议传当前受评版本全文；precheck 时必填。' },
    passScore: { type: 'number', minimum: 0, maximum: 100, description: '五维质量评分合格线，默认60。' },
    scores: { type: 'object', additionalProperties: true, description: '五维评分对象：{evidence:{score,evidence,deductionReason,comment,quote?},logic:{...},language:{...},form:{...},completeness:{...}}；各维满分随 genre 档位（general 为30/34等，见 rules）。非满分必须 deductionReason；得分>0必须 evidence。传原文时另须 quote（原文连续片段）或在 evidence 中用成对引号标出原文依据。' },
    redlines: { type: 'array', items: { type: 'object', properties: { code: { type: 'string' }, key: { type: 'string' }, evidence: { type: 'string' }, quote: { type: 'string' } }, additionalProperties: true }, description: '触发的硬否决项（未触发不要传）：code 取 offTask/fabricatedEvidence/seriousFactError/plagiarism/illegalContent；evidence 为触发依据；传原文时另须 quote 或 evidence 内成对引号给出触发原文片段。' },
    kind: { type: 'string', enum: SESSION_STORE_KINDS, description: 'history：只列某一类会话（可选）。' },
    outputPath: { type: 'string', description: 'export：会话工作目录内的相对 .xlsx 路径（不接受绝对路径、.. 或符号链接/联接）。' }, outputDir: { type: 'string', description: 'export：未给 outputPath 时的相对输出目录（会话工作目录内），默认 output/；同名用独占创建自动加编号。' }, fileName: { type: 'string', description: 'export：默认输出文件名主干（可省略 .xlsx）。' }, allowOverwrite: { type: 'boolean', description: 'export：仅用户明确确认覆盖已有显式输出时传 true；先备份再原子替换。' },
  }
  const tool = {
    name: 'literature_scoring',
    description: '评分流程与评分表统计（确定性计算）：rules 查看全部代码化评分框架与分文体权重；precheck 做文本规则预检（字数、段落、标点、例证与首尾文采词面线索，非事实核验）；start/score/status 走五维质量评分（真实性证据/逻辑/语言/体例/资料完备，分文体权重；逐项须证据与扣分理由；传原文时用 quote 逐字回对，失败即拒绝；硬否决独立生效，自动算总分/等级/是否通过）；history 列出内存+已持久化会话；stats 汇总历次成绩与创新/回滚/数据质量统计；export 导出评分统计 Excel（结构化表格：筛选、冻结窗格、数值条件格式红黄绿色阶、综合统计原生柱状图）。',
    parameters: { type: 'object', additionalProperties: false, properties },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'summary') } },
    async execute(args = {}, exec = {}) {
      try {
        const action = args.action || 'rules'
        const tv = resolveTaskSettings(state, readSettings, args.runId)
        if (action === 'rules') { const catalog = getScoringCatalog(tv.settings); const text = formatScoringRules(tv.settings); return { ok: true, catalog, markdown: text, summary: text } }
        if (action === 'precheck') { const result = precheckText(args.text, { genre: args.genre || '' }); if (!result.ok) return { ok: false, error: result.errors.join('；'), errors: result.errors, warnings: result.warnings, disclaimer: PRECHECK_DISCLAIMER }; const summary = '规则预检（非事实核验）：' + result.charCount + ' 字符（汉字 ' + result.chineseCharCount + '），' + result.paragraphCount + ' 段，约 ' + result.sentenceCount + ' 句；例证/数据/引文词面线索 ' + result.evidenceClues.total + ' 处，含线索段落比 ' + (result.evidenceClues.bodyParagraphRatio ?? '不适用') + '；提示 ' + result.warnings.length + ' 条。' + (result.warnings.length ? result.warnings.join(' ') : ''); return { ok: true, precheck: result, warnings: result.warnings, disclaimer: PRECHECK_DISCLAIMER, summary } }
        if (action === 'history') { const sessions = listSessionHistory(state); const filtered = args.kind ? sessions.filter(s => s.kind === args.kind) : sessions; const store = state.store || null; return { ok: true, sessions: filtered, counts: Object.fromEntries(SESSION_STORE_KINDS.map(k => [k, sessions.filter(s => s.kind === k).length])), persistence: store ? { enabled: true, path: store.filePath, maxSessionsPerKind: store.maxSessions, source: state.sessionPersistence?.loaded ? 'restored' : 'empty', warnings: state.sessionPersistence?.warnings || [] } : { enabled: false, note: '当前为未启用持久化的状态（测试/直接模块调用）；正式插件宿主会启用。' }, summary: '共 ' + filtered.length + ' 个会话' + (store ? '（持久化文件：' + store.filePath + '）' : '（未启用持久化）') + '。' + filtered.map(s => s.kind + ':' + s.sessionId + '《' + s.title + '》' + s.createdAt + (s.attempts ? ' 记录' + s.attempts : '')).join('；') } }
        if (action === 'start') { const r = state.scoring.start({ runId: tv.runId || args.runId || '', passScore: args.passScore, title: args.title || '', genre: args.genre || '', text: args.text || '' }); return persist(state, { ...r, summary: r.message }) }
        if (action === 'score') {
          if (!args.sessionId) throw new Error('score 需要 sessionId：先调用 literature_scoring action=start。')
          const r = state.scoring.score(args.sessionId, { title: args.title || '', scores: args.scores, redlines: args.redlines, passScore: args.passScore, genre: args.genre, text: args.text })
          if (!r.ok) return r
          const c = r.current; const audit = c.evidenceAudit?.verifiedExact ? '原文逐字回对：通过（' + (c.evidenceAudit.checked || []).reduce((n, a) => n + a.quotes.length, 0) + ' 处引文均在原文找到；不证明事实真实）。' : '未传原文：本次未做引文逐字回对。'
          const summary = '五维质量评分' + (c.profile && c.profile !== 'general' ? '（' + (c.profileLabel || c.profile) + '）' : '') + ' ' + c.total + '/100，等级' + c.grade + '，' + (c.passed ? '通过' : '不通过') + (c.vetoed ? '（触发硬否决：' + c.redlines.map(x => x.label).join('、') + '）' : '') + '；本次为第 ' + r.attemptsUsed + ' 次评分，历次平均 ' + r.stats.averageTotal + ' 分、通过率 ' + r.stats.passRate + '%。' + audit + (c.precheck ? ' 规则预检提示 ' + c.precheck.warnings.length + ' 条（仅词面/结构，需人工判断）。' : '') + c.instructions
          return persist(state, { ...r, summary })
        }
        if (action === 'status') { if (!args.sessionId) throw new Error('status 需要 sessionId。'); const s = state.scoring.stats(args.sessionId); return { ok: true, ...s, summary: '会话 ' + s.sessionId + '（' + (s.genre || '未指定文体') + '/' + (s.profileLabel || s.profile || 'general') + '）已评分 ' + s.attempts + ' 次，通过 ' + s.passedCount + ' 次；最近一次 ' + (s.latestTotal ?? '无') + ' 分（' + (s.latestGrade || '未评分') + '）。' } }
        if (action === 'stats') { if (args.sessionId) { const s = state.scoring.stats(args.sessionId); return { ok: true, scope: 'session', ...s, summary: '会话 ' + s.sessionId + '：评分 ' + s.attempts + ' 次，平均 ' + (s.averageTotal ?? '无') + ' 分，通过率 ' + (s.passRate ?? '无') + '%。' } } const stats = collectScoringStatistics(state, {}, state.scoring.now || (() => new Date())); const f = stats.fiveDimension; return { ok: true, scope: 'all', statistics: stats, summary: '全部评分会话统计：五维评分 ' + f.attempts + ' 次（平均 ' + (f.averageTotal ?? '无') + '，通过 ' + f.passedCount + ' 次）；角度创新候选 ' + stats.innovation.candidatesEvaluated + ' 个、回滚 ' + stats.innovation.rollbackAttempts + ' 次；数据质量评估 ' + stats.dataQuality.evaluations + ' 条。' } }
        if (action === 'export') { const workspace = await openWorkspace(exec); const built = buildScoringWorkbook(state, { sessionId: args.sessionId || '', settings: tv.settings }, state.scoring.now || (() => new Date())); const explicit = typeof args.outputPath === 'string' && args.outputPath.trim() !== ''; const fileStem = cleanStem(String(args.fileName || '评分统计').replace(/\.xlsx$/i, ''), '评分统计'); let saved; if (explicit) { const outPath = await resolveWorkspaceOutputFile(workspace, args.outputPath.trim(), 'outputPath'); if (extname(outPath).toLowerCase() !== '.xlsx') throw new Error('评分统计只导出 Excel（.xlsx）。'); saved = await writeOutput(outPath, built.buffer, args.allowOverwrite === true, false) } else { const outDir = typeof args.outputDir === 'string' && args.outputDir.trim() !== '' ? await resolveWorkspaceDirectory(workspace, args.outputDir.trim(), 'outputDir') : join(workspace.cwd, 'output'); saved = await writeImplicitOutput(outDir, fileStem, '.xlsx', built.buffer) } const compatibility = checkOoxmlCompatibility(built.buffer, 'xlsx'); return { ok: true, workspace: workspaceMeta(workspace), output: { ...saved, format: 'xlsx' }, sheets: built.sheets, rowCounts: built.rowCounts, statistics: built.statistics, excelFeatures: built.excelFeatures, compatibility, summary: '已导出评分统计 Excel：' + saved.path + '（' + built.sheets.length + ' 个工作表：' + built.sheets.join('、') + '；数据表已设置表头样式、首行冻结、自动筛选与数值条件格式（红黄绿三色色阶）；「综合统计」内嵌原生柱状图展示各维平均得分率；OOXML 静态预检 ' + compatibility.status + '；图表原生写入但未在 Microsoft Excel/WPS 中实机渲染验证）。' } }
        throw new Error('未知 action：' + action)
      } catch (error) { return { ok: false, error: String(error && error.message || error) } }
    },
    presentCall() { return { card: 'generic', title: '评分流程与评分表统计', kind: 'read' } },
  }
  const execute = tool.execute
  tool.execute = async (args = {}, exec = {}) => ({ ...(await execute(args, exec)), runtime: SCORING_RUNTIME })
  register(tool)
}
