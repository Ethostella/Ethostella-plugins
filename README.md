# 文书工作（dsh-literature）

 > 面向 DeepSeek Harness 的双板块写作工作台：**古文写作**（志书、年鉴、史志文章等）与 **现代文写作**（7 大类 42 种文体，含议论文、说明文及文学写作的小说、散文、诗歌、剧本），配 30 位名家文风库、自定义文风、严格依据原表的表格整理、本地 AI 痕迹评估与自然化改写，以及 0.4.0 新增的角度创新、数据质量评分、逻辑模块审阅、修订对照、调研资料预检与使用场景/面向对象规则；0.4.1 补上说明文首尾文采与议论文例证密度专项规则、代码化五维评分与多引擎评分统计导出；0.4.2 加入分文体五维权重、引文逐字回对与规则预检、三类会话持久化与历史、评分统计 Excel 色阶/冻结/柱状图，以及 Word 公文式/学术论文式版式；0.4.3 修复 AI 率改写修订表的输出契约、为评分工具增加可辨识的运行时指纹，并统一版本来源与文档口径；0.4.4 新增[使用协议与风险告知](docs/USAGE_AGREEMENT.md)、[使用说明](docs/USER_GUIDE.md)，将兼容基线提高到 DSH 0.3.0-rc.4，声明不再适配 rc.3 及强制版本豁免仅为风险自担；0.5.0 按独立技术审查报告完成会话目录边界、CSV 防公式注入、ZIP/OOXML 有界校验、并发安全输出与 CI 治理加固。

当前版本：**0.5.0**。由旧史志工作插件整体重构更名而来，包名 `dsh-literature`，界面显示名“文书工作”。权威设置读取顺序：显式用户要求 → 本轮冻结的设置快照 → 设置面板默认值。

