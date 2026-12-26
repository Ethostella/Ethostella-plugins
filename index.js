/**
 * 文书工作（dsh-literature）：古文/现代文写作工作台，内置五维质量评分代码计算与评分统计。
 * 注册 literature-workflow 技能、/literature* 命令族、literature_run / literature_table / literature_ai_rate 工具。
 * engines 自 0.5.2 起声明基线 DSH 0.3.0-rc.5（不再为 0.3.0-rc.4 适配）；rc.3 等范围外版本仅供使用者按官方机制自行申请精确版本强制风险豁免，最低可尝试到 rc.3，不等于适配或支持，可能损坏数据，详见 docs/USAGE_AGREEMENT.md。旧版扁平配置由 mergeSettings 自动迁移到 ancient。
 */
import { randomUUID, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, basename, extname, join, dirname } from 'node:path'
import { Config } from './config.js'
import { LiteratureSkillProvider } from './provider.js'
import { detectMode, explicitMode, normalizeMode } from './auto.js'
import { formatSettings, formatStyleLibrary, mergeSettings, BRANCH_LABELS, MODERN_ATTRIBUTE_LABEL } from './settings.js'
import { WRITERS, WRITER_MAP, STYLE_GROUPS } from './writers.js'
import { MODERN_GENRES, MODERN_GENRE_MAP, MODERN_ATTRIBUTE_LABELS, isLiteratureGenre, EXPOSITORY_CRAFT_KEYS, EVIDENCE_DENSITY_KEYS } from './genres.js'
import { assessText, humanizeText, formatNotice, AI_RATE_ENGINE, AI_RATE_DISCLAIMER, WORD_RULES_INTERFACE_VERSION, applyWordRules } from './ai-rate.js'
import { parseTableBuffer, parseMarkdownTables, organizeRows, normalizeRows, rowsToMarkdown, buildTableBuffer, formatFromPath, TABLE_MAX_FILE_BYTES } from './table-io.js'
import { openWorkspace, workspaceMeta, resolveWorkspaceFile, resolveWorkspaceOutputFile, resolveWorkspaceDirectory, readFileLimited } from './file-policy.js'
import { cleanStem, writeImplicitOutput, writeOutput } from './tool-utils.js'
import { buildDocxFromMarkdown } from './document-io.js'
import { createWorkspaceState, resolveTaskSettings, registerExtendedTools, checkOoxmlCompatibility, researchGuide } from './workspace-tools.js'
import { describeContext } from './context-rules.js'
import { INNOVATION_RISK_NOTICE, formatInnovationKit } from './innovation.js'
import { checkWordCount } from './task-runtime.js'
import { buildRevisionWorkbook } from './revision-io.js'
import { USE_SCENES, AUDIENCE_TYPES } from './context-rules.js'
import { formatScoringRules } from './scoring.js'
import { formatExportReadabilityRules } from './typography.js'
import { readFileSync } from 'node:fs'
import { PACKAGE_VERSION } from './version.js'

export const inject = ['skills', 'commands', 'tools']
export { Config }

const README_PATH = fileURLToPath(new URL('./README.md', import.meta.url))
const PROTOCOL_PATH = fileURLToPath(new URL('./docs/PROMPT_PROTOCOL.md', import.meta.url))
const SUMMARY_MAX = 120
const REFERENCE_DIR = fileURLToPath(new URL('./docs/reference/', import.meta.url))
function referenceText(name) { try { return readFileSync(REFERENCE_DIR + name, 'utf8') } catch { return '' } }

export const COMMANDS = Object.freeze([
  { name: 'literature-innovation', mode: 'innovation', hint: '<创新写作任务或候选>', description: '角度创新模式：先评分候选、由用户选择、成稿回滚评分达标才输出（可能偏离主题，风险由用户自行承担）。' },
  { name: 'literature-data', mode: 'data', hint: '<待评分数据整理成果>', description: '信息与数据整理：四类任务各10项规则，自设合格线评分与有限重跑；数据报表默认 Excel。' },
  { name: 'literature-research', mode: 'research', hint: '<OCR/图片识别/录音转写/多文件批读要求>', description: '调研资料处理条件与限制清单；只预检不假装OCR/转写，规则清单默认输出 Word。' },
  { name: 'literature', mode: 'task', hint: '<文书写作任务>', description: '启动文书工作流（显式别名）：古文或现代文写作、公文、新闻、论文、方案等，按当前文书设置执行。' },
  { name: 'literature-report', mode: 'report', hint: '<本轮任务或范围>', description: '生成本轮任务的撰写报告，默认导出 Word 文档（用户显式指定其他格式时从用户）。' },
  { name: 'literature-score', mode: 'score', hint: '<待评分文本或任务>', description: '按真实性、逻辑性、语言与标点、体例、资料完备性五项评分。' },
  { name: 'literature-check', mode: 'check', hint: '<待复核文本或任务>', description: '复核来源、引文与逻辑，列出必须改、建议改与待考项。' },
  { name: 'literature-memory', mode: 'memory', hint: '<本轮范围或来源>', description: '把本轮读取整理为事实节点并归档（灵枢 md_cg 与 Mnemon 索引）。' },
  { name: 'literature-table', mode: 'table', hint: '<表格文件路径与整理要求>', description: '严格依据原始表格整理并读写 Word/Excel/CSV/Markdown；整理/转换默认导出 Excel，缺失值不补造。' },
  { name: 'literature-ai', mode: 'ai', hint: '<待检测文本与目标AI率>', description: '评估文本 AI 痕迹（本地启发式），按需自然化改写并复测；非第三方官方检测。' },
  { name: 'literature-help', mode: 'help', hint: '<可选>', description: '查看文书模式、命令、设置面板与安全底线。' },
])

