import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { apply, HELP_TEXT } from '../index.js'
import { readZip } from '../zip.js'
import { readTableFile } from '../table-io.js'

const TEST_STORE_DIR = join(tmpdir(), 'dsh-literature-defaults-' + process.pid + '-' + Date.now());
process.env.DSH_LITERATURE_SESSIONS_FILE = join(TEST_STORE_DIR, 'sessions.json');
process.on('exit', () => { try { rmSync(TEST_STORE_DIR, { recursive: true, force: true }); } catch {} });
const sha = (data) => createHash('sha256').update(data).digest('hex');

function mount(config = {}) {
  const tools = new Map();
  const commands = [];
  const ctx = {
    skills: { registerProvider(fn) { this.provider = fn; } },
    tools: { register(tool) { tools.set(tool.name, tool); return () => {}; } },
    inject(deps, cb) { if (deps.includes('commands')) cb({ commands: { register(c) { commands.push(c); } } }); },
    logger() { return { info() {}, warn() {}, error() {} }; },
    on() {}, effect() {},
  };
  apply(ctx, config);
  return { tools, commands };
}

function sessionExec(cwd) {
  return { agent: { session: { cwd }, ctx: { get(name) { return name === 'workingDirectory' ? { get: (session) => session.cwd } : undefined; } } } };
}

async function docXml(path) {
  const zip = await readZip(await readFile(path));
  const entry = zip.get('word/document.xml');
  assert.ok(entry, 'DOCX 应包含 word/document.xml');
  return entry.toString('utf8');
}

test('literature_table：本地输入默认导出 Excel，同名避让，读取与转换不改原件', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-default-table-'));
  try {
    const m = mount();
    const table = m.tools.get('literature_table');
    const exec = sessionExec(tmp);
    const input = join(tmp, '原始数据.csv');
    const raw = '姓名,部门,编号\n 张三 ,办公室,00123\n李四,综合科,0007\n,, \n王五,宣传科,10000000000000000001\n';
    await writeFile(input, '\ufeff' + raw, 'utf8');
    const inputHash = sha(await readFile(input));
    const read = await table.execute({ action: 'read', inputPath: '原始数据.csv' }, exec);
    assert.equal(read.ok, true, read.error);
    assert.equal(read.output, undefined);
    assert.deepEqual(await readdir(tmp), ['原始数据.csv']);
    const first = await table.execute({ action: 'organize', inputPath: '原始数据.csv' }, exec);
    assert.equal(first.ok, true, first.error);
    const out1 = join(tmp, '原始数据-整理.xlsx');
    assert.equal(first.output.format, 'xlsx');
    assert.equal(first.output.path, out1);
    assert.equal(first.output.defaulted, true);
    assert.equal(first.output.overwritten, false);
    assert.equal(first.output.bytes, (await readFile(out1)).length);
    const bytes1 = await readFile(out1);
    const back1 = await readTableFile(out1);
    assert.deepEqual(back1.tables[0].rows, first.rows);
    assert.equal(back1.tables[0].rows[1][0], '张三');
    assert.equal(sha(await readFile(input)), inputHash);
    const second = await table.execute({ action: 'organize', inputPath: '原始数据.csv' }, exec);
    const out2 = join(tmp, '原始数据-整理-2.xlsx');
    assert.equal(second.output.path, out2);
    assert.equal(second.output.defaulted, true);
    assert.equal(second.output.overwritten, false);
    assert.equal(existsSync(out2), true);
    assert.equal(sha(await readFile(out1)), sha(bytes1));
    assert.deepEqual((await readTableFile(out2)).tables[0].rows, second.rows);
    const third = await table.execute({ action: 'organize', inputPath: '原始数据.csv' }, exec);
    assert.equal(third.output.path, join(tmp, '原始数据-整理-3.xlsx'));
    const converted = await table.execute({ action: 'convert', inputPath: '原始数据.csv' }, exec);
    const convOut = join(tmp, '原始数据-转换.xlsx');
    assert.equal(converted.ok, true, converted.error);
    assert.equal(converted.output.format, 'xlsx');
    assert.equal(converted.output.path, convOut);
    assert.equal(converted.output.defaulted, true);
    const convBack = await readTableFile(convOut);
    assert.deepEqual(convBack.tables[0].rows, converted.rows);
    assert.equal(convBack.tables[0].rows[1][0], ' 张三 ');
    const converted2 = await table.execute({ action: 'convert', inputPath: '原始数据.csv' }, exec);
    assert.equal(converted2.output.path, join(tmp, '原始数据-转换-2.xlsx'));
    assert.equal(sha(await readFile(input)), inputHash);
    const names = await readdir(tmp);
    assert.equal(names.filter((n) => n.includes('.bak-')).length, 0);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});

