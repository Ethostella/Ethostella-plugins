// 0.4.2 评分增强：分文体权重、引文逐字回对、规则预检与带图表统计工作簿的确定性测试。
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FIVE_DIMENSIONS, ScoreManager, scoreFiveDimensions, buildScoringWorkbook, summarizeFiveRecords,
} from '../scoring.js'
import {
  FIVE_GENRE_PROFILES, FIVE_GENRES, resolveScoringProfile, extractEvidenceQuotes,
  locateEvidenceQuote, precheckText, PRECHECK_DISCLAIMER,
} from '../scoring-audit.js'
import { mergeSettings } from '../settings.js'
import { createWorkspaceState } from '../workspace-tools.js'
import { readZip } from '../zip.js'
import { readXlsxZip, buildXlsxBuffer } from '../excel-io.js'

const NOW = '2026-03-04T05:06:07.000Z'
const fixedNow = () => new Date(NOW)
const KEYS = FIVE_DIMENSIONS.map(d => d.key)
const SOURCE = '守正不是守旧，而是在变化中把住根本。\n\n譬如，老手艺借新渠道传播，守的是匠心，变的是方法。'
function generalFull() {
  return {
    evidence: { score: 30, evidence: '第1段：引用原始材料并逐条标注出处' },
    logic: { score: 25, evidence: '第2—3段：分论点与论据一一对应' },
    language: { score: 20, evidence: '全文：语句连贯，标点规范' },
    form: { score: 15, evidence: '全文：标题、段落、文体符合要求' },
    completeness: { score: 10, evidence: '全文：要点均有展开' },
  }
}
function argumentFull() {
  return {
    evidence: { score: 34, evidence: '第1段：“守正不是守旧，而是在变化中把住根本。”提出总论点' },
    logic: { score: 28, evidence: '第2段的事例支撑了分论点', quote: '老手艺借新渠道传播' },
    language: { score: 16, evidence: '全文表达清楚', quote: '在变化中把住根本' },
    form: { score: 12, evidence: '首尾呼应', quote: '守的是匠心，变的是方法' },
    completeness: { score: 10, evidence: '第2段用老手艺为例完成论证', quote: '守的是匠心' },
  }
}

test('分文体权重：八档齐全、五维合计100、文体键与档位键解析及未知回退', () => {
  assert.deepEqual(Object.keys(FIVE_GENRE_PROFILES).sort(), ['academic', 'argument', 'expository', 'general', 'literature', 'news', 'official', 'workplace'])
  for (const [key, p] of Object.entries(FIVE_GENRE_PROFILES)) {
    assert.deepEqual(Object.keys(p.max).sort(), [...KEYS].sort(), key + ' 必须覆盖五维')
    assert.equal(Object.values(p.max).reduce((a, b) => a + b, 0), 100, key + ' 合计100')
    assert.ok(Object.values(p.max).every(n => Number.isInteger(n) && n > 0))
    assert.equal(resolveScoringProfile(key).key, key)
    assert.equal(resolveScoringProfile(p.label).key, key)
    for (const g of p.genres) assert.equal(resolveScoringProfile(g).key, key, g + '→' + key)
  }
  assert.deepEqual([...FIVE_GENRES].sort(), Object.keys(FIVE_GENRE_PROFILES).filter(k => k !== 'general').sort())
  assert.equal(resolveScoringProfile('').key, 'general')
  assert.equal(resolveScoringProfile('yilunwen').key, 'argument')
  assert.equal(resolveScoringProfile('shuomingwen').key, 'expository')
  assert.equal(resolveScoringProfile('lunwen').key, 'academic')
  assert.equal(resolveScoringProfile('tongzhi').key, 'official')
  assert.equal(resolveScoringProfile('sanwen').key, 'literature')
  assert.equal(resolveScoringProfile('xiaoxi').key, 'news')
  assert.equal(resolveScoringProfile('qiuzhixin').key, 'workplace')
  const unknown = resolveScoringProfile('不存在的文体')
  assert.equal(unknown.key, 'general'); assert.match(unknown.warning, /未识别/)
})

