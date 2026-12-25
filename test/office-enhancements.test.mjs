// 0.4.2 Word 版式增强：通用/公文式/学术论文式预设、目录域、页眉页脚页码、摘要关键词及 OOXML 包结构静态自检。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildDocxFromMarkdown, DOCUMENT_PRESETS } from '../document-io.js'
import { readZip } from '../zip.js'
import { registerDocumentTool } from '../index.js'
import { mergeSettings } from '../settings.js'

/** 仅检查 XML 语法结构（标签成对、单根、无裸小于号）；不等同于 XSD 校验或 Office/WPS 实机渲染。 */
function assertWellFormedXml(xml, label) {
  const src = String(xml).replace(/^\uFEFF/, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const stack = []; let roots = 0;
  const re = /<([^>]+)>/g; let last = 0, m;
  while ((m = re.exec(src))) {
    const between = src.slice(last, m.index);
    if (between.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, '').includes('<')) assert.fail(label + '：文本中出现裸 <');
    last = re.lastIndex; const tag = m[1].trim();
    if (tag.startsWith('!')) continue;
    if (tag.startsWith('/')) { const name = tag.slice(1).trim(); const open = stack.pop(); assert.equal(name, open, label + '：闭合标签不匹配 ' + name + ' / ' + open); if (stack.length === 0) roots++; continue; }
    const selfClose = tag.endsWith('/'); const name = tag.replace(/\/$/, '').trim().split(/\s/)[0];
    assert.ok(name && !name.includes('<'), label + '：非法标签名 ' + name);
    if (stack.length === 0) { if (!selfClose) stack.push(name); else roots++; } else if (!selfClose) stack.push(name);
  }
  assert.equal(src.slice(last).replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, '').includes('<'), false, label + '：尾部出现裸 <');
  assert.deepEqual(stack, [], label + '：存在未闭合标签 ' + stack.join(',')); assert.equal(roots, 1, label + '：必须恰好一个根元素');
}
function assertDocxPackage(buffer, expected = {}) {
  const entries = readZip(buffer); const dec = (name) => entries.get(name).toString('utf8');
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml', 'docProps/core.xml']) assert.ok(entries.has(n), '缺少 OOXML 部件 ' + n);
  for (const [name, data] of entries) if (name.endsWith('.xml') || name.endsWith('.rels')) assertWellFormedXml(data.toString('utf8'), name);
  const rels = dec('word/_rels/document.xml.rels'); const targets = [...rels.matchAll(/<Relationship\b([^>]+)\/>/g)].map(m => m[1]);
  const ids = new Map();
  for (const a of targets) { const id = a.match(/\bId="([^"]+)"/)?.[1]; const target = a.match(/\bTarget="([^"]+)"/)?.[1]; const external = /TargetMode="External"/.test(a); assert.ok(id && target, '关系缺少 Id/Target'); assert.ok(!ids.has(id), '重复关系 Id ' + id); ids.set(id, target); if (!external) assert.ok(entries.has('word/' + target), '关系目标不存在 word/' + target); }
  const doc = dec('word/document.xml'); for (const m of doc.matchAll(/<w:(header|footer)Reference\b[^>]*r:id="([^"]+)"/g)) { assert.ok(ids.has(m[2]), '节引用 ' + m[1] + ' 的关系 ' + m[2] + ' 未定义'); }
  const ct = dec('[Content_Types].xml'); for (const m of ct.matchAll(/<Override\b[^>]*PartName="([^"]+)"/g)) assert.ok(entries.has(m[1].replace(/^\//, '')), '内容类型声明了不存在的部件 ' + m[1]);
  for (const [part, on] of [['word/header1.xml', 'header'], ['word/footer1.xml', 'footer'], ['word/settings.xml', 'settings']]) assert.equal(entries.has(part), Boolean(expected[on]), '部件存在性与预期不符：' + part);
  return { entries, doc, styles: dec('word/styles.xml'), rels, ids, text: (n) => entries.has(n) ? dec(n) : '' };
}

test('默认通用版式保持原行为：无目录域/页眉/页脚/设置部件，忽略摘要关键词并告警', () => {
  const built = buildDocxFromMarkdown('# 普通标题\n\n正文第一段。\n\n- 列表项', { abstract: '不应被排版', keywords: '甲,乙' });
  assert.equal(built.preset, 'general'); assert.deepEqual(built.features, { preset: 'general', presetLabel: '通用', tocField: false, pageNumberField: false, header: false, footer: false, abstract: false, keywords: false, directoryPageNumbersComputed: false });
  assert.equal(built.warnings.length, 1); assert.match(built.warnings[0], /abstract\/keywords.*general.*已忽略/);
  const pkg = assertDocxPackage(built.buffer, { header: false, footer: false, settings: false });
  assert.ok(!pkg.doc.includes('instrText')); assert.ok(!pkg.doc.includes('w:headerReference')); assert.ok(!pkg.entries.has('word/settings.xml'));
  assert.match(pkg.text('docProps/core.xml'), /普通标题/); assert.match(pkg.text('word/document.xml'), /正文第一段。/);
  assert.equal(built.stats.paragraphs, 1); assert.equal(built.stats.listItems, 1);
});

