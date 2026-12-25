/** 0.4.0 扩展工具：并线快照、角度创新、数据质量、逻辑模块、修订对照与研究条件。 */
import { stat } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'
import { mergeSettings } from './settings.js'
import { TaskRuntime, ModuleManager, checkWordCount, countWords } from './task-runtime.js'
import { InnovationManager, scoreRollback, formatInnovationKit, INNOVATION_RISK_NOTICE } from './innovation.js'
import { DataQualityManager, DATA_TASK_TYPES, DATA_DOC_RULES } from './data-quality.js'
import { buildRevisionWorkbook } from './revision-io.js'
import { buildDocxFromMarkdown } from './document-io.js'
import { ScoreManager } from './scoring.js'
import { registerScoringTool } from './scoring-tool.js'
import { attachSessionPersistence } from './session-store.js'
import { cleanStem, writeImplicitOutput, writeOutput, checkOoxmlCompatibility, renderText } from './tool-utils.js'
import { openWorkspace, workspaceMeta, resolveWorkspaceFile, resolveWorkspaceOutputFile, resolveWorkspaceDirectory } from './file-policy.js'
export { resolveSessionCwd, cleanStem, exists, nextAvailable, writeOutput, checkOoxmlCompatibility, renderText } from './tool-utils.js'

export function createWorkspaceState(now, options = {}) {
  const state = { runs: new TaskRuntime(now), modules: new ModuleManager(now), innovation: new InnovationManager(now), data: new DataQualityManager(now), scoring: new ScoreManager(now) }
  if (options.persist === true) attachSessionPersistence(state, { filePath: options.filePath, env: options.env, maxSessions: options.maxSessions, logger: options.logger })
  return state
}
/** 有 runId 时只能读取该冻结快照；其他线改设置不影响它。无 runId 时兼容旧测试/直接调用，读取当前设置。 */
export function resolveTaskSettings(state, readSettings, runId) {
  if (typeof runId === 'string' && runId.trim() !== '') {
    const run = state.runs.get(runId.trim())
    return { settings: run.settings, runId: run.runId, record: run, frozen: true }
  }
  return { settings: mergeSettings(readSettings()), runId: '', record: null, frozen: false }
}
export function registerExtendedTools(ctx, readSettings, state) {
  if (typeof ctx.tools?.register !== 'function') return
  const register = (tool) => {
    if (tool && (tool.name === 'literature_innovation' || tool.name === 'literature_data_quality') && typeof tool.execute === 'function') {
      const execute = tool.execute.bind(tool)
      tool.execute = async (args = {}, exec = {}) => {
        const result = await execute(args, exec)
        const action = args.action || 'start'
        const mutating = tool.name === 'literature_innovation' ? ['start', 'submit_round', 'relax', 'select', 'rollback', 'finalize'] : ['start', 'score']
        if (result && result.ok && mutating.includes(action) && typeof state.save === 'function') {
          const saved = await state.save()
          return { ...result, persistence: saved.ok ? { saved: true, path: saved.path, savedAt: saved.savedAt } : { saved: false, error: saved.error || '会话写入失败' } }
        }
        return result
      }
    }
    ctx.tools.register(tool)
  }

  register({
    name: 'literature_innovation', description: '角度创新模式工作台（仅在设置开启角度创新后启动）：start→多轮提交候选按偏离度7维评分→用户明确选择（含自定义）→写作→rollback 对18指标回滚评分→finalize 追加质量与风险说明（非正文）并取得可导出 finalMarkdown。任何一轮全不合格必须重新生成候选；硬边界主题/合规为0直接否决；证据<3或创新<3显著警告仍可选；放宽须用户明确同意。',
    parameters: { type: 'object', additionalProperties: false, properties: {
      action: { type: 'string', enum: ['start', 'status', 'submit_round', 'relax', 'select', 'rollback', 'finalize'] },
      runId: { type: 'string', description: '可选：literature_run 返回的冻结快照 runId。' }, sessionId: { type: 'string', description: '可选：创新会话 id；省略取本 run 最新会话。' }, task: { type: 'string' },
      candidates: { type: 'array', items: { type: 'object', additionalProperties: true }, description: '每轮候选数组，每个须含 thesis, angle, difference, evidenceNeeded, boundary, risks, changedDimensions(1–3个) 与 scores{topic,audience,purpose,genre,evidence,compliance,innovation 各0–5整数}。' },
      agree: { type: 'boolean', description: 'relax：用户明确同意/不同意降低要求与增加发散。' }, choiceIndex: { type: 'number', description: 'select：用户选择第几个候选（从1开始）。' }, customThesis: { type: 'string', description: 'select：用户自定义主旨/论点。' },
      profile: { type: 'string', enum: ['strict', 'standard', 'relaxed'], description: 'rollback 场景档位。' }, context: { type: 'object', additionalProperties: true }, redlines: { type: 'array', items: { type: 'object', additionalProperties: true } },
      scores: { type: 'object', additionalProperties: true, description: 'rollback：18指标键→{score:0..5整数,evidence:段落位置与依据}；缺证据不得高分。' }, finalText: { type: 'string', description: 'finalize：回滚通过的完整文章正文（不含质量附录）。' },
    } },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'message') } },
    async execute(args = {}) {
      try {
        const action = args.action || 'start'
        const tv = resolveTaskSettings(state, readSettings, args.runId); const settings = tv.settings; const runId = tv.runId;
        if (action === 'status') { const s = args.sessionId ? state.innovation.get(args.sessionId) : state.innovation.latestForRun(runId); if (!s) throw new Error('本任务还没有角度创新会话，请先 action=start。'); if (runId && s.runId !== runId) throw new Error('该创新会话不属于本轮 runId，不能跨任务读取。'); return { ok: true, ...state.innovation.view(s), message: state.innovation.messageFor(s) } }
        let sid = args.sessionId
        if (action === 'start') {
          if (settings.innovation?.enabled !== true) throw new Error('角度创新模式未开启：请先在输入框下方打开“角度创新”开关，或显式 /literature-innovation。开启后可能偏离主题，风险由用户自行承担。')
          const v = state.innovation.start({ runId, task: args.task || '', settings }); return { ok: true, ...v, riskNotice: INNOVATION_RISK_NOTICE, taskCard: formatInnovationKit(), message: '角度创新会话已启动。先向用户声明：' + INNOVATION_RISK_NOTICE + ' 然后按任务卡与工作台每轮生成 ' + v.candidatesPerRound + ' 个候选并调用 submit_round；不得跳过评分或直接写正文。' }
        }
        if (!sid) { const s = state.innovation.latestForRun(runId); if (!s) throw new Error('缺少 sessionId，且本任务还没有创新会话。'); sid = s.id }
        if (runId && state.innovation.get(sid).runId !== runId) throw new Error('该创新会话不属于本轮 runId，不能跨任务使用。')
        if (action === 'submit_round') { const r = state.innovation.submitRound(sid, args.candidates); return { ok: true, ...r, riskNotice: INNOVATION_RISK_NOTICE } }
        if (action === 'relax') { if (typeof args.agree !== 'boolean') throw new Error('relax 需要 agree=true 或 false，并先取得用户明确答复。'); return { ok: true, ...state.innovation.relax(sid, args.agree) } }
        if (action === 'select') { return { ok: true, ...state.innovation.select(sid, { choiceIndex: args.choiceIndex, customThesis: args.customThesis }) } }
        if (action === 'rollback') { const result = scoreRollback(args); if (!result.ok) return { ok: false, ...result, error: (result.errors || []).join('；') }; const rec = state.innovation.recordRollback(sid, result); return { ok: true, ...rec, verdict: result.verdict, total: result.total, result, nextAction: result.verdict === 'red' ? 'revise_then_rescore' : 'proceed_to_finalize', message: result.instructions } }
        if (action === 'finalize') { if (typeof args.finalText !== 'string' || args.finalText.trim() === '') throw new Error('finalize 需要 finalText：回滚通过的完整文章正文。'); return { ...state.innovation.finalize(sid, args.finalText) } }
        throw new Error('未知 action：' + action)
      } catch (error) { return { ok: false, error: String(error && error.message || error) } }
    },
    presentCall() { return { card: 'generic', title: '角度创新规则校验', kind: 'read' } },
  })

  register({
    name: 'literature_data_quality', description: '信息与数据整理评分（内置四类各10项规则，每项0–10分，不适用项填N/A并说明；合格线默认80、最多3次评分）。start/rules/score/status。自动检测到查询统计表、报表整理、纪要整理、碎片化信息采集与梳理时，先 start，按规则逐项诚实评分并留证据；未过线针对失败项重跑，保持其他数据形式不变，用完次数仍不过则如实报告未达标。本工具只评分与记录，不伪造评分证据。',
    parameters: { type: 'object', additionalProperties: false, properties: { action: { type: 'string', enum: ['start', 'score', 'rules', 'status'] }, runId: { type: 'string' }, sessionId: { type: 'string' }, task: { type: 'string' }, results: { type: 'array', items: { type: 'object', additionalProperties: true }, description: '每项 {dataType: 查询统计表|报表整理|纪要整理|碎片化信息采集与梳理, scores: 10项]}；每项 score 为0–10整数，或 N/A：{score:null,applicable:false,deduction_reason:"不适用：理由"}；非满分必须填deduction_reason与evidence。' } } },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'message') } },
    async execute(args = {}) {
      try {
        const action = args.action || 'start'; const tv = resolveTaskSettings(state, readSettings, args.runId);
        if (action === 'rules') return { ok: true, rules: DATA_TASK_TYPES, docRules: DATA_DOC_RULES, guide: state.data.formatRules(), settings: { passScore: tv.settings.infoData.passScore, maxAttempts: tv.settings.infoData.maxAttempts, enabled: tv.settings.infoData.enabled } }
        if (action === 'start') { const v = state.data.start({ runId: tv.runId, settings: tv.settings }); return { ok: true, ...v, guide: state.data.formatRules(), message: '数据质量评分会话已启动：合格线 ' + v.passScore + ' 分、最多 ' + v.maxAttempts + ' 次评分。按四类各10项逐项评分（缺失/不适用项须理由），不得编造证据。' } }
        let sid = args.sessionId; if (!sid) { let latest = null; for (const s of [...state.data.sessions.values()].reverse()) if (s.runId === tv.runId) { latest = s; break } if (!latest) throw new Error('没有本任务的评分会话，请先 action=start。'); sid = latest.id }
        if (tv.runId && state.data.get(sid).runId !== tv.runId) throw new Error('该评分会话不属于本轮 runId，不能跨任务使用。')
        if (action === 'status') { const s = state.data.get(sid); return { ok: true, ...state.data.view(s), message: s.attempts.length ? '已评分 ' + s.attempts.length + '/' + s.maxAttempts + ' 次。' : '尚未评分。' } }
        if (action === 'score') { return state.data.score(sid, { results: args.results }) }
        throw new Error('未知 action：' + action)
      } catch (error) { return { ok: false, error: String(error && error.message || error) } }
    },
    presentCall() { return { card: 'generic', title: '信息与数据整理评分', kind: 'read' } },
  })

  register({
    name: 'literature_generation', description: '逻辑模块生成工作台（设置 writing.generationMode=module 时）：start→plan 登记模块→仅生成当前模块并 submit→把该模块呈给用户审阅，用户明确批准才 review approve，否则 revise/reject 后改稿重提；未批准不得生成下一模块或整合。全部批准才 integrate。',
    parameters: { type: 'object', additionalProperties: false, properties: { action: { type: 'string', enum: ['start', 'plan', 'submit', 'review', 'integrate', 'status'] }, runId: { type: 'string' }, sessionId: { type: 'string' }, task: { type: 'string' }, title: { type: 'string' }, modules: { type: 'array', items: { type: 'object', additionalProperties: true } }, moduleIndex: { type: 'number' }, content: { type: 'string' }, decision: { type: 'string', enum: ['approve', 'revise', 'reject'] }, feedback: { type: 'string' } } },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'message') } },
    async execute(args = {}) {
      try {
        const action = args.action || 'start'; const tv = resolveTaskSettings(state, readSettings, args.runId);
        if (action === 'start') { if (tv.settings.writing?.generationMode !== 'module') throw new Error('当前冻结设置不是“按逻辑模块生成”；请先在文书设置切换生成方式，再重新 literature_run 生成快照。'); const v = state.modules.start({ runId: tv.runId, task: args.task || '', title: args.title || '', settings: tv.settings }); return { ok: true, ...v, message: '模块会话已启动。请先登记逻辑模块计划（action=plan），之后一次只写一个模块并提交用户审阅。' } }
        const sid = args.sessionId; if (!sid) throw new Error('缺少 sessionId；请用 start 返回值。')
        if (tv.runId && state.modules.get(sid).runId !== tv.runId) throw new Error('该模块会话不属于本轮 runId，不能跨任务使用。');
        if (action === 'status') return { ok: true, ...state.modules.view(state.modules.get(sid)) }
        if (action === 'plan') return { ok: true, ...state.modules.plan(sid, args.modules) }
        if (action === 'submit') { const r = state.modules.submit(sid, { moduleIndex: args.moduleIndex, title: args.title, content: args.content }); return { ok: true, ...r, wordCountCheck: checkWordCount(args.content || '', tv.settings.writing) } }
        if (action === 'review') return { ok: true, ...state.modules.review(sid, { moduleIndex: args.moduleIndex, decision: args.decision, feedback: args.feedback }) }
        if (action === 'integrate') { const r = state.modules.integrate(sid); return { ok: true, ...r, wordCountCheck: checkWordCount(r.finalMarkdown, tv.settings.writing) } }
        throw new Error('未知 action：' + action)
      } catch (error) { return { ok: false, error: String(error && error.message || error) } }
    },
    presentCall() { return { card: 'generic', title: '逻辑模块生成审阅', kind: 'read' } },
  })

  register({
    name: 'literature_revision', description: '每次修改文稿（改写、润色、降AI率、审校修订等）后，将发生修改的交付附带前后对比 Excel：默认写会话 output/ 下 <标题>-修改对照.xlsx，自动避让同名（独占创建）。文件路径限于会话工作目录内的相对路径。生成6个工作表（修订对照/段级/句级/修改前全文/修改后全文/摘要），完整文字自动换行、列宽行高按内容估算，超长格续行不截断。只做对照留痕，不改动原稿。',
    parameters: { type: 'object', additionalProperties: false, properties: { beforeText: { type: 'string', description: '修改前完整原文。' }, afterText: { type: 'string', description: '修改后完整成稿。' }, title: { type: 'string', description: '可选：文档/修改任务标题。' }, notes: { type: 'array', items: { type: 'object', additionalProperties: true }, description: '可选：逐项修改说明 [{before,after,comment,risk,level}]。' }, outputPath: { type: 'string', description: '可选：显式 .xlsx 路径，限于会话工作目录内的相对路径（不接受绝对路径、.. 或符号链接）；仅用户指定时使用。' }, outputDir: { type: 'string', description: '可选：会话工作目录内的相对输出目录；默认 output。' }, fileName: { type: 'string' }, allowOverwrite: { type: 'boolean', description: '仅显式 outputPath 且用户明确确认覆盖时传 true；先独占备份再原子替换。' }, runId: { type: 'string' } }, required: ['beforeText', 'afterText'] },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'summary') } },
    async execute(args = {}, exec = {}) {
      const warnings = []
      try {
        const workspace = await openWorkspace(exec); const cwd = workspace.cwd
        resolveTaskSettings(state, readSettings, args.runId);
        const built = buildRevisionWorkbook(args); warnings.push(...built.warnings)
        const explicit = typeof args.outputPath === 'string' && args.outputPath.trim() !== ''
        const title = String(args.title || '').trim() || built.title; const fallbackTitle = title.replace(/[\\/:*?"<>|]/g, '_') || '修改前后对照'
        const fileStem = cleanStem(String(args.fileName || (explicit ? '' : fallbackTitle + '-修改对照')).replace(/\.xlsx$/i, ''), '修改前后对照')
        let saved; if (explicit) { const outPath = await resolveWorkspaceOutputFile(workspace, args.outputPath, 'outputPath'); if (extname(outPath).toLowerCase() !== '.xlsx') throw new Error('前后对比只导出 Excel（.xlsx）。'); saved = await writeOutput(outPath, built.buffer, args.allowOverwrite === true, false) } else { const outDir = args.outputDir ? await resolveWorkspaceDirectory(workspace, args.outputDir, 'outputDir') : join(cwd, 'output'); saved = await writeImplicitOutput(outDir, fileStem, '.xlsx', built.buffer) }
        const compatibility = checkOoxmlCompatibility(built.buffer, 'xlsx')
        return { ok: true, title: built.title, output: { ...saved, format: 'xlsx' }, workspace: workspaceMeta(workspace), stats: built.stats, sheets: ['修订对照', '段级对照', '句级对照', '修改前全文', '修改后全文', '修订摘要'], compatibility, warnings, summary: built.summary + ' 保存路径：' + saved.path + '。所有文字均完整保留并设置自动换行与按内容估算的行高，超长单元格续行显示。' }
      } catch (error) { return { ok: false, error: String(error && error.message || error), warnings } }
    },
    presentCall() { return { card: 'generic', title: '文稿修改前后对照（Excel）', kind: 'read' } },
  })

  register({
    name: 'literature_research', description: '调研资料处理入口：说明 OCR/图片识别、录音转写、多文件批读各自的前置条件、格式/大小限制、隐私与人工复核要求，并可把条件限制清单导出为默认 Word；inspect_files 只做可读性/格式/大小的本地预检，不假装已OCR或已转写。输入已有资料要整理为文章/数据仍分别走写作/数据评分流程。',
    parameters: { type: 'object', additionalProperties: false, properties: { action: { type: 'string', enum: ['capabilities', 'inspect_files', 'export_rules'] }, files: { type: 'array', items: { type: 'string' }, description: 'inspect_files：会话工作目录内的相对文件路径；不接受绝对路径、.. 或符号链接，越界项标 rejected 且不访问。' }, runId: { type: 'string' }, outputPath: { type: 'string', description: 'export_rules：可选显式 .docx 路径，限于会话工作目录内的相对路径。' }, outputDir: { type: 'string', description: 'export_rules：可选相对输出目录，默认 output。' }, allowOverwrite: { type: 'boolean', description: '仅显式 outputPath 且用户明确确认覆盖时传 true；先备份再原子替换。' } } },
    output: { schema: { type: 'object', additionalProperties: true }, render(_a, v) { return renderText(v, 'markdown') } },
    async execute(args = {}, exec = {}) {
      try {
        const tv = resolveTaskSettings(state, readSettings, args.runId); const action = args.action || 'capabilities'
        if (action === 'capabilities') return { ok: true, markdown: researchGuide(), message: '已返回调研能力条件与限制清单；需要交付 Word 请调用 action=export_rules（或把本清单直接交给 literature_document）。' }
        const workspace = await openWorkspace(exec); const cwd = workspace.cwd
        if (action === 'inspect_files') { const files = Array.isArray(args.files) ? args.files : []; if (!files.length) throw new Error('inspect_files 需要 files 非空数组。'); const report = []; for (const f of files) { try { const safe = await resolveWorkspaceFile(workspace, f, '待调研文件路径'); report.push(await inspectResearchFile(safe)) } catch (error) { report.push({ path: typeof f === 'string' ? f : '', exists: false, kind: 'unknown', status: 'rejected', message: String(error && error.message || error) }) } } return { ok: true, files: report, workspace: workspaceMeta(workspace), markdown: report.map(r => '- ' + r.path + '：' + r.message).join('\n'), message: '仅完成会话目录内的路径校验及文件存在性、扩展名、大小预检；越界项标 rejected 且未访问。未执行 OCR、语音转写或语义阅读。' } }
        if (action === 'export_rules') { const markdown = researchGuide(); const title = '调研资料处理条件与限制'; const built = buildDocxFromMarkdown(markdown, { title: '调研资料处理条件与限制要求（非正文）' }); const explicit = typeof args.outputPath === 'string' && args.outputPath.trim() !== ''; let saved; if (explicit) { const outPath = await resolveWorkspaceOutputFile(workspace, args.outputPath, 'outputPath'); if (extname(outPath).toLowerCase() !== '.docx') throw new Error('调研规则默认输出 Word（.docx）；其他格式按用户指定另行交付。'); saved = await writeOutput(outPath, built.buffer, args.allowOverwrite === true, false) } else { const d = args.outputDir ? await resolveWorkspaceDirectory(workspace, args.outputDir, 'outputDir') : join(cwd, 'output'); saved = await writeImplicitOutput(d, cleanStem(title, '调研资料处理条件与限制'), '.docx', built.buffer) } const compatibility = checkOoxmlCompatibility(built.buffer, 'docx'); const output = { ...saved, format: 'docx' }; return { ok: true, markdown, output, workspace: workspaceMeta(workspace), stats: built.stats, compatibility, summary: '已导出调研资料处理条件与限制 Word：' + output.path + '（' + output.bytes + ' 字节，OOXML 静态预检 ' + compatibility.status + '）。' } }
        throw new Error('未知 action：' + action)
      } catch (error) { return { ok: false, error: String(error && error.message || error) } }
    },
    presentCall() { return { card: 'generic', title: '调研资料处理条件与限制', kind: 'read' } },
  })
  registerScoringTool(ctx, readSettings, state, resolveTaskSettings)
}