test('五维按文体换满分：议论文/说明文权重生效，越界与跨档分数拒绝', () => {
  const general = scoreFiveDimensions({ scores: generalFull() })
  assert.equal(general.ok, true); assert.equal(general.profile, 'general'); assert.equal(general.total, 100)
  assert.deepEqual(general.dimensions.map(d => d.max), [30, 25, 20, 15, 10])
  const tooHigh = scoreFiveDimensions({ scores: { ...generalFull(), evidence: { score: 34, evidence: '第1段：材料依据' } } })
  assert.equal(tooHigh.ok, false); assert.match(tooHigh.errors.join('；'), /score 必须是0–30/)
  for (const [key, maxes] of [['argument', [34, 28, 16, 12, 10]], ['expository', [32, 20, 22, 13, 13]], ['official', [28, 22, 18, 24, 8]], ['literature', [16, 22, 30, 14, 18]]]) {
    const raw = {}; KEYS.forEach((k, i) => { raw[k] = { score: maxes[i], evidence: '全文：对应位置有可核查依据' } })
    const r = scoreFiveDimensions({ scores: raw, genre: key })
    assert.equal(r.ok, true, key); assert.equal(r.profile, key); assert.deepEqual(r.dimensions.map(d => d.max), maxes); assert.equal(r.total, 100); assert.equal(r.grade, '优秀')
  }
})

test('引文核对：原文逐字回对（含 Markdown/空白归一化）；缺引文、伪引文、红线证据均拒绝；红线独立否决', () => {
  assert.deepEqual(extractEvidenceQuotes({ evidence: '原文：“把住根本”与「守的是匠心」', quote: '独立引文' }), ['独立引文', '把住根本', '守的是匠心'])
  assert.deepEqual(extractEvidenceQuotes({ evidence: '没有成对引用' }), [])
  assert.equal(locateEvidenceQuote('守正**不是**守旧，而是把住根本。', '守正 不是 守旧').found, true)
  assert.equal(locateEvidenceQuote('原文内容', '原文没有的句子').found, false)
  const good = scoreFiveDimensions({ scores: argumentFull(), genre: 'yilunwen', text: SOURCE })
  assert.equal(good.ok, true, JSON.stringify(good.errors)); assert.equal(good.total, 100); assert.equal(good.profile, 'argument')
  assert.equal(good.evidenceAudit.verifiedExact, true); assert.equal(good.evidenceAudit.allFound, true); assert.equal(good.evidenceAudit.checked.length, 5)
  assert.ok(good.evidenceAudit.checked.every(a => a.quotes.every(q => q.found === true && q.normalizedIndex >= 0)))
  const noQuote = argumentFull(); noQuote.logic = { score: 28, evidence: '第2段的事例支撑了分论点' }
  const missing = scoreFiveDimensions({ scores: noQuote, genre: 'argument', text: SOURCE })
  assert.equal(missing.ok, false); assert.match(missing.errors.join('；'), /成对引号给出连续原文片段/)
  const fake = argumentFull(); fake.evidence = { score: 30, deductionReason: '例证展开不足，扣4分', evidence: '第1段提出总论点', quote: '守旧就等于守正' }
  const bad = scoreFiveDimensions({ scores: fake, genre: 'argument', text: SOURCE })
  assert.equal(bad.ok, false); assert.match(bad.errors.join('；'), /引文「守旧就等于守正」未在原文中逐字找到/)
  const noText = scoreFiveDimensions({ scores: argumentFull(), genre: 'argument' })
  assert.equal(noText.ok, true); assert.equal(noText.evidenceAudit.verifiedExact, false); assert.match(noText.evidenceAudit.reason, /未传原文/)
  const redFake = scoreFiveDimensions({ scores: argumentFull(), genre: 'argument', text: SOURCE, redlines: [{ code: 'fabricatedEvidence', evidence: '把虚构文献作为依据', quote: '不存在的参考文献' }] })
  assert.equal(redFake.ok, false); assert.match(redFake.errors.join('；'), /硬否决 fabricatedEvidence：引文「不存在的参考文献」未在原文中逐字找到/)
  const red = scoreFiveDimensions({ scores: argumentFull(), genre: 'argument', text: SOURCE, redlines: [{ code: 'fabricatedEvidence', evidence: '把示例误作真实数据', quote: '老手艺借新渠道传播' }] })
  assert.equal(red.ok, true); assert.equal(red.total, 100); assert.equal(red.vetoed, true); assert.equal(red.passed, false); assert.equal(red.grade, '优秀')
  assert.equal(red.redlines[0].key, 'fabricatedEvidence'); assert.equal(red.redlines[0].quoteFound, true); assert.match(red.instructions, /硬否决/)
})

