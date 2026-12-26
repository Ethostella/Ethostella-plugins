/** 使用场景分类与面向对象区分（0.4.0 内置，可在方遒工作台中选择）。 */
export const USE_SCENES = Object.freeze([
  { key: 'formal', label: '正式公文场合', genres: ['请示','报告','通知','函','纪要','制度','办法'], focus: ['规范格式','编号','审批','归档'], points: ['文种准确','实体齐全','依据清楚','口径规范'] },
  { key: 'meeting', label: '会议场合', genres: ['议程','主持词','发言稿','汇报材料','纪要','决议'], focus: ['观点前置','控制篇幅','易宣读','记录'], points: ['观点前置','层次清楚','适合口头宣读','便于形成记录'] },
  { key: 'office', label: '日常办公场合', genres: ['邮件','群通知','便签','周报','交接','催办'], focus: ['短平快','一句话事项','时限','对接人'], points: ['事项明确','时限明确','对接人明确','简洁可行'] },
  { key: 'public', label: '对外公共场合', genres: ['公告','告知书','新闻稿','政策解读','客户函'], focus: ['事实准确','审慎承诺','可兑现','防泄内部'], points: ['事实准确','承诺审慎可兑现','不泄露内部信息','便于公众理解'] },
  { key: 'event', label: '专项活动场合', genres: ['方案','通知','签到表','主持词','总结'], focus: ['任务到人','流程到分钟','物料到项','预案'], points: ['责任到人','时间到分钟','物料到项','预案完备'] },
  { key: 'emergency', label: '应急处突场合', genres: ['应急预案','情况说明','通报','处置报告'], focus: ['事实优先','时限明确','责任清楚','口径统一'], points: ['事实优先','时限明确','责任清楚','口径统一'] },
  { key: 'training', label: '培训宣讲场合', genres: ['通知','课件','讲稿','手册','测试题'], focus: ['由浅入深','步骤','案例','检查点'], points: ['由浅入深','步骤可操作','案例贴近','检查点清楚'] },
  { key: 'archive', label: '归档审计场合', genres: ['档案说明','附件清单','版本记录','合规说明'], focus: ['完整','可追溯','版本清','附件全'], points: ['内容完整','可追溯','版本清楚','附件齐全'] },
  { key: 'online', label: '线上协作场合', genres: ['在线文档','协同表格','说明','群公告','评论说明'], focus: ['标题明','变更留痕','@到人','截止清'], points: ['标题明确','变更留痕','@到责任人','截止时间清楚'] },
])
export const AUDIENCE_TYPES = Object.freeze([
  { key: 'decision', label: '决策者/审批者', focus: ['核心结论','依据充分性','风险','资源'] },
  { key: 'executor', label: '执行者/承办者', focus: ['何事','谁来做','何时完成','标准'] },
  { key: 'collaborator', label: '协作者/配合方', focus: ['接口边界','时限','要求'] },
  { key: 'supervisor', label: '审核方/监督', focus: ['程序合规','数据可靠'] },
  { key: 'notify', label: '知悉/告知对象', focus: ['与我何关','何时生效','对象需采取的行动'] },
  { key: 'archive', label: '存档/后续查阅者', focus: ['完整','版本清','事实可溯源'] },
  { key: 'custom', label: '自定义对象', focus: [] },
])
export const USE_SCENE_MAP = Object.fromEntries(USE_SCENES.map(x => [x.key, x]))
export const AUDIENCE_MAP = Object.fromEntries(AUDIENCE_TYPES.map(x => [x.key, x]))
/** 返回上下文说明；未指定场景/对象时明确要求按任务推断，若信息不存在不编造注重点。 */
export function describeContext(settings) {
  const c = settings.context || {}
  const s = USE_SCENE_MAP[c.useScene]
  const a = AUDIENCE_MAP[c.audience]
  const lines = []
  lines.push(s ? '使用场景：' + s.label + '；常见文种：' + s.genres.join('、') + '；关注：' + s.focus.join('、') + '；写法：' + s.points.join('、') + '。' : '使用场景：设置未指定，按任务与文种推断并在开始前说明依据。')
  if (!a) lines.push('面向对象：设置未指定，按任务推断；不得编造对象特征。')
  else if (a.key === 'custom') lines.push('面向对象：自定义对象；人群类别：' + (String(c.customAudienceType || '').trim() || '未填写') + '；注重点：' + (String(c.customAudienceFocus || '').trim() || '未填写') + '。若文章信息不存在某注重点，不提及、不编造，并在对话中说明。')
  else lines.push('面向对象：' + a.label + '；核心关注：' + a.focus.join('、') + '。若文种与当前信息不涉及某项，不编造。')
  return lines.join('\n')
}
