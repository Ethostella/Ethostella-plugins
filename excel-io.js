/** Excel .xlsx 读写：直接解析/生成 SpreadsheetML（OOXML），不依赖外部库。 */
import { readZip, writeZip } from './zip.js'
import { xmlEscape, xmlDecode } from './word-io.js'
import { posix } from 'node:path'

/** 读取工作表时的物化上限：行数×列数×网格单元数均设上限，防止稀疏坐标声明放大成超大矩阵。 */
export const XLSX_READ_LIMITS = Object.freeze({ maxRows: 50000, maxColumns: 2001, maxCells: 1000000 })
function xlsxTableLimitError() { return new Error(`Excel 工作表超过可安全解析上限（最多 ${XLSX_READ_LIMITS.maxRows} 行、${XLSX_READ_LIMITS.maxColumns} 列、${XLSX_READ_LIMITS.maxCells} 个网格单元），已停止读取`) }

function attrsOf(text) {
  const out = {}
  const re = /([A-Za-z0-9_:.\-]+)="([^"]*)"/g
  let m
  while ((m = re.exec(String(text))) !== null) out[m[1]] = xmlDecode(m[2])
  return out
}
function collectText(xml) {
  let out = ''
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g
  let m
  while ((m = re.exec(xml)) !== null) out += xmlDecode(m[1])
  return out
}
function colIndex(ref) {
  const m = /^([A-Za-z]+)/.exec(String(ref || ''))
  if (!m) return -1
  let n = 0
  for (const ch of m[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}
export function colName(index) { let n = index + 1, s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26) } return s }

function parseStyles(entries) {
  const buf = entries.get('xl/styles.xml')
  const custom = new Map()
  const xfNumFmt = []
  if (!buf) return { custom, xfNumFmt }
  const xml = buf.toString('utf8')
  const fmRe = /<numFmt\b([^>]*?)\/?>/g
  let m
  while ((m = fmRe.exec(xml)) !== null) { const a = attrsOf(m[1]); if (a.numFmtId !== undefined) custom.set(Number(a.numFmtId), a.formatCode || '') }
  const xfs = xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)
  if (xfs) { const re = /<xf\b([^>]*?)\/?>/g; while ((m = re.exec(xfs[1])) !== null) { const a = attrsOf(m[1]); xfNumFmt.push(Number(a.numFmtId || 0)) } }
  return { custom, xfNumFmt }
}
const DATE_BUILTINS = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58])
const TIME_BUILTINS = new Set([18, 19, 20, 21, 45, 46, 47])
function kindOfFormat(fmtId, code) {
  if (DATE_BUILTINS.has(fmtId)) return 'date'
  if (TIME_BUILTINS.has(fmtId)) return 'time'
  if (!code) return 'number'
  const clean = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '')
  const lower = clean.toLowerCase()
  if (lower.includes('%')) return 'percent'
  const hasDate = /[yd]/.test(lower)
  const hasTime = /[hs]/.test(lower)
  if (hasDate && hasTime) return 'datetime'
  if (hasDate) return 'date'
  if (hasTime) return 'time'
  if (/m/.test(lower)) return 'date'
  return 'number'
}
function pad(n) { return String(n).padStart(2, '0') }
function formatSerial(serial, kind) {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2958465) return null
  const ms = Math.round(serial * 86400000)
  const d = new Date(Date.UTC(1899, 11, 30) + ms)
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
  if (kind === 'date') return date
  if (kind === 'time') return d.getUTCFullYear() === 1899 && serial < 1 ? time : time
  return date + ' ' + time
}
function percentText(raw, code) {
  const n = Number(raw)
  if (!Number.isFinite(n)) return raw
  const decimals = (String(code || '').match(/\.(0+)%/) || [null, ''])[1].length
  return (n * 100).toFixed(Math.min(6, decimals)) + '%'
}