test('ScoreManager：start 固定权重档、原文跨次沿用并附预检；未知档告警；不同档须新建会话', () => {
  const sm = new ScoreManager(fixedNow)
  const started = sm.start({ title: '议论文评分', genre: 'yilunwen', text: SOURCE, passScore: 65 })
  assert.equal(started.ok, true); assert.equal(started.profile, 'argument'); assert.equal(started.sourceProvided, true); assert.equal(started.passScore, 65)
  const first = sm.score(started.sessionId, { title: '初稿', scores: argumentFull() })
  assert.equal(first.ok, true); assert.equal(first.current.total, 100); assert.equal(first.current.evidenceAudit.verifiedExact, true)
  assert.deepEqual(first.current.dimensions.map(d => d.max), [34, 28, 16, 12, 10]); assert.equal(first.current.precheck.profile, 'argument')
  assert.equal(first.current.precheck.charCount > 0, true); assert.equal(first.attemptsUsed, 1); assert.equal(first.nextAction, 'deliver')
  const locked = sm.score(started.sessionId, { genre: 'expository', scores: generalFull() })
  assert.equal(locked.ok, false); assert.match(locked.error, /文体档已在 start 时固定/); assert.equal(locked.attemptConsumed, false); assert.equal(locked.attemptsUsed, 1)
  const alias = sm.score(started.sessionId, { title: '复评', genre: 'argument', scores: argumentFull() })
  assert.equal(alias.ok, true); assert.equal(alias.attemptsUsed, 2); assert.equal(alias.current.attempt, 2); assert.equal(alias.stats.passedCount, 2); assert.equal(alias.stats.averageTotal, 100)
  const g = sm.start({ title: '通用', genre: 'mystery' })
  assert.equal(g.profile, 'general'); assert.equal(g.sourceProvided, false)
  const r = sm.score(g.sessionId, { scores: generalFull() })
  assert.equal(r.ok, true); assert.equal(r.current.evidenceAudit.verifiedExact, false); assert.equal('precheck' in r.current, false); assert.equal(r.current.profile, 'general')
})