test('公文式预设：仿宋三号/固定行距/公文页边距、标题小标宋与分级黑体楷体、页眉与区间页码', () => {
  const built = buildDocxFromMarkdown('# 关于开展年度质量自查的通知\n\n## 一、总体要求\n\n### （一）工作目标\n\n各单位要对照清单逐项核查。', { preset: 'OFFICIAL ', headerText: '某某单位文件', footerText: '内部资料', toc: true });
  assert.equal(built.preset, 'official'); assert.deepEqual(built.features, { preset: 'official', presetLabel: '公文式', tocField: true, pageNumberField: true, header: true, footer: true, abstract: false, keywords: false, directoryPageNumbersComputed: false });
  assert.equal(built.warnings.length, 2); assert.ok(built.warnings.some(w => /目录与页码为 Word 域/.test(w))); assert.ok(built.warnings.some(w => /方正小标宋简体.*仿宋.*未实机渲染核对/.test(w)));
  const pkg = assertDocxPackage(built.buffer, { header: true, footer: true, settings: true }); const st = pkg.styles;
  assert.ok(st.includes('<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="仿宋"/><w:sz w:val="32"/>'), '正文仿宋三号');
  assert.ok(st.includes('w:eastAsia="方正小标宋简体"') && st.includes('<w:sz w:val="44"/>'), '大标题小标宋二号');
  assert.match(st, /<w:style [^>]*w:styleId="Heading1"[^>]*>[\s\S]*?eastAsia="黑体"/);
  assert.match(st, /<w:style [^>]*w:styleId="Heading2"[^>]*>[\s\S]*?eastAsia="楷体"/);
  assert.match(st, /<w:style [^>]*w:styleId="Heading3"[^>]*>[\s\S]*?eastAsia="仿宋"[\s\S]*?<w:b\/>/);
  assert.ok(st.includes('w:line="560" w:lineRule="exact"')); assert.ok(st.includes('w:firstLineChars="200"'));
  assert.match(pkg.doc, /<w:pgMar w:top="2098" w:right="1474" w:bottom="1984" w:left="1587" w:header="851" w:footer="1247" w:gutter="0"\/>/);
  assert.ok(pkg.doc.includes('<w:updateFields w:val="true"/>'.replace('<w:updateFields', '<w:updateFields')) || pkg.entries.has('word/settings.xml'));
  assert.match(pkg.text('word/settings.xml'), /<w:updateFields w:val="true"\/>/);
  assert.match(pkg.doc, /<w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u <\/w:instrText>/);
  assert.ok(pkg.doc.includes('请在 Word 中更新域'));
  const hdr = pkg.text('word/header1.xml'), ftr = pkg.text('word/footer1.xml');
  assert.match(hdr, /<w:hdr [^>]*>.*<w:jc w:val="center"\/>.*某某单位文件/); assert.ok(!hdr.includes('PAGE'));
  assert.match(ftr, /内部资料.*<w:t xml:space="preserve">— <\/w:t>.*<w:instrText xml:space="preserve"> PAGE <\/w:instrText>.*<w:t>1<\/w:t>.*<w:t xml:space="preserve"> —<\/w:t>/);
  const ct = pkg.entries.get('[Content_Types].xml').toString('utf8'); assert.match(ct, /PartName="\/word\/header1.xml"[^>]*header\+/); assert.match(ct, /PartName="\/word\/footer1.xml"[^>]*footer\+/); assert.match(ct, /PartName="\/word\/settings.xml"[^>]*settings\+/);
  assert.ok(!built.warnings.some(w => /abstract\/keywords/.test(w)), '未传摘要关键词不应出现忽略告警');
});

