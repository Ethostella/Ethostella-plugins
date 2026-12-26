/** 中文展示排版规范化：仅用于面向读者的导出/提示文本，不改写原始数据、引文回对与存储记录。 */
const HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/
const HAN_CLASS = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff'
const LEFT_SPACE_RE = new RegExp('([' + HAN_CLASS + '])[ \\t\\u00a0\\u3000]+(?=\\d)', 'g')
const RIGHT_SPACE_RE = new RegExp('(\\d)[ \\t\\u00a0\\u3000]+(?=[' + HAN_CLASS + '])', 'g')

/** 成对 ASCII 双引号转中文弯引号；不处理奇数个引号、数字后的英寸符号或纯西文文本。 */
export function normalizeChineseDoubleQuotes(value) {
  const s = String(value ?? '')
  const total = (s.match(/"/g) || []).length
  if (total === 0 || total % 2 !== 0 || !HAN_RE.test(s)) return s
  let out = '', opening = true
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch !== '"') { out += ch; continue }
    const prev = i > 0 ? s[i - 1] : '', next = i + 1 < s.length ? s[i + 1] : ''
    if (/\d/.test(prev) && !/[\p{L}\p{N}]/u.test(next)) { out += ch; continue }
    out += opening ? '“' : '”'
    opening = !opening
  }
  return out
}

/** 中文与阿拉伯数字之间不留空格（如“总分 78 低于”改为“总分78低于”）；保留其它空格、换行、标点。 */
export function normalizeChineseTypography(value) {
  if (typeof value !== 'string') return value
  let s = normalizeChineseDoubleQuotes(value)
  s = s.replace(LEFT_SPACE_RE, '$1').replace(RIGHT_SPACE_RE, '$1')
  return s
}

/** 对二维表逐格规范化；数值与非字符串保持原值，不改变公式与统计口径。 */
export function normalizeTableTypography(rows) {
  return Array.isArray(rows) ? rows.map(row => Array.isArray(row) ? row.map(v => normalizeChineseTypography(v)) : row) : rows
}

/**
 * 导出排版与可读性规则的唯一数据源：运行时协议、设置说明、评分规则目录与格式提示共用，
 * 文档的说明必须与这些实际实现保持同步。这里只定义规则，不修改用户文字或既有文件。
 */
export const EXPORT_READABILITY_RULES = Object.freeze([
  Object.freeze({ key: 'word-align', label: 'Word正文与摘要对齐', rule: '通用、公文、学术三预设的正文及学术摘要采用标准左对齐（w:jc=left），标题保持居中；不使用两端对齐（both）或分散对齐，也不靠弹性字距拉宽行。只影响新导出的版式，不自动改写已有文档或用户文字。' }),
  Object.freeze({ key: 'excel-merge', label: 'Excel同组纵向合并', rule: '评分统计六表（评分规则、综合统计、五维评分记录、五维分项明细、创新评分记录、数据质量记录）从第2行起，首列连续相同且非空的值纵向合并；次级列（如轮次、会话ID或尝试轮次）仅在前置分组非空且一致时合并，不跨类别或跨会话误并；合并区只保留左上角值，被覆盖格不重复写值。通用Excel导出只在显式传入mergeColumns时启用。' }),
  Object.freeze({ key: 'excel-align', label: 'Excel首列统一对齐', rule: '评分统计六表首列从第2行起的所有可见标签（含合并组左上角与未合并的单行标签）统一水平居中、垂直居中并自动换行；其他普通数据列不额外居中，保持默认文字左对齐、垂直顶端对齐并自动换行；表头保持表头样式。通用Excel导出只在显式传入centerColumns时启用居中。' }),
  Object.freeze({ key: 'chinese-display', label: '中文展示排版', rule: '含汉字且成对使用ASCII直双引号（Unicode U+0022）的文本，将直双引号交替转换为中文弯双引号“ ”；纯西文、未闭合的奇数引号及数字后的英寸符号不改。删除汉字与半角、全角或不换行阿拉伯数字之间的多余空格（如“总分78低于合格线”是不留多余空格的正确显示）；保留换行、其他空格与纯数字文本。适用于规则提示、评分结论、创新警告及导出表等展示文本。' }),
  Object.freeze({ key: 'display-copy', label: '只规范展示副本', rule: '排版规范化只作用于输出副本，不改写用户原文、受评正文、评分证据与引文回对依据、会话存储或调用方传入对象；它是显示规范而非文稿修订，不减少证据要求、不改动分数和统计口径。写作本身仍须使用中文标点，汉字与数字之间不留多余空格。' }),
  Object.freeze({ key: 'compatibility', label: '结构兼容与验收边界', rule: '合并区位于自动筛选之后、条件格式与绘图引用之前；保留筛选、冻结首行、数值红黄绿色阶及综合统计原生柱状图。OOXML静态回读与自动测试不等于在Microsoft Word、WPS或Microsoft Excel中实开，实际显示须以真实Office/WPS验收为准。' }),
])

const RULE_ORDINALS = ['一', '二', '三', '四', '五', '六', '七', '八']
/** 返回运行时注入的多行规则文本；规则正文只用中文标点，避免规范化误改代码记号。 */
export function formatExportReadabilityRules() {
  return EXPORT_READABILITY_RULES.map((item, index) => (RULE_ORDINALS[index] || String(index + 1)) + '、' + item.label + '：' + item.rule).join('\n')
}