test('规则预检：空文本拒绝；标点/长分句/例证密度/说明文首尾词面线索；不误报多句长段', () => {
  assert.equal(precheckText('   ').ok, false); assert.match(precheckText('').errors.join(''), /不能为空/)
  const clue = '譬如，老匠人学习新的直播方式，让手艺被更多人看见。'
  const arg = [ '成长路上，我们时常面对求变与守正的讨论，需要想清楚自己究竟要坚持什么。', clue, '有人认为新的方法总比旧的方法好，这种看法只看表面。', '也有人在潮流面前犹豫不决，担心改变会让自己失去方向。', '其实，方法可以随着环境调整，而做事的初心值得珍惜。', '总之，在变化中守住根本，我们才能走得更稳更远。' ].join('\n\n')
  const p = precheckText(arg, { genre: 'yilunwen' })
  assert.equal(p.ok, true); assert.equal(p.profile, 'argument'); assert.equal(p.paragraphCount, 6); assert.equal(p.error, undefined)
  assert.equal(p.evidenceClues.bodyParagraphs, 4); assert.equal(p.evidenceClues.bodyParagraphsWithClues, 1); assert.equal(p.evidenceClues.bodyParagraphRatio, 0.25)
  assert.equal(p.evidenceClues.total, 1); assert.ok(p.warnings.some(w => /低于三分之一的词面提示线/.test(w))); assert.ok(p.warnings.some(w => /不保证举例恰当/.test(w)))
  assert.equal(p.disclaimer, PRECHECK_DISCLAIMER); assert.match(p.disclaimer, /不核验外部事实/)
  const thin = precheckText(['开头交代背景。', clue, '中间只作一般说理，不再展开例证。', '结尾提出希望。'].join('\n\n'), { genre: 'argument' })
  assert.equal(thin.paragraphCount, 4); assert.equal(thin.evidenceClues.bodyParagraphRatio, 0.5); assert.equal(thin.warnings.some(w => /少于 3 个自然段/.test(w)), false)
  const twoPara = precheckText(['开头提出观点。', '结尾直接收束。'].join('\n\n'), { genre: 'argument' })
  assert.equal(twoPara.paragraphCount, 2); assert.ok(twoPara.warnings.some(w => /少于 3 个自然段/.test(w)))
  const unpaired = precheckText('他说：“这是没有收尾的引用。\n\n《未闭合的书名。')
  assert.ok(unpaired.warnings.some(w => /中文双引号“” 开 1 \/ 闭 0/.test(w))); assert.ok(unpaired.warnings.some(w => /书名号《》 开 1 \/ 闭 0/.test(w)))
  const manySentences = '守正不是守旧。'.repeat(30)
  const okLong = precheckText(manySentences)
  assert.equal(okLong.ok, true); assert.equal(okLong.warnings.some(w => /分句超过 150/.test(w)), false, '多个短句组成的长段不应被误报为未断句')
  const longClause = '这一分句故意不写标点一直延续下去看看预检能否识别超过一百五十字符仍未断句的情况'.repeat(5) + '。'
  const lc = precheckText(longClause)
  assert.ok(lc.warnings.some(w => /分句超过 150/.test(w)))
  const goodFirst = '所谓根系，并非静止的标本，它仿佛一张沉默的网，在黑暗里呼吸。'
  const goodLast = '总之，守住根脉并非拒绝春风，而是让每一次萌发都回应大地的脉搏。'
  const expo = precheckText([goodFirst, '根系把水分与无机盐输送到枝干，使叶片能够在阳光下完成有机物合成。', goodLast].join('\n\n'), { genre: 'shuomingwen' })
  assert.equal(expo.profile, 'expository'); assert.equal(expo.craft.applied, true); assert.ok(expo.craft.firstLiteraryCues >= 1); assert.ok(expo.craft.lastLiteraryCues >= 1)
  assert.equal(expo.warnings.some(w => /白描|经营引入/.test(w)), false)
  const flat = precheckText(['水是液体。', '水没有固定的形状，会随着容器的形状改变自己的外形。', '这就是水。'].join('\n\n'), { genre: 'expository' })
  assert.equal(flat.craft.firstLiteraryCues + flat.craft.firstRigorousCues, 0); assert.equal(flat.craft.lastLiteraryCues + flat.craft.lastRigorousCues, 0)
  assert.ok(flat.warnings.some(w => /首段.*白描/.test(w))); assert.ok(flat.warnings.some(w => /末尾段.*白描/.test(w)))
  const lit = precheckText([goodFirst, goodLast].join('\n\n'), { genre: 'sanwen' })
  assert.equal(lit.profile, 'literature'); assert.equal(lit.craft.applied, false)
})

