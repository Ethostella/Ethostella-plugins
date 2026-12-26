// 2026-12-26 版式与导出可读性：中文展示排版、Excel 纵向合并、标准左对齐与合并后结构完整性。
import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeChineseDoubleQuotes, normalizeChineseTypography, normalizeTableTypography } from '../typography.js'
import { buildXlsxBuffer, planVerticalMerges, readXlsxBuffer } from '../excel-io.js'
import { buildDocxFromMarkdown } from '../document-io.js'
import { readZip } from '../zip.js'
import { buildScoringWorkbook } from '../scoring.js'
import { ROLLBACK_DIMENSIONS, scoreRollback } from '../innovation.js'
import { createWorkspaceState } from '../workspace-tools.js'
import { mergeSettings } from '../settings.js'

const NOW = '2026-03-04T05:06:07.000Z'
const fixedNow = () => new Date(NOW)
const FULL = {
  evidence: { score: 30, evidence: '第1段：逐条标注出处' },
  logic: { score: 25, evidence: '第2段：分论点清晰' },
  language: { score: 20, evidence: '全文：语句连贯' },
  form: { score: 15, evidence: '全文：结构完整' },
  completeness: { score: 10, evidence: '全文：回应全部要求' },
}

test('中文展示排版：成对直双引号转弯引号，仅去汉字与数字间空格，不改原对象', () => {
  assert.equal(normalizeChineseDoubleQuotes('评分项"evidence"须有证据'), '评分项“evidence”须有证据')
  assert.equal(normalizeChineseDoubleQuotes('"规则"与"说明"'), '“规则”与“说明”')
  assert.equal(normalizeChineseDoubleQuotes('“已是中文引号”'), '“已是中文引号”')
  assert.equal(normalizeChineseDoubleQuotes('屏幕 5" 和 7" 的规格'), '屏幕 5" 和 7" 的规格')
  assert.equal(normalizeChineseDoubleQuotes('He said "ok".'), 'He said "ok".')
  assert.equal(normalizeChineseDoubleQuotes('中文只有一个"未闭合'), '中文只有一个"未闭合')
  assert.equal(normalizeChineseTypography('评分项 "evidence" 总分 59 低于合格线 60，证据支撑仅 2/5，共 3 项。'), '评分项 “evidence” 总分59低于合格线60，证据支撑仅2/5，共3项。')
  assert.equal(normalizeChineseTypography('保留 English words 与第 2 行\n第二行 3 个'), '保留 English words 与第2行\n第二行3个')
  assert.equal(normalizeChineseTypography('A1 B2 C3'), 'A1 B2 C3')
  assert.equal(normalizeChineseTypography(123), 123)
  assert.equal(normalizeChineseTypography(null), null)
  const input = [['总分 59', 7, null, true]]
  const shown = normalizeTableTypography(input)
  assert.deepEqual(shown, [['总分59', 7, null, true]])
  assert.equal(input[0][0], '总分 59', '只规范化展示副本')
})

test('纵向合并规划：首列同值连续合并，次级列仅在非空上级分组内合并', () => {
  const rows = [
    ['系统', '项目', '值'],
    ['五维', '均分', 1], ['五维', '均分', 2], ['五维', '得分率', 3],
    ['创新', '候选', 4], ['创新', '回滚', 5],
    ['', '空', 6], ['', '空', 7],
    ['数据', 'A', 8], ['数据', 'A', 9],
  ]
  assert.deepEqual(planVerticalMerges(rows, [0]).map(p => p.ref), ['A2:A4', 'A5:A6', 'A9:A10'])
  assert.deepEqual(planVerticalMerges(rows, [0, 1, 0]).map(p => p.ref), ['A2:A4', 'B2:B3', 'A5:A6', 'A9:A10', 'B9:B10'])
  assert.deepEqual(planVerticalMerges(rows, []), [])
  assert.deepEqual(planVerticalMerges([['系统', '项目'], ['五维', '均分']], [0]), [], '没有相邻同值不生成虚假合并')
  assert.deepEqual(planVerticalMerges([['系统'], ['五维'], ['五维']], [0, 1, 2]), [{ col: 0, startRow: 2, endRow: 3, ref: 'A2:A3', value: '五维' }])
})