function parseWorksheet(xml, shared, styles) {
  const cellsByRow = new Map()
  let maxCol = -1, formulaCount = 0, uncomputedFormulas = 0
  const sheetData = xml.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/)
  if (sheetData) {
    const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g
    let rm, nextRow = 0
    while ((rm = rowRe.exec(sheetData[1])) !== null) {
      const ra = attrsOf(rm[1]); const rowIdx = ra.r ? Number(ra.r) - 1 : nextRow; nextRow = rowIdx + 1
      if (!Number.isSafeInteger(rowIdx) || rowIdx < 0) continue
      if (rowIdx >= XLSX_READ_LIMITS.maxRows) throw xlsxTableLimitError()
      const rowMap = cellsByRow.get(rowIdx) || new Map(); cellsByRow.set(rowIdx, rowMap)
      let nextCol = 0
      const inner = rm[2] || ''
      const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
      let cm
      while ((cm = cellRe.exec(inner)) !== null) {
        const ca = attrsOf(cm[1])
        let ci = ca.r ? colIndex(ca.r) : nextCol; if (!Number.isSafeInteger(ci) || ci < 0) ci = nextCol; nextCol = ci + 1
        if (ci >= XLSX_READ_LIMITS.maxColumns) throw xlsxTableLimitError()
        const projectedCols = Math.max(maxCol, ci) + 1
        if ((rowIdx + 1) * projectedCols > XLSX_READ_LIMITS.maxCells) throw xlsxTableLimitError()
        if (ci > maxCol) maxCol = ci
        const body = cm[2] || ''
        const type = ca.t || 'n'
        const vm = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)
        const vraw = vm ? xmlDecode(vm[1]) : ''
        let value = ''
        if (type === 'inlineStr') { const im = body.match(/<is\b[^>]*>([\s\S]*?)<\/is>/); value = im ? collectText(im[1]) : '' }
        else if (type === 's') { const idx = Number(vraw); value = Number.isInteger(idx) && shared[idx] !== undefined ? shared[idx] : '' }
        else if (type === 'b') value = vraw === '1' ? 'TRUE' : (vraw === '0' ? 'FALSE' : vraw)
        else if (type === 'str' || type === 'e' || type === 'd') value = vraw
        else if (vraw !== '') {
          const styleIdx = ca.s !== undefined ? Number(ca.s) : 0
          const fmtId = styles.xfNumFmt[styleIdx] || 0
          const code = styles.custom.has(fmtId) ? styles.custom.get(fmtId) : ''
          const kind = kindOfFormat(fmtId, code)
          if (kind === 'date' || kind === 'time' || kind === 'datetime') { const f = formatSerial(Number(vraw), kind); value = f !== null ? f : vraw }
          else if (kind === 'percent') value = percentText(vraw, code)
          else value = vraw
        }
        if (/<f\b/.test(body)) { formulaCount++; if (vm === null || vraw === '') { uncomputedFormulas++; value = '' } }
        rowMap.set(ci, value)
      }
    }
  }
  let maxRow = -1; for (const key of cellsByRow.keys()) if (key > maxRow) maxRow = key
  if (maxRow < 0 || maxCol < 0) return { rows: [], merges: 0, formulaCount, uncomputedFormulas }
  const rows = Array.from({ length: maxRow + 1 }, (_, ri) => { const map = cellsByRow.get(ri); return Array.from({ length: maxCol + 1 }, (_, ci) => map && map.has(ci) ? map.get(ci) : '') })
  let merges = 0
  const mergeRe = /<mergeCell\b[^>]*?ref="([A-Za-z]+)(\d+):([A-Za-z]+)(\d+)"/g
  let mm
  while ((mm = mergeRe.exec(xml)) !== null) {
    const c1 = colIndex(mm[1]), r1 = Number(mm[2]) - 1, c2 = colIndex(mm[3]), r2 = Number(mm[4]) - 1
    if (c1 < 0 || c2 < c1 || r1 < 0 || r2 < r1 || r2 >= rows.length || c2 > maxCol) continue
    merges++
    const top = rows[r1][c1]
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { if (r === r1 && c === c1) continue; rows[r][c] = top }
  }
  return { rows, merges, formulaCount, uncomputedFormulas }
}

