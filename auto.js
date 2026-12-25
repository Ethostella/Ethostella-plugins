/**
 * 文书工作（dsh-literature）的意图自动检测。
 * 显式命令或显式 mode 优先；自然语言仅做低风险写作意图路由。
 */
export const MODES = Object.freeze(['task', 'report', 'score', 'check', 'memory', 'help', 'table', 'ai', 'settings', 'innovation', 'data', 'research'])

const EXPLICIT = [
  ['research', /(?:执行|运行|使用)\s*(?:\/literature-research|literature-research|调研条件指令)/i],
  ['innovation', /(?:执行|运行|使用)\s*(?:\/literature-innovation|literature-innovation|角度创新指令)/i],
  ['data', /(?:执行|运行|使用)\s*(?:\/literature-data|literature-data|数据整理指令|数据质量指令)/i],
  ['report', /(?:执行|运行|使用)\s*(?:\/literature-report|literature-report|文书报告指令|撰写报告指令)/i],
  ['score', /(?:执行|运行|使用)\s*(?:\/literature-score|literature-score|文书评分指令|评分指令)/i],
  ['check', /(?:执行|运行|使用)\s*(?:\/literature-check|literature-check|文书复核指令)/i],
  ['memory', /(?:执行|运行|使用)\s*(?:\/literature-memory|literature-memory|文书归档指令)/i],
  ['table', /(?:执行|运行|使用)\s*(?:\/literature-table|literature-table|表格整理指令)/i],
  ['ai', /(?:执行|运行|使用)\s*(?:\/literature-ai|literature-ai|AI率指令|查AI率指令)/i],
  ['help', /(?:执行|运行|使用)\s*(?:\/literature-help|literature-help|文书帮助指令)/i],
  ['settings', /(?:查看|读取)\s*(?:当前)?(?:文书设置|文学设置)/],
  ['task', /(?:执行|运行|使用)\s*(?:\/literature|literature)(?![-a-z])/i],
]

export function detectMode(text) {
  const input = typeof text === 'string' ? text.trim() : ''
  if (input === '') return null
  const explicit = explicitMode(input)
  if (explicit !== null) return explicit
  const hasReport = /(撰写报告|写报告|生成报告|出报告|撰写报告)/.test(input)
  const hasScore = /(评分|打分|评分卡|评分标准)/.test(input)
  const hasCheck = /(核验|复核|校对|查错|检查来源|审核)/.test(input)
  const hasMemory = /(写入记忆|存入记忆|记忆归档|归档|记忆节点)/.test(input)
  const hasHelp = /(怎么用|如何使用|使用说明|帮助|命令说明|有哪些命令)/.test(input)
  const hasTable = /(表格整理|整理表格|整理.{0,8}表|提取.{0,8}表|表格.{0,6}(转换|整理|导出|合并)|Excel|Word|docx|xlsx|CSV)/i.test(input)
  const hasAi = /(AI\s*率|AI\s*痕迹|ai率|降低\s*AI|降\s*AI|查\s*AI|AI\s*检测|AIGC)/i.test(input)
  const hasResearch = /(调研.{0,12}(?:条件|限制|能力)|(?:OCR|图片识别|录音转写|语音转写|多文件批读|调研资料处理).{0,25}(?:条件|限制|要求|输出|支持)|调研资料处理)/i.test(input)
  const hasData = /(查询统计表|报表整理|纪要整理|碎片化信息|信息与数据整理|资料与数据处理|数据整理|会议纪要|报表|质量评分)/.test(input)
  const hasInnovation = /(角度创新|创新模式|偏离度评分|创新候选|回滚评分)/.test(input)
  const hasTopic = /(史志|地方志|年鉴|志书|方志|地情|志稿|文书|公文|报告|现代文|议论文|说明文|演讲稿|策划书|新闻|通讯|简历|通知|请示|批复|总结|讲话稿|论文|征文|散文|书信|方案)/.test(input)
  // 真正的内容创作意图：只有“改写/润色/降重”等加工动词而无新建文稿意图时，应归 AI 率/表格加工，而不是整篇写作。
  const hasCreate = /((?<![改重])写(?!报告|入记忆|入节点|入灵枢|入记忆库)|撰写(?!报告)|起草|成稿|初稿|总纂|编纂|篇目|提纲|长编|志稿|文章|条目|志书|年鉴|续写)/.test(input)
  const hasWrite = /(写(?!报告|入记忆|入节点|入灵枢|入记忆库)|撰写(?!报告)|起草|成稿|初稿|总纂|编纂|篇目|提纲|长编|志稿|文章|条目|志书|年鉴|改写|润色|降重|续写)/.test(input)
  if (hasResearch) return 'research'
  if (hasInnovation) return 'innovation'
  if (hasData && !hasAi) return 'data'
  if (hasTable && !hasWrite) return 'table'
  if (hasAi && !hasCreate) return 'ai'
  if (hasReport && !hasWrite) return 'report'
  if (hasScore && !hasWrite) return 'score'
  if (hasCheck && !hasWrite) return 'check'
  if (hasMemory && !hasWrite) return 'memory'
  if (hasWrite) return 'task'
  if (hasTable) return 'table'
  if (hasAi) return 'ai'
  if (hasReport) return 'report'
  if (hasScore) return 'score'
  if (hasCheck) return 'check'
  if (hasMemory) return 'memory'
  if (hasHelp && !hasTopic) return 'help'
  if (hasTopic) return 'task'
  if (hasHelp) return 'help'
  return null
}

export function explicitMode(text) {
  const input = typeof text === 'string' ? text.trim() : ''
  if (input === '') return null
  for (const [mode, pattern] of EXPLICIT) { if (pattern.test(input)) return mode }
  return null
}

export function normalizeMode(mode) {
  if (mode === undefined || mode === null || mode === '' || mode === 'auto') return 'auto'
  const text = String(mode).trim().toLowerCase()
  if (text === 'auto') return 'auto'
  return MODES.includes(text) ? text : undefined
}