const MODE_INSTRUCTIONS = Object.freeze({
  task: '运行完整文书写作工作流：立项→辨体→资料→考据→篇目/提纲→初稿→总纂→审校→交付。先按当前冻结设置的板块与文体执行，现代文逐项落实12项属性（文学写作文体另落实文学写作专项设置，允许合情合理的艺术虚构但不得伪造真实来源）；名家/自定义文风只学逻辑不冒充不伪造。若非“角度创新”且文书模式自动检测开启，调用 literature_run 返回的 runId 伴随本轮全部工具调用；运行中修改全局设置不影响本快照。先落实使用场景与面向对象：信息不存在某注重点不编造但对话说明。按 writing.generationMode：whole 整篇；module 必须用 literature_generation 登记计划，一次只写当前模块并呈用户审阅，明确批准才推进，全部批准才整合。目标字数与上下浮动按冻结设置，导出前调用字数检查，偏差须调整后复测或如实说明。每次修改已有文稿（改写、润色、审校、降AI率等）必须在交付时调用 literature_revision 生成前后对照 Excel：含句级/段级对照与前后全文、自动换行与内容适配行高，原稿不改；不省略。完稿前 literature_ai_rate assess 并对话末附本地AI率提示（非官方），用户要求降低按其上限/默认10%，按内置降AI率参考条例保持事实与严谨性并复测。未显式指定其他格式时，将最终正文 literature_document 导出 .docx 并告知路径；用户显式其他格式优先。若 innovation.enabled=true，必须转入角度创新流程，未取得用户选定候选与黄/绿灯回滚不得导出或输出成稿。',
  report: '只生成本轮任务的撰写报告（默认交付 Word 文档）。报告包含任务、文体、文风参考、来源、取舍、疑点、修改、评分、复核、AI率前后与未完成项；不要重复粘贴正文全文。未显式指定其他格式时，写完后调用 literature_document 将报告正文导出为 .docx（默认保存到会话工作目录下 output/，自动避让已有文件），并告知路径与简短交付说明；用户明确要求 Markdown、纯文本或其他格式时从用户。',
  score: '只按五维评分卡评分，总分与是否通过必须由工具 literature_scoring 计算，不手算。先 action=start 建五维评分会话（传本轮 runId、标题、可选 passScore 默认60），再逐项诚实打分并 action=score 提交：真实性／证据30、逻辑性25、语言连贯性与标点20、体例规范15、资料完备性10。每项须给evidence（依据/原文位置；得分>0必填），非满分须给deductionReason（扣分原因与依据），无证据不得给满分；触发硬否决（offTask/fabricatedEvidence/seriousFactError/plagiarism/illegalContent）须给证据。工具返回总分、等级、是否通过、硬否决、低分维与instructions；nextAction=revise_and_rescore 时先给最小修改建议，有新稿才再次 action=score。只依据给定文本，不编造证据、不替用户虚增分数。输出各维得分与扣分理由、硬否决检查、修改建议与工具结论；另调用 literature_ai_rate 给本地启发式AI率提示（非官方，不计入质量总分）。统计数据用 action=stats/export。',
  check: '只做来源与逻辑复核：输出问题清单，分为“必须改”“建议改”“待考”三级；每条给出位置、问题、证据与修改建议。发现史实错误、数据没有原表依据或引文不能回查时立即指出；文风仿写不得伪造名家原句。',
  memory: '只做记忆归档：把本轮成功读取的信息抽成事实节点（事实、来源、时间、可信度、关联、任务、检索词），写入灵枢 md_cg 为主、Mnemon 作索引；以 committed 回执为准。区分已核实与未核实。',
  table: '只做表格整理，必须调用 literature_table 读取原始文件或用户粘贴的 Markdown 表；先 action=read 查看表结构，再用 action=organize 整理或 action=convert 转换。默认交付 Excel：未显式指定其他格式时，organize/convert 可省略 outputPath，工具会自动生成 .xlsx（本地输入默认存同目录 <原名>-整理.xlsx 或 <原名>-转换.xlsx，粘贴表默认存会话工作目录下 output/）；隐式默认输出自动加 -2/-3 避让已有文件，绝不覆盖。用户明确要求 .docx/.csv/.md 时再显式给对应 outputPath；显式输出已存在时须用户确认才可 allowOverwrite=true（先备份）。严禁补造、猜测、凑数或擅自修改数值口径；缺失值只保留空白或明确标记“未提供/待核实”，向下填充/去重仅在用户要求或明确选项开启时执行。输出原表与整理表的对照统计（行列数、去重、填充、占位数量），并告知实际输出路径。',
  ai: '只做 AI 痕迹评估与降低，必须调用 literature_ai_rate。先评估；只查则返回分数、特征、免责声明、目标提示。要求降低时按用户上限否则设置（默认10%），落实下方降AI率要求条例18条：适当口语化但保持严谨、长短句与复合句修辞适度、适当增加逻辑链条较长且连贯的复合句、减少“我”字句与第一人称主观表述、仅少量文青表达且不堆砌（但说明性文章首尾段的专项规则优先：可用文青式/骈散结合或严谨性表述，不得为降AI率删去首尾文采；例证密度专项规则优先，不得为降AI率删例证或改成空泛议论）、减少绝对化、保留专业表述、减少“这”字开头改用关联过渡、保持段落逻辑与中文标点、演讲稿极少量破折号；自然化改写后再次调用工具复测，在对话末附前后分数与AI率提示。若仍高于目标如实说明，不谎称达标；不编造事例，不为了降率破坏事实/公文规范，不保证第三方检测。每次改写后必须调用 literature_revision 输出前后对比 Excel（完整文字换行显示）。本地启发式非任何官方检测。',
  settings: '只展示当前文书设置与可选文风目录，说明如何使用；不要开始写作。',
  innovation: '角度创新模式工作流（仅设置 innovation.enabled=true 或用户显式 /literature-innovation 启动）。开始先声明“角度创新模式已开启：可能偏离主题，风险由用户自行承担”。调用 literature_innovation action=start 取任务卡；按角度工作台每轮生成既定数量候选（默认3），每个填写主旨/角度/差异/证据需求/边界/风险、至多改变3个维度并诚实评7维0–5分，调用 submit_round。总评<70%或硬边界主题相关性/合规风险任一为0直接否决；证据支撑或创新有效性<3显著警告仍可提供。全不合格必须重跑下一轮，连续5轮无合格询问用户是否降低要求提高发散性；同意后展出不合格候选并显著标注，等待用户选择或自定义；不同意续5轮仍全败只报告失败，绝不输出成稿。有合格候选也必须先列候选让用户明确选择（可自定义）。选定后写完整文章，调用 action=rollback 对全文按18指标逐项附证据诚实评分；红灯必须修订重评，绿灯或黄灯才可输出。黄灯保留低分警告。最后 action=finalize 生成带末尾“质量与风险说明（非正文）”的最终稿，再将 finalMarkdown 导出 Word 并传 innovationSessionId；对话中附简版最后回滚分数、风险提示、AI率。未经回滚不得导出或交付。',
  data: '信息与数据整理（自动检测或显式，需 setting infoData.enabled=true；关闭仍可显式）。按内置四类规则评分：查询统计表、报表整理、纪要整理、碎片化信息采集与梳理，每类10项各0–10分，满分100；N/A须说明理由不计分母，非满分须具体扣分原因+依据，证据不足不得给满分，不编造版本/审批/来源。先 literature_data_quality action=start（默认合格线80、最多3次评分），诚实按材料评分 action=score；未合格 action=nextAction=rerun_failed_parts 针对失败类别实际重做并保持其他数据形式，不擅自改成文章；评分用尽仍不达标必须如实报告不合格、最大扣分项与缺证，请勿冒充合格。数据表/报表交付默认 Excel（.xlsx，使用 literature_table 或标准报表生成）；文字成果默认 Word。',
  research: '调研资料处理条件与限制：调用 literature_research action=capabilities，说明 OCR/图片识别、录音转写、多文件批读的前置条件/格式/大小/隐私/人工复核/不可编造。可 action=inspect_files 仅做本地存在性/大小/类型预检，禁止把预检说成已OCR或已转写；缺少视觉/语音能力必须如实告知。用户要求输出规则清单时 action=export_rules 默认生成 Word；如要求实际行动，先说明工具限制与授权条件，未经同意不外发、不付费、不安装。',
})

export const HELP_TEXT = [
  `文书工作（dsh-literature）${PACKAGE_VERSION} · 自动检测与显式指令`,
  '',
  '默认用法：直接说明任务即可。插件按意图调用 literature_run 自动检测模式；低风险写作模式在“文书模式”开启时可直接执行，无需先输入斜杠命令。',
  '明确执行：说“执行 /literature-report”“执行 /literature-table”“执行表格整理指令”等，插件按指定模式执行。',
  '斜杠命令（显式别名）：',
  '/literature <任务>——完整文书工作流，支持古文写作（志书、年鉴、专题史志文章、人物传记、大事记、地情考据、序跋碑记、文言应用文）与现代文写作（7 大类 42 文体，含议论文、说明文、文学写作：小说、散文、诗歌、剧本及文学专项设置）。',
  '/literature-innovation <任务>——角度创新：任务卡→偏离度七维评分候选→用户选择→成稿十八指标回滚；开启后可能偏离主题，风险由用户自行承担。',
  '/literature-data <成果>——信息与数据整理：四类规则诚实评分、自设合格线与有限重跑。',
  '/literature-research <资料处理要求>——调研 OCR/录音转写/多文件批读条件与限制；可导出 Word。',
  '/literature-report <本轮范围>——生成撰写报告，默认导出 Word 文档（.docx）；用户显式指定其他格式时从用户。',
  '/literature-score <文本或任务>——五维质量评分：先调 literature_scoring action=start，再按证据逐项打分 action=score；总分/等级/通过线由代码确定性计算；action=stats 汇总历次成绩，action=export 导出评分统计 Excel（6 个工作表）。',
  '/literature-check <文本或任务>——复核来源、引文、数据与逻辑。',
  '/literature-memory <本轮范围>——写入灵枢节点与 Mnemon 索引。',
  '/literature-table <文件与要求>——严格依据原表整理表格；可读写 .docx/.xlsx/.csv/.md，整理/转换默认导出 Excel（.xlsx）。',
  '/literature-ai <文本与目标>——本地启发式 AI 率评估与自然化改写（非官方检测，默认目标 10%）。',
  '/literature-help——查看本说明。',
  '',
  '文书设置面板：左侧导航“文书设置”（新对话顶部有“文书设置”入口）。顶部切换古文写作/现代文写作；现代文含文学写作 4 体（小说、散文、诗歌、剧本），选中文学文体时在其下方设置叙事视角、语言风格、情感基调、节奏与篇幅、收束方式及诗体形式（仅诗歌）；通用模块包含角度创新、信息与数据整理评分、整篇或按逻辑模块生成及目标字数与浮动、使用场景/面向对象、文书模式、AI率、表格整理与安全底线。输入框下方和新对话顶部都有“文书模式”“角度创新模式”开关。',
  '默认输出格式：没有特殊要求时，文书正文、撰写报告默认导出 Word 文档（.docx，工具 literature_document）；表格整理与转换默认导出 Excel 工作簿（.xlsx，工具 literature_table）。用户显式指定其他格式或直接对话给正文时优先用户要求。默认输出存会话工作目录下 output/（本地表格默认存原表同目录），同名文件自动加 -2、-3，不覆盖已有文件。',
  '文风库：30 位名家（古代 12 位、现代 18 位），按文体与大致文风罗列；每位给出巅峰期 5 篇学习清单、论证/说理逻辑与风格卡。古文公版可短摘录；现代作家只列书目与风格分析，不内嵌受版权保护原文。自定义文风需保存不少于 500 字的参考文本，存于本插件配置中。',
  'AI率：默认在每次写作输出末尾附本地启发式 AI率提示；用户要求降低时按指定上限，未指定默认 10%。该分数不是第三方官方检测，插件不为检测结果背书；Word 版降 AI 规范适配接口已预留。',
  '表格整理：严格依据原表逐格整理；缺失值只标“未提供/待核实”；不覆盖原件（除非用户明确确认）；不推测、不补造数据。',
  '安全底线：不编造、不伪造来源；默认 Word/Excel 成果导出属于正常交付，直接执行并告知保存路径；覆盖已有文件、删除、外发、付费、安装软件、修改权限等高风险动作必须明确确认；不绕过权限与审批；不把样例、模拟或 AI 生成内容冒充真实史料或名家原文；不替代人工审查验收。',
  '命令名只能使用小写拉丁字母、数字、下划线和连字符，故不支持中文命令名。',
].join('\n')

function summaryFor(command, task) {
  const base = task === '' ? `文书 ${command.mode} 已启动` : `文书 ${command.mode}：${task.replace(/\s+/g, ' ')}`
  return base.length <= SUMMARY_MAX ? base : `${base.slice(0, SUMMARY_MAX - 1)}…`
}
function resultText(command, task) {
  if (command.mode === 'help') return HELP_TEXT
  return task === '' ? `文书 ${command.mode} 已启动，请按已注入的 README、协议与当前设置先确认任务。` : `文书 ${command.mode} 已启动，请按已注入的 README、协议与当前设置执行。`
}

