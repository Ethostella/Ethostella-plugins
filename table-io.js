/** 表格整理：从 .docx/.xlsx/.csv/.tsv/Markdown 严格读取原始表格，只做确定性整理并导出。绝不编造数据。 */
import { extname, basename, resolve, dirname } from 'node:path'
import { readZip } from './zip.js'
import { readFileLimited } from './file-policy.js'
import { readDocxZip, buildDocxBuffer } from './word-io.js'
import { readXlsxZip, buildXlsxBuffer } from './excel-io.js'

export const TABLE_MAX_FILE_BYTES = 30 * 1024 * 1024
export const TABLE_READ_LIMIT = 2000

function decodeText(buf) {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le')
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8')
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { try { return new TextDecoder('gb18030').decode(buf) } catch { return buf.toString('utf8') } }
}

export function parseDelimited(text, delimiter = ',') {
  const rows = []; let row = [], field = '', inQuotes = false
  const src = String(text || '').replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++ } else inQuotes = false }
      else field += ch
    } else if (ch === '"' && field === '') inQuotes = true
    else if (ch === delimiter) { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = '' }
    else field += ch
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row) }
  return rows
}

export function parseMarkdownTables(text) {
  const tables = []; let block = []
  const flush = () => {
    if (block.length >= 2 && /^\s*\|?\s*:?-{3,}/.test(block[1])) {
      const splitLine = line => { let s = line.trim(); if (s.startsWith('|')) s = s.slice(1); if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1); return s.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n')) }
      const data = block.filter((_, i) => i !== 1).map(splitLine)
      if (data.length > 0) { const width = data.reduce((n, r) => Math.max(n, r.length), 0); tables.push({ name: `表格${tables.length + 1}`, rows: data.map(r => { const rr = r.slice(); while (rr.length < width) rr.push(''); return rr }) }) }
    }
    block = []
  }
  for (const raw of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim()
    if (line.includes('|') && line !== '') block.push(line); else flush()
  }
  flush()
  return tables
}

export function extensionOf(filePath) { return extname(String(filePath || '')).toLowerCase() }
/** 只解析已经安全读入、且不超过上限的字节；工具层用同一次有界读取的结果调用这里，避免二次读取和 TOCTOU。 */
export function parseTableBuffer(buf, filePath) {
  if (!Buffer.isBuffer(buf)) throw new Error('表格解析需要 Buffer')
  if (buf.length > TABLE_MAX_FILE_BYTES) throw new Error(`文件超过 ${Math.round(TABLE_MAX_FILE_BYTES / 1024 / 1024)}MB 上限，未读取`)
  const ext = extensionOf(filePath), fileName = basename(filePath)
  if (ext === '.docx' || ext === '.docm') { const done = readDocxZip(readZip(buf)); return { file: filePath, fileName, format: ext.slice(1), tables: done.tables.map((t, i) => ({ name: `表格${i + 1}`, rows: t.rows, locator: `第 ${i + 1} 个表格` })), paragraphs: done.paragraphs } }
  if (ext === '.xlsx' || ext === '.xlsm') { const done = readXlsxZip(readZip(buf)); return { file: filePath, fileName, format: ext.slice(1), tables: done.sheets.map(s => ({ name: s.name, rows: s.rows, merges: s.merges || 0, formulaCount: s.formulaCount || 0, uncomputedFormulas: s.uncomputedFormulas || 0, locator: `工作表「${s.name}」` })) } }
  if (ext === '.csv') { return { file: filePath, fileName, format: 'csv', tables: [{ name: basename(fileName, extname(fileName)), rows: parseDelimited(decodeText(buf), ','), locator: 'CSV' }] } }
  if (ext === '.tsv' || ext === '.tab') { return { file: filePath, fileName, format: 'tsv', tables: [{ name: basename(fileName, extname(fileName)), rows: parseDelimited(decodeText(buf), '\t'), locator: 'TSV' }] } }
  if (ext === '.md' || ext === '.markdown' || ext === '.txt') { return { file: filePath, fileName, format: ext.slice(1), tables: parseMarkdownTables(decodeText(buf)) } }
  if (ext === '.doc' || ext === '.xls') throw new Error(`不支持旧版二进制 ${ext} 文件，请在 Word/Excel/WPS 中另存为 ${ext === '.doc' ? '.docx' : '.xlsx'} 后再读取（不改变内容）`)
  throw new Error(`不支持的表格来源类型 ${ext || '(无扩展名)'}；支持 .docx/.xlsx/.csv/.tsv/.md`)
}
export async function readTableFile(filePath) {
  // 低层直接调用也走 open + fstat + 有界分块读，不在 stat 之后无上限 readFile。
  const buf = await readFileLimited(filePath, TABLE_MAX_FILE_BYTES)
  return parseTableBuffer(buf, filePath)
}

export function normalizeRows(rows) {
  const width = rows.reduce((n, r) => Math.max(n, Array.isArray(r) ? r.length : 0), 0)
  return rows.map(r => Array.from({ length: width }, (_, c) => { const v = Array.isArray(r) ? r[c] : ''; return v === null || v === undefined ? '' : String(v) }))
}

