// Word 导出器单元测试：不依赖外部库，核对块解析、OOXML 包结构、样式、转义与版式。
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDocumentBlocks, buildDocxFromMarkdown } from '../document-io.js'
import { readZip, crc32 } from '../zip.js'

const F = String.fromCharCode(96).repeat(3)
const parts = r => readZip(r.buffer)
const xmlOf = r => parts(r).get('word/document.xml').toString('utf8')

test('parseDocumentBlocks：标题、段落续行、多级列表、引用、代码块、分隔线与表格', () => {
  const sample = [
    '# 总标题', '',
    '正文第一行', '同一段第二行，含 <tag> & 。', '',
    '- 无序一', '  - 嵌套二', '1. 有序一', '',
    '> 引用第一行', '> 引用第二行', '',
    '---', '',
    F + 'js', 'const x = 1 < 2 && 3 > 2;', F, '',
    '| 姓名 | 说明 |', '|---|---|', '| 甲 | 第一行<br>第二行 |', '| 乙 | 含\\|竖线 |',
  ].join('\r\n')
  const blocks = parseDocumentBlocks(sample)
  assert.deepEqual(blocks.map(b => b.type), ['heading', 'paragraph', 'list', 'list', 'list', 'quote', 'rule', 'code', 'table'])
  assert.deepEqual(blocks[0], { type: 'heading', level: 1, text: '总标题' })
  assert.equal(blocks[1].text, '正文第一行\n同一段第二行，含 <tag> & 。')
  assert.deepEqual(blocks[2], { type: 'list', ordered: false, level: 0, index: 0, text: '无序一' })
  assert.deepEqual(blocks[3], { type: 'list', ordered: false, level: 1, index: 0, text: '嵌套二' })
  assert.deepEqual(blocks[4], { type: 'list', ordered: true, level: 0, index: 1, text: '有序一' })
  assert.equal(blocks[5].text, '引用第一行\n引用第二行')
  assert.equal(blocks[7].lang, 'js')
  assert.ok(blocks[7].text.includes('&&'))
  assert.deepEqual(blocks[8].rows, [['姓名', '说明'], ['甲', '第一行\n第二行'], ['乙', '含|竖线']])
  assert.deepEqual(parseDocumentBlocks('   \n\t'), [])
})