/** 按大致风格分组列出可选名家与自定义文风；供模型在用户点名风格时选择，也供设置面板同源。 */
export function formatWriterDirectory(settings) {
  const s = mergeSettings(settings)
  const lines = ['可选名家文风名录（按大致风格分组；选定后可进一步读取其五篇清单与风格卡）：']
  for (const branch of ['ancient', 'modern']) {
    lines.push(`【${BRANCH_LABELS[branch]}】`)
    for (const w of WRITERS.filter(item => item.branch === branch)) {
      lines.push(`- ${w.name}（id: ${w.id}；${w.styleGroup}；适用：${w.forms.join('、')}）`)
    }
  }
  if (s.style.customStyles.length > 0) {
    lines.push('【已保存的自定义文风】')
    for (const c of s.style.customStyles) lines.push(`- ${c.name}（id: ${c.id}；${BRANCH_LABELS[c.branch]}；${c.styleGroup}）`)
  } else lines.push('【已保存的自定义文风】暂无')
  lines.push('说明：作家“巅峰期五篇”是学习清单而非文学史定评；只用其说理、论证与行文风格，不得伪造引文或冒充作家本人。可在“文书设置→文风库”选择作家或保存自定义文风。')
  return lines.join('\n')
}

export async function buildProtocol(mode, task, settings, extra = {}) {
  if (mode === 'help') return HELP_TEXT
  if (mode === 'settings') return formatSettings(settings)
  const instruction = MODE_INSTRUCTIONS[mode]
  if (instruction === undefined) throw new Error(`dsh-literature: unknown mode "${mode}"`)
  const [readme, protocol] = await Promise.all([
    readFile(README_PATH, { encoding: 'utf8' }),
    readFile(PROTOCOL_PATH, { encoding: 'utf8' }),
  ])
  const cleanTask = typeof task === 'string' ? task.trim() : ''
  const s = mergeSettings(settings)
  const literary = s.branch === 'modern' && isLiteratureGenre(s.modern.genre)
  const genre = s.branch === 'ancient' ? s.ancient.genre : (MODERN_GENRE_MAP[s.modern.genre]?.label ?? s.modern.genre)
  const lines = [
    '# 文书工作插件启动',
    '',
    '## 自动检测与执行',
    '如果本次由 literature_run 自动检测进入，直接按当前模式执行低风险写作步骤，不要等待用户再次输入斜杠命令。',
    '如果用户明确说“执行某项指令”，以用户点名的模式为准；用户明确指定文体或文风时以用户本次要求为准。',
    '默认 Word/Excel 成果导出并告知路径属于正常交付，直接执行，不必再等确认；删除、外发、覆盖已有文件、修改原件、付费、安装软件、修改系统权限等高风险动作仍须先确认；自动检测不等于自动执行高风险动作。',
    '',
    '## 本次模式',
    instruction,
    '',
    '## 本次工作板块',
    `当前板块：${BRANCH_LABELS[s.branch]}；文体：${genre}。`,
    '',
    '## 用户任务',
    cleanTask === '' ? '（未提供。先询问写作目的、使用场合、读者对象与大致篇幅，一次不超过三个问题。）' : cleanTask,
    '',
    '## 当前文书设置',
    formatSettings(s),
    '',
    '## 可选文风名录',
    formatWriterDirectory(s),
    '',
    '## 执行要求',
    '一、先读下面嵌入的 README 全文与提示词协议全文，再开始工作。',
    literary
      ? '二、本次为文学写作：按文体属性与文学写作专项设置创作，允许合情合理的想象与虚构；但不得把虚构内容冒充真实史料、新闻或学术来源，涉及真实历史、科学常识、引文与典故须准确，不伪造出处。'
      : '二、关键事实必须能指回真实来源；不能指回就删除、改写为“未能核实”或标为“待考”。',
    '三、中文文本使用中文标点；代码、命令与网址保持原格式。',
    '四、按当前文书设置执行；若古文原则权重与尺度尚未确认，先用一句话复述默认值并询问是否调整；用户说“用默认”或“直接开始”则继续。',
    '五、所有写作成果在对话末尾附 AI率提示（评估调用 literature_ai_rate）；用户要求降低 AI 率时按其上限（未指定则默认 10%）自然化改写并复测。',
    '六、表格整理只能调用 literature_table 并严格依据原始数据，缺失不补造；文风参考只学风格，不伪造名家原句。',
    '七、完成后复核来源与逻辑；生成评分卡与撰写报告。默认输出格式：未显式指定其他格式时，正文/报告完稿后调用 literature_document 导出 Word（.docx），表格整理或转换默认导出 Excel（.xlsx），并告知保存路径；用户明确指定其他格式或直接对话给正文时优先用户。默认导出并告知路径属于正常成果交付，无需再等确认；删除、外发、覆盖已有文件、修改原件等高风险动作仍须明确确认。按要求把本轮读取写入记忆。',
    '八、缺少关键信息时，提出不超过三个最小追问，并给出推荐答案。',
    ...(literary ? ['九、文学写作专项设置只对文学写作文体生效：按所选叙事视角、语言风格、情感基调、节奏与篇幅、收束方式行文，诗歌另按诗体形式；文风库只作一般参考，本次明确设置与文体属性优先。文学创作的虚构属性不取消 AI率提示、修订对照与默认 Word 导出。'] : []),
    '',
    '---',
    '',
    '# README.md（全文嵌入，保持可读）',
    '',
    readme,
    '',
    '---',
    '',
    '# LITERATURE-WORKFLOW-PROTOCOL（全文嵌入，保持可读）',
    '',
    protocol,
    '',
  ]
  const styleGenreKey = s.branch === 'modern' ? (MODERN_GENRE_MAP[s.modern.genre]?.key ?? '') : ''
  if (EXPOSITORY_CRAFT_KEYS.includes(styleGenreKey)) lines.push(
    '## 专项规则：说明性文章首尾文采（优先落实）',
    '适用范围：说明文（shuomingwen）及以说明为主要目的、面向普通读者的科普/事物说明/事理说明文章。说明书、操作指南、产品说明、公文法规等以精确操作为先的应用文本不强制文学化，仍守原文体属性。',
    '1. 首段（引入）与末尾段（收束）忌白描式平铺直叙，须多用文青病式表达或严谨性表述：①文青式——意象、比喻拟人、通感、抒情笔致、长短句交错、含蓄留白；②严谨性——概念界定、权威数据/研究结论、限定条件、逻辑推演、思辨力度。引数据与结论须有据，不编造。',
    '2. 可适当采用骈文形式：首尾各可用对偶、排比、四六相间、骈散结合等整句丰富文采与节奏；不强求通篇文言或通篇骈体，不生造艰涩词句，不因辞害意。',
    '3. 主体说明仍须客观、准确、通俗、有条理；文采用于引入对象、点题升华、收束回扣，不得改变事实、数据、术语与逻辑关系，不以空洞抒情代替说明。',
    ''
  )
  if (EVIDENCE_DENSITY_KEYS.includes(styleGenreKey)) lines.push(
    '## 专项规则：例证比重提升（优先落实）',
    '适用范围：议论说理六体（议论文/学术论文/理论评论/时评/杂文/演讲稿）、新闻评论、建议提案等需要论点证明的文体。',
    '1. 把举例论证从点缀提升为核心论据：每个核心分论点/主要论断原则上至少配1个具体、典型、可核验的实例（历史事实、现实事件、数据、实验或调研结果、文献案例、可靠引文中的事实）；例子须有必要的细节与来源线索，不得编造研究、数据、引语或“有人曾说”。',
    '2. 例证及分析合计原则上不少于主体论证篇幅的三分之一：这是写作导向，不机械凑字，但不得通篇抽象演绎、空喊口号或只堆名言。',
    '3. 必须完成“例—析—结”：简明具体地叙例，解释例子的哪一点如何支撑分论点，最后回扣论点；忌只罗列例子不分析、例子与观点脱节。',
    '4. 文体适配：学术论文优先实证数据、实验与文献案例；时评由新闻由头加同类案例/数据；杂文可用新闻典故贯穿；演讲稿用真实故事或事例；理论评论用典型事实印证理论。暂无真实例子时标“待补实例/待核实”，不造例。',
    '5. 论证说理文体中的例证写作同样须遵守事实底线与相应文体属性；本规则只提高例证比重与质量要求，不改变学术、新闻等文体的规范。',
    ''
  )
  if (extra.runId) lines.push('## 本轮设置快照与并线', '本轮 runId：' + extra.runId + '。以下设置已在本任务启动时冻结；后续任意并线任务修改全局设置均不影响本任务。调用 literature_table、literature_document、literature_ai_rate、literature_innovation、literature_data_quality、literature_scoring、literature_generation、literature_revision、literature_research 时请传 runId=' + extra.runId + '。需要把本次阶段成果保存在本任务工作簿时自然引用，不得混用其他 runId。', '')
  lines.push('## 使用场景分类与面向对象（内置参考）', describeContext(s), '', referenceText('use-scenes.txt'), '', referenceText('audiences.txt'), '')
  if (s.context.audience === 'custom' && (!s.context.customAudienceType.trim() || !s.context.customAudienceFocus.trim())) lines.push('注意：自定义面向对象的类别或注重点尚不完整，请先向用户询问；不得编造人群特征。', '')
  lines.push('## 字数与输出控制', '目标字数：' + (s.writing.targetWords > 0 ? s.writing.targetWords + ' 字，允许上下浮动 ±' + s.writing.tolerancePercent + '%（大致区间 ' + Math.floor(s.writing.targetWords * (1 - s.writing.tolerancePercent / 100)) + '–' + Math.ceil(s.writing.targetWords * (1 + s.writing.tolerancePercent / 100)) + '）；literature_document 返回估算字数与区间检查，偏差须在保持事实前提下调整复测或如实说明。' : '不限字数（0，仅报估算字数）。'), '生成方式：' + (s.writing.generationMode === 'module' ? '按逻辑模块生成。必须 literature_generation action=start→plan，再只写当前模块并 action=submit；立即将本模块完整内容呈给用户，等用户明确批准才 action=review decision=approve；修改反馈用 revise/重写后重提。未获批准不生成下一模块、不整合；全部批准才 action=integrate，以 finalMarkdown 导出并传 moduleSessionId。' : '整篇生成。'), '')
  lines.push('## 每次修改文稿的对照 Excel（强制）', '若存在修改前稿与修改后稿（包括润色、改写、审校修订、降AI率、按用户反馈修改后重交），成稿交付前调用 literature_revision {beforeText:完整前稿, afterText:完整后稿, title, notes:[修改说明]}；默认生成 output/<标题>-修改对照.xlsx，自动避让同名。必须连同最终稿一并告知对照表路径；对照表含句级、段级、前后全文与摘要，完整文字自动换行并按内容设定行高，禁止用截断文本冒充完整对照。若仅首次新建且没有任何修改前稿，则无需虚构前稿。', '')
  if (s.innovation.enabled || mode === 'innovation') {
    lines.push('## 角度创新模式（强制优先）', '启始/进入时先明确声明：“角度创新模式已开启：可能偏离主题，风险由用户自行承担。” 本模式先做候选与选择，不直接写正文。使用 literature_innovation：start 取任务卡/工作台→每轮生成 ' + s.innovation.candidatesPerRound + ' 个候选并 submit_round（7维0–5整数，主旨、角度、差异、证据需求、边界、风险必有，最多改变3个维度；总分低于70%或硬边界任一0直接否决；证据<3或创新<3警告仍可提供）。合格先请用户选（含自定义）；全不合格必须重跑；连续5轮全败询问是否放宽，同意后展示不合格候选供选并标明不合格，不得冒充合格；不同意再续5轮到上限，仍败只交失败报告不交文章。用户明确选定后写稿，必须 action=rollback 用18指标逐项证据位置评分；红灯修订重评，绿灯/黄灯可输出（黄灯须保留警告）；action=finalize 取得带文件末尾质量与风险说明（非正文）的 finalMarkdown；literature_document 导出时传 innovationSessionId。对话附简版最后回滚分数/结论、风险提示和AI率。', '', '### 内置参照：偏离度评分器', referenceText('innovation-deviation.txt'), '', '### 内置参照：角度创新任务卡与工作台', formatInnovationKit(), '')
  }
  if (mode === 'innovation') { lines.push('## 内置参照：创新回滚评分表（18指标）', referenceText('innovation-rollback.txt'), '工程实现口径：硬边界固定为主题相关性、合规风险两项，不可移除；每轮默认3个候选；5轮全败才可征求放宽同意，放宽后每名候选七维平均须≥2.5/5（50%），硬边界任一为0仍否决，仅允许用户从仍不合格候选中选择或自定义，不把不合格说成达标；回滚绿灯或黄灯均可输出。', '') }
  if (mode === 'data' || s.infoData.enabled) lines.push('## 信息与数据整理评分（内置规程）', '自动检测规则：查询统计表/报表整理/纪要整理/碎片化信息采集与梳理（仅启用 infoData.enabled，或显式指令）。数据报表默认 Excel；文书成果默认 Word。', '合格线 ' + s.infoData.passScore + ' 分，最多 ' + s.infoData.maxAttempts + ' 次评分。未过线必须实际重做失败项、保持其他数据形式，并在次数内重评；用尽仍不过只如实报告不合格与缺项，不冒充合格。', referenceText('data-rules.txt'), referenceText('data-procedure.txt'), '')
  if (['score', 'check', 'task', 'innovation', 'report'].includes(mode)) lines.push('## 五维质量评分（代码计算，禁止手算总分）', formatScoringRules(s), '', '评分执行要求：调用 literature_scoring action=start（传 runId、标题、可选 passScore）→按上表逐维如实给分并附证据/扣分理由 → action=score 提交，由代码返回总分/等级/通过/硬否决/instructions。nextAction=revise_and_rescore 时按 instructions 修改后再次 score；不得绕过代码宣布通过或自行改分。成绩统计与 Excel 导出用 literature_scoring action=stats / export；创新回滚与数据质量各自走 literature_innovation / literature_data_quality，并汇总进统一统计。', '')
  if (mode === 'ai' || mode === 'task' || mode === 'innovation' || mode === 'report') lines.push('## 降AI率参考条例（用户提供，改写时逐条尽量遵守，不牺牲事实）', referenceText('ai-reduction-requirements.txt'), '')
  if (mode === 'research') lines.push('## 调研处理条件与限制', researchGuide(), '')
  lines.push('## 导出兼容性与质量说明', 'Word/Excel 仅交付标准 .docx/.xlsx；导出结果带 OOXML 包结构静态预检结果，不等同于已实机打开 Office/WPS。任何质量说明、回滚评分、AI率声明都不混入正文，文件末尾用“质量与风险说明（非正文）”。', '')
  lines.push('## 导出排版与可读性规则（代码内置，优先落实；与导出实现及规则目录同源）', '以下规则适用于所有写作与交付模式的展示、版式和导出；与普通提示冲突时以本块和工具实际输出为准。', formatExportReadabilityRules(), '')
  return lines.join('\n')
}

