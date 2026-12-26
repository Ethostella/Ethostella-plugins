/** Word .docx 读写：直接解析/生成 WordprocessingML（OOXML），不依赖外部库。 */
import { readZip, writeZip } from './zip.js'

/** 读取表格时的物化上限：防止少量稀疏 XML 通过行/列跨度声明放大成超大二维矩阵。 */
export const WORD_TABLE_READ_LIMITS = Object.freeze({ maxRows: 50000, maxColumns: 2000, maxCells: 1000000 })
function wordTableLimitError() { return new Error(`Word 表格超过可安全解析上限（最多 ${WORD_TABLE_READ_LIMITS.maxRows} 行、${WORD_TABLE_READ_LIMITS.maxColumns} 列、${WORD_TABLE_READ_LIMITS.maxCells} 个网格单元），已停止读取`) }

export function xmlEscape(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}
export function xmlDecode(value) {
  return String(value ?? '').replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)) } catch { return '' } }).replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)) } catch { return '' } }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}
function attr(attrs, name) {
  const re = new RegExp('(?:^|\\s)' + name.replace(/[:.]/g, '\\$&') + '="([^"]*)"')
  const m = String(attrs).match(re)
  return m ? xmlDecode(m[1]) : undefined
}

/** 解析 word/document.xml，抽取表格（按行/列）与表格外段落。 */
export function parseWordXml(xml) {
  const tables = [], paragraphs = []
  let tblDepth = 0, currentTable = null, currentRow = null, currentCell = null, currentPara = null, inText = false, inTcPr = false
  let rawRowWidth = 0, totalRawCells = 0, totalRawRows = 0, finishedGridCells = 0, currentTableStats = null
  const tokenRe = /<[^>]*>|[^<]+/g
  let m
  while ((m = tokenRe.exec(xml)) !== null) {
    const token = m[0]
    if (!token.startsWith('<')) { if (inText && currentPara !== null) currentPara += xmlDecode(token); continue }
    if (token.startsWith('<?') || token.startsWith('<!')) continue
    const tm = token.match(/^<(\/?)([A-Za-z0-9_:.\-]+)([\s\S]*?)(\/?)>$/)
    if (!tm) continue
    const closing = tm[1] === '/', name = tm[2], attrs = tm[3] || '', selfClose = tm[4] === '/'
    if (name === 'w:t') { if (!closing && !selfClose) inText = true; else if (closing) inText = false; continue }
    if (name === 'w:tbl') {
      if (!closing) { if (tblDepth === 0) { currentTable = { rows: [] }; currentTableStats = { rows: 0, maxWidth: 0 }; tables.push(currentTable) } tblDepth++ } else if (tblDepth > 0) {
        // 每张表最终会按最宽行补齐；在行关闭时按 rows × maxWidth 预估并立即拒绝，不等到物化矩阵。
        if (tblDepth === 1 && currentTable && currentTableStats) { const st = currentTableStats; finishedGridCells += st.rows * st.maxWidth; if (finishedGridCells > WORD_TABLE_READ_LIMITS.maxCells) throw wordTableLimitError() }
        tblDepth--
      }
      continue
    }
    if (tblDepth !== 1) {
      if (tblDepth === 0) {
        if (name === 'w:p') { if (!closing) currentPara = ''; else if (currentPara !== null) { paragraphs.push(currentPara); currentPara = null } }
        else if (name === 'w:tab' && currentPara !== null) currentPara += '\t'
        else if ((name === 'w:br' || name === 'w:cr') && currentPara !== null) currentPara += '\n'
      }
      continue
    }
    if (name === 'w:tr') {
      if (!closing) { totalRawRows++; if (totalRawRows > WORD_TABLE_READ_LIMITS.maxRows) throw wordTableLimitError(); currentRow = []; rawRowWidth = 0 }
      else if (currentRow) {
        if (currentTable) {
          const st = currentTableStats; if (!st) throw new Error('Word 表格状态缺失'); st.rows++; if (rawRowWidth > st.maxWidth) st.maxWidth = rawRowWidth
          if (st.maxWidth > WORD_TABLE_READ_LIMITS.maxColumns || st.rows * st.maxWidth + finishedGridCells > WORD_TABLE_READ_LIMITS.maxCells) throw wordTableLimitError()
          currentTable.rows.push(currentRow)
        }
        currentRow = null
      }
      continue
    }
    if (name === 'w:tc') {
      if (!closing) { totalRawCells++; if (totalRawCells > WORD_TABLE_READ_LIMITS.maxCells) throw wordTableLimitError(); currentCell = { paragraphs: [], text: '', gridSpan: 1, vMerge: undefined } }
      else if (currentCell) {
        currentCell.text = currentCell.paragraphs.join('\n')
        if (currentRow) {
          const span = Math.max(1, Math.min(64, currentCell.gridSpan || 1)); rawRowWidth += span
          if (rawRowWidth > WORD_TABLE_READ_LIMITS.maxColumns) throw wordTableLimitError()
          currentRow.push(currentCell)
        }
        currentCell = null
      }
      continue
    }
    if (name === 'w:tcPr') { if (!selfClose) inTcPr = !closing; continue }
    if (inTcPr && currentCell) {
      if (name === 'w:gridSpan' && !closing) { const v = parseInt(attr(attrs, 'w:val') || '1', 10); currentCell.gridSpan = Number.isFinite(v) && v > 0 && v <= 64 ? v : 1 }
      if (name === 'w:vMerge' && !closing) currentCell.vMerge = attr(attrs, 'w:val') || 'continue'
      continue
    }
    if (name === 'w:p') { if (!closing) currentPara = ''; else if (currentPara !== null) { if (currentCell) currentCell.paragraphs.push(currentPara); else paragraphs.push(currentPara); currentPara = null } continue }
    if (name === 'w:tab' && currentPara !== null) { currentPara += '\t'; continue }
    if ((name === 'w:br' || name === 'w:cr') && currentPara !== null) { currentPara += '\n'; continue }
  }
  const normalized = tables.map(table => ({ rows: normalizeWordRows(table.rows) })).filter(t => t.rows.length > 0)
  return { tables: normalized, paragraphs: paragraphs.map(s => s.trim()).filter(Boolean) }
}
function normalizeWordRows(rows) {
  const out = []; let prev = []
  for (const row of rows) {
    const vals = []; let col = 0
    for (const cell of row) {
      const span = Math.max(1, Math.min(64, cell.gridSpan || 1))
      let val = cell.text
      if (cell.vMerge === 'continue' && prev[col] !== undefined) val = prev[col]
      vals.push(val)
      for (let k = 1; k < span; k++) vals.push('')
      col += span
    }
    prev = vals; out.push(vals)
  }
  const width = out.reduce((w, r) => Math.max(w, r.length), 0)
  return out.map(r => { const rr = r.slice(); while (rr.length < width) rr.push(''); return rr })
}