/** 读取 .xlsx（ZIP entries），返回各工作表矩阵。 */
export function readXlsxZip(entries) {
  const wb = entries.get('xl/workbook.xml')
  if (!wb) throw new Error('不是有效的 .xlsx：缺少 xl/workbook.xml')
  const shared = []
  const ss = entries.get('xl/sharedStrings.xml')
  if (ss) { const re = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g; let m; const xml = ss.toString('utf8'); while ((m = re.exec(xml)) !== null) shared.push(collectText(m[1])) }
  const rels = new Map()
  const relBuf = entries.get('xl/_rels/workbook.xml.rels')
  if (relBuf) { const re = /<Relationship\b([^>]*?)\/?>/g; let m; const xml = relBuf.toString('utf8'); while ((m = re.exec(xml)) !== null) { const a = attrsOf(m[1]); if (a.Id && a.Target) rels.set(a.Id, posix.normalize(a.Target.startsWith('/') ? a.Target.slice(1) : posix.join('xl', a.Target))) } }
  const styles = parseStyles(entries), sheets = []
  const sheetRe = /<sheet\b([^>]*?)\/?>/g
  let sm, idx = 0
  const wbXml = wb.toString('utf8')
  while ((sm = sheetRe.exec(wbXml)) !== null) {
    const a = attrsOf(sm[1]); idx++
    const rid = a['r:id'] || a.id
    const target = rels.get(rid) || `xl/worksheets/sheet${idx}.xml`
    const buf = entries.get(target)
    if (!buf) { sheets.push({ name: a.name || `Sheet${idx}`, rows: [], merges: 0, missing: true }); continue }
    const parsed = parseWorksheet(buf.toString('utf8'), shared, styles)
    sheets.push({ name: a.name || `Sheet${idx}`, ...parsed })
  }
  if (sheets.length === 0) throw new Error('.xlsx 工作簿中没有找到工作表')
  return { sheets }
}
export function readXlsxBuffer(buf) { return readXlsxZip(readZip(buf)) }

const EXCEL_DXFS = [
  { key: 'good', font: 'FF006100', fill: 'FFC6EFCE' },
  { key: 'bad', font: 'FF9C0006', fill: 'FFFFC7CE' },
  { key: 'warn', font: 'FF9C5700', fill: 'FFFFEB9C' },
  { key: 'neutral', font: 'FF1F4E79', fill: 'FFDDEBF7' },
]
const DXF_INDEX = Object.fromEntries(EXCEL_DXFS.map((d, i) => [d.key, i]))

function conditionalFormattingXml(sheet, data) {
  const rules = Array.isArray(sheet.conditionalFormatting) ? sheet.conditionalFormatting : []
  let xml = ''
  rules.forEach((rule, i) => {
    if (!rule || typeof rule.range !== 'string' || rule.range.trim() === '') return
    const priority = i + 1
    let cf = ''
    if (rule.type === 'colorScale') {
      const colors = Array.isArray(rule.colors) && rule.colors.length === 3 ? rule.colors : ['FFF8696B', 'FFFFEB84', 'FF63BE7B']
      const cfvo = (v, defType, defVal) => Number.isFinite(v) ? '<cfvo type="num" val="' + v + '"/>' : (defType === 'percentile' ? '<cfvo type="percentile" val="' + (defVal ?? 50) + '"/>' : '<cfvo type="' + defType + '"/>')
      cf = '<cfRule type="colorScale" priority="' + priority + '"><colorScale>' + cfvo(rule.min, 'min') + cfvo(rule.mid, 'percentile', 50) + cfvo(rule.max, 'max') + colors.map(c => '<color rgb="' + xmlEscape(String(c)) + '"/>').join('') + '</colorScale></cfRule>'
    } else if (rule.type === 'cellIs') {
      const operator = ['lessThan', 'lessThanOrEqual', 'greaterThan', 'greaterThanOrEqual', 'equal', 'between', 'notEqual'].includes(rule.operator) ? rule.operator : 'greaterThanOrEqual'
      const formula = rule.formula ?? rule.value ?? 60
      const forms = Array.isArray(formula) ? formula : [formula]
      const dxfId = typeof rule.dxfId === 'number' ? rule.dxfId : (DXF_INDEX[rule.dxf || (/^less/.test(operator) ? 'bad' : 'good')] ?? 0)
      cf = '<cfRule type="cellIs" dxfId="' + dxfId + '" priority="' + priority + '" operator="' + operator + '">' + forms.map(f => '<formula>' + xmlEscape(String(f)) + '</formula>').join('') + '</cfRule>'
    } else if (rule.type === 'dataBar') {
      const color = Array.isArray(rule.colors) && rule.colors[0] ? rule.colors[0] : 'FF638EC6'
      cf = '<cfRule type="dataBar" priority="' + priority + '"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="' + xmlEscape(String(color)) + '"/></dataBar></cfRule>'
    } else return
    xml += '<conditionalFormatting sqref="' + xmlEscape(rule.range.trim()) + '">' + cf + '</conditionalFormatting>'
  })
  return xml
}

