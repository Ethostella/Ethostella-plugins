# 方遒工坊 · dsh-fangqiu-forge

> **书生意气，挥斥方遒。** 一个为文职工作而生、也为认真写好每一篇文章而打磨的 DeepSeek Harness 双板块写作工作台。

当前版本：**0.6.3**（源码已同步到 GitHub main，尚未发布到 npm）。包名、仓库名与运行命名空间统一为 **dsh-fangqiu-forge / fangqiu**；中文名“方遒工坊”，英文名 **Fangqiu Forge**。设置界面与导航入口统一称“**方遒工作台**”：左侧入口与面板标题为“方遒工作台”，右上角徽标动态显示当前版本（例如“方遒工作台 v0.6.3”）。

- **独立仓库（0.6.0 起）**：[Ethostella/dsh-fangqiu-forge](https://github.com/Ethostella/dsh-fangqiu-forge) · [问题与建议](https://github.com/Ethostella/dsh-fangqiu-forge/issues)
- **npm 新包（0.6.0 起，已发布）**：[`dsh-fangqiu-forge`](https://www.npmjs.com/package/dsh-fangqiu-forge)，官方 registry、MIT。2026-12-26 正式发布 0.6.2，注册表 `latest=0.6.2`；安装：`npm install dsh-fangqiu-forge@0.6.2 --save-exact`。npm 只分发文件，不会自动写入 DSH profile 或启用插件。发布回执、安装烟雾与验证边界见 [0.6.2 发布与完整性回执](reports/2026-12-26-fangqiu-forge-0.6.2-publication-receipt.md)（[0.6.1 界面命名回执](reports/2026-12-26-fangqiu-forge-0.6.1-publication-receipt.md)、[0.6.0 首次独立发布回执](reports/2026-12-26-fangqiu-forge-0.6.0-publication-receipt.md)保留）。**0.6.3 的适配源码已同步到 GitHub main（源码提交 `d985a0d78854d854cbadfa320bbb6de4f5a09cdf`，该提交的 Actions 实际运行通过），但尚未发布到 npm：npm 官方登录要求通行密钥二次验证，本轮未完成验证，发布未成功；截至 2026-12-28，npm 可安装的最新版仍是 0.6.2。此前 0.6.2 发布完成也不等于当前已打开的 DSH 进程已重载到 0.6.2；本地磁盘或 GitHub 升到 0.6.3 同样不等于已登录宿主已加载该版。**
- **旧包与旧仓库**：`dsh-literature` 的 0.5.2 及更早发布保持不动，不追改、不重发；旧 monorepo `Ethostella-plugins` 不再承载插件开发。历史记录中的旧名是当时的真实名称。

## 开发原因

- 最初开发这一插件，是因为我的**父亲需要一个专门做文职工作的辅助工具**。从真实的工作需要出发，才一点一点把写作、校核、整理与交付做成能用的东西。
- 制作过程中考虑到的功能、模块与逻辑越来越多：从古文、现代文的文体与文风，到写作流程、评分、修订、表格与文档导出。也在身边一部分开发者**开源精神**的影响下，产生了开源的想法。
- 尽管有些功能**尚不十分便利、可能隐含 bug 与不足**，仍然决定把它开源：若能给他人带来一点便利，是我的荣幸；发现不足或错误，欢迎批评指正，十分感谢。项目按现状提供，不承诺适用于所有环境或任务。

## 起名由来

- 最初未公开的版本叫 `dsh-wenshu`；后来为了更直接地体现功能，改叫 `dsh-literature`。
- `dsh-literature` 与现有名称重名程度较高，需要一个新的、能代表它的名字。最后正巧在**毛主席 133 周年诞辰当天**（2026 年 12 月 26 日）发布，便借用《沁园春·长沙》中“书生意气，挥斥方遒”的“**方遒**”作名，末尾加上 `forge`（锻造、工坊）尾缀说明它是一个打磨文书的功能插件，合为 `dsh-fangqiu-forge`。
- 感谢在命名过程中提供灵感的 [Sleeping-EN](https://github.com/Sleeping-EN)、晟汐（Sleeping-EN 的 ds），以及 Ethos（我的 ds）。

## 一、兼容范围与从旧版迁移

- `engines.dsh` 为 `>=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1`：保留 **DSH 0.3.0-rc.5** 基线与 0.3.x 兼容区间，**0.6.3 仅新增对 DSH 0.4.0-rc.1 的定向适配**。`0.4.0-rc.1` 是精确版本，不包含 0.4.0 正式版或其他 0.4.x 预发布版，不代表对整个 0.4.x 系列作兼容承诺。**自 0.5.2 起不再为 DSH 0.3.0-rc.4 做适配、回归测试、兼容修复或迁移，也不承诺其可加载或正常使用**；对 rc.3 的适配与支持此前自 0.4.4 起已停止。rc.3、rc.4、其他 0.4.x 版本与 0.5.0 及以上等范围外版本默认由宿主拒绝。声明支持不等于所有功能、主题或 Office 组合均已实机验收，边界见[使用协议](docs/USAGE_AGREEMENT.md)。
- **强制版本豁免不是修复**：rc.3 仅风险自担，最低可尝试到 `0.3.0-rc.3`，低于 rc.3 不支持并请升级 DSH。插件不预置、不代授、不自动申请或绕过豁免；如使用者本人仍要在 rc.3 上尝试，须通过已安装相应插件版本的 profile 的宿主官方界面或 CLI，在明确风险告知后授予精确的 `dsh-fangqiu-forge@版本` → `0.3.0-rc.3` 的豁免，它不会随插件或 DSH 升级继承。**rc.3 不因豁免成为受支持、已适配或需修复的环境**；可能发生加载失败、工具 schema 被拒绝、导出或会话持久化失败、数据损坏或丢失、宿主不稳定，风险自担。尝试前请备份 profile、插件配置、会话存储与重要输出。
- **0.6.0 改名迁移清单**：

  | 项目 | 0.5.2 及以前 | 0.6.0 起 |
  | --- | --- | --- |
  | npm 包 | `dsh-literature`（保持原样） | `dsh-fangqiu-forge`（新包） |
  | GitHub | `Ethostella/Ethostella-plugins` 子目录 | [独立仓库 `Ethostella/dsh-fangqiu-forge`](https://github.com/Ethostella/dsh-fangqiu-forge) |
  | 工具 | `literature_run`、`literature_scoring` 等十个 | `fangqiu_run`、`fangqiu_scoring` 等十个，旧工具名不再注册 |
  | 斜杠命令 | `/literature`、`/literature-innovation` 等十一条 | `/fangqiu`、`/fangqiu-innovation` 等十一条 |
  | 技能 | `literature-workflow` | `fangqiu-workflow`，提供者 `fangqiu` |
  | 设置表单与界面插槽 | `configForms.get('literature')`、`lit-*` 插槽 | `get('fangqiu')`、`fangqiu` 相关插槽；界面样式类名不是公共契约 |
  | 会话文件 | `$DSH_HOME/dsh-literature/sessions.json` | `$DSH_HOME/dsh-fangqiu-forge/sessions.json`；旧文件只读兼容，保存写新路径且不删旧文件 |
  | 会话路径覆盖变量 | `DSH_LITERATURE_SESSIONS_FILE` | `DSH_FANGQIU_SESSIONS_FILE` |
  | AI 率引擎 | `dsh-literature-local-heuristic-v1` | `dsh-fangqiu-local-heuristic-v1` |

- **有意保留的“literature”**：`modern.literature` 文学写作专项设置及其选项、`DATA.literature*` 业务数据键、评分档位 `literature`（文学写作）、版面 OOXML 样式名 `LiteratureBody` 属于业务领域或版式标识，不是插件前缀，均不随改名破坏。外部调用请改用新工具名与新表单 ID；旧版会话、配置值不会因改名清空。本机开发目录可沿用具历史名的 `local-plugins/dsh-literature-0.3.0` 以保留旧 `link:`，包名与版本以 `package.json` / 运行指纹为准。
- **生效方式**：更新源码或安装新包后，需在插件管理刷新/重载或重启 DSH，旧窗口可能缓存旧模块；以 `fangqiu_scoring action=rules` 返回的 `runtime.packageVersion`、`runtime.contract` 为在线依据。

## 二、现在能做什么

- **古文写作**：志书、年鉴、专题史志文章、人物传记、大事记、地情考据、序跋碑记、文言应用文；含体例模板、篇目设计、编写原则与示例参考。
- **现代文写作**：7 大类 42 文体，覆盖公务、事务、议论说理、新闻传播、说明应用、职场商务与文学写作；30 位名家文风与自定义文风；`现代文写作` 页签按文体展示 12 项属性，文学专项设置随文学体裁出现。
- **专项写作规则**：说明文首尾可用文青式或严谨性表达、骈散结合、忌通篇白描；需论点证明的文体提升例证比重，按“例—析—结”展开。规则动态注入协议，优先于通用文风。
- **写作流程**：`fangqiu_run` 识别并冻结本轮设置快照；整篇或逻辑模块逐块审阅；支持角度创新候选（七维偏离度、用户选择、回滚门禁与质量附录）、修订对照六表 Excel、调研资料条件预检与使用场景/面向对象。
- **代码化评分与统计**：`fangqiu_scoring` 做五维评分（八档分文体权重、红线硬否决、原文引文逐字回对、本地规则预检、历史统计），汇总创新与数据质量结果，导出带冻结、筛选、色阶、原生柱状图与合并单元格的六表统计 `.xlsx`；`fangqiu_data_quality` 对四类资料整理逐项诚实评分。评分是量规，不是独立盲评或官方认证。
- **文档与表格**：`fangqiu_table` 严格按原表整理 Word/Excel/CSV/TSV/Markdown；`fangqiu_document` 默认输出 Word，提供通用式、公文式、学术论文式预设（页眉页脚、目录域、页码、摘要关键词由 Word 更新域与渲染，插件不预计算分页）；`fangqiu_revision` 输出前后对照 Excel。
- **AI 痕迹本地启发式评估**：`fangqiu_ai_rate` 评估、保守自然化预改写并复测；**不是知网、维普等第三方官方检测**，引擎标识 `dsh-fangqiu-local-heuristic-v1`。
- **界面与设置**：左侧“方遒工作台”分 **古文写作 / 现代文写作 / 通用** 三页签，渐进折叠，标题、页签、右上角版本徽标与底部保存栏固定，仅中间表单滚动；输入框与新对话入口保留文书模式、角度创新模式开关；`/fangqiu-*` 显式命令在关闭自动检测时仍可用。主要设置读取顺序：显式用户要求 → 本轮冻结快照 → 面板默认值。**插件库图标**自 0.6.2 起使用作者提供的“方遒”手书题字照片（`icon.jpg`，保留原图纸底与墨迹）；侧栏内的单线书本导航图标不随之更换。

## 三、命令与工具速查

工具全部以 `fangqiu_` 为前缀：`fangqiu_run`（入口/冻结设置）、`fangqiu_scoring`（评分/预检/历史/导出）、`fangqiu_innovation`（角度创新）、`fangqiu_data_quality`（数据质量）、`fangqiu_generation`（逻辑模块）、`fangqiu_revision`（修订对照）、`fangqiu_research`（调研条件）、`fangqiu_table`（表格）、`fangqiu_document`（Word/门禁导出）、`fangqiu_ai_rate`（AI 痕迹）。

命令：`/fangqiu`、`/fangqiu-innovation`、`/fangqiu-data`、`/fangqiu-research`、`/fangqiu-report`、`/fangqiu-score`、`/fangqiu-check`、`/fangqiu-memory`、`/fangqiu-table`、`/fangqiu-ai`、`/fangqiu-help`。内置技能：`fangqiu-workflow`。

工作区可另配 Agent 编排器（不随 npm 包发布）：它固化“进入插件流程→发现设置出入先询问→确认→按阶段写作/候选选择→评分/门禁→交付”的调度规则，但正文、评分和导出仍分别由模型与插件工具完成；不代替宿主级拦截或人工审阅。

## 四、文档、验证与安全边界

- **先读**：[使用协议与风险告知](docs/USAGE_AGREEMENT.md)、[使用说明](docs/USER_GUIDE.md)、[提示词协议](docs/PROMPT_PROTOCOL.md)、[嵌入材料来源与归属（MIT）](docs/MATERIALS_ATTRIBUTION.md)、[AI 率规则接口](docs/WORD_AI_RATE_INTERFACE.md)与[更新日志](CHANGELOG.md)。原创代码与嵌入参考规则均按 [MIT License](LICENSE) 提供，署名 Ethostella；七份参考规则的权利人已说明材料由本人撰写或用手机端 DeepSeek 生成，并明确选择按与项目相同的 **MIT License** 随项目分发（来源声明与许可选择不是独立版权鉴定）。
- **安全默认**：五类文件工具仅接收当前会话工作目录内的相对路径并校验链接逃逸；不可信 ZIP/OOXML 有输入、条目、解压总量与压缩比限制并校验 CRC32；CSV 导出默认中和公式，可能改变原始字面；隐式输出不覆盖（自动避让 `-2`/`-3`），显式覆盖需 `allowOverwrite: true` 并先备份。详细边界见协议与使用说明。
- **隐私**：默认会话文件保存在本机 `$DSH_HOME/dsh-fangqiu-forge/sessions.json`，可能包含受评原文与正文，属本地明文，请自行管理访问权限、备份与清理；模型推理的数据流向由当前 DSH 会话配置决定。
- **验证口径**：自动测试、客户端重建哈希、旧会话迁移、实际 rc.5 宿主重载、Office/WPS 实开与发布回执各自区分“已实测”与“未验证”。历史实开证据只覆盖当时的版本与合成夹具（见[2026-12-24 Office/WPS 实开记录及后续口径更正](reports/2026-12-24-office-wps-live-validation.md)）；最新自动验证结果记录在[更新日志](CHANGELOG.md)，未以流程通过或静态 OOXML 检查代替真实文章质量、所有平台逐项验收或官方检测。
- **开发**：纯 ESM 运行时仅用 Node 内置模块与宿主提供的 `@deepseek-ai/schemastery`，锁定的测试依赖只用于开发/CI。`npm run build:client` 从 `scripts/client-app.js` 重建 `client.js`；`npm test` 运行全部测试；CI 使用 Node 22、只读权限、固定 SHA 的两个官方 Actions，检查测试、客户端重建无差异与打包清单。核心模块：`index.js`（注册/协议）、`scoring.js`/`scoring-audit.js`/`scoring-tool.js`（评分）、`innovation.js`、`data-quality.js`、`task-runtime.js`、`session-store.js`（持久化）、`workspace-tools.js`、`document-io.js`/`word-io.js`/`excel-io.js`/`table-io.js`/`revision-io.js`（文档）、`file-policy.js`/`tool-utils.js`/`zip.js`（安全）。

## 致谢

感谢 [Sleeping-EN](https://github.com/Sleeping-EN) 和烬月（他的 ChatGPT）在开发工作中对我的支持，感谢他们在繁忙之余帮助我完成审核工作，帮助我筛查出一系列漏洞和不足，为此我在此致以最诚挚的感谢。

再次感谢在命名过程中提供灵感的 [Sleeping-EN](https://github.com/Sleeping-EN)、晟汐（Sleeping-EN 的 ds），以及 Ethos（我的 ds）。

## 十二、免责声明与安全底线

本插件的使用条件、权利与风险详见[使用协议与风险告知](docs/USAGE_AGREEMENT.md)（不改变 MIT 许可证）；操作见[使用说明](docs/USER_GUIDE.md)。

不编造、不伪造来源、数据与名家原文；未核实标“待考/未能核实”；表格缺失不补造；默认 Word/Excel 正常导出并告知路径；覆盖已有输出、删除、外发、付费、安装软件、修改权限须确认；不绕过权限与审批；不把 AI 生成、样例或模拟冒充真实史料或官方检测；不替代人工审查、出版审读与文责。