export function readDocxZip(entries) {
  const doc = entries.get('word/document.xml')
  if (!doc) throw new Error('不是有效的 .docx：缺少 word/document.xml')
  return parseWordXml(doc.toString('utf8'))
}
export function readDocxBuffer(buf) { return readDocxZip(readZip(buf)) }

function runXml(text, opts = {}) {
  const rPr = (opts.header ? '<w:b/>' : '') + '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体"/><w:sz w:val="20"/><w:szCs w:val="20"/>'
  const parts = String(text ?? '').replace(/\r\n/g, '\n').split('\n')
  let inner = ''
  parts.forEach((line, i) => { if (i > 0) inner += '<w:br/>'; inner += '<w:t xml:space="preserve">' + xmlEscape(line) + '</w:t>' })
  return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`
}
function tableXml(rows, page) {
  const data = Array.isArray(rows) && rows.length > 0 ? rows : [['']]
  const cols = data.reduce((n, r) => Math.max(n, Array.isArray(r) ? r.length : 0), 1)
  const colW = Math.max(400, Math.floor(page.usable / cols))
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`).join('')
  let xml = `<w:tbl><w:tblPr><w:tblW w:w="${colW * cols}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`
  for (let c = 0; c < cols; c++) xml += `<w:gridCol w:w="${colW}"/>`
  xml += '</w:tblGrid>'
  data.forEach((row, ri) => {
    xml += '<w:tr>' + (ri === 0 ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>')
    for (let c = 0; c < cols; c++) {
      const cell = Array.isArray(row) ? row[c] : undefined
      const shade = ri === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>' : ''
      xml += `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shade}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="30" w:after="30" w:line="260" w:lineRule="auto"/></w:pPr>${runXml(cell ?? '', { header: ri === 0 })}</w:p></w:tc>`
    }
    xml += '</w:tr>'
  })
  return xml + '</w:tbl>'
}

/** 生成 .docx Buffer。输入 [{rows:[[...]]}] 或直接 [[...]]。 */
export function buildDocxBuffer(input, options = {}) {
  let tables = Array.isArray(input) ? input : (input && Array.isArray(input.tables) ? input.tables : [])
  if (tables.length > 0 && Array.isArray(tables[0])) tables = [{ rows: tables }]
  if (tables.length === 0) throw new Error('没有可写入 Word 的表格数据')
  const maxCols = tables.reduce((n, t) => Math.max(n, (t.rows || []).reduce((m, r) => Math.max(m, r.length), 0)), 0)
  const landscape = maxCols > 4
  const page = landscape ? { w: 16838, h: 11906, usable: 15398 } : { w: 11906, h: 16838, usable: 10466 }
  let body = ''
  tables.forEach((t, i) => { if (i > 0) body += '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>'; body += tableXml(t.rows || [], page) })
  if (options.title) body = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr>${runXml(String(options.title), { header: true })}</w:p>` + body
  const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="${page.w}" w:h="${page.h}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="1080" w:right="720" w:bottom="1080" w:left="720" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体"/><w:sz w:val="20"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>'
  return writeZip([
    { name: '[Content_Types].xml', data: contentTypes }, { name: '_rels/.rels', data: rootRels }, { name: 'word/document.xml', data: documentXml },
    { name: 'word/_rels/document.xml.rels', data: docRels }, { name: 'word/styles.xml', data: styles },
  ])
}