/**
 * 计算纵向重复单元格的合并区：只合并从第 2 行起的非空、连续且同值的单元格。
 * mergeColumns 按优先级排列；后续列只在前面各列也相同的分组内合并，避免跨会话/跨类别误合并。
 * 返回 [{ col, startRow, endRow, ref, value }]，startRow/endRow 为 1 起始的 Excel 行号。
 */
export function planVerticalMerges(rows, mergeColumns = []) {
  const data = Array.isArray(rows) ? rows : []
  const columns = Array.isArray(mergeColumns) ? [...new Set(mergeColumns.filter(c => Number.isInteger(c) && c >= 0))].sort((a, b) => a - b) : []
  const plans = []
  for (const col of columns) {
    const prior = columns.filter(c => c < col)
    const valueAt = (r, c) => { const row = data[r]; const v = Array.isArray(row) ? row[c] : undefined; return v === null || v === undefined ? '' : String(v).trim() }
    let r = 1
    while (r < data.length) {
      const value = valueAt(r, col)
      if (value === '') { r++; continue }
      let end = r
      while (end + 1 < data.length) {
        const sameValue = valueAt(end + 1, col) === value
        // 上级分组为空时不沿用空串作为分组依据，防止把孤立行误并。
        const sameGroup = prior.every(c => { const parent = valueAt(end, c); return parent !== '' && valueAt(end + 1, c) === parent })
        if (!sameValue || !sameGroup) break
        end++
      }
      if (end > r) plans.push({ col, startRow: r + 1, endRow: end + 1, ref: colName(col) + (r + 1) + ':' + colName(col) + (end + 1), value })
      r = end + 1
    }
  }
  return plans.sort((a, b) => a.startRow - b.startRow || a.col - b.col)
}