/** 确定性整理：不新增任何来源之外的事实值；fillMissing 只写入调用方指定的缺失占位符。 */
export function organizeRows(inputRows, options = {}) {
  const trim = options.trim !== false
  const dropEmptyRows = options.dropEmptyRows !== false
  const dedupeRows = options.dedupeRows === true
  const fillDown = options.fillDown === true
  const fillMissing = options.fillMissing === true
  const placeholder = typeof options.missingPlaceholder === 'string' && options.missingPlaceholder.trim() !== '' ? options.missingPlaceholder.trim() : '待核实'
  let rows = normalizeRows(Array.isArray(inputRows) ? inputRows : [])
  const stats = { rowsBefore: rows.length, cols: rows[0] ? rows[0].length : 0, cellsTrimmed: 0, emptyRowsRemoved: 0, duplicateRowsRemoved: 0, cellsFilledDown: 0, cellsFilledMissing: 0 }
  if (trim) rows = rows.map(r => r.map(cell => { const t = cell.trim(); if (t !== cell) stats.cellsTrimmed++; return t }))
  if (dropEmptyRows) { const before = rows.length; rows = rows.filter(r => r.some(cell => cell !== '')); stats.emptyRowsRemoved = before - rows.length }
  const headerRow = Number.isInteger(options.headerRow) && options.headerRow >= 0 ? options.headerRow : 1
  const dataStart = Math.min(headerRow, rows.length)
  if (fillDown) { const prev = new Array(stats.cols).fill(''); for (let r = dataStart; r < rows.length; r++) { for (let c = 0; c < stats.cols; c++) { if (rows[r][c] !== '') prev[c] = rows[r][c]; else if (prev[c] !== '') { rows[r][c] = prev[c]; stats.cellsFilledDown++ } } } }
  if (dedupeRows) { const seen = new Set(); const out = []; for (let r = 0; r < rows.length; r++) { if (r < dataStart) { out.push(rows[r]); continue } const key = JSON.stringify(rows[r]); if (seen.has(key)) { stats.duplicateRowsRemoved++; continue } seen.add(key); out.push(rows[r]) } rows = out }
  if (fillMissing) { for (let r = dataStart; r < rows.length; r++) for (let c = 0; c < stats.cols; c++) { if (rows[r][c] === '') { rows[r][c] = placeholder; stats.cellsFilledMissing++ } } }
  stats.rowsAfter = rows.length
  return { rows, stats, headerRow: headerRow > 0 && rows.length > 0 ? rows[0] : null, missingPlaceholder: placeholder }
}

export function rowsToMarkdown(rows) {
  if (!rows || rows.length === 0) return '（空表）'
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0)
  const cell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
  const line = r => '| ' + Array.from({ length: width }, (_, i) => cell(r[i] ?? '')).join(' | ') + ' |'
  return [line(rows[0]), '| ' + Array.from({ length: width }, () => '---').join(' | ') + ' |', ...rows.slice(1).map(line)].join('\n')
}
/** 中和 CSV/电子表格公式注入：对首字符 = + - @，或制表符/CR/LF、含前导不可见空白的组合，在字段最前加一个半角单引号；保留原值与回读结构。 */
export function neutralizeCsvFormula(value) {
  const s = String(value ?? '')
  if (s === '') return s
  const visible = s.replace(/^[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\ufeff]+/u, '')
  const dangerousStart = /^[=+\-@]/.test(visible) || /^[\t\r\n]/.test(s)
  return dangerousStart ? "'" + s : s
}
export function rowsToCsv(rows, delimiter = ',', options = {}) {
  const neutralize = options.neutralizeFormulas !== false
  const esc = v => { let s = String(v ?? ''); if (neutralize) s = neutralizeCsvFormula(s); return (s.includes(delimiter) || s.includes('"') || s.includes('\n') || s.includes('\r') || s !== s.trim()) ? '"' + s.replace(/"/g, '""') + '"' : s }
  return '\uFEFF' + rows.map(r => r.map(esc).join(delimiter)).join('\r\n') + '\r\n'
}

/** 生成导出 Buffer：docx/xlsx 支持多表；csv/md 由调用方先选出单表。 */
export function buildTableBuffer(format, tables) {
  if (!tables || tables.length === 0) throw new Error('没有可导出的表格')
  if (format === 'xlsx') return buildXlsxBuffer(tables.map((t, i) => ({ name: t.name || `Sheet${i + 1}`, rows: t.rows })))
  if (format === 'docx') return buildDocxBuffer(tables.map(t => ({ rows: t.rows })))
  if (format === 'csv') return Buffer.from(rowsToCsv(tables[0].rows), 'utf8')
  if (format === 'md') return Buffer.from(tables.map(t => tables.length > 1 ? `## ${t.name || '表格'}\n\n${rowsToMarkdown(t.rows)}` : rowsToMarkdown(t.rows)).join('\n\n'), 'utf8')
  throw new Error('不支持的导出格式：' + format)
}
export function formatFromPath(filePath) { const ext = extensionOf(filePath); if (ext === '.xlsx') return 'xlsx'; if (ext === '.docx') return 'docx'; if (ext === '.csv') return 'csv'; if (ext === '.md' || ext === '.markdown') return 'md'; return null }
export { resolve, dirname }
