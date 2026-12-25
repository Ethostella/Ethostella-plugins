// 表格读写的确定性单元测试（不依赖第三方运行时库）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseDelimited, parseMarkdownTables, organizeRows, rowsToMarkdown, rowsToCsv, buildTableBuffer, formatFromPath, readTableFile } from '../table-io.js'
import { buildXlsxBuffer, readXlsxZip, readXlsxBuffer, colName } from '../excel-io.js'
import { buildDocxBuffer, readDocxZip, readDocxBuffer, parseWordXml, xmlEscape, xmlDecode } from '../word-io.js'
import { readZip, writeZip, crc32 } from '../zip.js'

test('CSV/TSV 解析：引号、转义引号、字段内逗号与换行、CRLF', () => {
  const src = 'a,b\r\n"x, y","he said ""hi"""\r\n1,"line1\nline2"\r\n'
  assert.deepEqual(parseDelimited(src, ','), [['a', 'b'], ['x, y', 'he said "hi"'], ['1', 'line1\nline2']])
  assert.deepEqual(parseDelimited('\uFEFF甲\t乙\n1\t2', '\t'), [['甲', '乙'], ['1', '2']])
  assert.deepEqual(parseDelimited('', ','), [])
  assert.deepEqual(parseDelimited('a,"",c', ','), [['a', '', 'c']])
})

test('Markdown 表格：多表、转义竖线、补齐列', () => {
  const md = [
    '前言文字',
    '| 项目 | 数量 | 备注 |',
    '| --- | ---: | :---: |',
    '| 甲 | 12 | 含\\|竖线 |',
    '| 乙 | 7 |',
    '',
    '中间段落',
    '',
    '| 名称 | 值 |',
    '| :--- | ---: |',
    '| A | 1 |',
  ].join('\n')
  const tables = parseMarkdownTables(md)
  assert.equal(tables.length, 2)
  assert.deepEqual(tables[0].rows, [['项目', '数量', '备注'], ['甲', '12', '含|竖线'], ['乙', '7', '']])
  assert.deepEqual(tables[1].rows, [['名称', '值'], ['A', '1']])
  assert.equal(tables[0].name, '表格1')
  assert.deepEqual(parseMarkdownTables('没有表格'), [])
})

test('organizeRows：默认只去首尾空白与空行；不擅自去重、填充或补造', () => {
  const rows = [[' 姓名 ', ' 部门 ', ' 备注 '], ['张三', '办公室', ''], ['', '', ''], ['李四', '', '待核实'], ['李四', '', '待核实']]
  const copy = JSON.stringify(rows)
  const d = organizeRows(rows)
  assert.equal(JSON.stringify(rows), copy, '不得修改输入')
  assert.deepEqual(d.rows, [['姓名', '部门', '备注'], ['张三', '办公室', ''], ['李四', '', '待核实'], ['李四', '', '待核实']])
  assert.equal(d.stats.rowsBefore, 5)
  assert.equal(d.stats.rowsAfter, 4)
  assert.equal(d.stats.emptyRowsRemoved, 1)
  assert.equal(d.stats.duplicateRowsRemoved, 0)
  assert.equal(d.stats.cellsFilledDown, 0)
  assert.equal(d.stats.cellsFilledMissing, 0)
  assert.equal(d.stats.cellsTrimmed, 3)
  assert.deepEqual(d.headerRow, ['姓名', '部门', '备注'])

  const dd = organizeRows(rows, { dedupeRows: true })
  assert.equal(dd.rows.length, 3)
  assert.equal(dd.stats.duplicateRowsRemoved, 1)
  assert.deepEqual(dd.rows[0], ['姓名', '部门', '备注'], '表头不参与去重')

  const fd = organizeRows(rows, { fillDown: true })
  assert.deepEqual(fd.rows[1], ['张三', '办公室', ''])
  assert.deepEqual(fd.rows[2], ['李四', '办公室', '待核实'])
  assert.deepEqual(fd.rows[3], ['李四', '办公室', '待核实'])
  assert.equal(fd.stats.cellsFilledDown, 2)
  assert.deepEqual(fd.rows[0], ['姓名', '部门', '备注'], '表头不被上一行改写')

  const fm = organizeRows(rows, { fillMissing: true, missingPlaceholder: '未提供' })
  assert.deepEqual(fm.rows[1], ['张三', '办公室', '未提供'])
  assert.deepEqual(fm.rows[2], ['李四', '未提供', '待核实'])
  assert.deepEqual(fm.rows[0], ['姓名', '部门', '备注'])
  assert.equal(fm.missingPlaceholder, '未提供')
  assert.equal(fm.stats.cellsFilledMissing, 3)

  const both = organizeRows(rows, { fillDown: true, fillMissing: true })
  assert.deepEqual(both.rows[2], ['李四', '办公室', '待核实'])
  assert.deepEqual(both.rows[1], ['张三', '办公室', '待核实'])

  const loose = organizeRows([[' a ', '  '], ['', null]], { trim: false, dropEmptyRows: false })
  assert.deepEqual(loose.rows, [[' a ', '  '], ['', '']])
  assert.deepEqual(organizeRows([['a']], { trim: true }).rows, [['a']])
})