test('buildDocxFromMarkdown：完整报告生成合法 OOXML，保留标题/行内格式/列表/引用/代码/表格/链接', () => {
  const md = [
    '# 年度报告', '',
    '## 一、概况', '',
    '本年度的**主要工作**包括*重点*项目、~~旧口径~~、`inline code`与[官网](https://example.com/a?x=1&y=2)。', '',
    '- 项目一', '  - 子项', '1. 有序一', '',
    '> 引用观点', '',
    '---', '',
    F + 'js', 'const a = 1 < 2 && 3 > 2;', F, '',
    '| 姓名 | 备注 |', '|---|---|', '| 张三 | 第一行<br>第二行 |',
  ].join('\n')
  const r = buildDocxFromMarkdown(md, { title: '年度报告' })
  assert.equal(r.title, '年度报告')
  assert.equal(r.layout, 'portrait')
  assert.deepEqual(r.links, ['https://example.com/a?x=1&y=2'])
  assert.equal(r.stats.headings, 2)
  assert.equal(r.stats.paragraphs, 1)
  assert.equal(r.stats.listItems, 3)
  assert.equal(r.stats.quotes, 1)
  assert.equal(r.stats.rules, 1)
  assert.equal(r.stats.codeBlocks, 1)
  assert.equal(r.stats.tables, 1)
  assert.equal(r.stats.tableRows, 2)
  assert.equal(r.stats.links, 1)
  assert.ok(r.stats.characters > 30)
  assert.ok(Buffer.isBuffer(r.buffer) && r.buffer.length > 1000)

  const entries = parts(r)
  assert.deepEqual([...entries.keys()].sort(), ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml'])
  for (const [name, data] of entries) { assert.ok(Buffer.isBuffer(data), name); assert.equal(crc32(data), crc32(Buffer.from(data)), name + ' CRC 可复算') }
  const xml = entries.get('word/document.xml').toString('utf8')
  const rels = entries.get('word/_rels/document.xml.rels').toString('utf8')
  const styles = entries.get('word/styles.xml').toString('utf8')
  const core = entries.get('docProps/core.xml').toString('utf8')
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'))
  assert.ok(xml.includes('<w:pStyle w:val="Heading1"/>'))
  assert.ok(xml.includes('<w:pStyle w:val="Heading2"/>'))
  assert.ok(xml.includes('<w:pStyle w:val="LiteratureBody"/>'))
  assert.ok(xml.includes('<w:pStyle w:val="ListParagraph"/>'))
  assert.ok(xml.includes('<w:pStyle w:val="Quote"/>'))
  assert.ok(xml.includes('<w:pStyle w:val="CodeBlock"/>'))
  assert.ok(xml.includes('<w:rPr><w:b/><w:bCs/></w:rPr><w:t xml:space="preserve">主要工作</w:t>'))
  assert.ok(xml.includes('<w:rPr><w:i/><w:iCs/></w:rPr><w:t xml:space="preserve">重点</w:t>'))
  assert.ok(xml.includes('<w:rPr><w:strike/></w:rPr><w:t xml:space="preserve">旧口径</w:t>'))
  assert.ok(xml.includes('w:fill="F2F2F2"/>') && xml.includes('>inline code</w:t>'))
  assert.ok(xml.includes('<w:hyperlink r:id="rId2" w:history="1">'))
  assert.ok(xml.includes('<w:pStyle w:val="Heading1"/>'))
  assert.ok(xml.includes('<w:tblHeader/><w:cantSplit/>'))
  assert.ok(xml.includes('<w:t xml:space="preserve">第一行</w:t><w:br/><w:t xml:space="preserve">第二行</w:t>'))
  assert.ok(xml.includes('<w:ind w:left="900" w:hanging="270"/>'), '二级列表缩进')
  assert.ok(!xml.includes('w:val="Title"'), '已有标题时不再前置 Title')
  assert.ok(!xml.includes('w:orient="landscape"'))
  assert.ok(xml.includes('<w:pgSz w:w="11906" w:h="16838"/>'))
  assert.ok(xml.includes('<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="宋体"/><w:sz w:val="20"/>'))
  assert.ok(rels.includes('Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"'))
  assert.ok(rels.includes('Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com/a?x=1&amp;y=2" TargetMode="External"'))
  for (const id of ['Normal', 'Title', 'Heading1', 'Heading6', 'LiteratureBody', 'Quote', 'ListParagraph', 'CodeBlock', 'TableText']) assert.ok(styles.includes('w:styleId="' + id + '"'), '样式 ' + id)
  assert.ok(styles.includes('w:eastAsia="黑体"') && styles.includes('w:eastAsia="宋体"'))
  assert.ok(core.includes('<dc:title>年度报告</dc:title>') && core.includes('<dc:creator>dsh-fangqiu-forge</dc:creator>'))
})

test('标题前置、XML 特殊字符转义、换行/制表与只允许安全链接', () => {
  const md = ['第一段正文，含 A & B < C > "D" \'E\'。', '', '第二段第一行', '第二段第二行\t末。', '', '[正常](https://e.test/?a=1&b=2) [邮件](mailto:a@b.test) [坏](javascript:alert) [相对](/local)'].join('\n')
  const r = buildDocxFromMarkdown(md, { title: '测试 <报告> & "标题"' })
  assert.equal(r.title, '测试 <报告> & "标题"')
  assert.equal(r.stats.blocks, 4)
  assert.equal(r.stats.headings, 1)
  assert.equal(r.stats.paragraphs, 3)
  assert.deepEqual(r.links, ['https://e.test/?a=1&b=2', 'mailto:a@b.test'])
  const entries = parts(r), xml = entries.get('word/document.xml').toString('utf8'), rels = entries.get('word/_rels/document.xml.rels').toString('utf8'), core = entries.get('docProps/core.xml').toString('utf8')
  assert.ok(xml.includes('<w:pStyle w:val="Title"/>'))
  assert.ok(xml.includes('测试 &lt;报告&gt; &amp; &quot;标题&quot;'))
  assert.ok(core.includes('<dc:title>测试 &lt;报告&gt; &amp; &quot;标题&quot;</dc:title>'))
  assert.ok(xml.includes('A &amp; B &lt; C &gt; &quot;D&quot; &apos;E&apos;'))
  assert.ok(xml.includes('<w:t xml:space="preserve">第二段第一行</w:t><w:br/><w:t xml:space="preserve">第二段第二行</w:t><w:tab/><w:t xml:space="preserve">末。</w:t>'))
  assert.ok(rels.includes('Target="https://e.test/?a=1&amp;b=2"'))
  assert.ok(rels.includes('Target="mailto:a@b.test"'))
  assert.ok(!rels.includes('javascript:') && !rels.includes('Target="/local"'), '非 http(s)/mailto 链接不生成外部关系')
  assert.ok(xml.includes('坏（javascript:alert）') && xml.includes('相对（/local）'))
  assert.ok(!xml.includes('<script'))
})

test('宽表整篇横向；4 列及以下纵向；空正文拒绝生成', () => {
  const table = cols => ['| ' + Array.from({ length: cols }, (_, i) => '列' + (i + 1)).join(' | ') + ' |', '|' + '---|'.repeat(cols), '| ' + Array.from({ length: cols }, (_, i) => '值' + (i + 1)).join(' | ') + ' |'].join('\n')
  const wide = buildDocxFromMarkdown(table(5))
  assert.equal(wide.layout, 'landscape')
  const wideXml = xmlOf(wide)
  assert.ok(wideXml.includes('<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>'))
  assert.equal(wide.stats.tables, 1)
  assert.ok(wideXml.includes('<w:gridCol w:w="2791"/>'), '横向可用宽度 13958 均分 5 列')
  const narrow = buildDocxFromMarkdown(table(4))
  assert.equal(narrow.layout, 'portrait')
  assert.ok(xmlOf(narrow).includes('<w:gridCol w:w="2256"/>'), '纵向可用宽度 9026 均分 4 列')
  const titled = buildDocxFromMarkdown('# 原题', { title: '属性标题' })
  assert.equal(titled.title, '属性标题')
  assert.ok(!xmlOf(titled).includes('w:val="Title"'))
  assert.throws(() => buildDocxFromMarkdown(''), /文档正文为空/)
  assert.throws(() => buildDocxFromMarkdown('  \n\t'), /文档正文为空/)
})