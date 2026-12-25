/** 修改前后对照工作簿：段级/句级对齐、自动换行与行高、完整前后全文；不依赖外部 Office。 */
import { buildXlsxBuffer } from './excel-io.js'
const textOf = v => String(v ?? '').replace(/\r\n?/g, '\n')
const fold = v => textOf(v).replace(/\s+/g, ' ').trim()
export function splitParagraphs(text) {
  const src = textOf(text)
  if (src.trim() === '') return []
  const blocks = src.split(/\n[ \t]*\n+/).map(s => s.trim()).filter(Boolean)
  if (blocks.length === 1 && src.includes('\n')) return src.split(/\n+/).map(s => s.trim()).filter(Boolean)
  return blocks
}
export function splitSentences(paragraph) {
  const s = textOf(paragraph).replace(/\s*\n\s*/g, ' ').trim()
  if (!s) return []
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter('zh-CN', { granularity: 'sentence' })
    return [...seg.segment(s)].map(x => x.segment.trim()).filter(Boolean)
  }
  return (s.match(/[^。！？!?；;]+[。！？!?；;]*[”’」』）)]*/g) || [s]).map(x => x.trim()).filter(Boolean)
}
/** LCS 对齐；返回 replace/delete/insert/equal 操作序列（配对替换合并连续差异）。 */
export function alignSequences(a, b) {
  const n = a.length, m = b.length
  const out = []
  let pendingDel = [], pendingIns = []
  const flush = () => {
    const paired = Math.min(pendingDel.length, pendingIns.length)
    for (let k = 0; k < paired; k++) out.push({ op: 'replace', ai: pendingDel[k], bi: pendingIns[k] })
    for (let k = paired; k < pendingDel.length; k++) out.push({ op: 'delete', ai: pendingDel[k], bi: -1 })
    for (let k = paired; k < pendingIns.length; k++) out.push({ op: 'insert', ai: -1, bi: pendingIns[k] })
    pendingDel = []; pendingIns = []
  }
  if (n * m > 6000000) {
    // 超长文本保底：先剥除公共前后缀，剩余按位置配对，避免内存爆炸；统计中警告由调用方给出。
    let p = 0
    while (p < n && p < m && a[p] === b[p]) { out.push({ op: 'equal', ai: p, bi: p }); p++ }
    let ae = n - 1, be = m - 1
    const tail = []
    while (ae >= p && be >= p && a[ae] === b[be]) { tail.push({ op: 'equal', ai: ae, bi: be }); ae--; be-- }
    for (let i = p; i <= ae; i++) pendingDel.push(i)
    for (let j = p; j <= be; j++) pendingIns.push(j)
    flush()
    for (let k = tail.length - 1; k >= 0; k--) out.push(tail[k])
    return { ops: out, approximate: true }
  }
  const cols = m + 1
  const dp = new Uint32Array((n + 1) * cols)
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * cols + j] = a[i] === b[j] ? dp[(i + 1) * cols + j + 1] + 1 : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1])
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { flush(); out.push({ op: 'equal', ai: i, bi: j }); i++; j++ }
    else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) pendingDel.push(i++)
    else pendingIns.push(j++)
  }
  while (i < n) pendingDel.push(i++)
  while (j < m) pendingIns.push(j++)
  flush()
  return { ops: out, approximate: false }
}
export function displayUnits(str) { let u = 0; for (const ch of String(str)) { const cp = ch.codePointAt(0); u += (cp >= 0x1100 && cp !== 0x2019) ? 2 : 1 } return u }
function splitNewlines(str) { return String(str).split('\n') }
/** 按显示宽度上限切分；完整保留原文（含换行与标点），不删字。 */
export function splitByDisplayUnits(text, maxUnits) {
  const src = String(text ?? '')
  if (src === '') return ['']
  const parts = []
  let cur = '', used = 0, col = 0
  for (const ch of src) {
    const w = displayUnits(ch)
    if (ch === '\n') { cur += ch; col = 0; continue }
    if (used + w > maxUnits && cur.length > 0) { parts.push(cur); cur = ''; used = 0; col = 0 }
    if (col + w > maxUnits && cur.length > 0) { parts.push(cur); cur = ''; used = 0; col = 0 }
    cur += ch; used += w; col += w
  }
  if (cur.length > 0 || parts.length === 0) parts.push(cur)
  return parts
}
export function estimateRowHeight(row, widths, min = 20) {
  let maxLines = 1
  for (let c = 0; c < widths.length; c++) {
    const w = Math.max(4, Number(widths[c]) || 10), usable = Math.max(1, w - 1)
    const s = String(row && row[c] != null ? row[c] : '')
    let lines = 0
    for (const seg of splitNewlines(s)) lines += Math.max(1, Math.ceil(displayUnits(seg) / usable))
    maxLines = Math.max(maxLines, lines)
  }
  return Math.max(min, Math.min(409, maxLines * 15 + 6))
}
const DETAIL_WIDTHS = [7, 10, 26, 12, 96, 96, 32, 32]
const DETAIL_HEAD = ['序号', '对照层级', '位置', '类型', '修改前', '修改后', '修改说明', '核验建议 / 风险']
const FULL_WIDTHS = [8, 20, 120]
function fittedRow(seq, rec, note) {
  const before = rec.before === '' ? '（无 / 空）' : rec.before
  const after = rec.after === '' ? '（无 / 空）' : rec.after
  const cols = [rec.level, rec.location, rec.type, before, after, note.comment, note.risk]
  const caps = DETAIL_WIDTHS.slice(1).map(w => Math.max(16, (w - 1) * 26))
  const parts = cols.map((v, i) => splitByDisplayUnits(String(v), caps[i]))
  const k = Math.max(...parts.map(p => p.length))
  const rows = [], heights = []
  for (let j = 0; j < k; j++) {
    const row = [j === 0 ? String(seq) : String(seq) + '续' + j, ...parts.map(p => p[j] ?? '')]
    rows.push(row); heights.push(estimateRowHeight(row, DETAIL_WIDTHS, 22))
  }
  return { rows, heights }
}
function noteFor(before, after, notes, level) {
  const fb = fold(before), fa = fold(after)
  for (const n of notes || []) {
    if (!n || typeof n !== 'object') continue
    // level 可写中文“段/句/全部”，也接受常见英文 paragraph/sentence/all/both；未指定视为任一粒度可用。
    const rawLevel = String(n.level ?? '').trim().toLowerCase()
    const LEVELS = { paragraph: '段', para: '段', '段': '段', '段落': '段', sentence: '句', sent: '句', '句': '句', '句子': '句', all: 'all', both: 'all', '全部': 'all' }
    const noteLevel = rawLevel ? (LEVELS[rawLevel] || rawLevel) : ''
    if (noteLevel && noteLevel !== level && noteLevel !== 'all') continue
    const nb = fold(n.before || ''), na = fold(n.after || '')
    if ((nb && fb.includes(nb)) || (na && fa.includes(na))) return { comment: String(n.comment || n.note || '按修改要求调整').trim(), risk: String(n.risk || '请人工复核本处事实、数字、出处与口径。').trim() }
  }
  return { comment: level === '段' ? '段落改动（由内置文本对齐识别，未提供人工修改说明）' : '句级改动（由内置文本对齐识别，未提供人工修改说明）', risk: '请人工核验本处事实、数字、出处与口径。' }
}
function fullTextRows(text, width) {
  const rows = [], heights = []
  const paras = textOf(text) === '' ? [] : splitParagraphs(text)
  if (paras.length === 0) return { rows: [['—', '（无内容）', '']], heights: [24] }
  const cap = (width - 1) * 24
  paras.forEach((p, i) => {
    const chunks = splitByDisplayUnits(p, cap)
    chunks.forEach((chunk, j) => { const row = [String(i + 1) + (j > 0 ? '续' + j : ''), '第 ' + (i + 1) + ' 段' + (j > 0 ? '（续）' : ''), chunk]; rows.push(row); heights.push(estimateRowHeight(row, FULL_WIDTHS, 24)) })
  })
  return { rows, heights }
}
/** 生成对照工作簿。beforeText/afterText 必填字符串；notes 可选 [{before,after,comment,risk,level}]。 */
export function buildRevisionWorkbook(input = {}) {
  if (typeof input.beforeText !== 'string' || typeof input.afterText !== 'string') throw new Error('需要同时提供字符串 beforeText（修改前）与 afterText（修改后）。')
  if (input.beforeText.length > 1500000 || input.afterText.length > 1500000) throw new Error('单份文稿超过 1,500,000 字符，无法在一次对照导出中安全处理，请分卷后重试。')
  if (input.beforeText.trim() === '' && input.afterText.trim() === '') throw new Error('修改前与修改后均为空，无法比较。')
  const title = String(input.title ?? '').trim() || '修改前后对照'
  const notes = Array.isArray(input.notes) ? input.notes.filter(n => n && typeof n === 'object') : []
  const beforeParas = splitParagraphs(input.beforeText), afterParas = splitParagraphs(input.afterText)
  const pa = alignSequences(beforeParas.map(fold), afterParas.map(fold))
  let approximate = pa.approximate
  const changedParas = [], changedSents = []
  let sentencesBefore = 0, sentencesAfter = 0
  const oldSentAll = beforeParas.map(splitSentences), newSentAll = afterParas.map(splitSentences)
  for (const s of oldSentAll) sentencesBefore += s.length
  for (const s of newSentAll) sentencesAfter += s.length
  for (const o of pa.ops) {
    if (o.op === 'equal') continue
    const oldNo = o.ai >= 0 ? o.ai + 1 : null, newNo = o.bi >= 0 ? o.bi + 1 : null
    const b = o.ai >= 0 ? beforeParas[o.ai] : '', a = o.bi >= 0 ? afterParas[o.bi] : ''
    const type = o.op === 'replace' ? '改写 / 替换' : o.op === 'insert' ? '新增' : '删除'
    const location = o.op === 'replace' ? '旧第' + oldNo + '段 → 新第' + newNo + '段' : o.op === 'insert' ? '新第' + newNo + '段' : '旧第' + oldNo + '段'
    changedParas.push({ level: '段', location, type, before: b, after: a })
    const sa = o.ai >= 0 ? oldSentAll[o.ai] : [], sb = o.bi >= 0 ? newSentAll[o.bi] : []
    const so = alignSequences(sa.map(fold), sb.map(fold))
    if (so.approximate) approximate = true
    for (const s of so.ops) {
      if (s.op === 'equal') continue
      const oldSi = s.ai >= 0 ? s.ai + 1 : null, newSi = s.bi >= 0 ? s.bi + 1 : null
      const sendType = s.op === 'replace' ? '改写 / 替换' : s.op === 'insert' ? '新增' : '删除'
      const where = (oldSi !== null && newSi !== null && oldNo === newNo && oldSi === newSi) ? '第' + oldNo + '段 · 第' + oldSi + '句' : '旧' + (oldSi !== null ? '段' + oldNo + '·句' + oldSi : '无对应句') + ' → 新' + (newSi !== null ? '段' + newNo + '·句' + newSi : '无对应句')
      changedSents.push({ level: '句', location: where, type: sendType, before: s.ai >= 0 ? sa[s.ai] : '', after: s.bi >= 0 ? sb[s.bi] : '' })
    }
  }
  const detailRows = [DETAIL_HEAD], detailHeights = [30]
  let seq = 0
  const add = (rec, note) => { seq++; const fit = fittedRow(seq, rec, note); detailRows.push(...fit.rows); detailHeights.push(...fit.heights) }
  for (const rec of changedParas) add(rec, noteFor(rec.before, rec.after, notes, '段'))
  for (const rec of changedSents) add(rec, noteFor(rec.before, rec.after, notes, '句'))
  const paraRows = [['旧段号', '新段号', '类型', '修改前段落', '修改后段落', '修改说明', '核验建议 / 风险']], paraHeights = [30]
  const sentRows = [['原段号', '新段号', '位置', '类型', '修改前句子', '修改后句子', '修改说明', '核验建议 / 风险']], sentHeights = [30]
  const P_WIDTHS = [8, 8, 12, 100, 100, 32, 32]
  const S_WIDTHS = [8, 8, 30, 12, 90, 90, 32, 32]
  let pn = 0, sn = 0
  for (const o of pa.ops) {
    if (o.op === 'equal') continue
    pn++
    const rec = changedParas[pn - 1]
    const note = noteFor(rec.before, rec.after, notes, '段')
    const prefixBefore = o.ai >= 0 ? oldSentAll[o.ai] : [], prefixAfter = o.bi >= 0 ? newSentAll[o.bi] : []
    const so = alignSequences(prefixBefore.map(fold), prefixAfter.map(fold))
    for (const s of so.ops) {
      if (s.op === 'equal') continue
      sn++
      const brec = changedSents[sn - 1]
      // 对齐后配对可能在替换块内重排，因此通过原/新位置查找对应句，避免仅凭序号错配。
      const srec = { level: '句', location: brec.location, type: s.op === 'replace' ? '改写 / 替换' : s.op === 'insert' ? '新增' : '删除', before: s.ai >= 0 ? prefixBefore[s.ai] : '', after: s.bi >= 0 ? prefixAfter[s.bi] : '' }
      const sNote = noteFor(srec.before, srec.after, notes, '句')
      const raw = [(o.ai ?? -1) >= 0 ? o.ai + 1 : '', (o.bi ?? -1) >= 0 ? o.bi + 1 : '', srec.location, srec.type, srec.before || '（无 / 空）', srec.after || '（无 / 空）', sNote.comment, sNote.risk]
      // 复用 fit 行但列布局不同
      const widths = S_WIDTHS, caps = widths.map(w => Math.max(12, (w - 1) * 26))
      const parts = raw.map((v, idx) => splitByDisplayUnits(String(v), caps[idx]))
      const k = Math.max(...parts.map(p => p.length))
      for (let j = 0; j < k; j++) { const row = parts.map((p, idx) => (idx < 2 ? p[j] ?? '' : (p[j] ?? ''))); if (j > 0) { row[2] = srec.location + '（续' + j + '）'; row[6] = ''; row[7] = '' } sentRows.push(row); sentHeights.push(estimateRowHeight(row, widths, 22)) }
    }
    const rawP = [o.ai >= 0 ? String(o.ai + 1) : '', o.bi >= 0 ? String(o.bi + 1) : '', rec.type, rec.before || '（无 / 空）', rec.after || '（无 / 空）', note.comment, note.risk]
    const caps = P_WIDTHS.map(w => Math.max(12, (w - 1) * 26))
    const parts = rawP.map((v, idx) => splitByDisplayUnits(String(v), caps[idx]))
    const k = Math.max(...parts.map(p => p.length))
    for (let j = 0; j < k; j++) { const row = parts.map((p, idx) => p[j] ?? ''); if (j > 0) { row[2] = rec.type + '续'; row[5] = ''; row[6] = '' } paraRows.push(row); paraHeights.push(estimateRowHeight(row, P_WIDTHS, 22)) }
  }
  const beforeFull = fullTextRows(input.beforeText, 120), afterFull = fullTextRows(input.afterText, 120)
  const stats = { paragraphsBefore: beforeParas.length, paragraphsAfter: afterParas.length, changedParagraphs: changedParas.length, sentencesBefore, sentencesAfter, changedSentences: changedSents.length, detailItems: changedParas.length + changedSents.length, charactersBefore: textOf(input.beforeText).replace(/\s/g, '').length, charactersAfter: textOf(input.afterText).replace(/\s/g, '').length, approximateAlignment: approximate, notesApplied: notes.length }
  const summaryRows = [['项目', '说明'], ['对比方向', '修改前（旧稿）→ 修改后（新稿）'], ['文档标题', title], ['生成时间', new Date().toISOString()], ['变更段落数', String(stats.changedParagraphs)], ['变更句数', String(stats.changedSentences)], ['段落数（前 → 后）', stats.paragraphsBefore + ' → ' + stats.paragraphsAfter], ['句子数（前 → 后）', stats.sentencesBefore + ' → ' + stats.sentencesAfter], ['非空白字符数（前 → 后）', stats.charactersBefore + ' → ' + stats.charactersAfter], ['表格说明', '“修订对照”同时列出段级与句级变更；段落改写会同时出现一条段级记录及相关句级记录，属两种粒度对照，并非重复计算修改次数。“修改前全文/修改后全文”保留完整前后文；长段落自动续行，不丢字。'], ['换行与行高', '正文字体保留自动换行（wrapText），列宽与行高按显示宽度估算；超长单元格自动拆为“续”行，避免被截断。'], ['核验提醒', '自动对齐仅辅助审阅；未提供逐项修改说明时如实标注为内置对齐识别。请人工核对事实、数据、出处和口径。' + (notes.length ? '已读取修改说明条目 ' + notes.length + ' 条，按前后片段匹配；未匹配项使用自动说明。' : '')]]
  const summaryWidths = [28, 116]
  const summaryHeights = summaryRows.map((r, i) => i === 0 ? 28 : estimateRowHeight(r, summaryWidths, 24))
  const sheets = [
    { name: '修订对照', rows: detailRows, columnWidths: DETAIL_WIDTHS, rowHeights: detailHeights },
    { name: '段级对照', rows: paraRows, columnWidths: P_WIDTHS, rowHeights: paraHeights },
    { name: '句级对照', rows: sentRows, columnWidths: S_WIDTHS, rowHeights: sentHeights },
    { name: '修改前全文', rows: beforeFull.rows, columnWidths: FULL_WIDTHS, rowHeights: beforeFull.heights },
    { name: '修改后全文', rows: afterFull.rows, columnWidths: FULL_WIDTHS, rowHeights: afterFull.heights },
    { name: '修订摘要', rows: summaryRows, columnWidths: summaryWidths, rowHeights: summaryHeights },
  ]
  const buffer = buildXlsxBuffer({ sheets })
  return { buffer, title, stats, fileName: title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/g, '') || '修改前后对照', summary: '已生成修改前后对照 Excel：' + stats.changedParagraphs + ' 处段级变更、' + stats.changedSentences + ' 处句级变更；包含修订对照、段级对照、句级对照、修改前全文、修改后全文、修订摘要 6 个工作表，正文自动换行并按内容设置列宽行高。', warnings: approximate ? ['文稿过长，部分对齐采用近似策略，请人工核对对照结果。'] : [] }
}