test('literature_table：粘贴表格默认写到会话 output；相对路径基于会话目录', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-pasted-'));
  try {
    const m = mount();
    const table = m.tools.get('literature_table');
    const exec = sessionExec(tmp);
    const md = ['| 姓名 | 备注 |', '| --- | --- |', '| 张三 | 先进 |', '| 李四 |  |'].join('\n');
    const read = await table.execute({ action: 'read', markdown: md }, exec);
    assert.equal(read.ok, true, read.error);
    assert.equal(existsSync(join(tmp, 'output')), false);
    const a = await table.execute({ action: 'organize', markdown: md }, exec);
    const out1 = join(tmp, 'output', '整理结果.xlsx');
    assert.equal(a.ok, true, a.error);
    assert.equal(a.output.format, 'xlsx');
    assert.equal(a.output.path, out1);
    assert.equal(a.output.defaulted, true);
    assert.equal(a.output.overwritten, false);
    assert.equal(existsSync(out1), true);
    const bytes1 = await readFile(out1);
    assert.deepEqual((await readTableFile(out1)).tables[0].rows, a.rows);
    const b = await table.execute({ action: 'organize', markdown: md }, exec);
    assert.equal(b.output.path, join(tmp, 'output', '整理结果-2.xlsx'));
    assert.equal(sha(await readFile(out1)), sha(bytes1));
    const conv = await table.execute({ action: 'convert', markdown: md }, exec);
    assert.equal(conv.output.path, join(tmp, 'output', '转换结果.xlsx'));
    assert.equal(existsSync(conv.output.path), true);
    const sub = await table.execute({ action: 'organize', markdown: md, outputDir: '自定义目录', inputPath: 'ignored-when-pasted.md' }, exec);
    assert.equal(sub.ok, true, sub.error);
    assert.equal(sub.output.path, join(tmp, '自定义目录', '整理结果.xlsx'));
    assert.equal(existsSync(sub.output.path), true);
    const csvPath = '相对/输入.csv';
    await writeFile(join(tmp, '本地.csv'), '甲,乙\n1,2\n', 'utf8');
    const relOrganize = await table.execute({ action: 'organize', inputPath: '本地.csv' }, exec);
    assert.equal(relOrganize.ok, true, relOrganize.error);
    assert.equal(relOrganize.output.path, join(tmp, '本地-整理.xlsx'));
    const relOutputDir = await table.execute({ action: 'organize', inputPath: '本地.csv', outputDir: '另存' }, exec);
    assert.equal(relOutputDir.output.path, join(tmp, '另存', '本地-整理.xlsx'));
    assert.equal(existsSync(relOrganize.output.path), true);
    assert.equal(existsSync(join(tmp, '本地.csv')), true);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});