test('合并单元格写入 OOXML 合法顺序；只保留左上角值并使用居中样式，读取可还原', () => {
  const rows = [['类别', '数值'], ['甲', 1], ['甲', 2], ['乙', 3], ['乙', 4], ['丙', 5]]
  const buf = buildXlsxBuffer({ sheets: [{ name: '测试', rows, mergeColumns: [0], autoFilter: true, freezeRows: 1, conditionalFormatting: [{ type: 'colorScale', range: 'B2:B6', min: 0, mid: 60, max: 100, colors: ['FFF8696B', 'FFFFEB84', 'FF63BE7B'] }] }] })
  const entries = readZip(buf)
  const xml = entries.get('xl/worksheets/sheet1.xml').toString('utf8')
  assert.match(xml, /<autoFilter ref="A1:B6"\/><mergeCells count="2"><mergeCell ref="A2:A3"\/><mergeCell ref="A4:A5"\/><\/mergeCells><conditionalFormatting /)
  assert.ok(xml.indexOf('</sheetData>') < xml.indexOf('<autoFilter ') && xml.indexOf('</mergeCells>') < xml.indexOf('<conditionalFormatting ') && xml.indexOf('</conditionalFormatting>') < xml.indexOf('<pageMargins '))
  assert.ok(xml.includes('<c r="A2" s="3" t="inlineStr"><is><t xml:space="preserve">甲</t></is></c>'))
  assert.ok(!xml.includes('<c r="A3"') && !xml.includes('<c r="A5"'), '合并覆盖单元格不应重复写值')
  assert.ok(entries.get('xl/styles.xml').toString('utf8').includes('<cellXfs count="4">'))
  const parsed = readXlsxBuffer(buf).sheets[0]
  assert.equal(parsed.merges, 2)
  assert.deepEqual(parsed.rows.map(r => r[0]), ['类别', '甲', '甲', '乙', '乙', '丙'])
  const plain = readZip(buildXlsxBuffer(rows)).get('xl/worksheets/sheet1.xml').toString('utf8')
  assert.ok(!plain.includes('<mergeCells'))
})

test('centerColumns：指定列的合并格与单行格均居中，其他列默认样式不变', () => {
  const rows = [['类别', '说明'], ['甲', '合并组'], ['甲', '合并组续行'], ['乙', '单行'], ['丙', '另一单行']]
  const buf = buildXlsxBuffer({ sheets: [{ name: '居中', rows, mergeColumns: [0], centerColumns: [0] }] })
  const xml = readZip(buf).get('xl/worksheets/sheet1.xml').toString('utf8')
  for (const ref of ['A1']) assert.ok(xml.includes('<c r="' + ref + '" s="1"'), ref + ' 表头保持表头样式')
  for (const ref of ['A2', 'A4', 'A5']) assert.ok(xml.includes('<c r="' + ref + '" s="3"'), ref + ' 首列数据格均居中（A3 为合并覆盖未写出）')
  assert.ok(xml.includes('<c r="B2" s="2"'), '非居中列保持普通正文样式')
  assert.ok(xml.includes('<c r="B5" s="2"'))
  assert.equal((xml.match(/<mergeCell ref=/g) || []).length, 1)
  const legacy = readZip(buildXlsxBuffer({ sheets: [{ name: '默认', rows }] })).get('xl/worksheets/sheet1.xml').toString('utf8')
  assert.ok(legacy.includes('<c r="A2" s="2"') && legacy.includes('<c r="A5" s="2"'), '未指定 centerColumns 时保持旧行为')
})

test('Word 三种版式正文与摘要使用标准左对齐，不再写入会被拉伸的两端对齐', () => {
  for (const [preset, extra] of [['general', {}], ['official', {}], ['academic', { abstract: '这是一段摘要，用来检查对齐。', keywords: '版式；回归' }]]) {
    const buf = buildDocxFromMarkdown('# 版式验收\n\n正文第一段，用于核对段落样式与文字保留。\n\n## 一级标题\n\n- 列表项', { preset, ...extra })
    const entries = readZip(buf.buffer)
    const styles = entries.get('word/styles.xml').toString('utf8')
    const bodyStyle = styles.match(/<w:style[^>]*w:styleId="LiteratureBody"[\s\S]*?<\/w:style>/)[0]
    assert.match(bodyStyle, /<w:jc w:val="left"\/>/, preset + ' 正文须左对齐')
    assert.ok(!styles.includes('w:val="both"'), preset + ' 样式不应再含两端对齐')
    const doc = entries.get('word/document.xml').toString('utf8')
    assert.ok(!doc.includes('w:val="both"'), preset + ' 文档不应再含两端对齐')
    if (preset === 'academic') { assert.ok(doc.includes('这是一段摘要，用来检查对齐。')); assert.ok(doc.includes('关键词：')); assert.match(doc, /<w:jc w:val="left"\/><\/w:pPr><w:r><w:rPr><w:b\/><w:bCs\/><\/w:rPr><w:t xml:space="preserve">摘要：/) }
    assert.ok(doc.includes('正文第一段，用于核对段落样式与文字保留。'), '文字保留')
  }
})