function sheetXml(rows, options = {}) {
  const data = Array.isArray(rows) && rows.length > 0 ? rows : [['']]
  const cols = data.reduce((n, r) => Math.max(n, Array.isArray(r) ? r.length : 0), 1)
  // 合并范围在生成单元格前确定：被覆盖的单元格不写值，仅保留左上角。
  // 合并区左上角与 centerColumns 指定的列统一使用居中样式（xf #3）；centerColumns 让单行标签与合并标签对齐一致。
  const mergePlans = planVerticalMerges(data, options.mergeColumns)
  const mergeTop = new Set(mergePlans.map(m => m.col + ':' + (m.startRow - 1)))
  const centeredCols = new Set(Array.isArray(options.centerColumns) ? options.centerColumns.filter(c => Number.isInteger(c) && c >= 0) : [])
  const mergeCovered = new Set()
  for (const m of mergePlans) for (let r = m.startRow; r < m.endRow; r++) mergeCovered.add(m.col + ':' + r)
  const provided = Array.isArray(options.columnWidths) ? options.columnWidths : []
  const widths = Array.from({ length: cols }, (_, c) => { if (Number.isFinite(provided[c])) return Math.max(4, Math.min(255, provided[c])); let w = 6; for (let r = 0; r < Math.min(data.length, 200); r++) { const s = String(Array.isArray(data[r]) ? data[r][c] ?? '' : ''); let units = 0; for (const ch of s) units += ch.charCodeAt(0) > 255 ? 2 : 1; w = Math.max(w, units + 2) } return Math.min(60, w) })
  const freezeRows = Number.isInteger(options.freezeRows) ? Math.max(0, Math.min(data.length, options.freezeRows)) : 1
  const freezeCols = Number.isInteger(options.freezeCols) ? Math.max(0, Math.min(cols, options.freezeCols)) : 0
  let pane = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
  if (freezeRows === 0 && freezeCols === 0) pane = ''
  else if (freezeRows > 0 && freezeCols > 0) pane = '<pane xSplit="' + freezeCols + '" ySplit="' + freezeRows + '" topLeftCell="' + colName(freezeCols) + (freezeRows + 1) + '" activePane="bottomRight" state="frozen"/>'
  else if (freezeCols > 0) pane = '<pane xSplit="' + freezeCols + '" topLeftCell="' + colName(freezeCols) + '1" activePane="topRight" state="frozen"/>'
  else if (freezeRows > 0) pane = '<pane ySplit="' + freezeRows + '" topLeftCell="A' + (freezeRows + 1) + '" activePane="bottomLeft" state="frozen"/>'
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:' + colName(cols - 1) + data.length + '"/><sheetViews><sheetView workbookViewId="0">' + pane + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'
  widths.forEach((w, i) => { xml += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>' })
  xml += '</cols><sheetData>'
  data.forEach((row, ri) => {
    const rh = Array.isArray(options.rowHeights) ? options.rowHeights[ri] : undefined
    const ht = Number.isFinite(rh) && rh > 0 ? ' ht="' + Math.round(Math.min(409, Math.max(15, rh)) * 100) / 100 + '" customHeight="1"' : ''
    xml += '<row r="' + (ri + 1) + '"' + ht + '>'
    for (let c = 0; c < cols; c++) {
      if (mergeCovered.has(c + ':' + ri)) continue
      const raw = Array.isArray(row) ? row[c] : undefined
      const ref = colName(c) + (ri + 1)
      const style = ri === 0 ? 1 : (mergeTop.has(c + ':' + ri) || centeredCols.has(c) ? 3 : 2)
      const str = raw === null || raw === undefined ? '' : String(raw)
      if (str === '') { xml += '<c r="' + ref + '" s="' + style + '"/>'; continue }
      const isNumber = typeof raw === 'number' ? Number.isFinite(raw) : (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(str) && str.length <= 15)
      if (isNumber) xml += '<c r="' + ref + '" s="' + style + '"><v>' + xmlEscape(str) + '</v></c>'
      else xml += '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(str) + '</t></is></c>'
    }
    xml += '</row>'
  })
  xml += '</sheetData>'
  if (options.autoFilter) {
    const lastRow = Number.isInteger(options.autoFilterLastRow) ? Math.max(1, Math.min(data.length, options.autoFilterLastRow)) : data.length
    xml += '<autoFilter ref="A1:' + colName(cols - 1) + lastRow + '"/>'
  }
  if (mergePlans.length > 0) xml += '<mergeCells count="' + mergePlans.length + '">' + mergePlans.map(m => '<mergeCell ref="' + m.ref + '"/>').join('') + '</mergeCells>'
  xml += conditionalFormattingXml(options, data)
  return xml + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' + (options.drawing ? '<drawing r:id="rId1"/>' : '') + '</worksheet>'
}

function chartXml(chart, sheetName) {
  const esc = xmlEscape
  const quote = (name) => "'" + String(name).replace(/'/g, "''") + "'"
  const absRange = (rng) => String(rng).split(':').map(part => { const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(part.trim()); return m ? '$' + m[1].toUpperCase() + '$' + m[2] : part.trim() }).join(':')
  const ref = (rng) => quote(sheetName) + '!' + absRange(rng)
  const seriesList = Array.isArray(chart.series) ? chart.series : [{ categories: chart.categories, values: chart.values, nameCell: chart.nameCell, title: chart.seriesName || '数值' }]
  const caches = chart.caches || {}
  const itemsFor = (key, fallback) => Array.isArray(caches[key]) ? caches[key] : (Array.isArray(fallback) ? fallback : [])
  const textCache = (key, fallback) => {
    const items = itemsFor(key, fallback)
    return '<c:ptCount val="' + items.length + '"/>' + items.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + esc(String(v ?? '')) + '</c:v></c:pt>').join('')
  }
  const numCache = (key, fallback) => {
    const items = itemsFor(key, fallback)
    return '<c:formatCode>General</c:formatCode><c:ptCount val="' + items.length + '"/>' + items.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + esc(String(Number.isFinite(Number(v)) ? Number(v) : 0)) + '</c:v></c:pt>').join('')
  }
  const palette = ['4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47']
  const serXml = seriesList.map((se, i) => {
    const fill = palette[i % palette.length]
    const cat = se.categories ? '<c:cat><c:strRef><c:f>' + esc(ref(se.categories)) + '</c:f><c:strCache>' + textCache(se.categories, chart.categoryLabels) + '</c:strCache></c:strRef></c:cat>' : ''
    const val = se.values ? '<c:val><c:numRef><c:f>' + esc(ref(se.values)) + '</c:f><c:numCache>' + numCache(se.values, chart.valueLabels) + '</c:numCache></c:numRef></c:val>' : ''
    const tx = se.nameCell ? '<c:tx><c:strRef><c:f>' + esc(ref(se.nameCell)) + '</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' + esc(String(se.title || '数值')) + '</c:v></c:pt></c:strCache></c:strRef></c:tx>' : '<c:tx><c:v>' + esc(String(se.title || '数值')) + '</c:v></c:tx>'
    return '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/>' + tx + '<c:spPr><a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr><c:invertIfNegative val="0"/>' + cat + val + '</c:ser>'
  }).join('')
  const titleText = esc(String(chart.title || '图表'))
  let valAxis = ''
  if (chart.axisMax !== undefined) valAxis += '<c:max val="' + esc(String(chart.axisMax)) + '"/>'
  if (chart.axisMin !== undefined) valAxis += '<c:min val="' + esc(String(chart.axisMin)) + '"/>'
  const showLegend = seriesList.length > 1 || chart.legend === true
  const cOpen = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:lang val="zh-CN"/><c:roundedCorners val="0"/><c:chart>'
  const title = '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="zh-CN" sz="1400" b="1"/><a:t>' + titleText + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'
  const barClose = '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls><c:gapWidth val="100"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>'
  const catAx = '<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>'
  const valAx = '<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/>' + valAxis + '</c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>'
  const legendXml = showLegend ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ''
  const cClose = '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></c:spPr></c:chartSpace>'
  return cOpen + title + serXml + barClose + catAx + valAx + '</c:plotArea>' + legendXml + cClose
}

function drawingXml(chart) {
  const a = { fromCol: 10, fromRow: 1, toCol: 20, toRow: 24, ...(chart.anchor || {}) }
  const ns = 'xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  const anchor = (tag, col, row) => '<xdr:' + tag + '><xdr:col>' + col + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + row + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:' + tag + '>'
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr ' + ns + '><xdr:twoCellAnchor>' + anchor('from', a.fromCol, a.fromRow) + anchor('to', a.toCol, a.toRow) + '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>'
}

/**
 * 生成 .xlsx Buffer。输入 [{name, rows:[[...]], autoFilter?, freezeRows?, freezeCols?, conditionalFormatting?[], mergeColumns?, centerColumns?}] 或 {sheets, chart}。
 * mergeColumns：从第2行起纵向合并非空连续同值格；centerColumns：该列所有数据格（含未合并的单行）水平与垂直居中。
 */
export function buildXlsxBuffer(input) {
  let sheets = Array.isArray(input) ? input : (input && Array.isArray(input.sheets) ? input.sheets : [])
  if (sheets.length === 0) throw new Error('没有可写入 Excel 的工作表数据')
  if (sheets[0] && Array.isArray(sheets[0])) sheets = [{ name: 'Sheet1', rows: sheets }]
  const chart = input && !Array.isArray(input) && input.chart ? input.chart : null
  const used = new Set()
  const clean = sheets.map((s, i) => {
    let name = String(s.name || 'Sheet' + (i + 1)).replace(/[\[\]:*?\/\\]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || ('Sheet' + (i + 1))
    let base = name, k = 2
    while (used.has(name)) { const suffix = '_' + (k++); name = base.slice(0, 31 - suffix.length) + suffix }
    used.add(name)
    return { name, rows: s.rows, columnWidths: s.columnWidths, rowHeights: s.rowHeights, autoFilter: s.autoFilter === true, autoFilterLastRow: s.autoFilterLastRow, freezeRows: s.freezeRows, freezeCols: s.freezeCols, conditionalFormatting: s.conditionalFormatting, mergeColumns: s.mergeColumns, centerColumns: s.centerColumns }
  })
  const chartIndex = chart ? Math.max(0, Math.min(clean.length - 1, Number.isInteger(chart.sheetIndex) ? chart.sheetIndex : 0)) : -1
  const files = []
  const NS = ' xmlns="http://schemas.openxmlformats.org/package/2006/relationships"'
  let types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
  let wbSheets = '', rels = ''
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
  clean.forEach((s, i) => {
    types += '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s.rows, { ...s, drawing: i === chartIndex }) })
    wbSheets += '<sheet name="' + xmlEscape(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'
    rels += '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + 'worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'
  })
  rels += '<Relationship Id="rId' + (clean.length + 1) + '" Type="' + REL + 'styles" Target="styles.xml"/>'
  if (chart) types += '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>'
  types += '</Types>'
  const relRoot = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships' + NS + '>'
  files.push({ name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="xl/workbook.xml"/></Relationships>' }, { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + wbSheets + '</sheets></workbook>' }, { name: 'xl/_rels/workbook.xml.rels', data: relRoot + rels + '</Relationships>' })
  const thin = c => '<' + c + ' style="thin"><color rgb="FF808080"/></' + c + '>'
  const dxfs = EXCEL_DXFS.map(d => '<dxf><font><color rgb="' + d.font + '"/></font><fill><patternFill patternType="solid"><bgColor rgb="' + d.fill + '"/></patternFill></fill></dxf>').join('')
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + thin('left') + thin('right') + thin('top') + thin('bottom') + '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="' + EXCEL_DXFS.length + '">' + dxfs + '</dxfs><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>'
  files.push({ name: 'xl/styles.xml', data: styles })
  if (chart) {
    const chartSheet = clean[chartIndex]
    files.push({ name: 'xl/worksheets/_rels/sheet' + (chartIndex + 1) + '.xml.rels', data: relRoot + '<Relationship Id="rId1" Type="' + REL + 'drawing" Target="../drawings/drawing1.xml"/></Relationships>' })
    files.push({ name: 'xl/drawings/drawing1.xml', data: drawingXml(chart) })
    files.push({ name: 'xl/drawings/_rels/drawing1.xml.rels', data: relRoot + '<Relationship Id="rId1" Type="' + REL + 'chart" Target="../charts/chart1.xml"/></Relationships>' })
    files.push({ name: 'xl/charts/chart1.xml', data: chartXml(chart, chartSheet.name) })
  }
  return writeZip(files)
}
