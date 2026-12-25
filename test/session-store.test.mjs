// 0.4.2 会话持久化：落盘回读、损坏备份、版本/重复容错、上限淘汰、并发与失败自检。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname } from 'node:path'
import { SessionStore, attachSessionPersistence, listSessionHistory, pruneSessions, SESSION_STORE_KINDS } from '../session-store.js'
import { createWorkspaceState, registerExtendedTools } from '../workspace-tools.js'
import { mergeSettings } from '../settings.js'

async function withDir(fn) { const dir = await mkdtemp(join(tmpdir(), 'dsh-literature-store-')); try { await fn(dir) } finally { await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) } }
const fixedNow = () => new Date('2026-03-04T05:06:07.000Z')
function fullScores(max = { evidence: 30, logic: 25, language: 20, form: 15, completeness: 10 }, quote = '') { const detail = { evidence: '引用原始材料并逐条标注出处', logic: '分论点与论据一一对应', language: '语句连贯，标点使用规范', form: '标题、段落与文体格式规范', completeness: '资料、对象与边界说明齐全' }; return Object.fromEntries(Object.entries(max).map(([key, score]) => [key, { score, evidence: '全文：' + detail[key], ...(quote ? { quote } : {}) }])) }
const ARGUMENT_MAX = { evidence: 34, logic: 28, language: 16, form: 12, completeness: 10 };
const EXPOSITORY_MAX = { evidence: 32, logic: 20, language: 22, form: 13, completeness: 13 };
function candidate(thesis, angle) { return { thesis, angle, difference: '由现象描述转为机制分析', evidenceNeeded: '原始记录与访谈', boundary: '不编造事实', risks: '可能超出材料范围', changedDimensions: ['机制'], scores: { topic: 5, audience: 5, purpose: 5, genre: 5, evidence: 5, compliance: 5, innovation: 5 } } }
const fullReport = () => Array.from({ length: 10 }, (_, i) => ({ seq: i + 1, score: 10, evidence: '报表第' + (i + 1) + '项核对记录' }))