/** 内置调研能力与限制说明（不依赖外部原附件）。 */
export function researchGuide() {
  return ['# 调研资料处理条件与限制', '', '> 本清单是预处理与交付约定，不表示本机已经安装 OCR 或语音转写引擎。', '', '## 一、OCR 与图片识别', '- 支持输入：PNG、JPG/JPEG、WebP 的单个图片路径，必须是从会话工作目录出发、位于该目录内的相对路径；不接受绝对/UNC 路径、.. 片段或符号链接/目录联接。先调用 `literature_research`（`action=inspect_files`）做存在性/大小预检。', '- 条件：只有当前会话模型或已授权外部工具具备视觉/OCR 能力时才可读取图中文字；本插件不内置 OCR 引擎，不调用付费云端识别。', '- 限制：单文件建议不超过 10 MB；低清晰、倾斜、遮挡、手写与表格线交叠会降低识别率；不得把不可辨认字符猜测补全。', '- 交付要求：逐字转录与原文分开/标注；表格数据可用 `literature_table` 整理为 Excel；不确定处标“待核实”；页数、来源、页码/坐标留痕；转写后的写作成果默认 Word。', '', '## 二、录音转写', '- 支持输入：MP3、WAV、M4A、FLAC 等音频文件由 `literature_research`（`action=inspect_files`）列出大小与可读性。', '- 条件：必须另有用户明确授权且可用的本地语音转写工具/模型，并核实硬件、模型许可和隐私；当前插件不内置 ASR，未接入时不输出伪造的逐字稿。', '- 限制：长录音需分段并保留时间戳；方言、多人重叠、噪声与专名识别需人工复核；敏感会议不得擅自外发第三方服务。', '- 交付要求：转写稿标明“机器转写待校对”，区分发言人，关键数字/人名对照原音复核；需要纪要时走信息与数据整理（纪要整理）80分规则并保留不确定性。', '', '## 三、多文件批读', '- 支持输入：.docx/.xlsx/.csv/.tsv/.md/.txt/.json 等本地文本或结构化资料的清单；先预检文件是否可读与大小。', '- 条件：路径须位于会话工作目录内，经真实路径校验，越界项标 rejected 且不访问；单文件默认上限 30 MB（表格工具限制），超大文件拆分后分批。.doc/.xls/.pdf/图片/音频不由文书工具直接当纯文本读取。', '- 限制：批读是逐份记录来源与内容的辅助，不等于全文自动理解；不得跳过打不开的文件或编造缺失内容；跨文件事实冲突须并列列出待核实。', '- 交付要求：输出文件清单（路径、格式、大小、状态）+逐份来源索引+汇总；正文写作默认 Word，数据报表默认 Excel，表格忠实整理只走 `literature_table`。', '', '## 四、通用隐私、成本与验收', '- 任何 OCR/转写/批读开始前说明所需工具、范围、耗时与可能的费用；涉及付费、安装软件、外发或覆盖已有文件须用户明确确认。', '- 原始文件只读不改；成果单独保存；人工智能转写/识别结果须人工复核，不冒充已核实史料。', '- 若当前会话缺少视觉/语音能力，必须如实说未转写/未识别，并向用户提出可执行条件；不得假装已读取文件。', ''].join('\n')
}
async function inspectResearchFile(p) {
  const ext = extname(p).toLowerCase(); const image = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext); const audio = ['.mp3', '.wav', '.m4a', '.flac', '.ogg'].includes(ext); const text = ['.docx', '.xlsx', '.csv', '.tsv', '.md', '.markdown', '.txt', '.json'].includes(ext); let st; try { st = await stat(p) } catch { return { path: p, exists: false, kind: image ? 'image' : audio ? 'audio' : text ? 'document' : 'unknown', status: 'missing', message: '文件不存在或无权访问，请核对路径。' } }
  if (!st.isFile()) return { path: p, exists: true, kind: 'directory', status: 'unsupported', message: '不是普通文件；批读仅列文件，不递归猜测。' };
  const kind = image ? 'image' : audio ? 'audio' : text ? 'document' : 'unknown'; const max = kind === 'document' && ['.docx', '.xlsx'].includes(ext) ? 30 * 1024 * 1024 : kind === 'image' ? 10 * 1024 * 1024 : null; let status = kind === 'unknown' ? 'unsupported' : max !== null && st.size > max ? 'too_large' : 'preflight_ok';
  let message = kind === 'image' ? '图片存在，大小 ' + st.size + ' 字节；仅预检' + (status === 'too_large' ? '超过建议 10MB，请压缩/分页' : '；OCR 需会话视觉/已授权识别工具，未自动识别') : kind === 'audio' ? '音频存在，大小 ' + st.size + ' 字节；仅预检；转写需另行授权并配置本地 ASR/明确认可的外部工具，当前未转写' : kind === 'document' ? '文档存在，大小 ' + st.size + ' 字节；' + (status === 'too_large' ? '超过表格工具 30MB 上限，请拆分' : '可用于逐份读取/表格工具（每种格式能力不同），未自动语义阅读') : '格式不在内置纯文本/表格预检清单；请先转为受支持格式，未读取内容';
  return { path: p, exists: true, bytes: st.size, kind, status, message }
}