test('literature_document：默认导出 Word 到会话 output，同名自动编号且旧稿不变', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-default-doc-'));
  try {
    const m = mount();
    const doc = m.tools.get('literature_document');
    const exec = sessionExec(tmp);
    const body = ['# 社区治理调研报告', '', '## 一、基本情况', '', '本报告依据**已核实**材料撰写。', '', '| 项目 | 数量 |', '| --- | --- |', '| 社区 | 3 |'].join('\n');
    const a = await doc.execute({ content: body }, exec);
    assert.equal(a.ok, true, a.error);
    const out1 = join(tmp, 'output', '社区治理调研报告.docx');
    assert.equal(a.output.path, out1);
    assert.equal(a.output.format, 'docx');
    assert.equal(a.output.defaulted, true);
    assert.equal(a.output.overwritten, false);
    assert.equal(a.output.backupPath, undefined);
    assert.equal(a.title, '社区治理调研报告');
    assert.equal(a.layout, 'portrait');
    assert.equal(a.stats.headings, 2);
    assert.equal(a.stats.paragraphs, 1);
    assert.equal(a.stats.tables, 1);
    assert.equal(a.stats.tableRows, 2);
    const bytes1 = await readFile(out1);
    assert.equal(a.output.bytes, bytes1.length);
    const xml1 = await docXml(out1);
    assert.ok(xml1.includes('<w:pStyle w:val="Heading1"/>'));
    assert.ok(xml1.includes('<w:pStyle w:val="Heading2"/>'));
    assert.ok(xml1.includes('社区治理调研报告'));
    assert.ok(xml1.includes('已核实'));
    assert.ok(xml1.includes('<w:tbl>'));
    assert.ok(xml1.includes('本报告依据'));
    const parsed = await readTableFile(out1);
    assert.deepEqual(parsed.tables[0].rows, [['项目', '数量'], ['社区', '3']]);
    const view = doc.output.render({}, a);
    assert.ok(view[0].text.includes('已生成 Word 文档'));
    assert.ok(view[0].text.includes(out1));
    const b = await doc.execute({ content: body }, exec);
    const out2 = join(tmp, 'output', '社区治理调研报告-2.docx');
    assert.equal(b.ok, true, b.error);
    assert.equal(b.output.path, out2);
    assert.equal(b.output.defaulted, true);
    assert.equal(b.output.overwritten, false);
    assert.equal(existsSync(out2), true);
    assert.equal(sha(await readFile(out1)), sha(bytes1));
    assert.deepEqual((await readTableFile(out2)).tables[0].rows, [['项目', '数量'], ['社区', '3']]);
    const titled = await doc.execute({ content: '第二篇报告正文。', title: '第二篇报告标题', fileName: '第二篇报告.docx' }, exec);
    assert.equal(titled.ok, true, titled.error);
    const out3 = join(tmp, 'output', '第二篇报告.docx');
    assert.equal(titled.output.path, out3);
    const xml3 = await docXml(out3);
    assert.ok(xml3.includes('<w:pStyle w:val="Title"/>'));
    assert.ok(xml3.includes('第二篇报告标题'), 'title 渲染为文档内 Title 段落');
    assert.equal(basename(out3), '第二篇报告.docx', '显式 fileName 优先于 title 作为文件名');
    assert.ok(xml3.includes('第二篇报告正文。'));
    assert.equal(existsSync(out3), true);
    const weird = await doc.execute({ content: '纯文本正文。', title: '报告:甲/乙*?', outputDir: '交付文件' }, exec);
    assert.equal(weird.ok, true, weird.error);
    const out4 = join(tmp, '交付文件', '报告 甲 乙.docx');
    assert.equal(weird.output.path, out4);
    for (const bad of '<>:"/\\|?*') assert.equal(basename(out4).includes(bad), false);
    assert.ok((await docXml(out4)).includes('纯文本正文。'));
    const fallback = await doc.execute({ content: '回退目录正文。', outputDir: '回退' }, exec);
    assert.equal(fallback.ok, true, fallback.error);
    assert.equal(fallback.output.path, join(tmp, '回退', '文书成果.docx'));
    assert.equal(fallback.title, '未命名文书');
    assert.equal(existsSync(fallback.output.path), true);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});