test('Markdown / CSV 导出并回读保持一致', () => {
  const rows = [['名称', '备注'], ['甲', '含|竖线'], ['乙', '含,逗号'], ['丙', '含"引号"'], ['丁', '多行\n文本'], ['戊', '']]
  const md = rowsToMarkdown(rows)
  assert.deepEqual(parseMarkdownTables(md)[0].rows, rows)
  assert.equal(rowsToMarkdown([]), '（空表）')
  const csv = rowsToCsv(rows)
  assert.ok(csv.startsWith('\uFEFF'))
  assert.deepEqual(parseDelimited(csv, ','), rows)
  assert.equal(formatFromPath('A.XLSX'), 'xlsx')
  assert.equal(formatFromPath('a.xls'), null)
  assert.throws(() => buildTableBuffer('pdf', [{ rows }]), /不支持的导出格式/)
})

test('ZIP 读写与 CRC32 基础正确性', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926)
  const buf = writeZip([{ name: 'a/中文.txt', data: '你好 zip' }, { name: 'b.bin', data: Buffer.from([1, 2, 3]) }])
  const entries = readZip(buf)
  assert.equal(entries.get('a/中文.txt').toString('utf8'), '你好 zip')
  assert.deepEqual([...entries.get('b.bin')], [1, 2, 3])
  assert.throws(() => readZip(Buffer.from('not a zip')), /不是有效的 ZIP/)
})