test('三类会话落盘后回读：记录、分文体档位、历史与创新明细保留，重启后可继续评分', async () => withDir(async (dir) => {
  const filePath = join(dir, 'sessions.json');
  const s1 = createWorkspaceState(fixedNow, { persist: true, filePath });
  assert.equal(s1.sessionPersistence.loaded, false);
  const secDraft = '隐私正文：仅保存在会话里，绝不能出现在历史摘要列表。';
  const sc = s1.scoring.start({ title: '五维测试', genre: 'yilunwen', text: '原文含引文“实践是检验真理的唯一标准”。', passScore: 60 });
  const scored1 = s1.scoring.score(sc.sessionId, { title: '首轮', scores: fullScores(), redlines: [] });
  assert.equal(scored1.ok, false, '传原文却没有逐字引文时审计应拒绝，不能混过');
  const withQuotes = fullScores(ARGUMENT_MAX, '实践是检验真理的唯一标准');
  const okScore = s1.scoring.score(sc.sessionId, { title: '首轮', scores: withQuotes, redlines: [] });
  assert.equal(okScore.ok, true, JSON.stringify(okScore.errors || okScore));
  const inv = s1.innovation.start({ task: '测试创新任务', settings: mergeSettings({ writing: { generationMode: 'module' } }) });
  const sub = s1.innovation.submitRound(inv.sessionId, [candidate('候选甲', '机制切入'), candidate('候选乙', '流程再造'), candidate('候选丙', '对象转换')]);
  assert.equal(sub.state, 'awaiting_selection');
  s1.innovation.select(inv.sessionId, { choiceIndex: 1 });
  s1.innovation.recordRollback(inv.sessionId, { verdict: 'green', total: 90, dimensions: [{ key: 'theme', label: '主题', score: 90 }], redlineTriggers: [], warnings: [] });
  const fin = s1.innovation.finalize(inv.sessionId, secDraft);
  assert.equal(fin.ok, true); assert.match(fin.finalMarkdown, /隐私正文/);
  const dq = s1.data.start({ settings: mergeSettings({ infoData: { enabled: true } }) });
  const dr = s1.data.score(dq.sessionId, { results: [{ dataType: 'report', scores: fullReport() }] });
  assert.equal(dr.ok, true, JSON.stringify(dr));
  const saved = await s1.save();
  assert.equal(saved.ok, true, saved.error); assert.ok(existsSync(filePath));
  const raw = JSON.parse(await readFile(filePath, 'utf8'));
  assert.equal(raw.version, 1); assert.ok(Date.parse(raw.savedAt) > 0);
  assert.deepEqual(SESSION_STORE_KINDS.map(k => raw.sessions[k].length), [1, 1, 1]);
  assert.equal(raw.sessions.scoring[0].profile, 'argument');
  assert.equal(raw.sessions.scoring[0].records.length, 1);
  assert.equal(raw.sessions.scoring[0].records[0].dimensions.length, 5);
  assert.equal(raw.sessions.scoring[0].sourceText, '原文含引文“实践是检验真理的唯一标准”。');
  assert.equal(raw.sessions.innovation[0].candidateHistory.length, 3);
  assert.equal(raw.sessions.innovation[0].rollbackHistory.length, 1);
  assert.equal(raw.sessions.data[0].attempts.length, 1);
  assert.deepEqual(await readdir(dir), ['sessions.json'], '成功写入后不遗留临时文件或备份');

  const s2 = createWorkspaceState(fixedNow, { persist: true, filePath });
  assert.equal(s2.sessionPersistence.loaded, true); assert.deepEqual(s2.sessionPersistence.warnings, []);
  assert.deepEqual(SESSION_STORE_KINDS.map(k => s2.sessionPersistence.counts[k]), [1, 1, 1]);
  assert.equal(s2.scoring.stats(sc.sessionId).latestTotal, 100);
  assert.equal(s2.scoring.get(sc.sessionId).profile, 'argument');
  assert.equal(s2.innovation.get(inv.sessionId).state, 'delivered');
  assert.equal(s2.innovation.get(inv.sessionId).candidateHistory.length, 3);
  assert.equal(s2.data.get(dq.sessionId).attempts.length, 1);
  const hist = listSessionHistory(s2); assert.equal(hist.length, 3);
  assert.deepEqual(hist.map(r => r.kind).sort(), ['data', 'innovation', 'scoring']);
  const serialized = JSON.stringify(hist); assert.ok(!serialized.includes(secDraft), '历史摘要不得回显正文'); assert.ok(!serialized.includes('实践是检验真理的唯一标准'), '历史摘要不得回显评分原文');
  assert.equal(hist.find(r => r.kind === 'scoring').attempts, 1);
  assert.equal(hist.find(r => r.kind === 'scoring').genre, 'yilunwen');
  const scored2 = s2.scoring.score(sc.sessionId, { title: '重启后二评', scores: fullScores(ARGUMENT_MAX, '实践是检验真理的唯一标准') });
  assert.equal(scored2.ok, true, JSON.stringify(scored2.errors || scored2)); assert.equal(scored2.attemptsUsed, 2);
  assert.equal((await s2.save()).ok, true);
  const s3 = createWorkspaceState(fixedNow, { persist: true, filePath });
  assert.equal(s3.scoring.stats(sc.sessionId).attempts, 2);
  assert.equal(s3.scoring.get(sc.sessionId).records[1].title, '重启后二评');
}))

test('损坏或结构不符的文件：按空会话启动、保留原文件，首次成功保存前只备份一次', async () => withDir(async (dir) => {
  const brokenPath = join(dir, 'broken.json'); const corrupt = '{ this is not json'; await writeFile(brokenPath, corrupt, 'utf8');
  const s1 = createWorkspaceState(fixedNow, { persist: true, filePath: brokenPath });
  assert.equal(s1.sessionPersistence.loaded, false); assert.match(s1.sessionPersistence.error, /解析失败/); assert.match(s1.sessionPersistence.warnings[0], /原文件保留/);
  assert.ok((await readFile(brokenPath, 'utf8')) === corrupt, '加载失败不得触碰原文件');
  const saved = await s1.save(); assert.equal(saved.ok, true, saved.error);
  const files1 = (await readdir(dir)).filter(n => n.includes('.corrupt-')).sort();
  assert.equal(files1.length, 1); assert.ok(files1[0].endsWith('.bak'));
  assert.equal(await readFile(join(dir, files1[0]), 'utf8'), corrupt, '备份必须是损坏的原内容');
  assert.equal(JSON.parse(await readFile(brokenPath, 'utf8')).version, 1);
  assert.equal((await s1.save()).ok, true);
  assert.equal((await readdir(dir)).filter(n => n.includes('.corrupt-')).length, 1, '同一实例多次保存不重复备份');
  const shapePath = join(dir, 'shape.json'); const shapeRaw = '{"version":1,"sessions":"oops"}'; await writeFile(shapePath, shapeRaw, 'utf8');
  const shapeStore = new SessionStore({ filePath: shapePath }); const info = shapeStore.load();
  assert.equal(info.loaded, false); assert.match(info.error, /格式不符/);
  assert.equal((await shapeStore.save({ scoring: [], innovation: [], data: [] })).ok, true);
  const backups = (await readdir(dir)).filter(n => n.startsWith('shape.json.corrupt-'));
  assert.equal(backups.length, 1); assert.equal(await readFile(join(dir, backups[0]), 'utf8'), shapeRaw);
}))