const RUN_TOOL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    mode: { type: 'string', description: 'task、report、score、check、memory、table、ai、innovation、data、research、settings、help 或 auto/省略；省略或 auto 时自动检测。用户明确点名某项指令时传对应模式。' },
    task: { type: 'string', description: '用户的任务文本。' },
    branch: { type: 'string', enum: ['ancient', 'modern'], description: '可选：仅本次任务的写作板块（ancient=古文写作，modern=现代文写作），不修改设置。' },
    genre: { type: 'string', description: '可选：仅本次任务的文体（现代文可传键如 tongzhi/baogao/tongxun/yilunwen/shuomingwen/xiaoshuo/sanwen/shige/juben，或中文名如 通知/报告/通讯/议论文/说明文/小说/散文/诗歌/剧本；古文传当前板块下的文种名如 志书/年鉴/专题史志文章）。不修改设置。' },
  },
}
const RUN_TOOL_OUTPUT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    mode: { type: 'string' }, detected: { type: 'boolean' }, branch: { type: 'string' }, genre: { type: 'string' },
    instruction: { type: 'string' }, settings: { type: 'string' }, protocol: { type: 'string' }, message: { type: 'string' }, styleDirectory: { type: 'string' },
    runId: { type: 'string' }, settingsHash: { type: 'string' },
    riskNotice: { type: 'string' }, innovationTemporaryEnable: { type: 'boolean' },
  },
  required: ['mode', 'detected', 'instruction', 'settings', 'protocol'],
}

function applyOverrides(readSettings, args) {
  const s = mergeSettings(readSettings())
  if (args && ['ancient', 'modern'].includes(args.branch)) s.branch = args.branch
  if (args && typeof args.genre === 'string' && args.genre.trim() !== '') {
    const raw = args.genre.trim()
    if (s.branch === 'modern') {
      const found = MODERN_GENRE_MAP[raw] ?? MODERN_GENRES.find(g => g.label === raw)
      if (found) s.modern.genre = found.key
    } else if (['志书', '年鉴', '专题史志文章', '人物传记', '大事记', '地情考据', '序跋碑记', '文言应用文'].includes(raw)) s.ancient.genre = raw
  }
  return mergeSettings(s)
}
function currentGenreLabel(s) { return s.branch === 'ancient' ? s.ancient.genre : (MODERN_GENRE_MAP[s.modern.genre]?.label ?? s.modern.genre) }

