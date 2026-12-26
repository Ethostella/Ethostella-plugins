// 0.5.1 二轮安全回归：DOCX gridSpan / XLSX 稀疏坐标的矩阵放大上限；正常读写不回退。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTableTool } from '../index.js'
import { writeZip } from '../zip.js'
import { WORD_TABLE_READ_LIMITS, parseWordXml, readDocxBuffer } from '../word-io.js'
import { XLSX_READ_LIMITS, colName, readXlsxBuffer } from '../excel-io.js'

const LIMIT_RE = /超过可安全解析上限/
const docWrap = rows => '<w:document><w:body><w:tbl>' + rows + '</w:tbl></w:body></w:document>'
const plainRow = '<w:tr><w:tc><w:p/></w:tc></w:tr>'
const span64Row = '<w:tr>' + '<w:tc><w:tcPr><w:gridSpan w:val="64"/></w:tcPr></w:tc>'.repeat(31) + '</w:tr>'
const sheetZip = inner => writeZip([
  { name: 'xl/workbook.xml', data: '<workbook><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>' },
  { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>' },
  { name: 'xl/worksheets/sheet1.xml', data: '<worksheet><sheetData>' + inner + '</sheetData></worksheet>' },
])
const xs = r => '<row r="' + r + '"><c r="A' + r + '" t="inlineStr"><is><t>x</t></is></c></row>'

test('二轮安全/Word：gridSpan 展开不能突破列上限；多行按最宽行补齐前即拒绝矩阵放大', () => {
  assert.deepEqual({ maxRows: WORD_TABLE_READ_LIMITS.maxRows, maxColumns: WORD_TABLE_READ_LIMITS.maxColumns, maxCells: WORD_TABLE_READ_LIMITS.maxCells }, { maxRows: 50000, maxColumns: 2000, maxCells: 1000000 })
  // 单行 32×64=2048 列 > 2000，在第一个行关闭前就应拒绝。
  assert.throws(() => parseWordXml(docWrap('<w:tr>' + '<w:tc><w:tcPr><w:gridSpan w:val="64"/></w:tcPr></w:tc>'.repeat(32) + '</w:tr>')), LIMIT_RE)
  // 宽度 1984 合法，但 505 行会被补齐成 505×1984=1,001,920 个单元 > 1,000,000；XML 本身仅约 22KB。
  const bomb = docWrap(span64Row + plainRow.repeat(504))
  assert.ok(bomb.length < 30000, '测试夹具应保持小体量，证明放大来自声明而非大文件')
  assert.throws(() => parseWordXml(bomb), LIMIT_RE)
  // 单表未越界，但跨表累计物化量超过上限时也必须拒绝。
  const perTable = span64Row + plainRow.repeat(503) // 504×1984=999,936
  assert.throws(() => parseWordXml('<w:document><w:body><w:tbl>' + perTable + '</w:tbl><w:tbl>' + perTable + '</w:tbl></w:body></w:document>'), LIMIT_RE)
})

test('二轮安全/Word：超出行数上限拒绝，正常含合并单元格的小表保持原语义', () => {
  assert.throws(() => parseWordXml(docWrap(plainRow.repeat(WORD_TABLE_READ_LIMITS.maxRows + 1))), LIMIT_RE)
  const xml = '<w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>合并表头</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>备注</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>第二行</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
  const normal = parseWordXml(xml)
  assert.deepEqual(normal.tables[0].rows, [['合并表头', '', '备注'], ['第二行', '', '']])
  assert.deepEqual(Object.keys(normal.tables[0]), ['rows'], '资源计数必须是解析器内部状态，不得泄漏到表格返回值')
  assert.deepEqual(Object.keys(normal), ['tables', 'paragraphs'])
})

test('二轮安全/XLSX：稀疏行列坐标受行列与物化总量约束，正常跨列表格保留', () => {
  assert.deepEqual({ maxRows: XLSX_READ_LIMITS.maxRows, maxColumns: XLSX_READ_LIMITS.maxColumns, maxCells: XLSX_READ_LIMITS.maxCells }, { maxRows: 50000, maxColumns: 2001, maxCells: 1000000 })
  // 低体积的稀疏坐标：只声明第 50000 行与第 21 列，却需物化 50000×21=1,050,000 个单元。
  const sparse = '<row r="50000"><c r="A50000" t="inlineStr"><is><t>x</t></is></c><c r="U50000" t="inlineStr"><is><t>edge</t></is></c></row>'
  assert.ok(sparse.length < 200, '稀疏夹具应远小于其声明的物化矩阵')
  assert.throws(() => readXlsxBuffer(sheetZip(sparse)), LIMIT_RE)
  assert.throws(() => readXlsxBuffer(sheetZip(xs(XLSX_READ_LIMITS.maxRows + 1))), LIMIT_RE)
  assert.throws(() => readXlsxBuffer(sheetZip('<row r="1"><c r="' + colName(XLSX_READ_LIMITS.maxColumns) + '1" t="inlineStr"><is><t>越界列</t></is></c></row>')), LIMIT_RE)
  // 非整数行坐标不得切成小数下标进入矩阵构造。
  assert.deepEqual(readXlsxBuffer(sheetZip('<row r="1.5"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>')).sheets[0].rows, [])
  // 合法稀疏末列仍可读取（1 行 × 2001 列）。
  const wide = readXlsxBuffer(sheetZip('<row r="1"><c r="A1" t="inlineStr"><is><t>首</t></is></c><c r="' + colName(XLSX_READ_LIMITS.maxColumns - 1) + '1" t="inlineStr"><is><t>末</t></is></c></row>')).sheets[0].rows
  assert.equal(wide.length, 1); assert.equal(wide[0].length, XLSX_READ_LIMITS.maxColumns); assert.equal(wide[0][0], '首'); assert.equal(wide[0][XLSX_READ_LIMITS.maxColumns - 1], '末')
})

test('二轮安全/工具层：literature_table 读取两个放大夹具均返回明确上限错误而不崩溃，正常文件可读', async () => {
  const tools = new Map(); registerTableTool({ tools: { register(t) { tools.set(t.name, t) } } }, () => ({}), null)
  const tool = tools.get('literature_table')
  assert.ok(tool)
  const ws = await mkdtemp(join(tmpdir(), 'lit-table-limits-'))
  const exec = { agent: { session: { cwd: ws }, ctx: { get(name) { return name === 'workingDirectory' ? { get: () => ws } : undefined } } } }
  try {
    await writeFile(join(ws, 'sparse-grid.docx'), writeZip([{ name: 'word/document.xml', data: docWrap(span64Row + plainRow.repeat(504)) }]))
    await writeFile(join(ws, 'sparse.xlsx'), await sheetZip('<row r="50000"><c r="A50000" t="inlineStr"><is><t>x</t></is></c><c r="U50000" t="inlineStr"><is><t>edge</t></is></c></row>'))
    await writeFile(join(ws, 'normal.csv'), '项目,数值\n甲,1\n乙,2\n', 'utf8')
    for (const inputPath of ['sparse-grid.docx', 'sparse.xlsx']) {
      const r = await tool.execute({ action: 'read', inputPath }, exec)
      assert.equal(r.ok, false, inputPath + ' 必须被拒绝'); assert.match(r.error, LIMIT_RE); assert.equal(Object.hasOwn(r, 'rows'), false)
    }
    const ok = await tool.execute({ action: 'read', inputPath: 'normal.csv' }, exec)
    assert.equal(ok.ok, true); assert.deepEqual(ok.rows, [['项目', '数值'], ['甲', '1'], ['乙', '2']])
  } finally { await rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) }
})