test('学术论文式预设：摘要/关键词排在目录之前，分页眉与“第 N 页”页脚，可关闭页码且页码关闭不影响目录', () => {
  const md = '# 城市叙事研究\n\n## 一、引言\n\n正文。\n\n## 参考文献\n\n- 文献甲';
  const built = buildDocxFromMarkdown(md, { preset: 'academic', toc: true, headerText: '硕士学位论文', footerText: '作者：某某', abstract: '本文讨论城市叙事的结构。', keywords: ['文学', '叙事', '文本'] });
  assert.equal(built.preset, 'academic'); assert.deepEqual(built.features, { preset: 'academic', presetLabel: '学术论文式', tocField: true, pageNumberField: true, header: true, footer: true, abstract: true, keywords: true, directoryPageNumbersComputed: false });
  assert.equal(built.warnings.length, 2); assert.ok(built.warnings.some(w => /目录与页码为 Word 域/.test(w))); assert.ok(built.warnings.some(w => /黑体、宋体.*未实机渲染核对/.test(w)));
  const pkg = assertDocxPackage(built.buffer, { header: true, footer: true, settings: true }); const doc = pkg.doc;
  const pos = (needle) => { const i = doc.indexOf(needle); assert.ok(i >= 0, '未找到 ' + needle); return i; };
  const order = ['城市叙事研究', '摘要：', '本文讨论城市叙事的结构。', '关键词：', '文学；叙事；文本', '目  录', ' TOC ', '一、引言', '正文。', '参考文献', '文献甲'].map(pos);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], '文档顺序错误：' + i);
  assert.ok(pkg.styles.includes('w:eastAsia="宋体"') && pkg.styles.includes('w:line="360" w:lineRule="auto"'));
  assert.ok(pkg.styles.includes('w:firstLineChars="200"'));
  assert.match(pkg.text('word/header1.xml'), /硕士学位论文/); assert.match(pkg.text('word/footer1.xml'), /作者：某某.*第 <\/w:t>.* PAGE .*<w:t>1<\/w:t>.* 页/);
  const noPage = buildDocxFromMarkdown(md, { preset: 'academic', headerText: '', footerText: '', toc: true, pageNumber: false });
  assert.equal(noPage.features.pageNumberField, false); assert.equal(noPage.features.footer, false); assert.equal(noPage.features.tocField, true); assert.equal(noPage.features.abstract, false); assert.equal(noPage.features.keywords, false);
  assert.equal(noPage.warnings.length, 2, '目录域提示 + 学术字体提示'); const pkg2 = assertDocxPackage(noPage.buffer, { header: false, footer: false, settings: true });
  assert.ok(!pkg2.doc.includes('w:footerReference')); assert.ok(!pkg2.doc.includes('摘要：')); assert.ok(pkg2.doc.includes(' TOC '));
});

test('可选版式开关：通用预设可显式加目录/页眉/页脚/页码；非法预设名拒绝且不静默回退', () => {
  const built = buildDocxFromMarkdown('# 自定义版式\n\n正文。', { preset: 'general', toc: true, headerText: '页眉 <测试> & 检查', footerText: '页脚', pageNumber: true });
  assert.equal(built.features.header, true); assert.equal(built.features.footer, true); assert.equal(built.features.pageNumberField, true); assert.equal(built.features.tocField, true);
  assert.equal(built.warnings.length, 1, '只有目录域提示'); assert.match(built.warnings[0], /目录与页码为 Word 域/);
  const pkg = assertDocxPackage(built.buffer, { header: true, footer: true, settings: true });
  assert.match(pkg.text('word/header1.xml'), /页眉 &lt;测试&gt; &amp; 检查/); assert.match(pkg.text('word/footer1.xml'), /页脚.* PAGE /);
  assert.ok(pkg.doc.includes('w:footerReference') && pkg.doc.includes('w:headerReference'));
  assert.throws(() => buildDocxFromMarkdown('正文', { preset: 'gongwen' }), /不支持的 Word 版式预设：gongwen/);
  assert.deepEqual(Object.keys(DOCUMENT_PRESETS), ['general', 'official', 'academic']);
});

test('literature_document 工具透传版式参数并实际落盘，冻结/回滚校验路径不受影响', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-literature-docx-')); try {
    const tools = new Map(); registerDocumentTool({ tools: { register(t) { tools.set(t.name, t) } } }, () => mergeSettings({ writing: { generationMode: 'single' } }));
    const tool = tools.get('literature_document'); assert.ok(tool); const schema = tool.parameters; assert.deepEqual(schema.properties.preset.enum, ['general', 'official', 'academic']);
    for (const key of ['toc', 'headerText', 'footerText', 'pageNumber', 'abstract', 'keywords']) assert.ok(schema.properties[key], '缺少参数定义 ' + key);
    const out = join(dir, '公文落盘测试.docx');
    const exec = { agent: { session: { cwd: dir }, ctx: { get(key) { return key === 'workingDirectory' ? { get: () => dir } : undefined } } } };
    const res = await tool.execute({ content: '# 关于测试的通知\n\n各单位：现开展版式落盘测试。', outputPath: '公文落盘测试.docx', preset: 'official', toc: true, headerText: '某某单位文件', footerText: '内部资料', keywords: '应忽略' }, exec);
    assert.equal(res.ok, true, res.error); assert.equal(res.preset, 'official'); assert.equal(res.features.tocField, true); assert.equal(res.features.pageNumberField, true); assert.equal(res.features.keywords, false);
    assert.ok(res.warnings.some(w => /目录与页码为 Word 域/.test(w))); assert.ok(res.warnings.some(w => /abstract\/keywords.*official.*已忽略/.test(w)));
    const bytes = await readFile(out); assert.equal(bytes.length, res.output.bytes);
    const pkg = assertDocxPackage(bytes, { header: true, footer: true, settings: true }); assert.match(pkg.doc, /关于测试的通知/); assert.match(pkg.doc, /各单位：现开展版式落盘测试。/);
    assert.equal(res.compatibility.status !== 'fail' || res.warnings.some(w => /静态兼容性预检未完全通过/.test(w)), true);
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); }
});