export function registerRunTool(ctx, readSettings, state = null) {
  if (typeof ctx.tools?.register !== 'function') return
  ctx.tools.register({
    name: 'literature_run',
    description: '文书工作总入口：自动检测古文/现代文写作、报告、评分、复核、记忆归档、表格整理、AI率降低等意图，并返回对应提示词协议与当前文书设置。用户要写志书/年鉴/史志文章、现代公文/报告/新闻/论文/方案/演讲稿、文学作品（小说/散文/诗歌/剧本）等，或要核验、评分、撰写报告、表格整理、查/降AI率、记忆归档时调用。',
    parameters: RUN_TOOL_PARAMETERS,
    output: { schema: RUN_TOOL_OUTPUT, render(_args, value) { return [{ type: 'text', text: value.protocol !== '' ? value.protocol : (value.message ?? value.instruction) }] } },
    async execute(args = {}) {
      const baseSettings = applyOverrides(readSettings, args)
      const task = typeof args.task === 'string' ? args.task.trim() : ''
      const requested = normalizeMode(args.mode)
      const base = { settings: formatSettings(baseSettings), styleDirectory: formatWriterDirectory(baseSettings), branch: baseSettings.branch, genre: currentGenreLabel(baseSettings) }
      if (requested === undefined) {
        return { ...base, mode: 'none', detected: false, instruction: '未知模式；可用 task、report、score、check、memory、table、ai、innovation、data、research、settings、help 或 auto。', protocol: '', message: '未能识别模式。请用 /literature、/literature-table、/literature-ai、/literature-innovation、/literature-data、/literature-research 等指定，或说明任务类型。' }
      }
      const detected = requested === 'auto'
      let mode = detected ? detectMode(task) : requested
      if (detected && mode === 'data' && explicitMode(task) === null && !baseSettings.infoData.enabled) {
        const closed = '信息与数据整理自动检测已在设置中关闭；请到“文书设置→信息与数据整理”启用，或显式使用 /literature-data。'
        return { ...base, mode: 'none', detected: false, instruction: closed, protocol: '', message: closed }
      }
      if (mode === 'task' && baseSettings.innovation.enabled) mode = 'innovation'
      if (mode === null) {
        return { ...base, mode: 'none', detected: false, instruction: '未能自动识别模式；请先用一句话说明任务类型。', protocol: '', message: '未能自动识别模式。请说明要做的是写作、核验来源、评分、报告、记忆归档、表格整理、AI率、角度创新、数据整理、调研，或直接说执行某项指令。' }
      }
      if (detected && !['help', 'settings'].includes(mode) && explicitMode(task) === null && (!baseSettings.autoDetect || !baseSettings.autoExecute)) {
        const closed = '文书模式已关闭：当前设置关闭了自动检测或自动执行。请在输入框下方打开“文书模式”开关，或使用显式 /literature 命令。'
        return { ...base, mode: 'none', detected: false, instruction: closed, protocol: '', message: closed }
      }
      if (mode === 'help') return { ...base, mode: 'help', detected, instruction: '查看命令、自动检测与设置面板说明。', protocol: HELP_TEXT }
      if (mode === 'settings') return { ...base, mode: 'settings', detected, instruction: MODE_INSTRUCTIONS.settings, protocol: formatSettings(baseSettings) }
      // 显式进入创新模式（含 /literature-innovation）只为本轮临时启用，不写回全局开关；全局开启时普通写作也路由进创新。
      const effective = mode === 'innovation' && !baseSettings.innovation.enabled ? mergeSettings({ ...baseSettings, innovation: { ...baseSettings.innovation, enabled: true } }) : baseSettings
      const run = state ? state.runs.create({ settings: effective, task, mode, kind: mode }) : null
      const settings = run ? run.settings : effective
      const protocol = await buildProtocol(mode, task, settings, { runId: run?.runId })
      return { ...base, mode, detected, instruction: MODE_INSTRUCTIONS[mode] ?? '', settings: formatSettings(settings), protocol, ...(mode === 'innovation' ? { riskNotice: INNOVATION_RISK_NOTICE, innovationTemporaryEnable: !baseSettings.innovation.enabled } : {}), ...(run ? { runId: run.runId, settingsHash: run.settingsHash } : {}) }
    },
    presentCall() { return { card: 'generic', title: '文书工作模式', kind: 'read' } },
  })
}

function messageOf(error) { return error instanceof Error ? error.message : String(error) }
function errMsg(error) { return messageOf(error) }
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)

const TABLE_TOOL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    action: { type: 'string', enum: ['read', 'organize', 'convert'], description: 'read=只读取查看原表；organize=严格依据原表整理（默认动作）；convert=不整理，仅另存为指定格式。' },
    inputPath: { type: 'string', description: '原始表格文件在会话工作目录内的相对路径（不接受绝对路径、.. 或符号链接/联接）：支持 .docx/.docm/.xlsx/.xlsm/.csv/.tsv/.md/.markdown/.txt；旧 .doc/.xls 请先另存为新格式。' },
    markdown: { type: 'string', description: '可选：没有文件时，传入用户粘贴的 Markdown 表格文本（需含表头分隔行 |---|）。与 inputPath 二选一，markdown 优先。' },
    tableIndex: { type: 'number', description: '第几个表格/工作表（从 1 开始），默认 1。' },
    tableName: { type: 'string', description: '可选：按工作表/表格名称选择（优先于 tableIndex）。' },
    outputPath: { type: 'string', description: '可选：会话工作目录内的相对输出路径（不接受绝对路径、..、符号链接/联接），扩展名 .xlsx/.docx/.csv/.md 决定格式；CSV 默认中和公式前缀（见文档）。organize/convert 省略时默认导出 .xlsx：本地输入存原表同目录 <原名>-整理.xlsx/<原名>-转换.xlsx，粘贴表存 outputDir 或会话工作目录下 output/；隐式输出以独占创建自动编号 -2/-3 不覆盖。read 只读取，不写文件。' },
    outputDir: { type: 'string', description: '可选：未提供 outputPath 时的输出目录，仅接受会话工作目录内的相对路径（不接受绝对路径、..、符号链接/联接）。本地输入默认存原表同目录，粘贴表默认存 <会话工作目录>/output。' },
    allowOverwrite: { type: 'boolean', description: '默认 false。仅当用户明确确认覆盖已有输出文件时才可传 true；会先备份原输出文件。绝不覆盖输入原件，除非用户明确同意且输出路径等于输入路径。' },
    includeRows: { type: 'boolean', description: '结果中是否返回完整行数据，默认 true；大表可设 false 只看统计与文件。' },
    trim: { type: 'boolean', description: '是否去除单元格首尾空白，默认 true。' },
    dropEmptyRows: { type: 'boolean', description: '是否删除整行为空的记录，默认 true。' },
    dedupeRows: { type: 'boolean', description: '是否删除完全重复的数据行，默认 false（不擅自去重）。' },
    fillDown: { type: 'boolean', description: '是否把合并单元格/空值向下继承上一行值，默认 false（不擅自填充）。' },
    fillMissing: { type: 'boolean', description: '是否把空单元格标记为占位文字，默认 false（不擅自填充）。' },
    missingPlaceholder: { type: 'string', description: 'fillMissing=true 时的缺失占位，默认“待核实”；也可用“未提供”。' },
    headerRow: { type: 'number', description: '表头所在行号（从 1 开始），默认 1。' },
    runId: { type: 'string', description: '可选：literature_run 返回的本轮冻结快照 runId；整理表时一并传入，缺失占位等读取本轮设置，不受其他线设置修改影响。' },
  },
}
const TABLE_TOOL_OUTPUT = {
  type: 'object', additionalProperties: false,
  properties: {
    ok: { type: 'boolean' }, action: { type: 'string' }, error: { type: 'string' },
    source: { type: 'object', additionalProperties: true }, columns: { type: 'number' },
    tableNames: { type: 'array', items: { type: 'string' } },
    tableName: { type: 'string' }, format: { type: 'string' },
    rowsBefore: { type: 'number' }, rowsAfter: { type: 'number' }, rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
    stats: { type: 'object', additionalProperties: true }, missingPlaceholder: { type: 'string' },
    markdown: { type: 'string' },
    output: { type: 'object', additionalProperties: true },
    preset: { type: 'string' }, features: { type: 'object', additionalProperties: true }, workspace: { type: 'object', additionalProperties: true },
    warnings: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' }, runId: { type: 'string' },
  },
  required: ['ok', 'action', 'warnings'],
}