test('版本不符与重复/畸形记录：尽量兼容、告警并只载入合法项', async () => withDir(async (dir) => {
  const filePath = join(dir, 'tolerant.json');
  const raw = { version: 99, savedAt: '2026-01-01T00:00:00.000Z', sessions: { scoring: [{ id: 'sc-a', createdAt: '2026-03-01T00:00:00.000Z' }, { id: 'sc-a', createdAt: '2026-03-02T00:00:00.000Z' }, { noId: true }, null], data: [{ id: 'dq-a' }, { id: 'dq-a' }, { id: '' }], innovation: 'not-an-array' } };
  await writeFile(filePath, JSON.stringify(raw), 'utf8');
  const state = createWorkspaceState(fixedNow, { persist: true, filePath });
  const info = state.sessionPersistence; assert.equal(info.loaded, true); assert.equal(info.savedAt, raw.savedAt);
  assert.ok(info.warnings.some(w => /版本为 99/.test(w)));
  assert.ok(info.warnings.some(w => /scoring.*忽略了 3 条/.test(w)));
  assert.ok(info.warnings.some(w => /data.*忽略了 2 条/.test(w)));
  assert.deepEqual([...state.scoring.sessions.keys()], ['sc-a']); assert.deepEqual([...state.data.sessions.keys()], ['dq-a']); assert.equal(state.innovation.sessions.size, 0);
  assert.deepEqual(info.counts, { innovation: 0, data: 1, scoring: 1 });
  assert.equal(pruneSessions([], 5).kept.length, 0);
  assert.deepEqual(pruneSessions([{ id: 'x' }], 0).kept.map(s => s.id), ['x'], '非法上限回退默认而不是清空');
}))

test('会话上限：载入时淘汰最旧并告警，运行中新增超限后保存时裁剪', async () => withDir(async (dir) => {
  const filePath = join(dir, 'limit.json');
  const stamp = (d) => '2026-03-0' + d + 'T00:00:00.000Z';
  const mk = (id, d) => ({ id, createdAt: stamp(d), title: id, profile: 'general', records: [], passScore: 60, state: 'scoring' });
  const rawList = [mk('s2', 2), mk('s5', 5), mk('s1', 1), mk('s4', 4), mk('s3', 3)];
  await writeFile(filePath, JSON.stringify({ version: 1, savedAt: stamp(5), sessions: { scoring: rawList, innovation: [], data: [] } }), 'utf8');
  const state = createWorkspaceState(fixedNow, { persist: true, filePath, maxSessions: 2 });
  assert.deepEqual([...state.scoring.sessions.keys()], ['s5', 's4']);
  assert.deepEqual(state.sessionPersistence.dropped.scoring.sort(), ['s1', 's2', 's3']);
  assert.ok(state.sessionPersistence.warnings.some(w => /上限 2.*3/.test(w)));
  const newest = state.scoring.start({ title: '最新会话' });
  assert.equal(state.scoring.sessions.size, 3, '运行中不突然拒绝新评分，保存时再按上限裁剪');
  assert.equal((await state.save()).ok, true);
  assert.equal(state.scoring.sessions.size, 2, '保存后内存中也裁掉最旧的 s4');
  const disk = JSON.parse(await readFile(filePath, 'utf8'));
  assert.deepEqual([...disk.sessions.scoring.map(s => s.id)].sort(), ['s5', newest.sessionId].sort());
  assert.equal(disk.sessions.scoring.length, 2); assert.ok(!disk.sessions.scoring.some(s => s.id === 's4'));
  assert.ok(disk.sessions.scoring.some(s => s.title === '最新会话'));
  const again = new SessionStore({ filePath, maxSessions: 2 }); assert.equal(again.load().counts.scoring, 2);
  const sorted = [...state.scoring.sessions.values()]; assert.equal(sorted.length, 2);
}))