test('评分统计工作簿：五维色阶+冻结筛选+原生柱状图（XML/缓存/锚点/数据源），回读不改数据', () => {
  const state = createWorkspaceState(fixedNow)
  const a = state.scoring.start({ title: '通用甲', passScore: 60 })
  assert.equal(state.scoring.score(a.sessionId, { title: '满分稿', scores: generalFull() }).current.total, 100)
  const weak = { evidence: { score: 22, evidence: '第1段：仅两则材料', deductionReason: '缺数据核对，扣8分' }, logic: { score: 14, evidence: '第2段：例子脱节', deductionReason: '论证跳跃，扣11分' }, language: { score: 12, evidence: '全文：一逗到底', deductionReason: '标点误用，扣8分' }, form: { score: 7, evidence: '全文：缺结尾', deductionReason: '结构不完整，扣8分' }, completeness: { score: 4, evidence: '全文：回应不全', deductionReason: '材料回应不全，扣6分' } }
  const weakResult = state.scoring.score(a.sessionId, { title: '待修订稿', scores: weak })
  assert.equal(weakResult.current.total, 59); assert.equal(weakResult.current.passed, false); assert.equal(weakResult.current.grade, '不合格')
  const b = state.scoring.start({ title: '议论文乙', genre: 'yilunwen', text: SOURCE })
  assert.equal(state.scoring.score(b.sessionId, { title: '得分稿', scores: argumentFull() }).current.total, 100)
  const built = buildScoringWorkbook(state, { settings: mergeSettings({}) }, fixedNow)
  assert.equal(built.ok, true); assert.deepEqual(built.sheets, ['评分规则', '综合统计', '五维评分记录', '五维分项明细', '创新评分记录', '数据质量记录'])
  const f = built.statistics.fiveDimension; assert.equal(f.attempts, 3); assert.equal(f.passedCount, 2); assert.equal(f.averageTotal, 86.33)
  assert.deepEqual(f.dimensionAverages.map(d => d.scorePercent), [91.1, 85.3, 86.7, 82.2, 80])
  assert.deepEqual(f.dimensionAverages.map(d => d.scorePercent), built.excelFeatures.chart.cachedPoints.map(p => p.scorePercent))
  assert.deepEqual(built.excelFeatures.conditionalFormatting.map(c => c.sheet), ['五维评分记录', '五维分项明细'])
  assert.deepEqual(built.excelFeatures.chart.source, { sheetName: '综合统计', categoryRange: 'B15:B19', valueRange: 'C15:C19' })
  assert.equal(built.excelFeatures.chart.anchorCell, 'J2'); assert.equal(built.excelFeatures.actualExcelOpened, false); assert.match(built.excelFeatures.note, /未在 Microsoft Excel\/WPS 中实机渲染验证/)
  const entries = readZip(built.buffer)
  for (const name of ['xl/charts/chart1.xml', 'xl/drawings/drawing1.xml', 'xl/drawings/_rels/drawing1.xml.rels', 'xl/worksheets/_rels/sheet2.xml.rels']) assert.ok(entries.has(name), name)
  assert.equal(entries.has('xl/worksheets/_rels/sheet1.xml.rels'), false)
  const sheet = n => entries.get('xl/worksheets/sheet' + n + '.xml').toString('utf8')
  assert.match(sheet(2), /<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/><\/sheetView>/)
  assert.match(sheet(2), /<autoFilter ref="A1:C\d+"\/>/)
  assert.match(sheet(2), /<\/sheetData><autoFilter[^>]+\/><mergeCells count="5">(?:<mergeCell ref="A\d+:A\d+"\/>)+<\/mergeCells><pageMargins[^>]+\/><drawing r:id="rId1"\/><\/worksheet>$/)
  assert.equal((sheet(2).match(/<drawing /g) || []).length, 1)
  assert.ok(!sheet(1).includes('<drawing ')); assert.ok(!sheet(3).includes('<drawing '))
  assert.ok(sheet(3).includes('<conditionalFormatting sqref="E2:E4"><cfRule type="colorScale" priority="1"><colorScale><cfvo type="num" val="0"/><cfvo type="num" val="60"/><cfvo type="num" val="100"/><color rgb="FFF8696B"/><color rgb="FFFFEB84"/><color rgb="FF63BE7B"/></colorScale></cfRule></conditionalFormatting>'))
  assert.ok(sheet(4).includes('<conditionalFormatting sqref="G2:G16">'))
  assert.ok(!sheet(5).includes('<conditionalFormatting')); assert.ok(!sheet(6).includes('<conditionalFormatting'))
  const styles = entries.get('xl/styles.xml').toString('utf8'); assert.ok(styles.includes('<dxfs count="4">')); assert.ok(styles.includes('<cellXfs count="4">'))
  const chart = entries.get('xl/charts/chart1.xml').toString('utf8')
  assert.ok(chart.includes('<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>')); assert.ok(chart.includes('<c:showVal val="1"/>'))
  assert.ok(chart.includes('<c:strRef><c:f>&apos;综合统计&apos;!$B$15:$B$19</c:f><c:strCache><c:ptCount val="5"/>'))
  assert.ok(chart.includes('<c:numRef><c:f>&apos;综合统计&apos;!$C$15:$C$19</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="5"/>'))
  for (const v of [91.1, 85.3, 86.7, 82.2, 80]) assert.ok(chart.includes('<c:v>' + v + '</c:v>'), 'cached ' + v)
  for (const label of ['真实性／证据·平均得分率%', '逻辑性·平均得分率%', '语言连贯性与标点·平均得分率%', '体例规范·平均得分率%', '资料完备性·平均得分率%']) assert.ok(chart.includes(label), label)
  assert.ok(chart.includes('<c:max val="100"/><c:min val="0"/>')); assert.ok(chart.includes('<c:tx><c:v>平均得分率%</c:v></c:tx>')); assert.ok(!chart.includes('<c:legend>'))
  const drawing = entries.get('xl/drawings/drawing1.xml').toString('utf8')
  assert.ok(drawing.includes('<xdr:from><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>19</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>22</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'))
  assert.ok(drawing.includes('r:id="rId1"'))
  assert.ok(entries.get('xl/worksheets/_rels/sheet2.xml.rels').toString('utf8').includes('Target="../drawings/drawing1.xml"'))
  assert.ok(entries.get('xl/drawings/_rels/drawing1.xml.rels').toString('utf8').includes('Target="../charts/chart1.xml"'))
  const types = entries.get('[Content_Types].xml').toString('utf8'); assert.ok(types.includes('/xl/drawings/drawing1.xml')); assert.ok(types.includes('/xl/charts/chart1.xml'))
  const back = readXlsxZip(entries); assert.equal(back.sheets.length, 6); assert.equal(back.sheets[1].name, '综合统计'); assert.equal(back.sheets[1].rows[0].slice(0, 3).join('|'), '评分系统|统计项|数值')
  assert.equal(back.sheets[2].rows.length, 4); assert.equal(back.sheets[3].rows.length, 16)
  const idxLogic = back.sheets[1].rows.findIndex(r => r[1] === '逻辑性·平均得分率%'); assert.equal(back.sheets[1].rows[idxLogic][2], '85.3')
  const noRecords = buildScoringWorkbook(createWorkspaceState(fixedNow), { settings: mergeSettings({}) }, fixedNow)
  assert.deepEqual(noRecords.excelFeatures.chart.cachedPoints.map(p => p.scorePercent), [null, null, null, null, null])
  const emptyChart = readZip(noRecords.buffer).get('xl/charts/chart1.xml').toString('utf8')
  assert.equal((emptyChart.match(/<c:ptCount val="0"\/>/g) || []).length, 2, '无记录时分类缓存与数值缓存都应为空序列')
  assert.equal(emptyChart.includes('<c:ptCount val="5"/>'), false, '不把空值写成 5 个 0 分数据点')
  assert.equal(emptyChart.includes('<c:pt idx='), false)
})

test('summarizeFiveRecords 跨分档：原始均分保留，同时给得分率供比较', () => {
  const state = createWorkspaceState(fixedNow)
  const s1 = state.scoring.start({ title: '通用' }); state.scoring.score(s1.sessionId, { scores: generalFull() })
  const s2 = state.scoring.start({ title: '说明', genre: 'shuomingwen' })
  const raw = {}; KEYS.forEach((k, i) => { const maxes = [32, 20, 22, 13, 13]; raw[k] = { score: maxes[i], evidence: '全文：相应位置有依据' } }); state.scoring.score(s2.sessionId, { scores: raw })
  const summary = summarizeFiveRecords([...state.scoring.sessions.values()].flatMap(s => s.records))
  const ev = summary.dimensionAverages.find(d => d.key === 'evidence')
  assert.equal(ev.label, '真实性／证据'); assert.equal(ev.max, 30); assert.equal(ev.average, 31, '原始均分=(30+32)/2=31，超过通用满分也应如实保留')
  assert.equal(ev.scorePercent, 100); assert.equal(ev.fullMarkRate, Math.round(31 / 30 * 10000) / 10000)
  assert.ok(ev.note.includes('跨档比较'))
})