test('XLSX 生成→回读：多表、表名去重清洗、文本/数字/特殊字符保真', () => {
  const tables = [
    { name: '汇总 2024', rows: [['编号', '名称', '金额', '备注'], ['00123', '<甲&乙>', '12.50', '含"引号"'], ['0007', '多行\n文本', '', '']] },
    { name: '第二表', rows: [['项目', '值'], ['测试', '=SUM(A1:A2)']] },
    { name: '第二表', rows: [['x']] },
    { name: 'a/b:c*?[ ] 名称很长很长很长很长很长很长很长很长很长很长很长很长', rows: [['y']] },
  ]
  const buf = buildXlsxBuffer(tables)
  const entries = readZip(buf)
  for (const name of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet4.xml']) assert.ok(entries.has(name), name)
  const wb = readXlsxZip(entries)
  assert.equal(wb.sheets.length, 4)
  assert.equal(wb.sheets[0].name, '汇总 2024')
  assert.deepEqual(wb.sheets[0].rows, tables[0].rows)
  assert.equal(wb.sheets[1].name, '第二表')
  assert.deepEqual(wb.sheets[1].rows, tables[1].rows)
  assert.equal(wb.sheets[2].name, '第二表_2')
  assert.deepEqual(wb.sheets[2].rows, [['x']])
  assert.match(wb.sheets[3].name, /^a b c/)
  assert.ok(!/[\[\]:*?/\\]/.test(wb.sheets[3].name))
  // 回读结果再次生成，数据稳定
  const again = readXlsxZip(readZip(buildXlsxBuffer(wb.sheets.map(s => ({ name: s.name, rows: s.rows })))))
  assert.deepEqual(again.sheets.map(s => s.rows), wb.sheets.map(s => s.rows))
  assert.equal(colName(0), 'A')
  assert.equal(colName(25), 'Z')
  assert.equal(colName(26), 'AA')
  assert.equal(colName(701), 'ZZ')
})

test('DOCX 生成→回读：多表、换行、XML 特殊字符与引号保真', () => {
  const tables = [
    { rows: [['姓名', '备注'], ['张三', '第一行\n第二行'], ['李&<四>', '含"引号"与\'单引号\'']] },
    { rows: [['列A', '列B', '列C'], ['1', '', '3'], ['跨列文字内容较长', 'x', 'y']] },
  ]
  const buf = buildDocxBuffer(tables)
  const entries = readZip(buf)
  for (const name of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml']) assert.ok(entries.has(name), name)
  const doc = readDocxZip(entries)
  assert.equal(doc.tables.length, 2)
  assert.deepEqual(doc.tables[0].rows, tables[0].rows)
  assert.deepEqual(doc.tables[1].rows, tables[1].rows)
  const withTitle = readDocxBuffer(buildDocxBuffer(tables, { title: '整理结果' }))
  assert.ok(withTitle.paragraphs.includes('整理结果'))
  assert.deepEqual(withTitle.tables.map(t => t.rows), tables.map(t => t.rows))
  // 回读结果再次生成，数据稳定
  const again = readDocxBuffer(buildDocxBuffer(withTitle.tables))
  assert.deepEqual(again.tables.map(t => t.rows), tables.map(t => t.rows))
  assert.equal(xmlDecode(xmlEscape('a&b<c>"d"\'e\'')), 'a&b<c>"d"\'e\'')
  assert.equal(xmlDecode('&#x4E2D;&#25991;&amp;'), '中文&')
})

test('Word 合并单元格解析：gridSpan 展开、vMerge 续行取起始值', () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>表前段落</w:t></w:r></w:p><w:tbl>' +
    '<w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>合并表头</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>备注</w:t></w:r></w:p></w:tc></w:tr>' +
    '<w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>甲组</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc></w:tr>' +
    '<w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr>' +
    '</w:tbl><w:p><w:r><w:t>表后</w:t></w:r></w:p></w:body></w:document>'
  const doc = parseWordXml(xml)
  assert.deepEqual(doc.paragraphs, ['表前段落', '表后'])
  assert.deepEqual(doc.tables[0].rows, [['合并表头', '', '备注'], ['甲组', 'A', ''], ['甲组', 'B', '']])
})

test('XLSX 解析：共享字符串、富文本、日期、百分比、布尔、公式缓存与未计算公式', () => {
  const wb = '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="数据" sheetId="1" r:id="rId1"/><sheet name="公式" sheetId="2" r:id="rId2"/></sheets></workbook>'
  const rels = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/><Relationship Id="rId2" Type="x" Target="/xl/worksheets/sheet2.xml"/></Relationships>'
  const shared = '<?xml version="1.0"?><sst><si><t>姓名</t></si><si><r><t>张</t></r><r><t>三</t></r></si></sst>'
  const styles = '<?xml version="1.0"?><styleSheet><numFmts><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>'
  const sheet1 = '<?xml version="1.0"?><worksheet><sheetData>' +
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>说明</t></is></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"><v>45292</v></c><c r="C2" s="2"><v>0.126</v></c><c r="D2" t="b"><v>1</v></c></row>' +
    '<row r="3"><c r="A3" t="str"><v>纯文本</v></c><c r="B3"><f>1+2</f><v>3</v></c><c r="C3"><f>NOW()</f></c><c r="D3"><f>SUM(B3:B3)</f><v></v></c></row>' +
    '</sheetData><mergeCells count="0"/></worksheet>'
  const sheet2 = '<?xml version="1.0"?><worksheet><sheetData/></worksheet>'
  const buf = writeZip([{ name: 'xl/workbook.xml', data: wb }, { name: 'xl/_rels/workbook.xml.rels', data: rels }, { name: 'xl/sharedStrings.xml', data: shared }, { name: 'xl/styles.xml', data: styles }, { name: 'xl/worksheets/sheet1.xml', data: sheet1 }, { name: 'xl/worksheets/sheet2.xml', data: sheet2 }])
  const out = readXlsxBuffer(buf)
  assert.equal(out.sheets.length, 2)
  const s = out.sheets[0]
  assert.equal(s.name, '数据')
  assert.deepEqual(s.rows, [['姓名', '说明', '', ''], ['张三', '2024-01-01', '12.6%', 'TRUE'], ['纯文本', '3', '', '']])
  assert.equal(s.formulaCount, 3)
  assert.equal(s.uncomputedFormulas, 2, '缺少 <v> 与空 <v></v> 都不得当作已计算缓存')
  assert.deepEqual(s.rows[2], ['纯文本', '3', '', ''])
  assert.equal(s.merges, 0)
  assert.deepEqual(out.sheets[1], { name: '公式', rows: [], merges: 0, formulaCount: 0, uncomputedFormulas: 0 })
})

test('Excel 合并区域展开：非左上单元格取合并起始值', () => {
  const wb = '<workbook xmlns:r="r"><sheets><sheet name="M" sheetId="1" r:id="rId1"/></sheets></workbook>'
  const xml = '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>合并值</t></is></c><c r="B1" t="inlineStr"><is><t>旁列</t></is></c></row><row r="2"><c r="B2" t="inlineStr"><is><t>x</t></is></c></row></sheetData><mergeCells count="1"><mergeCell ref="A1:A2"/></mergeCells></worksheet>'
  const out = readXlsxZip(readZip(writeZip([{ name: 'xl/workbook.xml', data: wb }, { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>' }, { name: 'xl/worksheets/sheet1.xml', data: xml }])))
  assert.equal(out.sheets[0].merges, 1)
  assert.deepEqual(out.sheets[0].rows, [['合并值', '旁列'], ['合并值', 'x']])
})

test('readTableFile：按扩展名分发、拒绝旧版二进制与缺失的现代格式', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-table-file-'))
  try {
    const csvPath = join(tmp, '样例.csv')
    await writeFile(csvPath, '\uFEFF姓名,部门,备注\r\n张三,办公室,\r\n李四,综合科,借调\r\n', 'utf8')
    const csv = await readTableFile(csvPath)
    assert.equal(csv.format, 'csv')
    assert.deepEqual(csv.tables[0].rows, [['姓名', '部门', '备注'], ['张三', '办公室', ''], ['李四', '综合科', '借调']])
    const mdPath = join(tmp, 't.md')
    await writeFile(mdPath, '| a | b |\n|---|---|\n| 1 | 2 |\n', 'utf8')
    assert.deepEqual((await readTableFile(mdPath)).tables[0].rows, [['a', 'b'], ['1', '2']])
    const xlsxPath = join(tmp, 't.xlsx')
    await writeFile(xlsxPath, buildXlsxBuffer([{ name: 'SheetA', rows: [['h1', 'h2'], ['v1', '']] }]))
    const x = await readTableFile(xlsxPath)
    assert.equal(x.tables[0].name, 'SheetA')
    assert.deepEqual(x.tables[0].rows, [['h1', 'h2'], ['v1', '']])
    const docxPath = join(tmp, 't.docx')
    await writeFile(docxPath, buildDocxBuffer([{ rows: [['项目', '数值'], ['甲', '10']] }]))
    const d = await readTableFile(docxPath)
    assert.deepEqual(d.tables[0].rows, [['项目', '数值'], ['甲', '10']])
    const oldDoc = join(tmp, 'old.doc')
    await writeFile(oldDoc, 'whatever')
    await assert.rejects(() => readTableFile(oldDoc), /不支持旧版二进制 \.doc/)
    const oldXls = join(tmp, 'old.xls')
    await writeFile(oldXls, 'whatever')
    await assert.rejects(() => readTableFile(oldXls), /\.xlsx/)
    const bad = join(tmp, 't.pdf')
    await writeFile(bad, 'x')
    await assert.rejects(() => readTableFile(bad), /不支持的表格来源类型/)
    await assert.rejects(() => readTableFile(join(tmp, 'missing.docx')), /ENOENT|no such file/)
  } finally { await rm(tmp, { recursive: true, force: true }) }
})