test('literature_document：显式 outputPath 冲突保护，仅在确认后备份覆盖；非法请求不写文件', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lit-explicit-doc-'));
  try {
    const m = mount();
    const doc = m.tools.get('literature_document');
    const exec = sessionExec(tmp);
    const explicit = join(tmp, '交付', '定稿.docx');
    const first = await doc.execute({ content: '第一版正文。', outputPath: '交付/定稿.docx' }, exec);
    assert.equal(first.ok, true, first.error);
    assert.equal(first.output.path, explicit);
    assert.equal(first.output.defaulted, undefined);
    assert.equal(first.output.overwritten, false);
    const bytes1 = await readFile(explicit);
    assert.ok((await docXml(explicit)).includes('第一版正文。'));
    const conflict = await doc.execute({ content: '覆盖正文。', outputPath: '交付/定稿.docx' }, exec);
    assert.equal(conflict.ok, false);
    assert.ok(conflict.error.includes('输出文件已存在'));
    assert.equal(sha(await readFile(explicit)), sha(bytes1));
    assert.deepEqual(await readdir(dirname(explicit)), ['定稿.docx']);
    const overwritten = await doc.execute({ content: '覆盖正文。', outputPath: '交付/定稿.docx', allowOverwrite: true }, exec);
    assert.equal(overwritten.ok, true, overwritten.error);
    assert.equal(overwritten.output.path, explicit);
    assert.equal(overwritten.output.defaulted, undefined);
    assert.equal(overwritten.output.overwritten, true);
    assert.ok(overwritten.output.backupPath.startsWith(explicit + '.bak-'));
    assert.equal(existsSync(overwritten.output.backupPath), true);
    assert.equal(sha(await readFile(overwritten.output.backupPath)), sha(bytes1));
    const xmlNew = await docXml(explicit);
    assert.ok(xmlNew.includes('覆盖正文。'));
    assert.equal(xmlNew.includes('第一版正文。'), false);
    const names = await readdir(dirname(explicit));
    assert.equal(names.length, 2);
    const md = await doc.execute({ content: '正文', outputPath: '报告.md' }, exec);
    assert.equal(md.ok, false);
    assert.ok(md.error.includes('只导出 Word'));
    assert.equal(existsSync(join(tmp, '报告.md')), false);
    const noExt = await doc.execute({ content: '正文', outputPath: '报告' }, exec);
    assert.equal(noExt.ok, false);
    assert.ok(noExt.error.includes('只导出 Word'));
    assert.equal(existsSync(join(tmp, '报告')), false);
    const empty = await doc.execute({ content: '   \n  ' }, exec);
    assert.equal(empty.ok, false);
    assert.ok(empty.error.includes('文档正文为空'));
    assert.ok(doc.output.render({}, empty)[0].text.includes('文档正文为空'));
    assert.equal(existsSync(join(tmp, 'output')), false);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});

test('默认输出约定注入协议、帮助与工具描述：用户显式指定优先', async () => {
  const m = mount({ autoDetect: true, autoExecute: true });
  const run = m.tools.get('literature_run');
  const task = await run.execute({ task: '写一篇关于社区治理的通知' });
  assert.equal(task.mode, 'task');
  for (const phrase of ['literature_document', '默认', 'Word', 'Excel', '用户明确指定', '不调用 Word 导出']) assert.ok(task.protocol.includes(phrase), 'task protocol 包含 ' + phrase);
  const report = await run.execute({ task: '生成本轮撰写报告', mode: 'report' });
  assert.equal(report.mode, 'report');
  assert.ok(report.protocol.includes('literature_document'));
  assert.ok(report.protocol.includes('Word'));
  assert.ok(report.protocol.includes('output/'));
  const table = await run.execute({ task: '整理表格', mode: 'table' });
  assert.equal(table.mode, 'table');
  assert.ok(table.protocol.includes('Excel'));
  assert.ok(table.protocol.includes('outputPath'));
  assert.ok(table.protocol.includes('-2/-3'));
  for (const phrase of ['默认输出格式', 'literature_document', 'Excel', 'Word']) assert.ok(HELP_TEXT.includes(phrase), 'HELP_TEXT 包含 ' + phrase);
  const doc = m.tools.get('literature_document');
  assert.ok(doc.description.includes('Word'));
  assert.ok(doc.description.includes('不覆盖已有文件') || doc.parameters.description.includes('默认'));
  assert.ok(m.tools.get('literature_table').description.includes('Excel'));
  assert.ok(m.tools.get('literature_table').description.includes('默认'));
});