test('评分统计工作簿实际导出：首列/分项轮次合并、中文弯引号、去数字空格且保留图表与条件格式', () => {
  const state = createWorkspaceState(fixedNow)
  const s = state.scoring.start({ title: '排版验收会话', text: '' })
  const WEAK = {
    evidence: { score: 22, evidence: '第1段：仅引用两则材料', deductionReason: '证据不足，扣8分' },
    logic: { score: 14, evidence: '第2段：论证跳跃', deductionReason: '逻辑衔接不足，扣11分' },
    language: { score: 12, evidence: '全文：一逗到底', deductionReason: '标点误用，扣8分' },
    form: { score: 7, evidence: '全文：缺少结尾', deductionReason: '结构不完整，扣8分' },
    completeness: { score: 4, evidence: '全文：回应不全', deductionReason: '要点缺失，扣6分' },
  }
  const first = state.scoring.score(s.sessionId, { title: '第一次', scores: WEAK })
  assert.equal(first.current.total, 59); assert.equal(first.current.passed, false)
  state.scoring.score(s.sessionId, { title: '第二次', scores: FULL })
  // 给创新与数据质量表也填入合成演示记录，确保六张表都有数据行可检查首列对齐（非真实评价）。
  const invSettings = mergeSettings({ innovation: { enabled: true, candidatesPerRound: 3, maxRounds: 10 } })
  const inv = state.innovation.start({ runId: '排版验收', task: '合成演示数据，仅检查导出排版。', settings: invSettings })
  const all = n => ({ topic: n, audience: n, purpose: n, genre: n, evidence: n, compliance: n, innovation: n })
  const candidate = (thesis, scores) => ({ thesis, angle: '由现象解释机制', difference: '由描述转为分析', evidenceNeeded: '公开资料', boundary: '不编造事实', risks: '可能偏离材料', changedDimensions: ['机制'], scores })
  state.innovation.submitRound(inv.sessionId, [candidate('候选甲', all(4)), candidate('候选乙', { ...all(4), evidence: 2, innovation: 3 }), candidate('候选丙', all(3))])
  state.innovation.select(inv.sessionId, { choiceIndex: 1 })
  const rollbackScores = {}; let evidenceIndex = 0
  for (const d of ROLLBACK_DIMENSIONS) for (const indicator of d.indicators) rollbackScores[indicator.key] = { score: 4, evidence: '合成样张第' + (++evidenceIndex % 4 + 1) + '段' }
  const rolled = scoreRollback({ profile: 'standard', scores: rollbackScores }); assert.ok(rolled.ok); state.innovation.recordRollback(inv.sessionId, rolled)
  const dqItems = n => Array.from({ length: 10 }, (_, k) => ({ seq: k + 1, score: n, evidence: '合成源表第' + (k + 1) + '行', ...(n < 10 ? { deduction_reason: '演示扣分' } : {}) }))
  const dq = state.data.start({})
  assert.ok(state.data.score(dq.sessionId, { results: [{ dataType: 'query', scores: dqItems(10) }, { dataType: 'report', scores: dqItems(7) }] }).ok)
  const wb = buildScoringWorkbook(state, { settings: mergeSettings({}) }, fixedNow)
  const parsed = readXlsxBuffer(wb.buffer)
  const names = ['评分规则', '综合统计', '五维评分记录', '五维分项明细', '创新评分记录', '数据质量记录']
  assert.deepEqual(parsed.sheets.map(x => x.name), names)
  const allText = parsed.sheets.flatMap(sh => sh.rows.flat()).filter(v => typeof v === 'string')
  assert.ok(allText.length > 50)
  assert.ok(allText.every(v => !v.includes('"')), '展示文本不应残留英文直双引号')
  const spaced = /[\u3400-\u4fbf\u4e00-\u9fff][ \t\u00a0\u3000]+\d|\d[ \t\u00a0\u3000]+[\u3400-\u4dbf\u4e00-\u9fff]/
  const badSpacing = allText.filter(v => spaced.test(v))
  assert.deepEqual(badSpacing, [], '汉字与数字之间不应有半角/全角空格')
  assert.ok(allText.includes('不通过：总分59低于合格线60。按低分维度修改并补足证据后重新评分，不得冒充通过。'))
  const ranges = wb.excelFeatures.verticalMerges.map(x => ({ sheet: x.sheet, ranges: x.ranges }))
  const of = name => ranges.find(x => x.sheet === name)?.ranges || []
  assert.deepEqual(of('五维评分记录'), ['A2:A3'])
  assert.deepEqual(of('五维分项明细'), ['A2:A11', 'B2:B6', 'B7:B11'])
  assert.ok(of('评分规则').includes('A2:A6') && of('评分规则').includes('A7:A11'))
  assert.ok(of('综合统计').length > 0)
  // 独立核对合并语义：每个合并区各列同值且后继列仅在上级列同组内合并；过滤/冻结/色阶/图表仍在。
  for (const sh of parsed.sheets) assert.equal(of(sh.name).length, sh.merges, sh.name + ' 计划与实际合并数一致')
  for (const sh of parsed.sheets) {
    for (const ref of of(sh.name)) {
      const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref); assert.ok(m, ref)
      const col = m[1].charCodeAt(0) - 65, r1 = Number(m[2]) - 1, r2 = Number(m[4]) - 1
      assert.ok(r1 >= 1 && r2 > r1 && r2 < sh.rows.length, sh.name + ' 合并范围不得包含表头或越界')
      const top = sh.rows[r1][col]; assert.ok(top !== '' && top !== undefined, sh.name + ' 合并左上角须有值')
      for (let r = r1; r <= r2; r++) {
        assert.equal(sh.rows[r][col], top, sh.name + ' 合并列须同值')
        for (let c = 0; c < col; c++) assert.equal(sh.rows[r][c], sh.rows[r1][c], sh.name + ' 次级列不得跨上级分组')
      }
    }
  }
  const sheetXml = n => readZip(wb.buffer).get('xl/worksheets/sheet' + n + '.xml').toString('utf8')
  const x1 = sheetXml(1)
  assert.match(x1, /<\/sheetData><autoFilter ref="A1:D\d+"\/><mergeCells count="\d+">.*?<\/mergeCells><pageMargins /)
  const x2 = sheetXml(2)
  assert.match(x2, /<\/sheetData><autoFilter[^>]+\/><mergeCells count="\d+">.*?<\/mergeCells><pageMargins [^>]+\/><drawing r:id="rId1"\/><\/worksheet>$/)
  const x3 = sheetXml(3)
  assert.match(x3, /<\/mergeCells><conditionalFormatting sqref="E2:E3">/ )
  const x4 = sheetXml(4)
  assert.match(x4, /<\/mergeCells><conditionalFormatting sqref="G2:G11">/ )
  // 首列所有非表头数据格统一居中（xf #3）：包括未发生合并的单行标签，不能退回左对齐的样式 #2。
  for (let n = 1; n <= 6; n++) {
    const x = sheetXml(n)
    const firstCol = [...x.matchAll(/<c r="A(\d+)"([^>]*)>/g)]
    assert.ok(firstCol.length >= 2, '第' + n + '表应有表头与首列数据格')
    for (const m of firstCol) {
      if (m[1] === '1') assert.match(m[2], /s="1"/, '第' + n + '表表头样式')
      else assert.match(m[2], /s="3"/, '第' + n + '表 A' + m[1] + ' 应居中')
    }
  }
  assert.match(x1, /<c r="A12" s="3"/, '未合并的单行标签「五维等级与合格线」居中')
  assert.match(x1, /<c r="A52" s="3"/, '未合并的单行标签「数据质量」居中')
  assert.ok(x1.includes('五维等级与合格线') && !x1.includes('<c r="A12" s="2"'))
  assert.equal((x1.match(/<c r="A\d+" s="2"/g) || []).length, 0, '评分规则首列不得残留样式 #2')
  assert.ok(sheetXml(3).includes('<c r="B2" s="2"'), '五维评分记录的非首位普通列保持默认样式')
  assert.match(sheetXml(5), /<c r="A5" s="3"/, '创新评分记录中未合并的「成稿回滚」单行标签也居中')
  assert.match(sheetXml(5), /<c r="B5" s="2"/, '创新评分记录的「成稿回滚」说明格保持默认左对齐')
  assert.equal((sheetXml(1).match(/<c r="A\d+" s="2"/g) || []).length, 0, '评分规则首列无样式 #2 残留')
  assert.ok(sheetXml(5).includes('成稿回滚'))
  assert.ok(wb.excelFeatures.centerColumns && wb.excelFeatures.centerColumns.length === 6 && wb.excelFeatures.centerColumns.every(x => x.columns.length === 1 && x.columns[0] === 'A'))
  assert.ok(wb.excelFeatures.autoFilter && wb.excelFeatures.freezeHeaderRow && wb.excelFeatures.chart.anchorCell === 'J2')
  assert.equal(wb.statistics.fiveDimension.attempts, 2)
})