test('并发保存按提交顺序串行落盘，最终文件完整且无临时文件残留', async () => withDir(async (dir) => {
  const filePath = join(dir, 'nested', 'logs', 'sessions.json'); const store = new SessionStore({ filePath });
  const snapshots = ['a', 'b', 'c', 'd', 'e'].map(id => ({ scoring: [{ id }], innovation: [], data: [] }));
  const results = await Promise.all(snapshots.map(s => store.save(s)));
  assert.ok(results.every(r => r.ok));
  const disk = JSON.parse(await readFile(filePath, 'utf8')); assert.deepEqual(disk.sessions.scoring.map(s => s.id), ['e'], '最后一次提交必须胜出');
  const last = await store.flush(); assert.equal(last.ok, true); assert.equal(last.path, filePath);
  assert.deepEqual(await readdir(dirname(filePath)), ['sessions.json']);
}))

test('写入失败不抛出、记录日志并清理临时文件；随后可恢复写入', async () => withDir(async (dir) => {
  const blocked = join(dir, 'as-directory'); await mkdir(blocked);
  const warnings = []; const store = new SessionStore({ filePath: blocked, logger: { warn: (m) => warnings.push(m) } });
  const res = await store.save({ scoring: [], innovation: [], data: [] });
  assert.equal(res.ok, false); assert.ok(res.error); assert.equal(res.path, blocked);
  assert.equal(warnings.length, 1); assert.match(warnings[0], /会话持久化失败/);
  assert.deepEqual((await readdir(dir)).filter(n => n.endsWith('.tmp')), [], '失败后不得遗留 .tmp');
  const goodPath = join(dir, 'good.json'); store.filePath = goodPath; const ok = await store.save({ scoring: [{ id: 'ok' }], innovation: [], data: [] });
  assert.equal(ok.ok, true); assert.equal(JSON.parse(await readFile(goodPath, 'utf8')).sessions.scoring[0].id, 'ok');
}))

test('工具层持久化：评分和创新会话通过 execute 写入并返回 persistence 回执，history 可发现', async () => withDir(async (dir) => {
  const filePath = join(dir, 'tools.json'); const state = createWorkspaceState(fixedNow, { persist: true, filePath });
  const tools = new Map(); const ctx = { tools: { register(t) { tools.set(t.name, t) } } };
  registerExtendedTools(ctx, () => mergeSettings({ writing: { generationMode: 'module' }, innovation: { enabled: true } }), state);
  const scoring = tools.get('literature_scoring'); assert.ok(scoring, 'literature_scoring 已注册');
  const started = await scoring.execute({ action: 'start', title: '工具档', genre: 'shuomingwen' });
  assert.equal(started.ok, true, started.error); assert.equal(started.persistence.saved, true); assert.equal(started.profile, 'expository');
  const scored = await scoring.execute({ action: 'score', sessionId: started.sessionId, title: '工具首评', scores: fullScores(EXPOSITORY_MAX) });
  assert.equal(scored.ok, true, JSON.stringify(scored.errors || scored)); assert.equal(scored.persistence.saved, true, JSON.stringify(scored.persistence));
  const persisted = JSON.parse(await readFile(filePath, 'utf8'));
  assert.equal(persisted.sessions.scoring[0].records.length, 1); assert.equal(persisted.sessions.scoring[0].profile, 'expository');
  const hist = await scoring.execute({ action: 'history', kind: 'scoring' });
  assert.equal(hist.ok, true); assert.equal(hist.sessions.length, 1); assert.equal(hist.counts.scoring, 1); assert.equal(hist.persistence.enabled, true); assert.equal(hist.persistence.source, 'empty', '本次新启动且尚未落盘的实例来源为空');
  const dq = tools.get('literature_data_quality'); const startedData = await dq.execute({ action: 'start', task: '报表整理' });
  assert.equal(startedData.ok, true, startedData.error); assert.equal(startedData.persistence.saved, true);
  const raw = JSON.parse(await readFile(filePath, 'utf8')); assert.equal(raw.sessions.data.length, 1);
  const reloaded = createWorkspaceState(fixedNow, { persist: true, filePath });
  assert.equal(reloaded.scoring.stats(started.sessionId).latestTotal, 100); assert.equal(reloaded.data.sessions.size, 1);
  const tools2 = new Map(); registerExtendedTools({ tools: { register(t) { tools2.set(t.name, t) } } }, () => mergeSettings({}), reloaded);
  const h2 = await tools2.get('literature_scoring').execute({ action: 'history' });
  assert.equal(h2.persistence.source, 'restored'); assert.equal(h2.counts.scoring, 1); assert.equal(h2.counts.data, 1);
}))