/** 从 Markdown 中取第一个标题作为默认标题/文件名；去掉简单行内标记。 */
function firstMarkdownHeading(content) {
  for (const line of String(content ?? '').split(/\r?\n/)) {
    const m = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/)
    if (m) { const plain = m[1].replace(/\*\*|__|~~|[*_`]/g, '').trim(); if (plain !== '') return plain }
  }
  return ''
}

async function buildRevisionHint(state, readSettings, exec, tv, before, after) {
  const built = buildRevisionWorkbook({ beforeText: before, afterText: after, title: 'AI率降低改写' })
  const workspace = await openWorkspace(exec)
  const written = await writeImplicitOutput(join(workspace.cwd, 'output'), cleanStem('AI率降低改写-修改对照', 'AI率降低改写-修改对照'), '.xlsx', built.buffer)
  return { output: { ...written, format: 'xlsx' }, stats: built.stats, summary: built.summary, workspace: workspaceMeta(workspace), note: '已自动保存本次降低AI率改写的前后对照 Excel；请在交付时告知用户路径。' }
}

export function registerTableTool(ctx, readSettings, state = null) {
  if (typeof ctx.tools?.register !== 'function') return
  ctx.tools.register({
    name: 'literature_table',
    description: '严格依据原始数据整理表格：读取 .docx/.xlsx/.csv/.tsv/.md 或粘贴的 Markdown 表，返回完整行列与整理统计。整理（organize）或转换（convert）未显式指定其他格式时默认导出 Excel（.xlsx）：省略 outputPath 即可自动保存并避让已有文件（本地输入→同目录 <原名>-整理.xlsx/<原名>-转换.xlsx；粘贴表→outputDir 或会话工作目录下 output/）。用户明确要求 .docx/.csv/.md 时才显式传 outputPath；仍可显式输出 .xlsx/.docx/.csv/.md。绝不补造、推测数值；缺失只标“待核实/未提供”。每次调用处理一个表/工作表。用户要求表格整理、表格转换、Word/Excel 表格读写时调用。',
    parameters: TABLE_TOOL_PARAMETERS,
    output: { schema: TABLE_TOOL_OUTPUT, render(_args, value) { return [{ type: 'text', text: value.summary ?? value.error ?? (value.markdown || JSON.stringify(value)) }] } },
    async execute(args = {}, exec = {}) {
      const action = ['read', 'organize', 'convert'].includes(args.action) ? args.action : 'organize'
      const warnings = []
      try {
        const tv = state ? resolveTaskSettings(state, readSettings, args.runId) : { settings: readSettings(), runId: '' }
        const settings = tv.settings
        const workspace = await openWorkspace(exec)
        const cwd = workspace.cwd
        let tables, source, inputPath = null
        const markdown = typeof args.markdown === 'string' ? args.markdown.trim() : ''
        if (markdown !== '') {
          tables = parseMarkdownTables(markdown)
          if (tables.length === 0) throw new Error('未能从 Markdown 中识别表格：需要表头行和 |---| 分隔行。')
          source = { file: '（用户粘贴的 Markdown）', fileName: 'markdown', format: 'markdown', sha256: createHash('sha256').update(markdown, 'utf8').digest('hex'), bytes: Buffer.byteLength(markdown, 'utf8') }
        } else {
          const rawPath = typeof args.inputPath === 'string' ? args.inputPath.trim() : ''
          if (rawPath === '') throw new Error('缺少 inputPath 或 markdown：请提供原始表格文件路径，或粘贴 Markdown 表格。')
          inputPath = await resolveWorkspaceFile(workspace, rawPath, 'inputPath')
          // 一次 open+fstat+有界分块读取：40MB 文件在 stat 阶段即拒绝，全部解析与哈希复用同一份缓冲区。
          const raw = await readFileLimited(inputPath, TABLE_MAX_FILE_BYTES)
          const loaded = parseTableBuffer(raw, inputPath)
          tables = loaded.tables
          source = { file: loaded.file, fileName: loaded.fileName, format: loaded.format, sha256: createHash('sha256').update(raw).digest('hex'), bytes: raw.length }
        }
        if (!Array.isArray(tables) || tables.length === 0) throw new Error('未在原文件中找到表格或工作表。')
        const tableNames = tables.map((t, i) => t.name || `表格${i + 1}`)
        let selectedIndex = 0
        if (typeof args.tableName === 'string' && args.tableName.trim() !== '') {
          selectedIndex = tableNames.findIndex(name => name === args.tableName.trim())
          if (selectedIndex < 0) throw new Error(`未找到名为“${args.tableName}”的表；可用：${tableNames.join('、')}`)
        } else {
          const n = Number(args.tableIndex === undefined ? 1 : args.tableIndex)
          if (!Number.isInteger(n) || n < 1 || n > tables.length) throw new Error(`tableIndex 超出范围：共 ${tables.length} 个表/工作表（从 1 开始）。`)
          selectedIndex = n - 1
        }
        const table = tables[selectedIndex]
        const tableName = tableNames[selectedIndex]
        const rawRows = Array.isArray(table.rows) ? table.rows : []
        const beforeNormalized = rawRows.map(row => (Array.isArray(row) ? row : [row]).map(v => v == null ? '' : String(v)))
        const columns = beforeNormalized.reduce((max, row) => Math.max(max, row.length), 0)
        const baseSource = { ...source, tableName, tableIndex: selectedIndex + 1, totalTables: tables.length, columns, rowsInSource: beforeNormalized.length }
        if (Number(table.uncomputedFormulas) > 0) warnings.push(`原表有 ${table.uncomputedFormulas} 个未计算公式缺少缓存结果，已留空，不作推算。`)
        if (action === 'read') {
          const rows = beforeNormalized
          if (tv.runId) baseSource.runId = tv.runId
          return { ok: true, action, source: baseSource, columns, tableNames, tableName, format: source.format, rowsBefore: rows.length, rowsAfter: rows.length, rows: args.includeRows === false ? [] : rows, markdown: rowsToMarkdown(rows), warnings, workspace: workspaceMeta(workspace), summary: `读取 ${source.fileName} · ${tableName}：${rows.length} 行 × ${columns} 列；原表未被修改。` }
        }
        let rows, stats = null, missingPlaceholder = settings.table.missingPlaceholder || '待核实', rowsBefore = beforeNormalized.length
        if (action === 'organize') {
          const options = { trim: true, dropEmptyRows: true, dedupeRows: false, fillDown: false, fillMissing: false, headerRow: 1 }
          for (const key of ['trim', 'dropEmptyRows', 'dedupeRows', 'fillDown', 'fillMissing']) if (typeof args[key] === 'boolean') options[key] = args[key]
          if (args.headerRow !== undefined && Number.isInteger(Number(args.headerRow)) && Number(args.headerRow) >= 1) options.headerRow = Number(args.headerRow)
          if (typeof args.missingPlaceholder === 'string' && args.missingPlaceholder.trim() !== '') options.missingPlaceholder = args.missingPlaceholder.trim()
          else options.missingPlaceholder = missingPlaceholder
          if (options.missingPlaceholder.length > 40) throw new Error('missingPlaceholder 过长（最多 40 字）')
          const organized = organizeRows(rawRows, options)
          rows = organized.rows.map(row => row.map(v => v == null ? '' : String(v)))
          stats = organized.stats; missingPlaceholder = organized.missingPlaceholder; rowsBefore = organized.stats.rowsBefore
        } else {
          rows = beforeNormalized
        }
        const result = { ok: true, action, source: { ...baseSource, rowsInSource: rowsBefore }, columns, tableNames, tableName, format: source.format, rowsBefore, rowsAfter: rows.length, rows: args.includeRows === false ? [] : rows, missingPlaceholder, markdown: rowsToMarkdown(rows), warnings }
        if (stats) result.stats = stats
        const outRaw = typeof args.outputPath === 'string' ? args.outputPath.trim() : ''
        const outputDirRaw = typeof args.outputDir === 'string' ? args.outputDir.trim() : ''
        // organize / convert 默认交付 Excel：未显式给 outputPath 时自动生成 .xlsx，遇同名自动加编号，不覆盖任何已有文件。
        let outPath = '', implicitDefault = false, outDir = '', stem = ''
        if (outRaw !== '') {
          outPath = await resolveWorkspaceOutputFile(workspace, outRaw, 'outputPath')
        } else {
          implicitDefault = true
          const suffix = action === 'organize' ? '整理' : '转换'
          if (markdown !== '') {
            outDir = outputDirRaw !== '' ? await resolveWorkspaceDirectory(workspace, outputDirRaw, 'outputDir') : join(cwd, 'output')
            stem = `${suffix}结果`
          } else {
            outDir = outputDirRaw !== '' ? await resolveWorkspaceDirectory(workspace, outputDirRaw, 'outputDir') : dirname(inputPath)
            const ext = extname(source.fileName || inputPath)
            stem = cleanStem(basename(source.fileName || inputPath, ext), suffix + '结果') + '-' + suffix
          }
          outPath = join(outDir, stem + '.xlsx')
        }
        const format = formatFromPath(outPath)
        if (!['xlsx', 'docx', 'csv', 'md'].includes(format)) throw new Error('不支持的输出格式：outputPath 请使用 .xlsx、.docx、.csv 或 .md 扩展名。')
        const buffer = buildTableBuffer(format, [{ name: tableName || '整理结果', rows }])
        // 隐式输出用 wx 独占抢名（并发自动得到 -2/-3）；显式覆盖经进程内单路径队列 + 备份 + 临时文件原子 rename。
        const written = implicitDefault ? await writeImplicitOutput(outDir, stem, '.xlsx', buffer) : await writeOutput(outPath, buffer, args.allowOverwrite === true, false)
        if (written.overwritten && inputPath && outPath === inputPath) warnings.push('输出路径与输入原件相同：原件已备份后覆盖，请核对备份。')
        result.output = { ...written, format }
        result.workspace = workspaceMeta(workspace)
        const tail = action === 'organize' ? `整理后 ${result.rowsAfter} 行 × ${columns} 列（整理前 ${beforeNormalized.length} 行）；仅按显式规则处理，未补造任何数据。` : `转换完成：${result.rowsAfter} 行 × ${columns} 列，数据未改写。`
        result.summary = `${source.fileName} · ${tableName}：${tail}${result.output ? ` 已${implicitDefault ? '默认' : ''}输出 ${result.output.format.toUpperCase()}：${result.output.path}` : ''}`
        return result
      } catch (error) {
        return { ok: false, action, error: messageOf(error), warnings }
      }
    },
    presentCall() { return { card: 'generic', title: '表格整理（严格依据原表）', kind: 'read' } },
  })
}

const DOCUMENT_TOOL_PARAMETERS = {
  type: 'object', additionalProperties: false,
  properties: {
    content: { type: 'string', description: '完整正文（Markdown 或纯文本）：支持标题、段落、加粗/斜体/删除线/行内代码/链接、列表、引用、代码块、分隔线与表格。传入最终成稿全文，本工具不改写正文，只负责排版导出。' },
    title: { type: 'string', description: '可选：文档标题。非空且正文首块不是标题时在正文前加入该标题，同时作为文档属性标题与默认文件名。' },
    outputPath: { type: 'string', description: '可选：会话工作目录内的相对 .docx 输出路径（不接受绝对路径、..、符号链接/联接；只接受 .docx）。用户明确指定文件名时使用；省略则写入 outputDir（默认会话工作目录下 output/）并用独占创建自动编号避让同名文件。' },
    outputDir: { type: 'string', description: '可选：未提供 outputPath 时的输出目录，仅接受会话工作目录内的相对路径（不接受绝对路径、..、符号链接/联接），默认 <会话工作目录>/output。' },
    fileName: { type: 'string', description: '可选：未提供 outputPath 时的默认文件名（可省略 .docx 后缀）。省略则用 title、正文首个标题或“文书成果”。' },
    allowOverwrite: { type: 'boolean', description: '默认 false。仅当用户明确确认覆盖已有显式输出文件时传 true，覆盖前自动备份；隐式默认输出永不覆盖，只会自动加 -2/-3。' },
    runId: { type: 'string', description: '本轮 literature_run 返回的冻结快照 runId；导出时按该轮设置检查字数、模块审阅和创新回滚状态。' },
    innovationSessionId: { type: 'string', description: '角度创新会话 id；开启角度创新时导出 finalize 得到的 finalMarkdown 并传入，否则拒绝绕过回滚门槛。' },
    moduleSessionId: { type: 'string', description: '按逻辑模块生成的会话 id；必须全部模块经用户批准并 integrate 后才允许导出整合全文。' },
    preset: { type: 'string', enum: ['general', 'official', 'academic'], description: '版式预设：general 通用（默认）、official 党政机关公文式（仿宋三号、固定行距、公文页边距、页码）、academic 学术论文式（宋体小四、分级标题、页眉页码，可选摘要/关键词）。只改排版，不改正文。' },
    toc: { type: 'boolean', description: '是否在正文前插入目录域（TOC）；Word 打开后如提示更新域请按提示更新，静态预览可能未填充页码。' },
    headerText: { type: 'string', description: '可选页眉文字（每页重复）。' },
    footerText: { type: 'string', description: '可选页脚文字。' },
    pageNumber: { type: 'boolean', description: '是否在页脚居中显示页码（PAGE 域）；official/academic 预设默认开启，general 默认关闭。' },
    abstract: { type: 'string', description: '学术论文摘要正文（academic 预设可选，自动加“摘要：”标签）。' },
    keywords: { type: 'string', description: '学术论文关键词（academic 预设可选，字符串或逗号/分号分隔）。' },
  },
  required: ['content'],
}
const DOCUMENT_TOOL_OUTPUT = {
  type: 'object', additionalProperties: false,
  properties: {
    ok: { type: 'boolean' }, error: { type: 'string' }, title: { type: 'string' },
    output: { type: 'object', additionalProperties: false, properties: { path: { type: 'string' }, format: { type: 'string' }, bytes: { type: 'number' }, overwritten: { type: 'boolean' }, defaulted: { type: 'boolean' }, backupPath: { type: 'string' } }, required: ['path', 'format', 'bytes', 'overwritten'] },
    stats: { type: 'object', additionalProperties: true }, layout: { type: 'string' }, preset: { type: 'string' }, features: { type: 'object', additionalProperties: true },
    workspace: { type: 'object', additionalProperties: true }, warnings: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' }, runId: { type: 'string' }, wordCountCheck: { type: 'object', additionalProperties: true }, compatibility: { type: 'object', additionalProperties: true },
    innovation: { type: 'object', additionalProperties: false, properties: { sessionId: { type: 'string' }, verdict: { type: 'string' }, total: { type: 'number' } }, required: ['sessionId', 'verdict', 'total'] },
  },
  required: ['ok'],
}

/** 默认写作成果/报告交付：完整正文→格式化 .docx。不修改正文；默认输出自动编号、不覆盖任何已有文件。 */
export function registerDocumentTool(ctx, readSettings = null, state = null) {
  if (typeof ctx.tools?.register !== 'function') return
  ctx.tools.register({
    name: 'literature_document',
    description: '文书成果默认 Word 导出工具：将已完稿的文书正文、志稿/文章/公文或撰写报告排版为 .docx（支持标题、段落、列表、引用、代码块、链接与表格）。默认输出规则：用户未显式指定其他格式时，完稿后调用本工具导出 Word 并告知保存路径；省略 outputPath 默认保存到会话工作目录下 output/，同名自动加 -2/-3，不覆盖已有文件。用户明确指定 Markdown/纯文本/PDF 等其他交付格式，或直接在对话中给正文即可时，不要调用本工具。只排版不改写正文，不补造内容。',
    parameters: DOCUMENT_TOOL_PARAMETERS,
    output: { schema: DOCUMENT_TOOL_OUTPUT, render(_args, value) { return [{ type: 'text', text: value.ok ? (value.summary ?? '') : (value.error ?? '导出 Word 文档失败。') }] } },
    async execute(args = {}, exec = {}) {
      const warnings = []
      try {
        const content = typeof args.content === 'string' ? args.content : ''
        if (content.trim() === '') throw new Error('文档正文为空，无法生成 Word 文档。')
        const tv = state ? resolveTaskSettings(state, readSettings, args.runId) : { settings: readSettings ? mergeSettings(readSettings()) : mergeSettings({}), runId: '', record: null }
        const settings = tv.settings
        const workspace = await openWorkspace(exec)
        const cwd = workspace.cwd
        const explicitTitle = typeof args.title === 'string' ? args.title.trim() : ''
        const outputPathRaw = typeof args.outputPath === 'string' ? args.outputPath.trim() : ''
        const outputDirRaw = typeof args.outputDir === 'string' ? args.outputDir.trim() : ''
        const fileNameRaw = typeof args.fileName === 'string' ? args.fileName.trim() : ''
        const titleHint = explicitTitle || firstMarkdownHeading(content) || '文书成果'
        let outPath = '', outDir = '', stem = ''
        let implicitDefault = false
        if (outputPathRaw !== '') {
          outPath = await resolveWorkspaceOutputFile(workspace, outputPathRaw, 'outputPath')
          if (extname(outPath).toLowerCase() !== '.docx') throw new Error('literature_document 只导出 Word（.docx）；用户显式指定其他格式时请用用户要求的格式交付，不要传入 outputPath=' + JSON.stringify(outputPathRaw) + '。')
        } else {
          implicitDefault = true
          outDir = outputDirRaw !== '' ? await resolveWorkspaceDirectory(workspace, outputDirRaw, 'outputDir') : join(cwd, 'output')
          stem = cleanStem(fileNameRaw !== '' ? fileNameRaw.replace(/\.docx$/i, '') : titleHint, '文书成果')
          outPath = join(outDir, stem + '.docx')
        }
        let innovationInfo = null
        if (settings.innovation.enabled === true) {
          if (!state) throw new Error('角度创新模式已开启，但当前没有可用会话状态，不能验证回滚评分。')
          const sid = typeof args.innovationSessionId === 'string' && args.innovationSessionId.trim() !== '' ? args.innovationSessionId.trim() : (tv.runId ? state.innovation.latestForRun(tv.runId)?.id : '')
          if (!sid) throw new Error('角度创新模式已开启：必须先生成候选并由用户选定、完成回滚评分和 finalize，导出时传 innovationSessionId 与 finalMarkdown。')
          const session = state.innovation.get(sid)
          if (tv.runId && session.runId !== tv.runId) throw new Error('innovationSessionId 不属于本轮 runId；并线任务不得共享或覆盖另一任务的创新会话。')
          if (session.state !== 'delivered' || typeof session.finalMarkdown !== 'string') throw new Error('角度创新会话尚未通过最终交付检查（红灯不得输出）；请完成 rollback 与 finalize 后再导出。')
          if (content.replace(/\r\n/g, '\n').trim() !== session.finalMarkdown.replace(/\r\n/g, '\n').trim()) throw new Error('导出内容必须与 finalize 返回的 finalMarkdown 一致（含文件末质量与风险说明），不得去掉说明或用未评分文本替换。')
          innovationInfo = { sessionId: sid, verdict: session.lastRollback.verdict, total: session.lastRollback.total }
        }
        if (settings.writing.generationMode === 'module') {
          if (!state) throw new Error('当前选择按逻辑模块生成，但当前没有可用会话状态。')
          const sid = typeof args.moduleSessionId === 'string' ? args.moduleSessionId.trim() : ''
          if (!sid) throw new Error('按逻辑模块生成模式必须传 moduleSessionId；只有全部模块经用户明确批准并 integrate 后才能导出。')
          const session = state.modules.get(sid)
          if (tv.runId && session.runId !== tv.runId) throw new Error('moduleSessionId 不属于本轮 runId；并线任务不得共享或覆盖另一任务的模块会话。')
          if (session.phase !== 'integrated') throw new Error('尚有逻辑模块未经用户批准或尚未 integrate（当前 ' + session.phase + '）；不能提前导出或整合。')
          if (content.replace(/\r\n/g, '\n').trim() !== String(session.finalMarkdown || '').replace(/\r\n/g, '\n').trim()) throw new Error('按逻辑模块生成只允许导出 integrate 返回的 finalMarkdown，不得改动或插入未经用户审阅的内容。')
        }
        const bodyForCount = content.split(/\n\s*---\s*\n+## 质量与风险说明（非正文）/)[0]
        const wordCountCheck = checkWordCount(bodyForCount, settings.writing)
        const docOptions = { title: explicitTitle }
        for (const key of ['preset', 'headerText', 'footerText', 'abstract', 'keywords']) if (typeof args[key] === 'string') docOptions[key] = args[key]
        for (const key of ['toc', 'pageNumber']) if (typeof args[key] === 'boolean') docOptions[key] = args[key]
        const built = buildDocxFromMarkdown(content, docOptions)
        if (Array.isArray(built.warnings)) warnings.push(...built.warnings)
        const written = implicitDefault ? await writeImplicitOutput(outDir, stem, '.docx', built.buffer) : await writeOutput(outPath, built.buffer, args.allowOverwrite === true, false)
        const output = { ...written, format: 'docx' }
        const exists = written.overwritten
        const compatibility = checkOoxmlCompatibility(built.buffer, 'docx')
        if (compatibility.status !== 'pass') warnings.push('OOXML 静态兼容性预检未完全通过：请核对 compatibility.checks。')
        const summary = `已生成 Word 文档：${outPath}（${built.buffer.length} 字节，${built.layout === 'landscape' ? '横向' : '纵向'}；${built.stats.headings} 个标题、${built.stats.paragraphs} 段、${built.stats.tables} 个表，版式预设 ${built.preset || 'general'}）。${implicitDefault ? '未指定 outputPath，默认保存并自动避让已有文件。' : (exists ? '已按要求备份并覆盖原输出文件。' : '')}${wordCountCheck.message} OOXML 静态兼容性预检：${compatibility.status}（不等于已在 Office/WPS 实机打开）。${Array.isArray(built.warnings) && built.warnings.length ? ' 版式提示：' + built.warnings.join('；') : ''}`
        return { ok: true, title: built.title, output, stats: built.stats, layout: built.layout, preset: built.preset || 'general', features: built.features || {}, warnings, compatibility, wordCountCheck, workspace: workspaceMeta(workspace), ...(tv.runId ? { runId: tv.runId } : {}), ...(innovationInfo ? { innovation: innovationInfo } : {}), summary }
      } catch (error) {
        return { ok: false, error: messageOf(error), warnings }
      }
    },
    presentCall() { return { card: 'generic', title: '文书成果导出（Word）', kind: 'read' } },
  })
}

const AI_TOOL_PARAMETERS = {
  type: 'object', additionalProperties: false,
  properties: {
    action: { type: 'string', enum: ['assess', 'humanize', 'apply_word_rules'], description: 'assess=只评估并返回 AI率提示；humanize=按设置做保守自然化预改写并复测；apply_word_rules=应用未来 Word 规范结构化规则集。' },
    text: { type: 'string', description: '待评估或改写的完整文本。' },
    targetMax: { type: 'number', description: '可选：本次 AI率目标上限（0–100）；省略用文书设置（默认 10）。用户明确指定上限时以用户为准。' },
    wordSpec: { type: 'object', additionalProperties: true, description: '仅 apply_word_rules 使用：预留的 Word 规范结构化规则集 {version,name,status,rules:[{id,find,replace}]}。当前未提供具体规范时不要传。' },
    runId: { type: 'string', description: '可选：literature_run 返回的冻结快照 runId；按本轮 AI率设置评估，不受其他线修改影响。' },
  },
  required: ['text'],
}
const AI_TOOL_OUTPUT = {
  type: 'object', additionalProperties: false,
  properties: {
    ok: { type: 'boolean' }, action: { type: 'string' }, error: { type: 'string' }, text: { type: 'string' },
    score: { type: 'number' }, beforeScore: { type: 'number' }, level: { type: 'string' }, confidence: { type: 'string' },
    disclaimer: { type: 'string' }, engine: { type: 'string' }, metrics: { type: 'object', additionalProperties: true }, reasons: { type: 'array', items: { type: 'string' } },
    targetMax: { type: 'number' }, meetsTarget: { type: 'boolean' }, notice: { type: 'string' }, showHint: { type: 'boolean' },
    applied: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' }, warnings: { type: 'array', items: { type: 'string' } }, interfaceVersion: { type: 'string' }, runId: { type: 'string' },
    revision: {
      type: 'object', additionalProperties: false,
      properties: {
        output: {
          type: 'object', additionalProperties: false,
          properties: {
            path: { type: 'string' }, format: { type: 'string' }, bytes: { type: 'number' }, defaulted: { type: 'boolean' }, overwritten: { type: 'boolean' }, backupPath: { type: 'string' },
          },
          required: ['path', 'format', 'bytes', 'defaulted'],
        },
        stats: { type: 'object', additionalProperties: true },
        summary: { type: 'string' }, note: { type: 'string' }, error: { type: 'string' }, workspace: { type: 'object', additionalProperties: true },
      },
    },
 },
 required: ['ok', 'action'],
}

export function registerAiRateTool(ctx, readSettings, state = null) {
  if (typeof ctx.tools?.register !== 'function') return
  ctx.tools.register({
    name: 'literature_ai_rate',
    description: '本地启发式 AI 痕迹评估（0–100 估计分，非第三方官方检测）：返回分数、等级、置信度、可解释特征与应在对话末附上的 AI率提示；humanize 可做保守自然化预改写并复测。所有文体写作完成或用户要求查/降 AI率时调用；不得把本工具结果称为知网/维普等官方检测。',
    parameters: AI_TOOL_PARAMETERS,
    output: { schema: AI_TOOL_OUTPUT, render(_args, value) { return [{ type: 'text', text: value.ok ? (value.notice ?? value.error ?? '') : (value.error ?? '') }] } },
    async execute(args = {}, exec = {}) {
      const action = ['assess', 'humanize', 'apply_word_rules'].includes(args.action) ? args.action : 'assess'
      try {
        const tv = state ? resolveTaskSettings(state, readSettings, args.runId) : { settings: readSettings(), runId: '' }
        const settings = tv.settings
        const runExtra = async (value) => { if (!tv.runId) return value; const rev = typeof value.text === 'string' && action === 'humanize' ? await toolRevisionHint(args.text, value.text) : null; return { ...value, runId: tv.runId, ...(rev ? { revision } : {}) } }
        let revision = null
        const toolRevisionHint = async (before, after) => {
          if (before === after) return null
          try { revision = await buildRevisionHint(state, readSettings, exec, tv, before, after) } catch (error) { revision = { error: '本轮未生成修改对照 Excel：' + messageOf(error) } }
          return revision
        }
        const text = typeof args.text === 'string' ? args.text : ''
        if (text.trim() === '') return { ok: false, action, error: '缺少待评估文本（text 为空）。', disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE }
        let target = Number.isFinite(Number(args.targetMax)) ? Number(args.targetMax) : settings.aiRate.targetMax
        target = Math.min(100, Math.max(0, Math.round(target)))
        const showHint = settings.aiRate.showHint !== false
        if (action === 'apply_word_rules') {
          const res = applyWordRules(text, args.wordSpec)
          const after = assessText(res.text)
          return runExtra({ ok: true, action, text: res.text, score: after.score, level: after.level, confidence: after.confidence, disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE, metrics: after.metrics, reasons: after.reasons, targetMax: target, meetsTarget: after.score <= target, notice: formatNotice(after, { target, hintReduce: false }), showHint, applied: res.applied, summary: res.warnings.join(' '), warnings: res.warnings, interfaceVersion: res.interfaceVersion })
        }
        if (action === 'humanize') {
          if (settings.aiRate.autoReduceOnRequest === false) return { ok: false, action, error: '文书设置已关闭“用户要求降AI率时执行降低改写”，当前只提供评估。', disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE }
          const before = assessText(text)
          const h = humanizeText(text)
          const after = assessText(h.text)
          const notice = formatNotice(after, { target, before, rewritten: true, hintReduce: false })
          return runExtra({ ok: true, action, text: h.text, score: after.score, beforeScore: before.score, level: after.level, confidence: after.confidence, disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE, metrics: after.metrics, reasons: after.reasons, targetMax: target, meetsTarget: after.score <= target, notice, showHint, applied: h.applied, summary: h.summary })
        }
        const a = assessText(text)
        const notice = formatNotice(a, { target, hintReduce: settings.aiRate.autoReduceOnRequest !== false })
        return runExtra({ ok: true, action, text, score: a.score, level: a.level, confidence: a.confidence, disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE, metrics: a.metrics, reasons: a.reasons, targetMax: target, meetsTarget: a.score <= target, notice, showHint })
      } catch (error) { return { ok: false, action, error: messageOf(error), disclaimer: AI_RATE_DISCLAIMER, engine: AI_RATE_ENGINE } }
    },
    presentCall() { return { card: 'generic', title: 'AI率评估（本地启发式，非官方检测）', kind: 'read' } },
  })
}

function unwrapConfig(config) {
  if (config && typeof config.get === 'function') { try { return config.get() } catch { return config } }
  return config
}

export function apply(ctx, config) {
  const readSettings = () => mergeSettings(unwrapConfig(config))
  ctx.skills.registerProvider(() => new LiteratureSkillProvider(ctx, () => {
    const current = readSettings()
    return current.autoDetect !== false && current.autoExecute !== false
  }))
  const state = createWorkspaceState(undefined, { persist: true })
  registerRunTool(ctx, readSettings, state)
  registerTableTool(ctx, readSettings, state)
  registerDocumentTool(ctx, readSettings, state)
  registerAiRateTool(ctx, readSettings, state)
  registerExtendedTools(ctx, readSettings, state)
  ctx.inject(['commands'], (commandCtx) => {
    for (const command of COMMANDS) {
      commandCtx.commands.register({ name: command.name, description: command.description, input: { hint: command.hint }, handler: createHandler(command, readSettings, state) })
    }
  })
}

function createHandler(command, readSettings, state = null) {
  return async ({ agent, rawInput }) => {
    if (command.mode === 'help') return { kind: 'success', text: HELP_TEXT }
    const task = typeof rawInput === 'string' ? rawInput.trim() : ''
    const baseSettings = readSettings()
    const effective = command.mode === 'innovation' && !baseSettings.innovation.enabled ? mergeSettings({ ...baseSettings, innovation: { ...baseSettings.innovation, enabled: true } }) : baseSettings
    const run = state ? state.runs.create({ settings: effective, task, mode: command.mode, kind: command.mode }) : null
    const settings = run ? run.settings : effective
    let protocol
    try { protocol = await buildProtocol(command.mode, task, settings, { runId: run?.runId }) } catch (error) { return { kind: 'error', text: `无法读取文书插件说明或协议：${messageOf(error)}` } }
    const protocolMessage = { id: randomUUID(), role: 'user', content: [{ type: 'text', text: protocol }], source: { kind: 'literature', form: 'notice', summary: summaryFor(command, task) } }
    try {
      if (task === '') agent.steer(protocolMessage)
      else {
        agent.inject(protocolMessage)
        agent.steer({ id: randomUUID(), role: 'user', content: [{ type: 'text', text: task }], source: { kind: 'user' } })
      }
    } catch (error) { return { kind: 'error', text: `无法启动文书流程：${messageOf(error)}` } }
    return { kind: 'success', text: resultText(command, task) + (run ? `\n本轮设置快照：${run.runId}（已冻结，其他线修改设置不影响）。` : '') }
  }
}
