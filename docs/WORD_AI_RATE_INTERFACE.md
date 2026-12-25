# Word 降 AI 率规范适配接口（预留）

版本：`0.1-draft`　｜　状态：**用户参考条例已提取内嵌供提示词参考；结构化规则适配接口仍为预留，未实现任意 Word 的自动解析**。

## 1. 背景与边界

用户已提供《降AI率要求条例(1).docx》，文本提取保存在 `docs/reference/ai-reduction-requirements.txt`，并随任务、AI 降率、角度创新等提示词/README/设置注入；模型应按其中真实条款自然化、保持事实与规范，不能杜撰条款。提供规则参考不等于自动读取任意 `.docx` 的 NLP 解析，也不是第三方检测。

当前提供：
- 本地启发式评估（`assessText`，非官方检测）；
- 保守自然化预改写（`humanizeText`）与模型语义保持改写协议，并参考上述内嵌条例；
- 结构化规则应用的通用适配器（`applyWordRules`，仅接受调用方/用户明确提供的 `wordSpec`）。

仍未实现：直接把任何新增 `.docx` 的自然语言规范自动转为规则、调用第三方检测服务、保证任何第三方检测分数。

## 2. 预留入口

模块：`ai-rate.js`

```js
export const WORD_RULES_INTERFACE_VERSION = '0.1-draft'
export function applyWordRules(text, spec)
// 返回 { text, applied: string[], warnings: string[], interfaceVersion }
```

工具：`literature_ai_rate({ action: 'apply_word_rules', text, wordSpec, targetMax? })`。应用后会复测并返回 notice。未提供 `wordSpec` 不改变文本，不代表已按条例条款逐条自动执行。

## 3. wordSpec 结构（草案）

```json
{
  "version": "0.1",
  "name": "用户明确提供的结构化规则名称",
  "status": "active",
  "rules": [
    { "id": "r1", "description": "可选的规则说明", "find": "综上所述", "replace": "总的看" },
    { "id": "r2", "regex": true, "pattern": "不但(.{1,30}?)而且", "flags": "gu", "replacement": "既$1又" }
  ]
}
```

- `status` 为 `pending` 或缺少 `rules` 数组：不改动文本，返回 warnings 说明规范未加载。
- 字面规则：`find`（或 `pattern`）必须是非空字符串，`replace`（或 `replacement`）为替换文本，全部出现位置替换。
- 正则规则：`regex: true` 或给出非空 `flags`；`pattern`/`find` 为正则源串，自动确保含 `g`；替换支持 `$1` 等捕获组；无效正则会记录 warning 并跳过该条，不中断其他规则。
- 规则上限 500 条；返回 `applied` 为实际命中规则 id，`warnings` 为跳过/失败原因。
- 适配器只做确定性替换，不理解语义；把 Word 规范转成规则时必须人工/模型确认，不得自行扩大为改变事实、数据、公文法定表述的操作。

## 4. 已提供参考与后续扩展

1. 已收到并提取《降AI率要求条例(1).docx》为内置可读参考，供模型语义遵循；原件不随插件运行重写。
2. 任意用户新增 Word 规范如需结构化应用，仍需人工/模型确认转成版本化 `wordSpec`，每条保留来源；当前未实现自动切分条款、文档读取入库或全自动执行。
3. 在 humanize 流程中若提供结构化规则集，可按其应用并复测；规则冲突时记录优先级与警告。
4. 如要真正的第三方 AI 检测率，须另行接入用户授权且有凭据的服务；当前无此实现，仍以本地启发式与人工复核为准。

## 5. 当前空缺（如实声明）

- 已收到条例参考文本；未实现任意 Word 规范的自然语言自动解析/全量结构化；
- 没有第三方官方 AI 检测接入，不保证第三方检测分数；
- `0.1-draft` 接口可能随实际结构化规则调整，届时在 CHANGELOG 记录兼容变更。