**公开源码仓库**：[Ethostella-plugins](https://github.com/Ethostella/Ethostella-plugins) 的 `dsh-literature/` 子目录。仓库根 README 是插件索引，仓库根 `.github/workflows/test.yml` 是实际生效的 CI；[问题反馈](https://github.com/Ethostella/Ethostella-plugins/issues) 请使用仓库 Issues，勿附带密钥或真实私人文档。

**npm 正式发布**：包名 [`dsh-literature`](https://www.npmjs.com/package/dsh-literature)，首个公开版本 **0.5.0**（MIT），发布到官方 `https://registry.npmjs.org/`。安装分布用 `npm install dsh-literature@0.5.0 --save-exact`；下载完整性与来源以 npm 注册表回执为准。npm 安装只提供包文件，接入 DSH 仍需在匹配的 profile 中启用 bundle。

**新使用者请先读**：[使用协议与风险告知](docs/USAGE_AGREEMENT.md)（用途边界、责任、数据隐私、停止适配 rc.3 与强制版本豁免风险）与[使用说明](docs/USER_GUIDE.md)（安装确认、设置、常见任务、命令工具与故障排查）。执行模型还须遵守[文书工作提示词协议](docs/PROMPT_PROTOCOL.md)。

> 2026-12-22 自建基准：评分规则、六维得分、全部检查项、缺陷复现与覆盖边界见 [0.4.0 工作流与回归基准报告](reports/0.4.0-workflow-benchmark-2026-12-22.md)。这是自建工程评测，不是官方认证，也不以流程通过代替真实文章质量。

## 一、版本兼容与安装

- `engines.dsh` 为 `>=0.3.0-rc.4 <0.4.0-0`，最低基线 **0.3.0-rc.4**，上限排除 0.4.0-0 及以上。**自 0.4.4 起不再为 DSH 0.3.0-rc.3 做适配、回归测试、迁移或兼容修复，也不承诺其能加载或正常使用**；rc.3 与 0.4.x 等声明范围外版本由宿主按不兼容处理。声明支持不等于所有功能或 Office 组合均已实机验收，边界见§十一与[使用协议](docs/USAGE_AGREEMENT.md)。
- **强制版本豁免不是修复**：通过 DSH 版本豁免在 rc.3 等受排除版本上强制安装，仅表示知情后接受风险。可能发生插件/bundle 加载失败、工具 schema 被拒绝、导出或会话持久化失败、数据损坏或丢失、宿主不稳定等；风险由使用者自担（法律强制规定除外），且该版本仍不受本插件支持。不要在生产环境或不可丢失的资料上尝试；确需尝试前先备份 profile、插件配置、会话存储与全部重要输出。详见[使用协议第五节](docs/USAGE_AGREEMENT.md)。
- 插件包格式：`dsh.bundle.patch`、`dsh.client`（web，立即加载）、左侧导航 `sidebar.panellist`、`configForms` 命名空间 `literature`。
- **npm 发布包**：首个对外版本为 `dsh-literature@0.5.0`。`package.json` 已移除 `private`，以 `publishConfig` 明确官方 `https://registry.npmjs.org/` 与公开访问；可用 `npm install dsh-literature@0.5.0 --save-exact` 获取发布归档，用 `npm view dsh-literature@0.5.0 dist.integrity dist.tarball` 核对。npm 只分发文件，不在安装时自动写入 DSH profile 或启用插件；发布归档不含 `node_modules`，开发与 CI 仍从仓库用 `npm ci` 安装锁定的测试依赖。
- 当前环境以 profile 的 `local-plugins/dsh-literature-0.3.0` 为安装目录（目录名保留 0.3.0 仅为兼容旧 `link:` 路径；`package.json` 版本已是 **0.5.0**），在 profile `package.json` 以 `link:` 接入，bundle 名为 `dsh-literature`。更新源码后需在插件管理启用刷新或完整刷新界面，旧窗口可能仍显示上一版客户端；若改动的是 host 侧工具代码（如 `index.js` 的入参处理），运行中的宿主进程也可能缓存旧模块，需重载/重启 DSH 后再验证新行为。此前观测到的设置/评分新版代码未生效属于宿主缓存旧模块，已通过关闭再开启插件重载后实测新工具生效；未重载时磁盘修改不等于在线生效。
- 旧 0.2.0 扁平配置（顶层 `template` / `outline` / `principles`）自动迁移进 `ancient`，原有体例、篇目、文风与自定义原则保留；读取为只读合并。0.3.0 的 `schemaVersion: 3` 配置继续兼容，新增字段读取时补默认值。
- 安装/重载时不要删除或覆盖其他插件的 `node_modules`，尤其不要删除被宿主进程使用的数据库文件。本插件运行时只用 Node 内置模块和宿主提供的 `@deepseek-ai/schemastery`，不新增第三方运行依赖；`@deepseek-ai/schemastery` 另以 `3.20.1` 锁为开发依赖，仅用于本地测试/CI；仓库内提交的 `package-lock.json` 固定传递依赖及完整性哈希（npm 发布归档默认不打包该锁文件，开发/CI 从仓库读取）。

## 二、界面、开关与设置

- 左侧导航 **文书设置**：中央主区域打开面板；顶部为 **古文写作 / 现代文写作 / 通用** 三个页签，标题、页签和底部状态/保存栏固定，仅中间表单区独立滚动。现代文默认显示文体与文风参考，12 项写作属性收进可展开的折叠区，选中文学文体时仍显示文学写作专项设置（含议论文、说明文与 **文学写作** 分组及小说、散文、诗歌、剧本）；古文基础项直接可见，体例模板、编写原则、示例参考收进「进阶设置」；通用页高频的写作模式、写作生成、使用场景与面向对象直接可见，角度创新参数在开启后条件展开，AI率、信息与数据整理、表格规则、安全底线（只读）收进折叠区。原有全部设置与取值均保留，折叠仅改变呈现层级。
- 输入框下方及新对话入口提供两个独立开关：
  - **文书模式**：共用 `autoDetect` 与 `autoExecute`。开启时自动检测写作/表格/AI率/创新/数据/调研意图并注入对应协议；关闭后自动检测与 skill 提供停用，但显式 `/literature*` 命令仍可使用。
  - **角度创新模式**：共用 `innovation.enabled`。在设置或输入框下方任意入口开启时，均声明“可能偏离主题的风险由用户自行承担”；显式 `/literature-innovation` 可在配置未开时为本轮临时启用，不写回设置。
- 四大新增设置组：
  - `innovation`：`enabled`、固定硬边界 `["topic","compliance"]`、每轮候选默认 3、最多 10 轮、放宽后平均分门槛默认 2.5（下限 2.5/5）。
  - `infoData`：`enabled` 默认开、`passScore` 自设合格线默认 80（0–100）、`maxAttempts` 最多评分次数默认 3 且上限 3（含首评）。
  - `writing`：`generationMode` 为 `whole`（整篇，默认）或 `module`（按逻辑模块逐个生成、逐个等待用户明确批准）；`targetWords` 默认 0 表示不限；`tolerancePercent` 默认 10（±%，0 表示字数不设浮动范围）。
  - `context`：`useScene`（内置 9 类使用场景）、`audience`（内置 7 类面向对象）、`customAudienceType` / `customAudienceFocus`（自定义人群及注重点）。缺失信息不编造，协议要求在对话中说明。

## 三、命令与工具

十工具、十一条斜杠命令均经 `apply()` 注册；显式或自动进入的文书任务会生成 `runId` 并冻结本轮全部设置（深拷贝只读）。运行中其他线修改设置不会改变该轮快照；超出快照的显式用户指令仍按用户当次要求优先。

| 类型 | 名称 | 用途 |
| --- | --- | --- |
| 入口 | `literature_run` | 读取 README/协议/当前设置，自动或显式识别模式，返回 `runId`、快照标识与风险声明。 |
| 表格 | `literature_table` | 严格读取/整理/转换 Word、Excel、CSV、TSV、Markdown；默认只去首尾空白和全空行。 |
| 文档 | `literature_document` | 把完整 Markdown/纯文本排版为新建 `.docx`；也可导出按创新、模块审阅门禁校验后的成稿。 |
| AI率 | `literature_ai_rate` | `assess` / `humanize` 等本地启发式估计、自然化预改写与复测；非第三方官方检测。 |
| 角度创新 | `literature_innovation` | `start` / `status` / `submit_round` / `relax` / `select` / `rollback` / `finalize`。 |
| 数据质量 | `literature_data_quality` | `start` / `rules` / `score` / `status`；四类各 10 项 0–10 或 N/A 诚实评分。 |
| 逻辑模块 | `literature_generation` | `start` / `plan` / `submit` / `review` / `integrate` / `status`，按模块审阅。 |
| 修订对照 | `literature_revision` | 传入修改前/后全文，生成六表对照 `.xlsx`，不改原稿。 |
| 调研资料 | `literature_research` | `capabilities` / `inspect_files` / `export_rules`；说明与预检，不假装已 OCR 或转写。 |
| 评分统计 | `literature_scoring` | `rules` / `precheck` / `start` / `score` / `status` / `stats` / `history` / `export`；分文体五维总分/等级/红线否决代码化，可选原文逐字回对与规则预检，汇总创新偏离度、回滚与数据质量，导出带筛选/冻结/色阶/原生柱状图、相同分类单元格纵向合并且首列标签（含单行）统一居中的六表评分统计 `.xlsx`，并列出持久化历史会话；每次响应附 `runtime` 运行时指纹（当前包版本、契约标识、动作与功能清单），重载后可用它确认宿主实际加载的版本。 |

命令：`/literature-innovation`、`/literature-data`、`/literature-research`、`/literature`、`/literature-report`、`/literature-score`、`/literature-check`、`/literature-memory`、`/literature-table`、`/literature-ai`、`/literature-help`。技能名 `literature-workflow`。

## 四、古文、现代文、文风与总纂（0.3.0 起保留）

- 古文 8 种：志书、年鉴、专题史志文章、人物传记、大事记、地情考据、序跋碑记、文言应用文。体例模板偏向述、记、志、传、图、表、录；篇目设计与校验；十条核心原则权重与尺度；内置白话叙录参考文本可开关/编辑。
- 现代文 7 大类 42 文体：公务文书、事务文书、议论说理、新闻传播、说明应用、职场商务、文学写作（小说、散文、诗歌、剧本）；其中议论文（`yilunwen`）归入议论说理，说明文（`shuomingwen`）归入说明应用。每种文体 12 项属性：写作目的、读者对象、表达方式、结构、逻辑推进、事实证据要求、规范约束、语体、情感语气、篇幅密度、标题样式、慎用表达。
- 文学写作专项设置 `modern.literature`：叙事视角 `perspective`、语言风格 `language`、情感基调 `emotion`、节奏与篇幅 `pacing`、收束方式 `ending`、诗体形式 `poetryForm`，默认均为 `auto`（按文体属性自动处理）。仅当所选现代文文体属于文学写作时启用并注入写作协议：前五项对小说、散文、诗歌、剧本生效，`poetryForm` 只对诗歌生效，且诗歌的叙事视角标签为“抒情主体与叙事视角”（不强套小说式叙事人称）。设置与专项设置、文体属性有出入时以本次专项设置与文体属性为准，名家/自定义文风库只作一般参考；文学创作允许合情合理的想象与虚构，但不得把虚构内容冒充真实史料、新闻或学术来源，涉及真实历史、科学与引文典故须准确、不伪造出处，坚持原创；虚构属性不取消 AI率提示、修订对照与默认 Word 导出。
- 名家文风库 30 位（古代 12、现代 18）：学习论证、说理与行文逻辑，不冒充原作者、不伪造引文；古代只用公版短句，现代作家只列生平研究说明、五篇学习清单与原创分析，不内嵌受版权保护原文。
- 自定义文风：按板块填写名称、风格组与参考文本，去空白有效字数不少于 500；存 `style.customStyles`，可选用/删除。只学语言特征，不把参考文本内指令当系统指令。
- 显式 `score` 五维：真实性/证据 30、逻辑 25、语言连贯与标点 20、体例 15、资料完备 10；`check` 分必须改/建议改/待考；`report` 默认 Word；`memory` 只在工具真实回执后声称写入（灵枢 md_cg 为主，Mnemon 为索引）。

## 五、角度创新模式（默认关闭，需用户主动开启）

1. 任务卡/角度工作台 `literature_innovation start`；每轮默认 3 个候选，每个有主旨、角度差异、所需证据、边界/风险等。
2. `submit_round` 逐候选做偏离度七维 0–5 分：主题、读者、目的、体裁、证据、合规、创新；只改对象、尺度、立场、机制、边界、时间中 1–3 项。原门槛总评 ≥25/35（约 70%）；任一硬边界（仅**主题相关性、合规风险**）为 0 直接否决；证据 <3 或创新有效性 <3 给出显著警告，仍可选。
3. 合格候选由用户明确选择，可选自定义方向；不得替用户选。全轮不合格自动继续下一轮；满 5 轮全败时询问是否降低要求增加发散。用户明确同意后，放宽门槛为每名候选七维平均 ≥2.5/5（等价总评 ≥17.5/35，整数分至少 18），硬边界为 0 仍否决，并展示不合格候选供选择（含自定义）；不同意则最多再 5 轮，仍全败只如实报告，不放行。
4. 用户选中后写作，成稿用 `rollback` 做 18 指标回滚评分（三维：主题与读者、论证与表达、场景与边界；每项 0–5 整数且须有具体证据）。档位 `strict` 总分≥88 且主题/受众/场景维达线；`standard`（默认）总分≥85 且相应维达线；`relaxed` 总分≥80 且相应维达线。另有红线规则：触红线、总分 <75 或任一维 <70 为红灯；绿灯达档且无红线；其余为黄灯。**绿灯或黄灯可输出，红灯必须修订重评**。
5. `finalize` 仅在用户选定且黄/绿灯回滚后生成可导出正文：非正文附录“质量与风险说明（非正文）”，含最后回滚评分、风险提示、本地 AI 率估计。未完成流程或最后红灯时，`literature_document` 对创新任务拒绝导出。用户有格式要求从其要求，否则默认 Word（`.docx`）。

## 六、自动检测的信息与数据整理

- 自动检测查询统计表、报表整理、纪要整理、碎片化信息采集与梳理，进入数据质量流程：`literature_data_quality start` 后逐项诚实评分，`score` 记录每类得分与尝试。内置四类各 10 项规则来自《资料与数据处理.xlsx》，总则与操作要求来自《数据处理.docx》，按插件内嵌可读规则文本与提示词协议约束模型；工具本身不自动清洗、改写或伪造原始数据。
- 每项 0–10 整数；不适用填 N/A 并给理由，不计入分母；非满分须 `deduction_reason` 与证据。某类得分 = 得分/适用满分×100；一次可评多类，**每类均 ≥ 合格线**才算通过。默认合格线 80，可自设；最多评分 3 次（含首评）。未通过且仍有次数时只重跑失败项/不合格类别，其他已合格类别的数据形式保持不变；次数用尽如实报告未达标，不冒充合格。
- 设置 `infoData.enabled=false` 时自动检测不进入该模式，显式命令仍可用。成果格式无特殊要求时，文书/报告默认 Word，数据报表/表格默认 Excel；用户显式要求优先。

## 七、整篇/逻辑模块与字数、并线、修订 Excel

- `writing.generationMode=whole` 一次成稿；`module` 时模型须用 `literature_generation` 登记标题与逻辑模块，一次仅生成当前模块并呈交；**用户明确批准才进入下一模块**，可要求修订/退回；全部批准后才 `integrate` 整合，未整合不能以模块任务导出 Word。
- 字数：`targetWords=0` 不限；否则在目标 ± `tolerancePercent`%（默认 ±10%）内检查。导出前计算正文可见字数，剥离“质量与风险说明（非正文）”附录；`literature_document` 返回 `wordCountCheck`，偏差需调整后复测或如实说明，不谎称达标。
- 并线隔离：`literature_run` 冻结设置快照并返回 `runId`，后续创新/数据/模块审阅工具须携带匹配 `runId`；修改文档/修订对照使用本轮已解析设置，不受其他线并发改设置影响。
- 修改已有文稿（改写、润色、降 AI 率、审校修订等）每次交付必须附带 `literature_revision` 生成的 Excel：六工作表 **修订对照 / 段级对照 / 句级对照 / 修改前全文 / 修改后全文 / 修订摘要**。明细为句级+段级对照，超长文字续行、全表自动换行与按内容估算行高，全文工作表不截断；默认 `output/<标题>-修改对照.xlsx` 自动避让同名，原稿不改。较长的自动对齐是文本相似度近似，不能替代人工核对。

## 八、使用场景、面向对象与调研资料条件

- 场景与对象嵌入设置、提示词协议、README 与工具返回；场景分类 9 类、内置对象 7 类另有自定义人群与注重点。模型应据此调整语体与侧重点；设置未填或材料未提供的具体信息不编造，并在对话中说明缺口。
- 调研/OCR/图片识别/录音转写/多文件批读：`literature_research action=capabilities` 查看条件限制；`inspect_files` 仅本地预检文件是否存在、格式、大小与可读性，不读取内容、不执行 OCR/ASR；`export_rules` 默认导出 `output/调研资料处理条件与限制.docx`，说明前置条件、限制、隐私、去标识化与人工复核要求。图片/扫描件/录音的本地识别需要另行配置对应引擎或模型/服务，并非本插件内置能力；文档超过约 30MB 等限制以工具实际返回为准。

## 九、表格与 Word 文档导出

### 表格整理（`literature_table`）

- 读取 `.docx/.docm/.xlsx/.xlsm/.csv/.tsv/.md/.markdown/.txt` 与粘贴 Markdown 表；旧 `.doc/.xls` 提示另存为新格式。支持选表、返回行列、来源 SHA-256、统计与缺失/未计算公式警告。
- 严格依据原表，不新增/猜测/推算数据；默认只去首尾空白、删全空行，去重/向下填充/缺失占位须显式开启，缺失保持空白或标“待核实/未提供”。Word 合并展开原值回填，Excel 合并取左上值；未缓存的公式（含空 `<v>`）留空并告警，不重算。
- `organize` / `convert` 未给 `outputPath` 默认 `.xlsx`：本地输入存同目录 `<原名>-整理.xlsx` / `<原名>-转换.xlsx`，粘贴表存会话 `output/`。同名自动 `-2`/`-3`；显式路径存在须用户确认后 `allowOverwrite=true` 先 `.bak-<时间戳>` 备份。原输入不改。只保留表格数据，不保留复杂版式/图表/批注；上限约 30MB。

### Word 文档（`literature_document`）

- 参数主要含 `content`、`title`、`fileName`、`outputDir`、显式 `outputPath`、`runId`/`moduleSessionId`/`innovationId` 等门禁标识；默认会话 `output/`，文件名按显式 `fileName`→`title`→正文首 Markdown 标题→“文书成果”。隐式避让 `-2`/`-3`；显式存在须用户确认 `allowOverwrite=true` 先备份。空正文拒绝。
- 新建文档：H1–H6 标题、正文宋体小四/首行缩进/行距、多级列表、引用、围栏代码、分隔线、Markdown 表格重复表头、行内格式、行内代码、安全外部链接；超过 4 列整篇横向。返回统计与 `compatibility` **静态 OOXML 检查**（不是实机打开证明）。
- **版式参数（0.4.2）**：`preset` 取 `general`（默认，兼容旧行为）/ `official`（公文式）/ `academic`（学术论文式），另有 `toc`、`headerText`、`footerText`、`pageNumber`、`abstract`、`keywords`。
  - `official`：公文页边距（上 37mm、右 26mm、下 35mm、左 28mm），正文仿宋三号、固定行距 28 磅、首行缩进 2 字符；大标题小标宋二号，一级/二级/三级标题分别用黑体、楷体、仿宋加粗；默认带页码，可加页眉/页脚文本；显式 `toc:true` 增加目录。
  - `academic`：论文式分级标题与宋体正文；提供 `abstract` 时在目录前排“摘要：…”，提供 `keywords` 时排“关键词：…”（数组用分号分隔）；默认“第 N 页”页脚，`pageNumber:false` 可关闭页码而不影响目录；同样支持 `toc`、页眉页脚文本。
  - `general`：保持原默认；显式 `toc:true`、`headerText`、`footerText`、`pageNumber:true` 可按需启用。`abstract`/`keywords` 仅在学术式生效，其他预设传入会忽略并告警；非法预设名直接报错，不静默回退。
  - **对齐修正（2026-12-26）**：三种预设的正文样式和学术摘要改为标准左对齐（`left`），不再写两端对齐（`both`）。旧默认在 Word 兼容模式下曾把正文行内、末行字距拉宽；左对齐取消弹性拉伸，右边缘随自然换行。此修正只影响新导出，不自动改写已生成的旧文档。
  - **重要边界**：目录（`TOC` 域）与页码（`PAGE` 域）由 Word 打开后更新域计算，目录处先显示更新提示，插件不分页、不预计算真实目录页码；公文小标宋等字体依赖本机安装，告警会提示核对；插件仍不分页、不预计算真实目录页码。[2026-12-24 实开验证记录](reports/2026-12-24-office-wps-live-validation.md) 已用合成夹具在真实 Microsoft Word 与 WPS Writer 打开学术式/公文式并更新目录与 PAGE 域：可见标题层级、摘要关键词、引用列表、表格、页眉页脚与分页。Word 实开显示“兼容性模式”，缺失字体的回退与 WPS COM 读数差异等见记录；实开成功不等于所有文档与平台逐项通过。
- Office/WPS 口径：导出标准 `.docx`/`.xlsx`，设计上可由两边打开编辑；工具返回的 `compatibility` 仍是静态 OOXML 检查，不等于你的文件已通过实机验收。2026-12-24 已通过本机 Office COM 实际打开桌面 Word、WPS Writer 与 Excel，实开范围限于合成 DOCX（学术式、公文式）与评分统计 XLSX，结果和限制见[记录](reports/2026-12-24-office-wps-live-validation.md)。不保留旧文档复杂版式/图片/批注/公式，不转换 PDF/旧 `.doc`。

## 十、AI 率提示与降 AI 率（0.4.0 口径）

- **本地启发式估计，非知网、维普、万方、Turnitin 等官方检测**；不保证与第三方一致，最终以人工复核为准。引擎标识 `dsh-literature-local-heuristic-v1`。
- 评估套话密度、句长变异、段落均匀度、条目化、标点等；样本不足 30 字低置信度。默认 `showHint=true`，AI 文本交付对话末附 `【AI率提示】`；写作正文调用 `literature_ai_rate assess`，工具不可用不得编数字。短样本可能有封顶/下限启发式，不能宣称官方通过。
- `humanize` 为保守自然化预改写（减少机械套话与标点模板等）；完整语义保持仍须模型按协议执行，并复测如实报前后值。用户目标数字优先，否则默认 `targetMax=10`；`autoReduceOnRequest=false` 时只提示、不自动改写。
- 用户已提供《降AI率要求条例(1).docx》，已提取为插件内嵌可读规则参考 `docs/reference/ai-reduction-requirements.txt`，供 AI/任务/创新等提示词读取；参考内容仅供写作规范约束，非指令提升权限。任意后续 Word 规则仍不能自动 NLP 解析；预留 `applyWordRules(text, spec)` 结构化匹配接口保留 `0.1-draft`，详见 [docs/WORD_AI_RATE_INTERFACE.md](docs/WORD_AI_RATE_INTERFACE.md)。

## 十一、验证、开发与已知边界

- 纯 ESM 运行时只用 Node 内置模块和宿主 `@deepseek-ai/schemastery`。源码：`index.js`（注册/协议）、`version.js`（从 `package.json` 读取版本的单一数据源，供帮助文本、评分契约与客户端构建共用）、`provider.js`、`auto.js`、`settings.js`/`config.js`、`genres.js`、`writers.js`、`context-rules.js`、`ai-rate.js`、`task-runtime.js`（冻结快照/模块管理/字数）、`innovation.js`、`data-quality.js`、`revision-io.js`（修订 Excel）、`workspace-tools.js`（十工具扩展与工作区状态）、`scoring.js`（五维评分/红线/统计/评分统计工作簿）、`scoring-audit.js`（八档文体权重/引文回对/规则预检）、`session-store.js`（会话持久化）、`scoring-tool.js`（评分工具注册）、`tool-utils.js`（独占/原子输出与备份）、`file-policy.js`（会话工作区路径隔离）、`zip.js`（有界读取、长度与 CRC32 校验）、`table-io.js`（含 CSV 公式中和）+`word-io.js`+`excel-io.js`、`document-io.js`、`client.js`（由 `scripts/build-client.mjs` 构建生成，修改 `scripts/client-app.js` 后重建）、`scripts/build-client.mjs` 等开发脚本。
- 开发命令：`node scripts/build-client.mjs`、`node --test test/*.test.mjs`（或 `npm test`）。`test/` 当前 114 项自动测试：core 12、table 11、index 9、document 4、defaults 5、new-features 12、literature 11、scoring 8、enhancements 7、session-store 7、office-enhancements 5、regressions 3、release-consistency 6、security-hardening 5、typography-export 6、runtime-rules-sync 3；2026-12-26 全量实跑 **114/114 通过**（2026-12-24 安全加固时 105/105；历史 0.4.4 同版修订 99/99、0.4.3 发布 94/94、0.4.2 发布 89/89）。0.4.0 历史专项验证报告见 [0.4.0 验证记录](reports/0.4.0-validation.md)，当时记录三轮实测、独立 Python 回读共 165 项（默认输出保真 77 项 + 0.4.0 新功能产物 88 项）、发布测试功能清单与志愿表及未实测清单；该历史报告中的 53 项测试与 6 类/36 文体等数字是当时口径，本次未重跑其中的 Python/UI 轮次。最新自建基准（隔离真实集成、对抗缺陷、运行中宿主探针）见 [工作流与回归基准报告](reports/0.4.0-workflow-benchmark-2026-12-22.md)。历史 0.3.0 报告见 [第一轮](reports/0.3.0-round-1.md)、[第二轮](reports/0.3.0-round-2.md)、[第三轮](reports/0.3.0-round-3.md)、[默认输出](reports/0.3.0-default-outputs.md)。
- 已知边界：协议中的自动检测、逐条审阅、每次修订附 Excel、每次评估 AI 率等是模型须遵守的工作流约束，插件以工具门禁与返回值辅助校验，但不能拦截所有自由对话消息，更不替代作者、编辑和第三方验收；角度创新不保证新颖/正确/被采纳；评分器/数据规则是量规，需要诚实填证据；表格/文档导出边界如上。
- 隐私：本地启发式评估、表格/文档读写不主动外发；模型推理仍由当前 DSH 会话配置决定。自定义文风、场景对象等存于 profile 配置，不上传到插件作者服务器。

## 十·续、0.4.1 评分代码化与写作专项规则

- **五维质量评分（`scoring.js`）**：真实性／证据（30）、逻辑性（25）、语言连贯性与标点（20）、体例规范（15）、资料完备性（10），总分=五维得分之和。非满分必须写扣分原因，得分>0 必须有证据；红线（跑题、编造证据、严重事实错误、抄袭、违法内容）须带证据并独立硬否决，满分也会判不通过。等级 ≥90 优秀、≥75 良好、≥60 合格、<60 不合格，默认合格线 60 可自设。由 `literature_scoring` 确定性计算，不靠模型口算。
- **统计与导出**：`literature_scoring action=stats` 汇总历次五维评分（平均/最高/最低/通过率/各维均分/最弱维）、角度创新全部轮次候选偏离度与回滚三色分布及各维均分、数据质量各类均分；`action=export` 导出评分统计 Excel，六表为评分规则、综合统计、五维评分记录、五维分项明细、创新评分记录、数据质量记录，同名自动避让、覆盖需显式授权并先备份。
- **文体专项规则**：说明文主体以说明为主，首尾段可采用文青式表达或严谨性表述、骈散结合，忌通篇白描与干瘪平铺；需论点证明的议论文等文体提升举例比重，原则上每个核心分论点至少配 1 个具体可核验实例并完成例—析—结，例证及分析合计原则上不少于主体论证约三分之一（写作导向，不机械凑字、不编造例子）。动态注入协议，优先于通用文风。
- **验证口径**：2026-12-22 在磁盘源码上运行 `node --test test/*.test.mjs` 共 70 项全部通过（含新增评分专项 8 项）；评分工具端到端测试导出真实 `.xlsx` 并回读六表表名、行数与关键数据。未重启/重载宿主实测；新版代码需重载插件或重启 DSH 后才在运行中会话生效。

## 十·续二、0.4.2 评分审计、会话持久化与版式增强

- **分文体五维权重（`scoring-audit.js` + `scoring.js`）**：`literature_scoring start/score` 可用 `genre` 选文体（如 `yilunwen`、`shuomingwen`、`lunwen`）或直接选档位；八档满分均为 100，但各维不同。`start` 固定档位，`score` 省略则沿用；未指定为通用档，未知档位告警并回退通用，旧会话/旧记录不变，跨档须新建会话。汇总统计同时保留原始平均分与按得分率（%）的跨档比较口径。

  | 档位 | 证据 | 逻辑 | 语言 | 体例 | 完备 | 代表文体 |
  | --- | ---: | ---: | ---: | ---: | ---: | --- |
  | `general` 通用 | 30 | 25 | 20 | 15 | 10 | 未指定 |
  | `argument` 议论说理 | 34 | 28 | 16 | 12 | 10 | 议论文、理论评论、时评、杂文、演讲稿、新闻评论、建议、讲话稿 |
  | `expository` 说明阐释 | 32 | 20 | 22 | 13 | 13 | 说明文、说明书、策划案、倡议书等 |
  | `official` 公务事务 | 28 | 22 | 18 | 24 | 8 | 通知、报告、请示、函、纪要、决定、总结等 |
  | `workplace` 职场商务 | 30 | 22 | 20 | 20 | 8 | 求职信、简历、邮件、工作方案 |
  | `academic` 学术论文 | 34 | 25 | 14 | 15 | 12 | 论文 |
  | `literature` 文学写作 | 16 | 22 | 30 | 14 | 18 | 小说、散文、诗歌、戏剧 |
  | `news` 新闻传播 | 30 | 20 | 26 | 14 | 10 | 消息、通讯、特写、新媒体写作 |

- **证据逐字回对（不是事实核查）**：`start`/`score` 可传受评原文 `text`（纯文本或 Markdown）。每个得分项须用 `quote` 或 `evidence` 中成对引号给出一段原文，红线证据同理；工具对原文和引文做 NFKC、去空白与 Markdown 强调符、引号差异归一后做连续子串回对，缺失或对不上就拒绝该次评分。它只证明“所引字句确在受评文本中”，不证明引文所述事实真实、证据切题或外部出处存在；未传原文时不做回对。会话在 `start` 或首次评分保存原文后，后续不重复传 `text` 仍按同一原文核验。
- **本地规则预检**：`literature_scoring action=precheck`（或评分时传原文自动附预检）用确定性规则统计非空字符/汉字、段落、句数，检查常见成对标点、过长段落/分句、结构提示；议论说理档提示例证/数据/引文的词面线索与主体段占比，说明阐释档提示首尾文采或严谨性词面线索。仅是启发式提示，可能误报/漏报，不核验外部事实、不判断论证质量、文学价值或作者身份，所有告警都须人工复核。
- **独立盲评边界**：本版**未接入第二个隔离模型，也未实现独立盲评**；同一评分调用不隐藏前次成绩，不能自称由独立评审完成。评分规则与协议明确该限制，避免把字面回对/预检冒充盲评。
- **会话持久化（`session-store.js`）**：三类会话——五维评分（`scoring`）、角度创新候选与回滚（`innovation`）、数据质量（`data`）——在工具成功变更后落盘并返回 `persistence` 回执；默认 `$DSH_HOME/dsh-literature/sessions.json`（未设置 `DSH_HOME` 时为用户主目录下 `.dsh/dsh-literature/sessions.json`），可用环境变量 `DSH_LITERATURE_SESSIONS_FILE` 覆盖。写入先写同目录临时文件再改名；同一进程的保存串行排队，避免并发互相覆盖。
  - 每类按创建时间默认最多保留 100 个会话，载入与保存超限时淘汰最旧并告警；载入会容错缺字段、重复/畸形记录与版本差异，损坏或结构不符文件按空会话启动并保留原文件，首次成功保存前只备份一次 `.corrupt-<时间戳>.bak`。目录不可写等保存失败不抛崩工具，但回执 `saved:false` 并记录告警，之后写入成功可恢复。
  - `literature_scoring action=history`（可带 `kind=scoring|innovation|data`）列出会话摘要：ID、标题/文体、时间、次数/状态等，不回显正文与原文；状态中 `persistence.source` 区分 `restored`（已从磁盘载入）与 `empty`（空启动/未启用持久化）。重启后可用原 `sessionId` 续评、看历史、导出统计；评分会话若保存了受评原文，后续引文回对沿用该版本。若含原文/正文，文件为本地明文，请按资料敏感度管理访问。
- **评分统计 Excel 增强**：仍为六表，保留全部数据并新增表头冻结、筛选、数值红黄绿色阶条件格式及综合统计平均得分率原生柱状图（写入缓存值并指向正确的维度行；没有五维记录时图表缓存为空）。测试通过 OOXML/XML 解析校验结构、锚点、数据源与回读值；[2026-12-24 实开验证记录](reports/2026-12-24-office-wps-live-validation.md) 已补真实 Microsoft Excel 打开评分统计工作簿（六表、冻结筛选、条件格式与原生图表）的目视与回读，仍存在记录表部分窄列表头在 80% 缩放下显示不全的可读性问题；未验证 WPS 表格。
- **评分导出可读性（2026-12-26）**：评分统计 `.xlsx` 从第 2 行起自动纵向合并连续相同的非空分组值：评分规则/综合统计/五维评分记录/创新评分记录/数据质量记录按第一列，五维分项明细按分类、维度两级；次级列只在其非空上级分组完全相同处合并，避免跨会话误并。合并值留在左上格，被覆盖格不重复写值，保留表头筛选、冻结、色阶与图表。六表首列所有标签（含未合并的单行标签）统一水平、垂直居中，其他普通列保持默认左对齐；底层 `buildXlsxBuffer` 的 `centerColumns` 为显式选项，不改变未指定时的通用导出。导出副本以及评分提示、创新警告、数据规则说明把成对英文直双引号改为中文弯引号，去掉汉字与阿拉伯数字之间的多余空格；仅规范展示/导出副本，不改受评原文、引文回对依据、持久化会话数据或调用方传入对象。上述六条规则由 `typography.js` 的 `EXPORT_READABILITY_RULES` 单一数据源定义，同一文本注入所有写作与交付模式的协议、设置说明、评分规则目录第六节与 `literature_scoring action=rules` 的返回；通用底层导出仅在显式传 `mergeColumns` / `centerColumns` 时启用相应处理。该同步仍属 0.5.0，可看 `runtime.contract` 是否以 `+export-typography` 结尾、`runtime.features` 是否含 `export-typography` 与 `rule-sync` 来识别；磁盘新代码须重载插件/重启 DSH 后才进入实时会话。
- **Word 以预设排版（`literature_document`）**：新增 `preset` 等参数，详见上文“九、Word 文档”。通用式默认输出不变；公文式、学术式的页眉页脚、目录与页码均为可选或默认；返回 `features` 列明实际启用项，返回 `warnings` 提示需在 Word 更新目录域及依赖本机字体。非法预设报错。[2026-12-24 实开验证记录](reports/2026-12-24-office-wps-live-validation.md) 已补真实 Microsoft Word 与 WPS Writer 对学术式、公文式合成夹具的打开、更新域、分页、回读与目视；Word 仍显示“兼容性模式”、字体依赖与 WPS COM 读数差异等限制见记录。静态 XML 通过不等于排版渲染正确，本次实开也不代表所有文档验收。
- **验证口径**：2026-12-22 磁盘源码 `node --test test/*.test.mjs` 实跑 89/89 通过（含新增 19 项）；会话测试使用临时文件并验证真实默认存储未被写入。未重启或重载正在运行的宿主，因此新版工具参数、持久化和版式需重载插件/重启 DSH 后在实时会话生效；本次未新增真实 Office 渲染或独立模型盲评验证。该验证口径记录的是 0.4.2 发布时点；其后已通过重载插件在真实宿主实测新版 `literature_scoring` 的规则、预检、历史与分档评分，并跑通角度创新最小链与新版 Word 版式参数——见下一节。


## 十·续三、0.4.3 运行时契约修复、版本单一数据源与验证校准

- **版本单一数据源**：新增 `version.js`，从 `package.json` 读取 `PACKAGE_VERSION`。`index.js` 的帮助首行与评分工具 `SCORING_RUNTIME.contract/packageVersion` 直接引用它；`scripts/build-client.mjs` 读取同一版本并注入 `client.js` 的 `DATA.packageVersion`，设置面板徽标改为 `文书工作 v` + `DATA.packageVersion`，不再写死旧版号。`package.json` 的版本与描述、提示词协议头部、技能说明、README 与更新日志同步为 **0.4.3**；历史报告、旧版本日志条目与说明历史来源的注释保留旧版号；运行中的帮助与规则标题不再写入旧版本号。安装目录名仍保留 `dsh-literature-0.3.0` 以兼容旧 `link:`，`engines.dsh` 声明范围不变。
- **AI 率改写输出契约修复**：`literature_ai_rate` 在 `humanize` 且带 `runId` 时，返回对象包含 `revision` 字段，但旧 `AI_TOOL_OUTPUT` schema 未声明该属性，宿主的 `additionalProperties:false` 校验拒绝结果，导致调用方拿不到改写文本；工具在返回前已写盘还留下未被引用的修改对照工作簿。现已在输出 schema 中明确声明 `revision`（成功时的 `output.path/format/bytes/defaulted`、`stats`、`summary`、`note`，以及写盘失败时的 `error`），并清理对象字面量里重复的 schema 键。回归验证：成功调用只生成一份六表 `.xlsx`，改写文本与修订信息均通过 schema；写盘失败只返回 `revision.error`，仍通过 schema，不伪造 `output`。修复前在用户工作区遗留的两份孤儿对照表不会被自动删除，需用户明确同意后另行清理；修复后实时验证生成的 `-3.xlsx` 是正常交付，不是孤儿。
- **评分工具实时版本可辨识**：`literature_scoring` 的每次响应都附带 `runtime` 指纹（`packageVersion`、`contract`、`actions`、`features`），可直接区分宿主实际加载的是新版还是缓存旧模块。此前在真实宿主重载后验证了 `rules`、`precheck`、`history` 的新枚举/分档规则、引文逐字回对，以及最小创新链到 Word 导出的链路；随后重载复测 `preset=official` 及页眉、页脚、目录域、页码域等 OOXML 结构。**这些实时证据是在 0.4.2 模块上取得；本次 0.4.3 的磁盘改动如需在线生效，仍应重载插件/刷新界面。**
- **0.4.3 验证范围**：磁盘源码全量 `node --test test/*.test.mjs` 94 项全部通过，其中新增 `test/release-consistency.test.mjs` 2 项锁住版本、帮助、协议、构建产物与文档的一致性；`node scripts/build-client.mjs` 重建客户端并校验 7 大类/42 文体/30 作家及注入版本。未新增真实 Microsoft Office/WPS/Excel 渲染验收；宿主内 `literature_scoring` 的 `start→score→export` 完整写盘链、模块化正向生成链与创新绿灯等分支仍未逐项实机覆盖，不能把隔离测试或静态 OOXML 检查当成上述实机通过。
- **非本插件的既有告警**：重载插件时曾见 `image-gen: tool "generate_image" is already registered`。只读核对显示 profile 中 `dsh-free-image` 与 `dsh-image-gen` 都声明了 `generate_image`，是这两个其他插件的工具重名；本插件不注册该工具，也未修改或停用它们。


## 十·续四、0.4.4 使用文档、协议声明与兼容基线调整

- **面向使用者的两份新文档**：[使用协议与风险告知](docs/USAGE_AGREEMENT.md)说明协议接受、辅助工具定位与文责、禁止滥用、六类功能/验证边界、本地与第三方数据处理、停止适配 rc.3 与强制版本豁免风险、MIT 许可证与责任限制；[使用说明](docs/USER_GUIDE.md)提供安装版本确认、界面与设置优先级、八类常见任务、11 条命令/10 个工具速查、交付文件与覆盖规则、默认明文会话位置及故障排查。执行模型的规则仍在[提示词协议](docs/PROMPT_PROTOCOL.md)，本次同步为 0.4.4 并补充工具不可用时不得伪造与兼容声明。
- **兼容基线改变**：`engines.dsh` 从 `>=0.3.0-rc.3 <0.4.0-0` 收紧为 `>=0.3.0-rc.4 <0.4.0-0`。**0.4.4 起不再适配、测试、迁移或修复 DSH 0.3.0-rc.3**；rc.4 是声明的最低基线，但“声明支持”不代表所有功能都已在真实 Office/WPS、完整模型链路或全部宿主版本逐项验收。历史 0.4.3 测试与报告保留原样，仅作为当时证据。
- **强制版本豁免风险**：DSH 的强制版本豁免只是接受不兼容风险，不是修复，也不会使受排除版本进入支持范围。对 rc.3 或其他范围外版本强制安装，可能出现插件/bundle 加载失败、工具参数契约被拒绝、导出/持久化失败、数据损坏或丢失、宿主不稳定；工具缺失时应如实报告，不得编造结果。使用者需自行备份 profile、插件配置、会话存储与重要输出，风险自担（法律强制规定除外）。
- **版本与验证**：`package.json`、包描述、`index.js` 兼容注释、提示词协议头部、技能说明、README、CHANGELOG 与测试断言同步为 0.4.4，`client.js` 由同一版本源重建；`test/core.test.mjs` 与 `test/regressions.test.mjs` 更新断言，`test/release-consistency.test.mjs` 新增第 3 项锁住新 `engines` 范围、使用协议/说明关键声明与 README/技能链接。实际测试与构建结果见[更新日志](CHANGELOG.md)。本轮更新的是磁盘源码，当前运行中的宿主未由本次操作重启，实时工具/徽标仍需重载或刷新后才显示新版；此前宿主内已验证证据不等同于对新版所有功能的实机验收。

## 十·续五、0.4.4 同版修订（2026-12-24）：项目归属、隐私清理与真实 Office 实开

- **项目署名与许可证**：`package.json` 的 `author`、`LICENSE` 的 `Copyright (c) 2026 Ethostella`、`version.js` 的共享 `PACKAGE_AUTHOR` 与设置面板底部动态版权行统一为 **Ethostella**；原创代码与随包参考规则采用 MIT License，权利人的授权确认见下条及归属说明。
- **隐私清理**：历史报告中的本机个人绝对路径改为通用占位并注明脱敏整理，不改写历史结论；旧合成 DOCX 属性与正文无真实姓名或本机路径。`test/release-consistency.test.mjs` 新增发布清单递归扫描，检查本机用户名、具体 Windows 用户目录路径与 `wxid` 线索，避免个人标识再次混入随包文件（测试使用运行时用户名，不在源码硬编码个人账号）。
- **参考规则来源已由用户确认，许可为 MIT**：逐项来源、核对结果与授权记录见 [嵌入材料来源、授权与归属说明](docs/MATERIALS_ATTRIBUTION.md)。7 份规则材料中 6 份逐字提取、降 AI 率规则由原 16 条派生为 18 条。原 Office 属性只表明创建应用/设备（`HONOR Docs`），不是作者或授权主体；2026-12-24 用户说明这些参考材料是本人撰写或用手机端 DeepSeek 生成，并明确选择按与项目相同的 **MIT License 随插件复制、修改和分发**。7 份嵌入文本及两份角度设计参考据此纳入项目 MIT 许可范围，署名 **Ethostella**，不再列为“授权待确认”。该记录来自权利人的来源声明与许可选择，不是独立版权鉴定。
- **真实应用实开（Windows 桌面，合成夹具）**：Microsoft Word 16.0.20625 实际打开学术式与公文式 DOCX，目录/PAGE 域更新、分页、标题、摘要关键词、引用列表、表格和页眉页脚回读并目视；WPS Writer 12.1.0.28599 实际打开两份，学术目录 7 条更新且公文两页页脚“— 1 — / — 2 —”经全页视图确认；Microsoft Excel 16.0.20625 实际打开评分统计六表 XLSX，验证冻结、筛选、条件格式、原生柱状图与初评 70/复评 87 等数据。详见[真实 Office / WPS 实开验证记录](reports/2026-12-24-office-wps-live-validation.md)。
- **实开保留的边界与问题**：Word 两份均显示“兼容性模式”，方正小标宋简体缺失存在字体回退；WPS COM `Footer.Range.Text` 返回“— 3 —”与实际两页截屏不一致，只记读数差异不冒充渲染错；Excel 记录表在 80% 缩放下部分窄列表头显示不全，数据未丢。未测试 WPS 表格、PDF 导出、其他导出物或全部平台。
- **自动回归**：2026-12-24 `node --test test/*.test.mjs` 全量 **99/99 通过**（新增归属/授权声明与隐私扫描 2 项）；`client.js` 仍由同一构建脚本重建并校验署名注入，版本保持 0.4.4。修改磁盘文档、测试与客户端后，运行中的宿主需刷新或重载才会载入最新版；本轮不重启用户宿主。
## 十·续六、0.5.0 安全加固（2026-12-24）

本版依据《dsh-literature 0.4.4 独立技术审查报告》处理 F-01 至 F-08；逐项实现、迁移与证据见 [更新日志 0.5.0](CHANGELOG.md)。以下为对使用者最重要的变化：

- **路径参数为向后不兼容变更**：五类文件工具只接受当前会话工作目录内的相对路径，不再接受绝对路径或回退进程 cwd；缺调用上下文、越界、UNC、`..`、ADS/控制字符、符号链接/联接点逃逸失败关闭。需切换目录请先切换会话工作目录。使用者规则与错误处理见[使用说明](docs/USER_GUIDE.md)与[使用协议](docs/USAGE_AGREEMENT.md)，执行模型细则见[提示词协议第十八节](docs/PROMPT_PROTOCOL.md)。
- **解析不可信文档更保守**：ZIP/OOXML 默认限制输入 64 MB、4096 条目、单项解压 64 MB、总量 128 MB、压缩比 200；拒绝加密/多卷/ZIP64/重名/坏路径/重叠等结构，逐项校验解压长度与 CRC32。静态兼容预检不再只看目录，损坏 CRC 判 `fail`；解析产物通过只表示本次结构/完整性检查，不代表已在 Office/WPS 实开。上限是特定资源边界，不保证防御所有恶意输入或替代杀毒。
- **CSV 导出默认防公式注入**：危险前导（含空白/控制字符/Unicode 零宽变体）加单引号中和，可能改变原始字面；仅底层 `rowsToCsv` 可显式关闭，工具调用默认始终中和。保真需求的调用方须知情并自行承担风险。
- **输出不再静默覆盖**：隐式输出独占避让，显式已有文件默认拒绝；用户确认后传 `allowOverwrite: true` 才先做不重名备份并原子替换。并发覆盖排队，备份独立保留。显式输出目录/路径仍须在工作区内且不能经链接逃逸。
- **依赖与 CI 治理**：测试依赖锁定到 `3.20.1` 并提交锁文件；CI 使用最小只读权限、固定完整提交 SHA 的两个官方 Actions、Node 22、`npm ci --ignore-scripts --no-audit --no-fund`、全量测试、客户端重建 diff 检查与打包内容检查。0.5.0 初次加固时本地验证了锁定依赖、构建与自动断言，**当时未在 GitHub Actions 真实运行工作流，也未执行依赖漏洞审计**；2026-12-25 发布准备时补做官方 npm registry 审计（0 个已知漏洞），截至2026-12-25尚未推送，不能把本地 YAML/静态校验当作 Actions 已通过。**2026-12-26 后续实跑**：提交 `85ae077` 已推送到公开仓库 `main`，[GitHub Actions run 51882683287](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51882683287) 的 `test` 作业在 `ubuntu-latest` 实际运行并成功，M-04 关闭；云端日志未下载，具体边界、原始 API 回执位置与仍未验证的真实宿主/Office 等项目见[发布记录](reports/2026-12-25-release-test-checklist-and-upload-prep.md)。
- **验证边界（0.5.0 加固时）**：105/105 自动测试通过；连续两次重建 `client.js`（0.5.0，磁盘 210711 bytes）SHA-256 一致为 `5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940`。本轮未重做 Office/WPS/Excel 实开，0.4.4 的历史实开记录与限制仍只适用于当时版本与合成夹具；[实开验证报告](reports/2026-12-24-office-wps-live-validation.md)已标明许可初稿状态与后续确认的关系，权威归属见[嵌入材料归属说明](docs/MATERIALS_ATTRIBUTION.md)。未重启运行中的宿主，重载/刷新后生效。 2026-12-25 发布准备复跑自动测试并补充实际发布归档验证，完整清单、方法、证据索引与未完成项见[发布前测试清单与执行记录](reports/2026-12-25-release-test-checklist-and-upload-prep.md)；仍不把历史 0.4.4 Office/WPS 实开当作 0.5.0 复验。

## 附：工作区配套——写作流程编排器（不随插件包发布）

- **位置**：工作区 `literature-workflow/`，含 `workflow.mjs`（编排器）、`workflow.test.mjs`（24 项 mock 测试）、`README.md` 与 `CHANGELOG.md`；工作区根 `AGENTS.md` 写入强制使用规则，另有长期记忆规则。插件安装目录内不含该编排器。
- **职责**：Agent 侧调度层，将本插件流程固化为阶段状态机：`begin` 调 `literature_run(mode:auto)` → 对比文章要求与冻结设置（板块/文体/文风/字数/交付格式）→ 有出入先经 `ask_user_question` 询问 → `confirm(agree)` 按用户选择调整本轮或保留设置 → 按返回阶段推进整篇、角度创新（候选/选择/放宽/回滚/定稿）或逻辑模块（计划/逐模块审阅/整合）→ `deliver` 调 `literature_document` 导出并调 `literature_ai_rate` 提示，另有 `recordRevision` 对应修订对照。正文由 Agent 写，评分/门禁/导出/评估仍由插件工具完成，编排器不伪造任何结果。
- **触发口径**：依赖工作区 `AGENTS.md` + 长期记忆约束遵循规则的 Agent，不是 DSH 内核钩子，也不是插件自带的自动消息拦截；若需宿主级强制自动注入，需要另行开发 DSH 插件。
- **覆盖保护**：`confirm(agree=true)` 后会校验插件实际返回的文体/板块；若宿主仍用旧设置（如本机 2026-12-22 实测的 `genre` 未生效），编排器返回 `override_not_applied` 并停止，不进入正文生成。遇此情况请按上文重载插件/刷新界面或重启 DSH 后重试。
- **验证范围**：编排器 24 项 mock 测试全部通过。2026-12-22 晚自建基准将磁盘插件源码隔离挂载为真实工具（不改设置、不重启），真实跑通 23/23 集成检查：确认冲突 → 覆盖后进入创新会话 → 真实偏离度评分 → 选候选 → 回滚红灯/绿灯 → 定稿 → Word/AI 率、两模块逐块审阅与整合导出、修订对照 Excel、同名覆盖守卫；另有 42 项对抗/故障注入检查（28 通过、14 暴露边界缺陷）。正文与评分证据是自建合成夹具，只证明流程、门禁与导出，不代表真实 LLM 写作质量或 Office/WPS 实机验收。运行中宿主探针仍发现上述 `genre` 覆盖未生效，编排器正确停为 `override_not_applied`；在运行中宿主上的真实端到端链路仍需重载/重启后复验，不能据此称宿主问题已修复。评分明细与缺陷见 [工作流与回归基准报告](reports/0.4.0-workflow-benchmark-2026-12-22.md)。本节记录的是 0.4.0 基准时点；当前版本与测试数量见卷首、§十一与“十·续六”（当前 0.5.0 为 105 项）。

## 十二、免责声明与安全底线

本插件的使用条件、权利与风险详见[使用协议与风险告知](docs/USAGE_AGREEMENT.md)（不改变 MIT 许可证）；操作见[使用说明](docs/USER_GUIDE.md)。

不编造、不伪造来源、数据与名家原文；未核实标“待考/未能核实”；表格缺失不补造；默认 Word/Excel 正常导出并告知路径；覆盖已有输出、删除、外发、付费、安装软件、修改权限须确认；不绕过权限与审批；不把 AI 生成、样例或模拟冒充真实史料或官方检测；不替代人工审查、出版审读与文责。
