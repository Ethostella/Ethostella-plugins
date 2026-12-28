# 更新日志

本项目遵循“主版本号．次版本号．修订号”的版本约定。日期为本地日期。

## 0.6.3 — 2026-12-28

### DSH 0.4.0-rc.1 定向适配（已发布到 npm 与 GitHub）

- **兼容声明**：补丁版本升至 `0.6.3`；`engines.node` 仍为 `>=22`，`engines.dsh` 由 `>=0.3.0-rc.5 <0.4.0-0` 扩为 `>=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1`。保留 rc.5 基线及 0.5.2 起停止为 rc.4 适配、rc.3 仅可由使用者本人按宿主官方机制申请精确风险豁免的既有政策（未预置或授予任何豁免）。`0.4.0-rc.1` 为精确追加，不是对 0.4.0 正式版、rc.2 或其他 0.4.x 的适配承诺。
- **适配范围与实现**：核对已安装 DSH `0.4.0-rc.1` 的宿主模块后，插件所用的工具注册、命令处理、技能提供者、`agent.steer/inject` 消息入口、配置表单与客户端插槽契约仍可用；本版未改动写作、评分、导出、存储或设置逻辑，无需迁移配置或会话。工具名、命令名、技能名、插槽 ID 与数据格式不变。`package.json`、`package-lock.json`、运行时动态版本、包描述、说明文档、提示词协议、技能说明及重建的 `client.js` 同步为 0.6.3；旧版日志、历史发布回执与图标原图保持不动。
- **兼容核查（宿主实装模块 + 隔离探针）**：以本机已安装 DSH `0.4.0-rc.1` 运行时在 Node `v24.22.3` 下加载插件，用宿主 `dsh-tools` 的真实工具定义校验器逐项验证十个注册工具的输入/输出 schema、`output.render` 与 `presentCall` 通过；检查十一条命令注册元数据、`fangqiu-workflow` 技能提供者的 `list/get` 返回字段。另静态核对宿主 `dsh-agent-loop` 的 inbox/steer/inject、`dsh-llm` 消息构造、`dsh-client-ui-renderer` 的 SlotRegistry 动态 `inject`、侧栏 `sidebar.panellist`、主区域 `main`、输入框 `conversation.composer.dock`、`conversation.hero.frame` 与 `configForms` 接口。探针仅为隔离上下文中的实际宿主校验器/源码核对，**不是**完整挂载宿主、登录状态下的真实窗口交互或模型推理验收；未在真实宿主重载后重新截图验收界面或重跑 Office/WPS 实开。
- **自动验证**：Node `v24.22.3` 下 `node --test test/*.test.mjs`、系统 Node `v24.22.1` 下 `npm.cmd test`，以及临时 Node `v22.24.0` 下 `node --test test/*.test.mjs`，三组均为 **127/127 通过、0 失败**（保留原 125 项，新增 2 项 rc.1 定向范围、文档与发布状态回归）；`client.js` 由构建脚本重新生成，Node 24 与 Node 22 两次重建哈希一致，磁盘 **210694 bytes**、SHA-256 `059c6b25d9bb3f083adabfbb5bdff2769aab4f670467066cfb505b75aaa91bff`，内嵌 `DATA.packageVersion=0.6.3`、7 类、42 文体、30 文风。详细验证范围、命令结果与边界见 [0.6.3 rc.1 适配核查记录](reports/2026-12-27-fangqiu-forge-0.6.3-rc1-adaptation.md)。
- **正式发布与完整性（2026-12-28）**：`0.6.3` 已由官方 npm CLI 发布到 `https://registry.npmjs.org/`，用户本人在 npm 官方验证页完成通行密钥/一次性授权；受理后注册表先有一段异步处理，轮询至 `2026-12-28T04:43:28.931Z` 可见 `0.6.3`，未重复提交或覆盖。权威回读 `latest=0.6.3`；官方归档 **622394 bytes、90 文件、解包 1646340 bytes**，SHA-256 `eb89fc8bf56266509539fbb19f638b3e55632728d01751ef1f64492c0d2ed903`，SHA-1 与 SHA-512 完整性均与发布前已测候选逐字节一致。解包补入工程锁文件并复用已锁依赖后的副本自动测试 **127/127 通过**；这是补锁验证副本，不冒充 npm 原样归档自带锁文件。发布状态回写后的工作区版本另行在系统 Node `v24.22.1`、宿主随附 Node `v24.22.3` 与临时 Node `v22.24.0` 三组全量复跑，均 **127/127、0 失败**。GitHub 适配源码提交 `d985a0d78854d854cbadfa320bbb6de4f5a09cdf` 的 `test` 运行 `52190118158` 为 `completed / success`。详见 [0.6.3 发布与完整性回执](reports/2026-12-28-fangqiu-forge-0.6.3-publication-receipt.md)。**已发布归档不可覆盖**：其包内 README、日志与适配报告仍是发布前快照；发布后的状态回写仅同步到工作区源码与 GitHub main，不改变归档、运行逻辑或当前已运行宿主的加载状态。

## 0.6.2 — 2026-12-26

### 插件库图标换为“方遒”手书题字

- **图标资产更换**：按作者在本次会话提供的“方遒”手书题字照片（1250×1250 RGB JPEG，94187 bytes，SHA-256 `71b4f37a046914e955dd4c0c007da88b7c4db2b5bf246163a05d93d67f88cf5a`），以原图字节落盘为 `icon.jpg`，不重绘、不裁切、不压缩。`package.json` 的 `exports["./icon"]` 与发布 `files` 指向 `icon.jpg`；旧 `icon.svg` 从包中移除。原图纸底与墨迹保留，图标由 DSH 插件管理/设置列表按包内元数据读取，插件不另画背景。
- **仅换插件库图标**：插件库与设置中本插件图标换为上述题字；左侧导航栏的单线书本图标、界面布局、工具名、命令名、技能名、配置键、数据与会话格式不变。补丁版本从 0.6.1 升至 0.6.2；README、使用说明、使用协议、提示词协议、材料归属说明、技能说明和测试同步。
- **发布前自动验证**：Node `v24.22.3` 下 `npm test` **125/125 通过、0 失败**（保留原有 124 项，新增 1 项图标元数据、JPEG 标记、原始字节数与 SHA-256 的回归断言）；修改涉及的语法检查通过；`client.js` 连续两次重建哈希一致，磁盘 210694 bytes、SHA-256 `10798028ac7cd774dcb3e3a071bd7f4b951c194165c00d6b9496ddc243e6cc54`，构建读取 `DATA.packageVersion=0.6.2`。所供 JPEG 由 Pillow 完整 `verify`/`load` 与 Windows GDI+ 两种解码器独立确认可读，1250×1250、RGB、24 bpp、94187 bytes；其 EOI 在偏移 94161，EOI 之后另有 24 个非像素字节，本次连同原图完整保留，不重编码。`npm pack --dry-run --json --ignore-scripts` 通过，候选归档 **87 文件**，包含 `icon.jpg`（94187 bytes）且不含 `icon.svg`。本版只更换图标资产与版本/文档，未在已登录 DSH 窗口实机重载验收；发布后回执另记。

### npm 0.6.2 正式发布与两平台同步回执（2026-12-26，不改变已分发内容）

- **已正式发布**：`dsh-fangqiu-forge@0.6.2`（MIT，Ethostella）已上传官方 npm；最终回读 `dist-tags.latest=0.6.2`，`time["0.6.2"]=2026-12-26T09:54:04.377Z`（UTC+8 为当日 17:54:04），`time.modified=2026-12-26T09:54:04.567Z`。最终发布归档 **612019 bytes、87 文件**，解包后 **1614362 bytes**，与官方 tarball 下载逐字节一致。独立复算 SHA-256 `ab57bd5efaf1ed7febf2106987b4aa0812bbefad8cdb2e2cc9d19ed7e66fe4d7`、SHA-1 `005f54df855b1c5b3aa11d1236f7f2dc30483602`、SHA-512 Base64 均与注册表 `dist` 一致。解包 `client.js` 为 210694 bytes、SHA-256 `10798028ac7cd774dcb3e3a071bd7f4b951c194165c00d6b9496ddc243e6cc54`；`icon.jpg` 为 94187 bytes、SHA-256 `71b4f37a046914e955dd4c0c007da88b7c4db2b5bf246163a05d93d67f88cf5a`，与作者所供原图一致；归档不含 `icon.svg`。完整元数据、归档与过程见 [0.6.2 npm 发布与同步回执](reports/2026-12-26-fangqiu-forge-0.6.2-publication-receipt.md)。
- **隔离安装与测试**：Node `v24.22.3` / npm `11.19.1` 下从官方 registry 按名安装 `dsh-fangqiu-forge@0.6.2` 成功（added 4 packages），`npm ls` 回读准确版本并解析 peer `@deepseek-ai/schemastery@3.20.1`；安装生成锁条目的 resolved 指向官方 tarball。隔离加载配置、版本、评分、入口模块成功。官方安装包原样测试 **123/125 通过、2 失败、0 skipped**，两项均因 npm 包不含 `package-lock.json`（缺发布文件断言与读取 ENOENT）；仅在隔离验证副本补入本次源码锁文件（SHA-256 `00f11b6208291e90989776d04efbb93ee6787ed911414161cd7c33005ab16438`）后 **125/125 通过、0 失败**。不改写原样结果，官方归档保持未改动。
- **GitHub 同步与云端回读**：本地等价提交 `4b760254d5006693cd8f3d2a26055ca9caf5e5b9`（`release: use Fangqiu calligraphy plugin icon (0.6.2)`，tree `bced780023e76e52fc21ebb7f8755dae63869943`）的源码通过 GitHub 官方 Git Data API 同步到独立仓库 `Ethostella/dsh-fangqiu-forge`；GitHub 权威回读 `main=b59d617e4cc58d11198331c878cba66f4a92c979`，提交消息、父提交与 tree 如上，服务端时间规范为 UTC 故 SHA 与本地不同。云端文件树含新增 `icon.jpg`、已删除 `icon.svg`。该源码提交触发的 `test` 工作流 [run 51930566465](https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51930566465) 已回读为 `completed/success`（未下载云端原始日志）。
- **不可变快照与验证边界**：本回执补记、README 当前发布状态与新回执只进入 GitHub 后续文档提交，不进入已发布 npm 0.6.2 tarball，不改写已分发图标/运行时/客户端或重新发布 0.6.2；旧包与历史报告保持不动。发布、隔离安装与自动测试通过，不等于当前已打开的 DSH 进程已重载到 0.6.2 或已在真实已登录宿主窗口确认插件库新图标显示，也不等于重做 Office/WPS 实开、第三方盲评或跨平台人工验收。

## 0.6.1 — 2026-12-26

### 设置界面更名为“方遒工作台”，右上角徽标同步

- **界面名称统一**：左侧导航入口、设置面板主标题（含加载中、配置不可用状态）由“文书设置”改为“**方遒工作台**”。面板副标题、三页签、折叠分组、固定保存栏与交互逻辑不变。
- **右上角版本徽标同步**：`.lit-badge` 由“文书工作 v版本”改为“**方遒工作台 v版本**”；版本仍由构建脚本注入 `DATA.packageVersion`，不在模板或生成产物中写死。保存成功提示改为“下次调用方遒工坊工具或 /fangqiu 命令时读取这些设置”。
- **帮助与提示中的界面定位同步**：`/fangqiu-help` 的面板说明、文风库入口提示、信息与数据整理关闭提示、逻辑模块生成方式错误提示均改为“方遒工作台”；自动识别新增“查看/读取方遒工作台”，旧“文书设置/文学设置”说法保留兼容。`locale/zh.json`、`locale/en.json`、使用说明、使用协议、材料归属、提示词协议与技能说明同步当前版本和界面名；README 开头开发原因、起名由来与致谢保持原文。
- **兼容性不变**：配置命名空间、配置键、侧栏/主区域等插槽 ID（`fangqiu`）、工具名、命令名、技能名与导出格式均未改动，不需要迁移配置或会话；补丁版本升至 `0.6.1`，`engines.dsh` 基线与兼容政策沿用 0.6.0。旧版 0.6.0 日志与报告作为历史记录保留。
- **发布前自动验证**：Node `v24.22.3` 下 `npm test` **124/124 通过、0 失败**（新增 1 项设置界面标题、右上角徽标与侧栏注册的回归断言，并扩充新/旧界面名意图识别断言）；修改涉及的 12 个模块 `node --check` 通过；`client.js` 连续两次重建哈希一致，磁盘 210694 bytes、SHA-256 `56cff069d04a41970a1ed24afdea4a53fcb25599da7e1210f10e909c877882a5`（构建读取 `DATA.packageVersion=0.6.1`）；官方 npm registry 依赖审计 0 已知漏洞；`npm pack --dry-run --json --ignore-scripts` 候选 86 文件、归档 515106 bytes。**本版为界面命名补丁，未在已打开的 DSH 进程实机重载验收；发布后回执另记。**

### npm 0.6.1 正式发布与两平台同步回执（2026-12-26，不改变已分发内容）

- **已正式发布**：`dsh-fangqiu-forge@0.6.1`（MIT，Ethostella）已上传官方 npm；最终回读 `dist-tags.latest=0.6.1`，`time["0.6.1"]=2026-12-26T09:19:55.051Z`（UTC+8 为当日 17:19:55），`time.modified=2026-12-26T09:19:55.186Z`。发布前 dry-run 为 86 文件、候选 515106 bytes；最终实际发布归档 **515326 bytes、86 文件**，解包后 **1506516 bytes**，与官方 tarball 下载逐字节一致。独立复算 SHA-1 `ba9f0533ba8c3466a3086be72705b568af7d94b7`、SHA-256 `cb522e5772ae0b6d2ec095dff3b82a677ebea6c28e1b4f68bb0fa2f8e1039610`、SHA-512 Base64 `sha512-FLOmyjM0j/r23bWCGxdPT5iFY6clNeagxIcOg4ietkWjhGVVdAiUrrUwQKJyYU9mGW4E2QKSVQeXHSMnLyhXEQ==` 均与注册表 `dist` 一致。解包 `client.js` 为 210694 bytes、SHA-256 `56cff069d04a41970a1ed24afdea4a53fcb25599da7e1210f10e909c877882a5`，与发布前重建产物一致。完整元数据、归档与过程见 [0.6.1 npm 发布与同步回执](reports/2026-12-26-fangqiu-forge-0.6.1-publication-receipt.md)。
- **隔离安装与测试**：Node `v24.22.3` / npm `11.19.1` 下按名安装 `dsh-fangqiu-forge@0.6.1` 成功（added 4 packages），`npm ls` 回读解析官方 tarball，peer `@deepseek-ai/schemastery@3.20.1`；隔离模块加载成功。官方安装包原样测试 **122/124 通过、2 失败、0 skipped**，两项均因 npm 包不含 `package-lock.json`（缺发布文件断言与读取 ENOENT）；只在隔离验证副本补入源码锁文件（SHA-256 `4fd25338600123985f4c44dc110f2d817e0cea99b171b673f0d768d4e62785c8`）后 **124/124 通过、0 失败**。不改写原样结果，官方归档保持未改动。
- **GitHub 同步与云端回读**：本地等价发布提交 `3f83b6f6236d473736534ca65342eccd64fe00d8` 因到 `github.com:443` 连接重置/超时未能普通推送；改用本机既有凭据经 GitHub 官方 Git Data API 上传 23 个改动并非强制更新独立仓库 `Ethostella/dsh-fangqiu-forge` 的 `main`。GitHub 回读正式提交 `60859187a73882de39a3ba295350d20ffc770b00`（`release: rename settings UI to Fangqiu Workbench 0.6.1`，父提交 `ddfd587d13e10d6038bbbc3aac47206c73a0c5a5`）；服务端时间规范为 UTC，故提交 SHA 与本地不同，但 tree `917825d0f89878362ff5f2bbca1eade37799e404`、改动与消息一致。其 `push` 触发的 `test` 工作流 [run 51927714292](https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51927714292) 已回读为 `completed/success`（未下载云端原始日志）。
- **不可变快照与验证边界**：本回执、本补记与 README 当前发布状态只进入 GitHub 后续文档提交，不进入已发布 npm 0.6.1 tarball，不改写已分发运行时/客户端或重新发布 0.6.1；旧包与历史报告保持不动。发布、隔离安装与自动测试通过，不等于当前已打开的 DSH 进程已重载到 0.6.1，也不等于已在真实已登录宿主窗口完成逐项视觉验收、Office/WPS 实开、第三方盲评或跨平台人工验收。

## 0.6.0 — 2026-12-26

### 更名为方遒工坊（dsh-fangqiu-forge），独立成库

- **命名由来与开源初衷**：最初未公开版本为 `dsh-wenshu`，后为体现功能改为 `dsh-literature`；因重名程度较高，且正巧在毛主席 133 周年诞辰当天发布，借用《沁园春·长沙》“书生意气，挥斥方遒”取“方遒”为名，加 `forge` 尾缀说明功能。最初是因为父亲需要一个专门做文职工作的辅助工具而开发；功能、模块与逻辑越做越多，也受身边一部分开发者开源精神影响，尽管仍有不便利和潜在不足，仍决定开源，愿带来便利，也欢迎批评指正。README 新增“开发原因”“起名由来”，致谢保留原感谢，并再次感谢命名过程中提供灵感的 Sleeping-EN、晟汐（Sleeping-EN 的 ds）与 Ethos（我的 ds）。此段动机与命名说明据作者本人陈述整理，不声称外部可核实。
- **新身份**：npm `name=dsh-fangqiu-forge`、版本 `0.6.0`、界面名“方遒工坊 / Fangqiu Forge”；仓库/主页/Issue 指向独立仓库 `https://github.com/Ethostella/dsh-fangqiu-forge`（不再含 `directory` 子目录）。旧 npm `dsh-literature` 0.5.2 及更早归档不可变，不重发；旧包不自动升级到新包名。MIT 许可、作者 Ethostella 与 `engines.dsh` rc.5 基线不变。
- **工具、命令、技能与设置入口统一 `fangqiu`**：十工具从 `literature_*` 改为 `fangqiu_run/table/document/ai_rate/scoring/innovation/data_quality/generation/revision/research`；十一条命令改为 `/fangqiu*`；技能目录与名称为 `fangqiu-workflow`，提供者 `fangqiu`，协议标题 `FANGQIU-WORKFLOW-PROTOCOL`；`cordis.patch.yml` 插件 id 改为 `fangqiu`，name 为 `dsh-fangqiu-forge`；客户端模块 id、`configForms.get('fangqiu')`、侧栏/主区域/输入框/主界面插槽 id 与数据属性改为 `fangqiu` 命名，模板占位符改为 `__FANGQIU_DATA__`，客户端构建脚本同步并重建 `client.js`。显式命令、自动检测、错误前缀与帮助文本同步。
- **旧会话只读兼容、新写入不丢数据**：默认位置由 `$DSH_HOME/dsh-literature/sessions.json` 改为 `$DSH_HOME/dsh-fangqiu-forge/sessions.json`，覆盖环境变量改为 `DSH_FANGQIU_SESSIONS_FILE`。未显式覆盖路径、新文件不存在且旧文件存在时，首次加载旧会话并在持久化回执/加载信息标记 `migratedFrom`；后续保存原子写入新路径，**不删除、不改写旧文件**。显式指定新 env/路径时只使用指定位置，不暗读旧文件；新路径已有文件则优先新路径。三类会话都随持久化恢复。可能存在旧明文文件，迁移不会自动清除，需用户自行处理。
- **明确保留的业务名和历史名**：`modern.literature` 文学写作专项设置、`LITERATURE_*` / `DATA.literature*` 业务数据键、评分档位 `literature`（文学写作）、OOXML 样式 `LiteratureBody` 是业务领域或版式名，不误替换。AI 率引擎标识改为 `dsh-fangqiu-local-heuristic-v1`。历史发布报告、旧版本日志与历史 npm 归档保留旧名并说明是当时称谓；当前 docs、README、locale、技能说明与测试更新到新名和 0.6.0。本机物理目录可沿用具历史名的 `dsh-literature-0.3.0` 以保持旧 `link:`，不等于软件包名。
- **不兼容与操作**：外部集成须改用新工具名、新命令、新技能名与新表单 ID，不保留旧别名；升级后需重载插件或重启 DSH，旧缓存进程可能仍响应旧工具。新 npm 包首次发布、GitHub 独立仓库与扁平化迁移状态、最终测试/哈希/归档核验以本次发布的回执与提交为准。
- **发布前自动验证**：最终本地源码在 Node `v24.22.3` 与临时 Node `v22.24.0` 下均为 **123/123 通过，0 失败**（新增 4 项迁移/身份/说明回归）；`client.js` 连续两次重建哈希一致，磁盘 210676 bytes、SHA-256 `6954ca38103d0e67ad019bcab07f3ce0ebb0c3fd4d272af0a9caeab3180da0b5`；官方 npm registry 依赖审计 0 已知漏洞；`npm pack --dry-run --json --ignore-scripts` 候选 85 文件、归档 510134 bytes。旧会话只读迁移与边界、说明和构建口径见[0.6.0 改名迁移与发布前验证记录](reports/2026-12-26-fangqiu-rename-verification-0.6.0.md)。**本版未做真实 DSH 重载、Office/WPS 实开或第三方盲评**；发布后回执另记。

### npm 0.6.0 正式发布与完整性回执（2026-12-26，不改变已分发内容）

- **已真实发布**：`dsh-fangqiu-forge@0.6.0`（MIT，Ethostella）已上传官方 npm，最终回读 `dist-tags.latest=0.6.0`，注册表 `time["0.6.0"]=2026-12-26T08:51:19.299Z`（UTC+8 为 16:51:19）。官方 tarball 无需认证下载成功，为 **510134 bytes**、解包 **85** 个文件；独立复算 SHA-1 `eb8d1dec98d6a7255279f8fd71caeb1f98d17c21`、SHA-256 `f4f5df4c5a9c29ca8f498c04ead754639b6855b95f665c973926785898299318`、SHA-512 Base64 均与注册表 `dist` 一致，且官方下载与本地打包归档逐字节相同。解包后 `client.js` 为 210676 bytes、SHA-256 `6954ca38103d0e67ad019bcab07f3ce0ebb0c3fd4d272af0a9caeab3180da0b5`，与源码重建产物一致。完整过程、官方 `0.0.0-stage` 占位记录、安装与测试口径见 [0.6.0 npm 发布与完整性回执](reports/2026-12-26-fangqiu-forge-0.6.0-publication-receipt.md)。
- **安装与测试**：在隔离目录按名安装 `dsh-fangqiu-forge@0.6.0` 成功，`npm ls` 回读准确版本并解析 peer 依赖；从安装目录实际加载配置、版本、评分、入口模块成功。官方安装包原样跑测试为 **121/123 通过、2 失败**，两项均因 npm 分发包不含 `package-lock.json`（缺发布文件断言与读取 ENOENT）；仅在隔离验证副本补入本次源码的锁文件后为 **123/123 通过、0 失败**。不改写原样结果，不声称发布包自带锁文件。
- **GitHub 同步与云端回读**：插件历史由原 monorepo 扁平化迁移，正式源码提交 `f6dea4761b6620db0ad314478e56f4a94a52a314`（`release: rename plugin to dsh-fangqiu-forge 0.6.0`）已推送到独立仓库 `Ethostella/dsh-fangqiu-forge` 的 `main`。该提交触发的 `test` 工作流 [run 51923814271](https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51923814271) 回读为 `completed/success`（未下载云端原始日志）。GitHub API 回读仓库根目录已是插件本身，无旧 `dsh-literature` 子目录。
- **不可变快照与验证边界**：本节、README 发布状态与发布回执仅进入 GitHub 后续文档提交；已发布 tarball、运行时源码、客户端哈希与历史归档不因此改写，不重发 0.6.0。旧包 `dsh-literature` 的 0.5.2 及更早归档保持不动。发布与隔离自动验证不等于真实 DSH 窗口已重载到新版，也不等于在 0.6.0 上重做 Office/WPS 实开、第三方盲评或跨平台验收。

## 0.5.2 — 2026-12-26

### DSH 0.3.0-rc.5 适配与兼容基线调整

- **声明基线升至 rc.5**：`package.json` 与锁文件的版本同步为 `0.5.2`，`engines.dsh` 从 `>=0.3.0-rc.4 <0.4.0-0` 改为 `>=0.3.0-rc.5 <0.4.0-0`，继续保留 `engines.node: >=22`。**自 0.5.2 起不再为 DSH 0.3.0-rc.4 做适配、回归测试、兼容修复、迁移或作支持承诺**；对 rc.3 的适配与支持此前已自 0.4.4 起停止。rc.4、rc.3 与 0.4.x 等范围外版本默认由宿主按不兼容拒绝。
- **rc.3 只保留风险豁免指引**：rc.3 的最低可尝试版本为 `0.3.0-rc.3`；低于 rc.3 不支持，应升级 DSH。宿主官方机制把豁免按精确的 `包名@插件版本` → 精确运行时版本保存在使用者当前 profile 的 `compatibility.json`；插件包不预置、不代授、不自动申请或绕过，豁免也不随插件或 DSH 升级继承。使用者须本人阅读宿主风险警告并明确确认 `--accept-risk` / `acceptRisk`，授权仍由宿主回读决定。豁免不是修复、适配、官方支持或保证可用。
- **适配核查与改动范围**：实测当前安装的 `@deepseek-ai/dsh` 与 `@deepseek-ai/dsh-desktop` 均为 `0.3.0-rc.5`，宿主运行时 Node 为 `v24.22.3`，`@deepseek-ai/schemastery` 安装与锁定版本为 `3.20.1`。对照安装包中的插件管理与设置 API、升级指南及本地源码：配置 schema 仅依赖 schemastery；宿主工具、命令和技能注册入口仍可用；客户端使用的 `configForms.get(id)` 及快照、订阅、`mutate` 公开契约仍被 rc.5 使用。未发现需要改写运行逻辑的 rc.5 接口破坏，本次仅更新版本/兼容元数据、注释与文档，客户端由构建脚本以同一版本源重建；这不等于对每个界面、主题、命令或 Office 组合做过实机验收。
- **同步文档与断言**：README、CHANGELOG、使用协议第五节、使用说明、提示词协议、材料归属说明与技能说明统一为 0.5.2；README、包描述和运行时协议写明 rc.5 基线、停止为 rc.4 适配、rc.3 的精确风险豁免政策及下限。发布一致性测试更新当前版本、兼容范围、安装命令与政策关键词断言。构建与测试的实测结果与依赖审计见[0.5.2 适配与验证记录](reports/2026-12-26-rc5-adaptation-and-verification-0.5.2.md)。
- **自动验证摘要**：最终源码在系统 Node v24.22.1 与 npm exec 临时 Node v22.24.0 下各运行全部测试，均为 **119/119 通过，0 失败**；连续三次重建 `client.js` 均为 210711 bytes，SHA-256 一致为 `fd05ecd2394cd85482e935e9719f2f443d42507f22f6986763b1c522a772dd78`，回读版本数据为 0.5.2；官方 npm registry 依赖审计退出码 0、已知漏洞 0。修改后未重载的桌面进程仍返回缓存指纹 0.5.1，真实 rc.5 窗口重载到新版与最终 npm 发布验收以发布回执为准，详见[0.5.2 适配与验证记录](reports/2026-12-26-rc5-adaptation-and-verification-0.5.2.md)。

### npm 0.5.2 正式发布与完整性回执（2026-12-26，不改变已分发内容）

- **已真实发布**：`dsh-literature@0.5.2`（MIT，Ethostella）已上传官方 npm，`dist-tags.latest=0.5.2`，注册表 `time["0.5.2"]=2026-12-26T05:43:42.162Z`。官方 tarball 无需认证下载 HTTP 200、为 **520257 bytes**、解包 **82** 个文件；独立复算 SHA-1 `4758ba978d500e08b2c1fd4d8c229800a00462f8`、SHA-256 `d500304bcf0406a1f00f4a33f4ea1a89b76d5aacea6e5f284ec011d7e05e09dd`、SHA-512 Base64 均与注册表 `dist` 一致；解包后 `client.js` 哈希与重建产物一致，发布元数据回读版本与引擎范围正确。完整回执、授权凭据不落盘过程及验证边界见 [0.5.2 npm 发布与完整性回执](reports/2026-12-26-npm-publish-receipt-0.5.2.md)。

- **GitHub 同步与云端回读**：适配、测试与发布回执提交 `919ff03cdf777f09ecfd1a3a29de985c1ef34122` 已推送到 `Ethostella/Ethostella-plugins` 的 `main`；GitHub API 回读该提交含 17 个文件、176 行新增与 61 行删除，触发的 `test` 工作流 run `51904844210` 最终为 `completed/success`（仅回读运行状态，未下载云端原始日志）。同步前在最终暂存源码再次运行全量测试 **119/119 通过**，重建 `client.js` 哈希仍与官方归档解包结果一致。
- **不可变快照与验证边界**：本节与发布回执只进入 GitHub 后续文档提交；已发布 tarball、运行时源码、客户端与历史归档不因此改写，不重发 0.5.2。发布成功不等于真实 DSH 窗口已重载到新版，也不等于 Office/WPS 实开或云端流水线结果；这些边界仍按回执与适配记录如实区分。

## 0.5.1 — 2026-12-26

### 安全自测第二轮：表格解析资源上限

- 基于 npm 已发布 0.5.0 之后的本地源码进行自测，确认两个由不可信 Office 夹具触发的本地资源耗尽问题：Word 表格 `gridSpan` 可放大声明列宽并让所有行补齐成无界矩阵；XLSX 稀疏坐标可按最大行列物化巨大二维数组。小夹具在独立受限内存进程中分别以 OOM/退出码 134 终止；未观察到越权或代码执行。此前对其他疑点的有限探针未复现误删或路径逃逸，不列为确认漏洞。
- `word-io.js` 新增 `WORD_TABLE_READ_LIMITS`（50000 行、2000 列、合计 1000000 网格单元），`excel-io.js` 新增 `XLSX_READ_LIMITS`（50000 行、2001 列、合计 1000000 网格单元）；在展开/物化前检查累计需求、校验安全整数坐标，超限返回明确错误。新增 `test/table-resource-limits.test.mjs` 4 项，覆盖边界、回归与真实工具拒绝夹具；全量自动测试 **119/119 通过**（本机系统 Node v24.22.1 自测；当时未重跑 Node 22/云端 CI/Office 实开，后续发布流水线的实际结果与回执另见 [0.5.1 发布回执](reports/2026-12-26-npm-publish-receipt-0.5.1.md)）。
- npm `0.5.0` 归档与历史回执保持不可变，不重发旧版本；本轮修复以 `0.5.1` 同步至 GitHub 与 npm 官方注册表。已更新/重载到 0.5.1 后新解析的表格才受上限保护，旧版本或旧进程仍需升级。脱敏记录、复现证据与未验证边界见 [第二轮安全自测报告](reports/2026-12-26-security-hardening-round2.md)。

### npm 0.5.1 正式发布与回执补记（2026-12-26，不改变已分发内容）

- **已真实发布**：`dsh-literature@0.5.1`（MIT，Ethostella）已上传官方 npm，`dist-tags.latest=0.5.1`；注册表 `time["0.5.1"]=2026-12-26T04:10:46.493Z`。官方 tarball 无需认证下载为 **509981 bytes**，独立复算 SHA-1 `8877261dd401dd7d0e24bf568ed16a013bc01e20` 与 SHA-512 Base64 均与注册表 `dist` 一致，SHA-256 为 `e6406558c9faaf2311af4917085b0229220e99a3dc0fab8abcab689f5d5551ef`。完整回执、授权凭据不落盘过程与验证边界见 [0.5.1 npm 发布回执](reports/2026-12-26-npm-publish-receipt-0.5.1.md)。
- **同步状态与回归口径**：修复提交 `b336f4a95749110c7b2f07274c663536ea5a3f96` 与发布状态文档提交 `508bc163812169bc413e268f2c3dccb38ce2323a` 已推送到 `Ethostella/Ethostella-plugins` 的 `main`；实际 push CI run `51893577042`、`51893633077` 经 GitHub API 读回均 `completed/success`（未下载云端原始日志）。源码仓库本地全量 **119/119 通过**（Node v24.22.1）。官方 npm 归档原样解包安装开发依赖后为 **117 pass / 2 fail**：唯一原因是归档不含 `package-lock.json`，而两项发布自检假定它存在；仅在隔离验证副本补入同源码锁后再跑得 **119/119**，不改官方归档、不把补充结果混写成原样全绿。
- **不可变快照**：本节与索引回填只进入 GitHub 后续文档提交；已发布 tarball、0.5.0 旧归档、源码与客户端哈希均不因此改变。本轮仍未重载真实宿主，也未重做 Office/WPS/Excel 实开。

### 致谢（发布后文档补记）

- 感谢 [Sleeping-EN](https://github.com/Sleeping-EN) 和烬月（他的 ChatGPT）在开发工作中对我的支持，感谢他们在繁忙之余帮助我完成审核工作，帮助我筛查出一系列漏洞和不足，为此我在此致以最诚挚的感谢。

## 0.5.0 — 2026-12-24

### 安全加固：按独立技术审查报告修复 F-01 至 F-08

本版处理《dsh-literature 0.4.4 独立技术审查报告》的安全与发布治理问题。它提升文件边界、不可信文档解析与输出保护的可靠性，不表示已消除所有安全风险，也未进行第三方渗透测试或安全认证。

#### 行为变化与迁移提示

- **路径参数收紧（F-01/F-07）**：`literature_table`、`literature_document`、`literature_revision`、`literature_research`、`literature_scoring` 的文件输入/输出只接受**当前会话工作目录内的相对路径**；绝对路径、UNC、`..` 穿越、NUL/控制字符、NTFS 备用数据流（ADS）、符号链接/联接点逃逸均拒绝。会话目录从当前调用上下文解析，缺少上下文时**失败关闭**，不再静默回退到 `process.cwd()`。需要处理其他目录时，先切换会话工作目录。旧调用若传绝对路径或依赖进程 cwd，需要迁移。
- **覆盖语义收紧（F-05）**：隐式输出用独占创建避让，不覆盖；显式目标已存在时默认拒绝，只有用户明确确认后调用方才可传 `allowOverwrite: true`，旧稿先另存不重名备份再原子替换。并发隐式输出不会相互顶替；同路径覆盖请求串行处理并保留各自备份。目录、链接和失败写入不会截断原稿。
- **CSV 防公式注入默认开启（F-03）**：CSV 导出默认对可能被表格软件解释为公式的文本加单引号前缀，包含 `= + - @` 触发及前导空白、Unicode/全角空白、零宽字符、BOM、制表、CR/LF 等变体。可能改变原始字面；需要原值仅由底层调用方显式传 `rowsToCsv(..., { neutralizeFormulas: false })`，工具层不提供绕过开关。
- **解析边界（F-02/F-08）**：新增 ZIP 默认上限——输入 64 MB、条目 4096、单项解压 64 MB、总解压 128 MB、压缩比 200；另拒绝加密、多卷、ZIP64、重名、反斜杠/目录穿越名、本地头与中央目录不一致、数据越界/重叠、未知压缩方法。`get` 惰性解压并以声明长度为上限，核对实际解压长度和 CRC32；不读取的条目不会提前解压。

#### 修复项与对应实现/证据

| 审查项 | 修复内容 | 自动回归锚点 |
| --- | --- | --- |
| F-01 路径越界（P1） | 新增 `file-policy.js`（`openWorkspace`、逐段 `lstat`、链接拒绝、有界读取）并接入五类文件工具；`package.json` 的 `files`/`exports` 同步。 | `security-hardening` F-01/F-07；旧工具测试迁移至会话相对路径。 |
| F-02 解析资源上限（P1） | `zip.js` 有界条目读取、默认限额与结构校验；`readZip` 不解压未访问条目；`table-io.js` 输入上限与拒绝伪装/损坏。 | `security-hardening` F-02/F-08：小型注入限额验证压缩比、单项/总量/条目数、加密、ZIP64、坏名、重叠、声明长度不足等。 |
| F-03 CSV 公式注入（P1） | `table-io.js` 统一中和危险单元格；Markdown/CSV 工具导出走默认防护，仅底层提供显式 `raw` 选项。 | `security-hardening` F-03：变体前缀、回读与真实工具导出；普通 CSV 往返测试保持通过。 |
| F-04 CI 缺依赖与治理（P1） | `@deepseek-ai/schemastery` 固定为开发依赖 `3.20.1`，提交 `package-lock.json`（锁文件 v3，三个开发用途条目含 SHA-512 完整性）；CI 用 `npm ci --ignore-scripts --no-audit --no-fund`、`npm test`、重建客户端后 `git diff --exit-code -- client.js`、`npm pack --dry-run`。工作流默认 `permissions: contents: read`，`checkout`/`setup-node` 固定到已核实 tag 的完整提交 SHA，使用 Node 22。 | `core.test` 断言固定依赖及发布文件；`release-consistency` 检查锁文件完整性、CI 只读权限、完整 SHA 与校验步骤；本地已安装并执行测试（安装时 `--no-audit`，未做依赖漏洞审计）。 |
| F-05 输出竞态（P2） | `tool-utils.js` 隐式名独占创建、独占新建、同路径覆盖队列、备份独占创建、临时文件写完再替换、失败清理临时文件；覆盖成功返回备份路径。 | `security-hardening` F-05：24 并发隐式避让、8 并发独占仅一成功、5 并发覆盖保留初始及各自备份、无临时残留。 |
| F-06 授权口径（P2） | 历史实开报告标明初稿状态已由后续权利人确认取代，并链接权威归属说明；使用协议、使用说明、提示词协议、技能与 README 同步当前许可及安全边界；发布回归核对报告不得继续写“授权仍待确认”。 | `release-consistency` 0.5.0 安全发布治理与既有归属/隐私测试。权利人确认是来源声明，不是独立法律鉴定。 |
| F-07 cwd 静默回退（P2） | `resolveSessionCwd(exec)` 从调用上下文取会话目录并失败关闭；`openWorkspace` 返回真实工作区根与 `session-workspace-confined` 策略元数据，工具输出带 `workspace` 标识。 | `security-hardening` F-01/F-07：缺 `exec`/空上下文拒绝；真实上下文正常；工作区外链接拒绝。 |
| F-08 ZIP CRC（P2） | `readZip` 读取阶段校验格式边界，`get` 解压时校验长度与 CRC32；`checkOoxmlCompatibility` 由只看条目名改为逐项解压验证，失败时状态 `fail` 并明确报完整性错误。 | `security-hardening` F-02/F-08：解析可过但 CRC 损坏在读取时抛错，真实生成 DOCX 通过，篡改 CRC 的 DOCX 静态预检判失败。 |

#### 文档、版本与验证

- 版本升至 **0.5.0**（相对 0.4.4 有文件参数与覆盖行为的向后不兼容变化）；`package.json`、`index.js` 提示/帮助、`version.js` 派生产物、`docs/PROMPT_PROTOCOL.md`（新增第十八节）、`docs/USAGE_AGREEMENT.md`、`docs/USER_GUIDE.md`、`docs/MATERIALS_ATTRIBUTION.md`、技能说明、README、CHANGELOG 与测试断言同步。采用 MIT，署名仍为 Ethostella。
- `client.js` 由 `scripts/build-client.mjs` 连续重建两次，均输出 0.5.0 数据（210595 字符），磁盘 210711 bytes；两次 SHA-256 均为 `5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940`，版本/署名由构建注入并已校验。
- 回归：2026-12-24 Node 测试 **105 项全部通过（105 pass / 0 fail / 0 skipped）**，其中新增 `test/security-hardening.test.mjs` 5 项，`release-consistency` 增至 6 项。原有 99 项中针对绝对路径、输出覆盖和版本的断言已随新接口迁移，迁移后的旧工具与导出测试继续通过。
- **验证边界**：本轮为磁盘源码、自动测试、构建产物与本地打包清单验证；未在真实 GitHub Actions 运行工作流，未重做真实 Word/WPS/Excel 实开（报告中的 Office 实开证据来自 0.4.4 当次取证，仅适用当时合成夹具与版本），未重启或热重载正在运行的 DSH 宿主。需要重载/刷新后新版工具与设置面板才会在当前会话生效。

### 发布准备（2026-12-25，不改变功能与版本）

- `package.json` 增加公开仓库的 `repository`（含 `dsh-literature` 子目录）、`homepage` 与 `bugs` 元数据，版本仍为 0.5.0；公开源码以单插件子目录与插件索引 README 组织，保留远程初始提交历史。
- 仓库级 CI 使用根工作流与子目录工作目录，修复仅把插件 `.github/workflows` 复制进子目录时 GitHub 不会识别的问题；本地发布一致性测试在 monorepo 暂存库优先验证生效的根工作流，独立包则验证包内工作流。
- 2026-12-25 复跑测试、官方 npm 安全审计、确定性构建、实际打包归档解包回归与发布物扫描；解包回归曾暴露 Windows 临时目录清理偶发 ENOTEMPTY，为 `test/security-hardening.test.mjs` 的测试清理增加有界重试（不放宽断言、不改生产逻辑），全套件连续 10 次 105/105 通过。每项具体做法、结果与未能在本地完成的边界见 [发布前测试清单与执行记录](reports/2026-12-25-release-test-checklist-and-upload-prep.md)。截至2026-12-25未推送、未实际运行GitHub Actions（后续实跑结果见本节末尾；未重载真实宿主、未重做桌面 Office/WPS 实开）。

### 排版与导出可读性修复（2026-12-26，同一 0.5.0 版本）

- **Word 正文对齐**：实开验收截图显示兼容模式 Word 将正文行内、末行字距拉宽。原实现主动在三种预设的正文样式和学术摘要写两端对齐 `w:jc="both"`；改为标准左对齐 `left`，取消弹性拉伸，不改标题居中或用户正文文字。仅修复新导出，不自动改写旧文档。
- **Excel 分类合并与首列对齐**：`excel-io.js` 新增 `planVerticalMerges(rows, mergeColumns)`，写端支持 `mergeColumns` 与 `centerColumns`；从第2行起合并非空连续同值，后续列仅在非空上级分组完全相同处合并；单元格保留左上值并省略重复覆盖格。评分统计六表将首列设为 `centerColumns: [0]`，合并组标签与未合并的单行标签（如「五维等级与合格线」「数据质量」「成稿回滚」）均水平、垂直居中，不再混用左对齐；其余普通列保持原左对齐样式，未指定 `centerColumns` 的通用导出行为不变。导出保留自动筛选、冻结首行、数值红黄绿色阶与综合统计原生柱状图，OOXML 顺序为 `autoFilter` → `mergeCells` → `conditionalFormatting`。
- **中文排版规范化**：新增 `typography.js`（已在 `package.json` 的 `exports`/`files` 登记）。显示副本把含汉字的成对 ASCII 双引号改为中文弯引号，去掉汉字与阿拉伯数字间半角/全角/不换行空格；用于评分提示/规则/记录导出、创新警告与数据质量规则说明。仅规范显示与导出副本，不改原文、引文回对依据或存储。
- **首列对齐复核（同日追加）**：WPS 实屏指出第一列部分文字对齐不一致；查明已合并标签居中、单行标签左对齐。以 `centerColumns` 统一六表首列样式，新增单测及真实评分导出断言（含创新「成稿回滚」单行与数据质量空表场景），并重导修正版工作簿回读核对。
- **自动验证**：新增 `test/typography-export.test.mjs` 6项；全套 **111 pass / 0 fail**。新版 `output/人工验收-2026-12-26/修正版/` 验收文件由修复后源码直接调用生成器重建并回读校验，原目录四份旧样例保留不覆盖（旧样例不代表修复后导出）；未在修复后重新用真实 Microsoft Office/WPS 实开，也未重载当前宿主。实际打开表现仍以重载后重新导出的文件为准。

### 协议与规则设定同步（2026-12-26，同一 0.5.0 版本）

- **规则单一数据源**：`typography.js` 新增导出的冻结常量 `EXPORT_READABILITY_RULES` 与 `formatExportReadabilityRules()`，集中定义六条规则：Word三预设正文及学术摘要的标准左对齐与标题居中；评分统计六表同组纵向合并且不跨上级分组误并；六表首列含未合并单行标签也统一居中，其他普通列保持默认左对齐；中文展示副本的弯引号转换与汉字、阿拉伯数字间去空格；只规范输出副本、不改原文/证据/存储/调用方对象；保留筛选冻结色阶与原生图表、静态回读不等同真实Office实开。`mergeColumns` / `centerColumns` 仍是通用Excel导出的显式选项。
- **真实运行时协议与设置同步**：`index.js` 的 `buildProtocol` 给写作与交付模式追加独立的「导出排版与可读性规则」块，`settings.js` 的 `formatSettings` 在设置说明末尾追加同源六条（保留用户既有设置数字空格字面）；`scoring.js` 的 `getScoringCatalog().exportReadability.rules` 引用同一冻结常量，`formatScoringRules` 追加第六节并规范化整段规则文本；`scoring-tool.js` 的 `SCORING_RUNTIME.contract` 加 `+export-typography`，`features` 增 `export-typography` 与 `rule-sync`，供 `literature_scoring action=rules` 核对宿主是否加载新版。协议、README、使用说明与技能说明同步。版本号仍为 0.5.0，无新增依赖；本轮未改面板渲染与 `client.js`。
- **回归与边界**：新增 `test/runtime-rules-sync.test.mjs` 3项（规则唯一数据源与标签；协议各模式、设置说明、评分规则文本及冻结常量；真实注册的评分工具 `rules` 响应与运行时指纹）；更新 `release-consistency.test.mjs` 的指纹预期与 `scoring.test.mjs` 的目录键集合。磁盘源码语法检查7个修改文件通过，全套测试 **114 pass / 0 fail**。这些是磁盘源码和隔离调用的验证；未重载当前宿主，实时会话在重载/重启前仍可能返回旧版规则与旧指纹，不追溯改写旧导出、未重新实开 Office/WPS/Excel。

### GitHub Actions 真实运行（2026-12-26，不改变功能与版本）

- 修正版源码已提交为 `85ae0775f2fb6e01710051a381794b2e27208d68` 并真实推送到 `Ethostella/Ethostella-plugins` 的 `main`；此前 0.5.0 发布基线提交随之公开。推送后暂存工作树干净、本地 `main` 与 `origin/main` 同步。
- [GitHub Actions run 51882683287](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51882683287) 的 `test` 作业在托管 `ubuntu-latest` runner 上于 2026-12-26 实际运行完成，`conclusion=success`；代码检出、Node 安装、锁文件依赖安装、全量测试、重建设置面板、核对已提交 `client.js`、打包内容检查和收尾步骤均为 `success`。原发布检查报告 M-04 关闭，执行边界与原始回执见 [真实推送与 Actions 实跑补记](reports/2026-12-25-release-test-checklist-and-upload-prep.md)。
- 本地同提交用系统 npm/Node 24 实跑 **114/114 通过**；CI 云日志匿名下载被 403 拒绝，未读取云端测试原文或条数，不把本地条数写成云端日志。真实宿主重载、重载后新版 Word/WPS/Excel 实开、跨平台与正式 npm 发布仍未验证；本次仅确认公开源码推送与 CI 实跑。

### 首个正式 npm 发布准备（2026-12-26，同一 0.5.0 版本）

- 首个对外发布的 npm 版本定为 **0.5.0**，不另起版本号；此前生成的 TGZ 仅为本机预演归档，从未上传 npm。`package.json` 移除 `private`，新增 `publishConfig`（官方 `https://registry.npmjs.org/`、`access: "public"`）与检索关键词，`name` 保持 `dsh-literature`、`version` 保持 0.5.0、`license` 保持 MIT、署名 Ethostella。
- 发布前 npm 官方注册表对该包返回 E404，未发现同名公开包占据；该结果不等于预留，实际归属以首次成功发布后的注册表回执为准。登录账号的 npm 身份已核对，注册表上的实际公开、完整性与所有权以 [本次发布回执与核验](reports/2026-12-26-npm-publish-receipt.md) 为准。
- README 与使用说明补充 npm 安装命令，并明确 npm 只分发文件、不会自动写入 DSH profile 或启用 bundle；发布包不含 `node_modules`，开发与 CI 仍用仓库锁文件安装测试依赖。发布元数据回归由 `release-consistency.test.mjs` 守护；凭据不写入仓库、归档、报告或对话。

### npm 0.5.0 正式发布完成（2026-12-26，发布后回执补记）

- **已正式公开发布**：`dsh-literature@0.5.0`（MIT，Ethostella）已上传官方 npm，`dist-tags.latest=0.5.0`，公开地址 <https://www.npmjs.com/package/dsh-literature/v/0.5.0>。发布准备提交 `7fa75af2e6d579889eb51f0172256cffb909ca3d` 已推送到 `origin/main`；[托管 CI run 51885567003](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51885567003) 的 `test` 作业 `completed/success`，本地同源码 **115/115** 通过。在线账号资料确认启用 `auth-and-writes`，注册表 `maintainers` 与 `npm owner ls` 均仅 `ethostella`，`npm access list packages` 返回 `dsh-literature: read-write`。
- **发布回执与完整性**：首次尝试因账号未启用双重验证被 HTTP 403 / `E403` 拒绝；用户本人启用 2FA 并在浏览器完成一次性安全验证后，`npm publish` 退出码 0。异步受理后官方元数据由短暂 404 变为 HTTP 200，注册表 `time.0.5.0=2026-12-26T02:55:47.719Z`。实际回执 `id=dsh-literature@0.5.0`、`size=498206`、`unpackedSize=1456151`、`entryCount=78`、`shasum=bce358a72b8c0713ab82e511b81f53e1d3900be4`、`integrity=sha512-08+6Jnx7pwUNqEltuU7ZwkMJglW56Crx8UjjRhGTDwBvYf0Gch9itFW4A4mSmFPthH+gc1qlMsSc5pizVKObEw==`，与发布前候选一致。
- **公开下载与安装冒烟**：无需认证从官方 tarball 下载得到 498206 bytes，SHA-256 `77eb4d39113869a32fc7b153cba464c468377017bbeadc5e942b8323fa2f8728`，与候选逐字节相同。使用独立临时消费目录、全新空 npm cache 从官方 registry 执行 `npm install dsh-literature@0.5.0 --save-exact --ignore-scripts --no-audit --no-fund` 成功，安装版本 0.5.0、无 private、MIT，`client.js` 210711 bytes 且 SHA-256 `5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940`；主入口、体裁与评分导出导入通过。此为分发与模块冒烟，非真实 DSH 宿主重装验收，也未重新实开 Office。
- **不可变归档与回执补记**：npm 已分发的 TGZ 保留发布准备时快照；发布后的实际回执、凭据不落盘的授权过程、完整下载与安装证据及边界见 [npm 正式发布记录](reports/2026-12-26-npm-publish-receipt.md)，只回填到公开仓库后续文档提交，不重发同版本、不改已发布源码或哈希。

## 0.4.4 — 2026-12-23

### 归属、隐私清理与真实 Office/WPS/Excel 实开（2026-12-24，同一 0.4.4 版本）

#### 项目署名、嵌入材料来源与授权边界

- **项目署名为 Ethostella**：`package.json` 的 `author`、`LICENSE` 的 `Copyright (c) 2026 Ethostella`、`version.js` 新增的共享常量 `PACKAGE_AUTHOR` 与设置面板底部动态版权行已统一；原创代码采用 MIT License，原创说明与构建产物同步署名。
- **后续来源与许可确认（2026-12-24）**：用户说明所涉参考材料是本人撰写或使用手机端 DeepSeek 生成，并在授权范围选择中明确确认“按 MIT 随项目分发”。据此更新归属说明：7 份嵌入文本及两份角度设计参考纳入项目 MIT 许可范围、署名 **Ethostella**，不再列为“授权待确认”。记录的是权利人声明与许可选择，不是独立版权鉴定；README、使用协议、使用说明及回归断言同步。
- **初次归属/材料审计记录**：新增 [嵌入材料来源、授权与归属说明](docs/MATERIALS_ATTRIBUTION.md)，逐项记录 7 份嵌入规则材料的嵌入范围、文本核对结果与权利边界：面向对象、使用场景、偏离度、创新回滚、数据处理、资料与数据处理的 6 份文本与原文件逐字回对；降 AI 率要求由原文件 16 条派生扩展为 18 条，并非纯复制；另有两份设计参考未逐字嵌入。原 Office 创建者字段只表明应用/设备，不是作者署名、许可或授权。最初仅据元数据未找到明示许可而标为“授权待确认”；同日用户补充权利来源并确认按 MIT 分发后，以上条记录为准。
- **使用协议、使用说明同步**：[使用协议与风险告知](docs/USAGE_AGREEMENT.md) 与 [使用说明](docs/USER_GUIDE.md) 写明项目署名、MIT 范围、嵌入材料来源与用户确认的许可及验证边界；`README.md` 卷首与新增“十·续五”同步。

#### 隐私整理与回归防线

- 四份含本机绝对路径的历史测试报告已将个人路径替换为通用占位并注明脱敏整理，不改写历史结论；旧合成 DOCX 的属性/正文已解包检查，无真实姓名或本机路径；新报告不写本机绝对路径、个人账号或桌面截图。
- `test/release-consistency.test.mjs` 新增 2 项回归（归属/来源确认一致性、发布物隐私扫描），发布清单递归读取文本及二进制原始字节，使用运行时用户名检查泄漏，不在源码硬编码个人账号；归属断言随用户后续确认更新，核对 7 份材料文件名、用户来源原话、明确许可选择，以及 README、使用协议、使用说明的同步表述；隐私扫描另以合成反例验证具体用户目录注入会被拦截。源码、构建产物与随包文本的最终扫描未检出个人用户名、具体 Windows 用户目录路径或 `wxid` 线索（检查范围是随包文件，不等同于对用户工作区的清理）。

#### 真实桌面应用实开验证（合成夹具，不是实作用户数据）

- **Microsoft Word 16.0.20625** 实际打开插件 `buildDocxFromMarkdown` 生成的学术式、公文式副本，均成功。学术式回读 3 页、47 段、1 表、1 目录域，更新目录/PAGE 等域后目录 7 条及页码正确，页眉页脚与正文分页目视正常；公文式回读 2 页、21 段、1 表、无目录域、页脚可读。两份窗口均显示“**兼容性模式**”，未查明根因或修改生成器；公文小标宋简体本机缺失，保留字体回退风险说明。
- **WPS Writer 12.1.0.28599**（COM `KWPS.Application`）实际打开同样两份工作副本，均分页正常。学术式回读 3 页、1 目录，更新后 7 条目录页码与实屏相符；公文式 2 页，另以全新只读实例 68% 全页视图目视页脚为“— 1 — / — 2 —”。WPS COM `Footer.Range.Text` 返回“— 3 —”且域结果文本为空，与窗口实际显示不符，记录为读数差异而非已证实的渲染错误。Word/WPS 对同一学术样本的 words/paragraph 计数略有差异，仅记录口径不同。
- **Microsoft Excel 16.0.20625** 实际打开插件评分代码生成的统计工作簿：六表 UsedRange 全部回读，六表冻结首行/自动筛选，五维记录与分项的条件格式及综合统计一个原生簇状柱形图实际存在；初评 70/合格、复评 87/良好、平均 78.5、通过率 100% 与分项数据一致，图表五维平均得分率缓存 77.9/75/81.3/83.3/80 与实际标签相符。记录表在 80% 缩放有部分窄列表头显示不全的可读性问题，数据未丢失，本轮未调整样式。
- **完整记录**：[真实 Office / WPS 实开验证记录](reports/2026-12-24-office-wps-live-validation.md)。已实测范围只是上述两项 DOCX 合成夹具和一份评分统计 XLSX；未测 WPS 表格、LibreOffice、macOS/Linux、PDF/打印导出、其他导出物或全部模板/字体环境，不能把本记录外推为所有功能已实开通过。

#### 构建与回归

- `node scripts/build-client.mjs` 重建 `client.js`：0.4.4、7 大类、42 文体、30 作家，输出 210595 字符、磁盘文件 210711 bytes，重复构建 SHA-256 均为 `3f22610119c98bf14d4a8867683799eaf3f2667438dc52989ebedd967411597f`。版本未升，仍为 0.4.4。
- 2026-12-24 `node --test test/*.test.mjs` 全量 **99/99 通过**（97 项既有 + 2 项新增；0 failed / skipped）；`release-consistency` 共 5 项。README 的测试分类、验证限制与历史时点说明同步。以上为磁盘源码与构建产物检查；未重启当前运行中的宿主，因此重启/重载/刷新后才会载入最新版。
### 界面优化：文书设置分区与渐进呈现（同一 0.4.4 版本）

- 重排 `scripts/client-app.js` 的文书设置面板：顶部改为 **古文写作 / 现代文写作 / 通用** 三页签；标题与导航固定在顶部，状态与「恢复默认值 / 确认并保存」固定在底部，仅中间表单区滚动，避免长表单把保存按钮推离视野。
- 现代文默认只露出文体、文风参考与折叠的写作属性，12 项属性与选中文学文体时的专项设置全部保留；古文只露出常用基础项与文风，把示例文风、体例权重、编写原则等收进默认折叠的「进阶设置」；通用页高频的写作模式、写作生成、使用场景置前，角度创新参数随开关即时展开，AI率、数据整理、表格规则、只读安全底线收进四个折叠区。折叠使用原生 `details`，键盘与读屏可展开，全部原设置项、默认值与写回结构不变。
- 保存状态更明确：未改动时显示「设置已保存」且保存按钮禁用；改动后显示「有未保存的更改」并可保存；保存成功回显且继续编辑会清除旧保存提示。
- 验证：`node scripts/build-client.mjs` 重建 `client.js`（210504 bytes，重复构建哈希一致）；`node --test test/*.test.mjs` **97/97 通过**（新增 2 项 UI 回归：三页签/折叠可达性/只读锁定；草稿提示、保存状态清除与条件分区联动）。另用无头 Edge 对由实际构建产物渲染的隔离静态预览截 12 张图（窄 430 / 宽 960、浅/深色、展开折叠），确认无横向溢出、底部保存栏贴底、滚动只发生在内容区；预览的宿主主题色为本地近似，未在已登录运行中的 DSH 页面内刷新验收，未写入用户配置。

### 新增：使用协议、使用说明与风险告知

- 新增 `docs/USAGE_AGREEMENT.md`（[使用协议与风险告知](docs/USAGE_AGREEMENT.md)）：说明协议接受、辅助工具定位与文责、禁止滥用、生成/评分/AI 率/数据质量/OOXML 静态兼容/无 OCR 与转写等边界；模型推理第三方与本地明文会话存储；MIT 许可证与责任限制。协议不改变 MIT 许可。
- 新增 `docs/USER_GUIDE.md`（[使用说明](docs/USER_GUIDE.md)）：版本确认与重载、界面与设置优先级、八类常见任务、11 条命令/10 个工具速查、输出覆盖与备份规则、默认会话位置、声明范围外版本的故障排查，并链接协议、提示词协议、README 与更新日志。
- `README.md` 卷首、兼容安装节、测试数、新增“十·续四”与免责声明均同步，加入两份新文档链接；`skills/literature-workflow/SKILL.md` 与 `docs/PROMPT_PROTOCOL.md` 同步版本与兼容/文档指引。

### 兼容政策：停止适配 DSH 0.3.0-rc.3，明确强制豁免风险

- `package.json` 的 `engines.dsh` 由 `>=0.3.0-rc.3 <0.4.0-0` 收紧为 **`>=0.3.0-rc.4 <0.4.0-0`**，最低基线为 **0.3.0-rc.4**。自 0.4.4 起不再针对 rc.3 做适配、回归测试、兼容修复、迁移或支持承诺；安装目录历史名 `dsh-literature-0.3.0` 仅旧路径兼容，不代表支持 rc.3。历史日志/报告中 rc.3 记录保持不动，仅代表当时状态。
- **强制版本豁免只是接受风险，不是兼容性修复，也不会使 rc.3 等被排除版本进入受支持范围**。在非声明版本上强制安装可能造成插件或 bundle 加载失败、工具参数/输出 schema 被拒绝、导出或持久化失败、会话/输出数据损坏或丢失、宿主不稳定等；使用者须在知情后自行决定并承担风险（法律强制规定除外）。如仍要尝试，应使用非生产副本并先备份 profile、插件配置、会话存储与全部重要输出；插件不会自动申请、授予或绕过宿主版本检查。

### 版本、构建与验证

- `package.json` 版本与描述、`index.js` 兼容注释、`docs/PROMPT_PROTOCOL.md`、技能说明、README、本日志及测试断言同步为 **0.4.4**；版本仍由 `version.js` 单一来源读取。`node scripts/build-client.mjs` 重建 `client.js`：版本 0.4.4、7 大类、42 文体、30 作家、202491 bytes。
- `test/core.test.mjs` 更新包版本和 `engines` 断言；`test/regressions.test.mjs` 更新评分运行时版本断言；`test/release-consistency.test.mjs` 更新版本文案并新增第 3 项，检查新 `engines` 范围、使用协议中的停止适配 rc.3/强制豁免非修复/风险自担/备份/MIT 关键声明、使用说明核心内容及 README/技能链接，并反向检查旧兼容声明未残留。
- 2026-12-23 磁盘源码实跑 `node --test test/*.test.mjs`：**95 项全部通过（95/95）**，其中 release-consistency 3 项。验证范围是源码单元/集成与静态产物/文档一致性；本轮未重载或重启正在运行的 DSH，实时工具与界面徽标需重载/刷新后才显示新版，未新增真实 Microsoft Office/WPS/Excel 实开渲染、完整宿主评分写盘链、模块化正向链或创新绿灯等实机验证。

## 0.4.3 — 2026-12-23

### 修复：AI 率改写输出契约与评分运行时可辨识性

- **修复 `literature_ai_rate` 带 `runId` 的 `humanize` 输出契约**：此前改写结果附带 `revision`（修改对照工作簿信息），但 `AI_TOOL_OUTPUT` 的 `additionalProperties:false` schema 未声明该字段，宿主以 `tool "literature_ai_rate" returned invalid output: "value.revision" is not a declared property` 拒绝结果，调用方拿不到改写文本。现补充 `revision` 的完整输出 schema（成功时 `output.path/format/bytes/defaulted`、`stats`、`summary`、`note`；写盘失败时 `error`），并清理 schema 对象里重复声明的键。回归验证：成功时改写文本与修订信息通过校验、只写入一份六表 `.xlsx`；写盘失败只返回 `revision.error` 且不伪造 `output`。修复前遗留的两份旧孤儿对照表仍留在用户工作区，未自动删除；修复后实时验证的 `-3.xlsx` 是正常交付，不属于孤儿。
- **`literature_scoring` 增加 `runtime` 指纹**：每次工具响应附带 `runtime.packageVersion`、`runtime.contract`、`runtime.actions`、`runtime.features`，便于确认宿主实际加载的模块版本，避免把旧缓存误当新版。2026-12-23 曾通过关闭再开启插件重载，在真实宿主实测 0.4.2 新模块的 `rules`/`precheck`/`history` 新动作、分文体权重、逐字引文回对，并跑通角度创新最小链与新版 Word 版式参数（`preset=official`、页眉页脚、目录/页码域等 OOXML 部件）。这些实时证据是在 0.4.2 模块上取得；本次 0.4.3 磁盘改动如需在线生效仍需重载插件并刷新界面。

### 版本与构建

- **版本单一数据源**：新增 `version.js`，从 `package.json` 读取 `PACKAGE_VERSION`。帮助文本首行（`HELP_TEXT`）与 `SCORING_RUNTIME.packageVersion/contract` 引用它；`scripts/build-client.mjs` 将同一版本注入 `client.js` 的 `DATA.packageVersion`，设置面板徽标由写死的 `v0.4.0` 改为动态 `文书工作 v` + 版本号。历史报告与旧版日志中的版本号仅作历史标识，`docs/PROMPT_PROTOCOL.md` 头部与技能说明同步为 0.4.3。
- **版本与文档校准**：`package.json` 升至 **0.4.3** 并在 `files` 加入 `version.js`，`engines.dsh` 兼容范围不变（`>=0.3.0-rc.3 <0.4.0-0`；实际验证平台仍为 0.3.0-rc.3，未测 rc.4）。更新 `README.md`、本日志、测试中的版本断言，并纠正 README 里过时的当前版本、测试数量和 0.4.2 重载状态说明。

### 测试与验证边界

- 新增 `test/regressions.test.mjs` 3 项，覆盖 AI humanize 的 `runId`/schema/单文件/写盘失败以及评分工具 `runtime` 契约；新增 `test/release-consistency.test.mjs` 2 项，锁住包、`version.js`、帮助、协议、评分契约、构建产物、README 与更新日志的版本一致。
- 2026-12-23 运行 `node scripts/build-client.mjs` 重建 `client.js`（7 大类、42 文体、30 作家、注入版本 0.4.3）；磁盘源码 `node --test test/*.test.mjs` 共 **94** 项全部通过。
- 未新增真实 Microsoft Word/WPS/Excel 实开渲染验收；宿主内 `literature_scoring` 的 `start→score→export` 完整写盘链、模块化生成正向链与创新绿灯等分支仍未逐项实机覆盖。重载时出现的 `image-gen: tool "generate_image" is already registered` 已只读定位为 profile 中既有 `dsh-free-image` 与 `dsh-image-gen` 两个其他插件同时注册该工具，本插件未改动它们。

## 0.4.2 — 2026-12-22

### 新增：评分可信度、会话持久化、分文体权重与交付增强

- **分文体五维权重**：新增 `scoring-audit.js` 的八档评分权重（通用、议论说理、说明阐释、公务事务、职场商务、学术论文、文学写作、新闻传播），各档五维满分合计 100；`literature_scoring start/score` 可用 `genre` 指定文体键或档位键，`start` 固定档位，`score` 省略则沿用。未指定仍为通用 30/25/20/15/10，旧记录不受影响；未知档位明确告警并回退通用。统计新增原始均分与按得分率跨档比较两种口径。
- **证据可核验与规则预检**：`start`/`score` 接收受评原文 `text` 后，评分项与红线证据必须用 `quote` 或成对引号给出原文片段；工具做 NFKC、去空白/Markdown 标记与引号差异后的连续子串回对，缺失或不匹配即拒绝。`literature_scoring action=precheck` 提供本地确定性文本预检：字符/段落/句数、标点配对、超长段/分句、议论说理例证与数据词面线索、说明阐释首尾文采/严谨性词面线索；只给线索与提示，不核验外部事实、不判断论证质量，存在误报/漏报，须人工复核。
- **独立性边界**：未实现独立第二模型盲评；同一工具调用无法隔离评分者身份或隐藏前次评分，协议和评分规则明确声明，不得把上述字面回对或预检当作独立盲评、事实核查或质量认证。
- **会话持久化与历史**：新增 `session-store.js`，记录 `literature_scoring` 五维评分、`literature_innovation` 候选/回滚、`literature_data_quality` 三类会话，默认存 `$DSH_HOME/dsh-literature/sessions.json`（未设 `DSH_HOME` 时为用户主目录下 `.dsh/dsh-literature/sessions.json`），可用 `DSH_LITERATURE_SESSIONS_FILE` 覆盖。临时文件写完后原子改名、同一存储串行保存；每类默认最多保留 100 个会话（超限淘汰最旧并告警）。损坏/结构不符的存储按空会话启动、原文件保留，首次成功保存前只备份一次 `.corrupt-<时间戳>.bak`；读取容错并对版本差异、重复/畸形记录告警。成功变更返回 `persistence` 回执，写入失败不抛出但如实返回 `saved:false` 与日志。`literature_scoring action=history` 可按 `kind` 列出会话摘要（不回显正文与原文）；评分会话保留原文时，后续不重复传文本仍沿用同一版本做逐字回对，跨档不得复用会话。
- **Excel 评分统计增强**：评分统计工作簿保留六表与原始数据，新增表头冻结与筛选、评分单元格红黄绿色阶条件格式、综合统计各档平均得分率原生柱状图（含缓存值；无五维记录时为空数据源而非补零）。结构以静态 XML/回读校验，不等同于在 Microsoft Excel/WPS 中实开验证。
- **Word 版式预设**：`literature_document` 新增 `preset`（`general` 默认/`official` 公文式/`academic` 学术论文式）及 `toc`、`headerText`、`footerText`、`pageNumber`、`abstract`、`keywords`。公文式采用公文页边距、仿宋三号与固定行距、小标宋大标题、分级黑体/楷体标题及默认页码；学术式提供摘要/关键词（排在目录前）、分级标题、宋体正文与“第 N 页”页脚，可关闭页码而不影响目录。通用式保持既有默认输出，显式开关时可按需加目录/页眉/页脚/页码；不支持或拼错的预设名直接报错，不静默回退。
- **版式边界**：目录与页码使用 Word 域（`TOC`/`PAGE`），打开后需在 Word/WPS 中更新域以计算真实目录页码，本插件不计算分页；公文/学术字体依赖本机已安装字体，工具返回静态 OOXML 包结构检查与依赖告警，未在真实 Word/WPS 中实机渲染验收。

### 重构与修复

- 从 `workspace-tools.js` 拆出 `scoring-tool.js`、`tool-utils.js` 等并保留导出兼容；`scoring.js` 扩展评分审计、分档统计与图表缓存，新模块列入 `package.json` 的 `files`。
- 修复会话持久化挂接时未先加载存储、导致重启后会话看似丢失的缺陷；新建宿主工作区状态默认启用持久化，测试改为指向各自临时目录，不再污染真实用户会话文件。
- 修复评分统计柱状图数据源范围与无记录时写入伪零点的问题；删除议论档位中重复的 `lunwen` 映射，统一按学术论文档解析。

### 测试与文档

- 新增 `test/enhancements.test.mjs` 7 项（八档权重/越界、引文逐字回对与红线、原文沿用与规则预检、工作簿色阶/冻结/柱状图 XML、跨档统计）、`test/session-store.test.mjs` 7 项（三类会话回读续评、损坏备份、版本容错、上限淘汰、串行保存、写入失败恢复、工具层回执）、`test/office-enhancements.test.mjs` 5 项（通用默认兼容、公文/学术版式与部件、可选开关、工具透传落盘与 XML/包结构检查）。
- 2026-12-22 磁盘源码 `node --test test/*.test.mjs`：89 项全部通过（89/89）；测试后确认真实用户会话文件未被创建。更新 `package.json` 为 0.4.2、`README.md`、本更新日志与版本断言。
- 验证范围为 Node 单元/集成与 OOXML 静态结构；未在真实 Office/WPS 实开渲染本节新增版式，未重启/重载宿主验证运行中插件热更新，未接入独立盲评模型。

## 0.4.1 — 2026-12-22

### 新增：评分流程代码化、评分统计表与写作专项规则

- **五维质量评分（`scoring.js`）**：新增 `scoreFiveDimensions`：真实性／证据 30、逻辑性 25、语言连贯性与标点 20、体例规范 15、资料完备性 10；总分与等级（≥90 优秀、≥75 良好、≥60 合格、<60 不合格）由确定性算术计算。非满分必须写扣分原因、得分>0 必须有证据；红线（跑题/编造证据/严重事实错误/抄袭/违法内容）须附证据且独立于总分硬否决。新增 `ScoreManager` 会话管理：失败输入不消耗次数、每轮记录时间戳，低分可重评。
- **统一评分工具 `literature_scoring`**：`rules`（全部评分框架目录与规则文本）/`start`/`score`/`status`/`stats`/`export`；`score` 返回五维明细、扣分依据、低分维、通过结论与下一步（deliver / revise_and_rescore）。`literature_run` 协议注入评分规则摘要与工具指引。评分框架目录直接引用各引擎维度/权重，不维护第二份评分表。
- **评分统计代码化**：`collectScoringStatistics` 汇总五维历次记录（平均/最高/最低/通过率/最新值/各维均分/最弱维/红线触发次数），角度创新全部候选偏离度（7 维均分、候选平均总分与百分比、通过率）及回滚三色分布与各维均分，数据质量四类任务的均分/最高最低/逐项均分；支持按会话 ID 过滤，空历史返回安全空值。
- **评分统计工作簿**：`buildScoringWorkbook` 导出六表 `.xlsx`——评分规则、综合统计、五维评分记录、五维分项明细、创新评分记录、数据质量记录；规则表包含五维、红线、创新偏离度/回滚档位、数据质量 40 项与规程。默认写到会话 `output/评分统计.xlsx`，同名自动避让，覆盖需显式 `allowOverwrite` 且先备份；返回静态 OOXML 兼容性预检。
- **记录历史落盘**：创新会话保存每轮 `candidateHistory` 与每次 `rollbackHistory`（总分/三色结论/红线触发/各维得分），供统计与工作簿使用；旧会话无历史时回退到最后一次记录。
- **说明文首尾文采专项规则**：写作协议按文体动态注入，并与 `genres.js` 说明文属性一致——主体以说明为主，首段开头与末尾段收束可采用文青式表达或严谨性表述、骈散结合以增强文采，忌通篇白描与干瘪平铺。
- **例证密度专项规则**：议论文、学术论文、理论评论、时评、杂文、演讲稿、新闻评论、建议提案等需论点证明的文体，协议动态注入「例证比重提升」：原则上每个核心分论点至少配 1 个具体典型、可核验实例并完成例—析—结；例证及分析合计原则上不少于主体论证篇幅的三分之一（写作导向，不机械凑字、不编造例子）。专项规则优先于通用文风提示。
- **文档**：`package.json` 升至 0.4.1，新增 `./scoring` 导出并列入 files；更新 `README.md`、`docs/PROMPT_PROTOCOL.md`（协议 0.4.1，新增第十七节）与工具说明。

### 修复与加固

- 统计中数据质量任务的 `dataType` 统一使用稳定键（`query`/`report` 等，由评估的 `dataTypeKey` 得出），并保留可读 `label`；Excel 综合统计仍显示中文类别名，避免接口字段随界面语言漂移。
- `ScoreManager.exportRecords` 返回深拷贝，调用方修改不会污染内部记录；`literature_scoring` 的 `stats`/`export` 使用 ScoreManager 注入的时钟，便于冻结时间与可重复测试。

### 测试

- 新增 `test/scoring.test.mjs` 8 项：五维确定性评分与等级、缺项/重复/未知项/越界拒绝、红线硬否决、统计摘要与空值、ScoreManager 会话隔离/失败不耗次数/低分修订后通过/导出拷贝、规则目录、`literature_scoring` 六动作端到端（真实导出 xlsx 并用 readTableFile 回读六表表名、行数及关键内容）、统计过滤与空工作簿。
- 更新 `core/index/literature` 既有用例以匹配 0.4.1 版本、十工具清单、议论文/说明文新属性与专项规则注入。2026-12-22 全量 `node --test test/*.test.mjs`：70 项全部通过（70/70）。
- 验证基于磁盘源码的隔离挂载与临时目录文件回读，未重启/重载宿主，也未在运行中会话或真实 Word/WPS/Excel 中复验；新版宿主侧代码需重载插件或重启 DSH 后生效。

## 0.4.0 — 2026-12-22

### 增补：现代文新增议论文、说明文与文学写作体裁及专项设置

- **通用文种补齐**：议论说理新增 `yilunwen` 议论文（提出论点、组织论据、展开论证），说明应用新增 `shuomingwen` 说明文（抓住特征、阐释事理、客观准确），均配齐 12 项文体属性；支持设置面板选择、`/literature` 与 `literature_run` 的中文名或拼音键覆盖，非文学文体不启用文学专项设置。
- **文学写作分组**：现代文由 6 大类 36 文体扩展为 7 大类 42 文体，新增 `literature`（文学写作）分类及 `xiaoshuo` 小说、`sanwen` 散文、`shige` 诗歌、`juben` 剧本 4 种体裁，均配齐 12 项文体属性；`/literature` 命令与 `literature_run` 的 `genre` 支持拼音键或中文名（小说/散文/诗歌/剧本）。
- **文学专项设置 `modern.literature`**（与 `modern.genre` 同级）新增六项专项设置：`perspective` 叙事视角、`language` 语言风格、`emotion` 情感基调、`pacing` 节奏与篇幅、`ending` 收束方式、`poetryForm` 诗体形式；默认全部 `auto`，在设置面板选择文学写作文体后出现，旧配置读取时自动补默认值。
- **协议与边界**：仅文学写作文体在 12 项属性之外追加文学写作专项设置（`poetryForm` 仅诗歌）、诗歌视角提示与创作边界（合情合理的想象与虚构可用于文学创作，但不得把虚构当作真实来源或伪造出处）；非文学文体输出不受影响。设置面板文体切换保留已选专项设置，保存/重置/非法值回退均经白名单校验。

### 新增（十二项改造）

- **角度创新模式**：新增可独立配置的启用开关，输入框下方/新对话入口同步显示并声明偏离风险；显式命令可临时启用本轮。新增 `literature_innovation` 工具与 `/literature-innovation` 命令：任务卡、每轮三候选、偏离度七维 0–5 评分、固定主题相关性/合规风险硬边界、证据和创新弱项警告、用户选择（含自定义）、全败续轮、5 轮后经用户同意放宽至平均 ≥2.5/5 且硬边界不得 0、成稿 18 指标回滚评分（红/黄/绿）、非正文质量风险与 AI 率附录；`literature_document` 对创新任务校验选定候选、黄/绿灯最后回滚与最终正文一致后才可输出，默认 Word。
- **信息与数据整理质量评分**：设置新增启用开关、合格线与最多评分次数；新增 `literature_data_quality` 与 `/literature-data`。按原始《资料与数据处理.xlsx》四类各 10 项及《数据处理.docx》要求内嵌规则（见 `docs/reference/`），逐项 0–10 或说明性 N/A、满分需证据、扣分需理由，默认合格线 80、最多 3 次评分（含首评，可自设 1–3 与 0–100 线）；仅重跑未过类别，保留其他已合格数据形式，用尽如实报告。数据报表默认 Excel。
- **整篇 / 按逻辑模块生成**：`writing.generationMode=whole|module`。模块模式经新增 `literature_generation` 工作台登记与逐模块审阅，用户明确批准才推进，全部批准后整合；`literature_document` 校验整合结果与最终正文一致。
- **字数大致限制**：`writing.targetWords`（默认 0 不限）与 `tolerancePercent`（默认 ±10%，0 不限）；`checkWordCount` 处理小数字数边界，导出前校验正文可见字数并返回 `wordCountCheck`。
- **修改前后对照 Excel**：新增 `literature_revision`；每次修改已有文稿须附六工作表（修订对照、段级、句级、修改前全文、修改后全文、修订摘要），句级+段级近似对齐、全文不截断、所有文字自动换行并按内容估算行高、超长段续行，只生成对照不改原稿，默认避让 `-修改对照.xlsx`。
- **Office/WPS 兼容口径**：默认交付标准 `.docx`/`.xlsx`，`literature_document` 等返回静态 OOXML 兼容性检查提示；不做自动化 Office 控制，尚未在真实 Word/WPS/Excel 实机全面验收。
- **并线设置快照**：`literature_run` 返回 `runId` 与 `settingsHash`，冻结整轮设置；扩展工具以匹配 runId 解析本轮快照，运行中其他线改设置不污染已启动任务。
- **调研资料条件与预检**：新增 `literature_research` 与 `/literature-research`：说明 OCR、图片识别、录音转写、多文件批读的前置条件、限制、隐私与人工复核，可导出规则 Word；`inspect_files` 只做本地可读性/格式/大小预检，不假装已识别、OCR 或转写。
- **使用场景与面向对象**：内嵌 9 类使用场景与 7 类面向对象，支持自定义人群及注重点；设置、协议、提示词与工具返回均可读取，缺失不编造并在对话说明。
- **降 AI 率参考条例**：提取用户《降AI率要求条例(1).docx》为 `docs/reference/ai-reduction-requirements.txt`，随 AI/任务/创新等提示词提供参考；任意新增 Word 规则的自动 NLP 解析仍未实现，`applyWordRules` 结构化接口仍为 `0.1-draft`。
- **发布测试功能清单与测试者志愿表**：生成并随包附 `reports/0.4.0-发布测试功能清单与测试者志愿表.docx`，含功能清单、填报说明、空白志愿表、反馈卡；是公开测试准备材料，不代表已招募或已外部验收。
- **质量约定与文档**：新增专项验证报告 `reports/0.4.0-validation.md`、扩展自动测试至 53 项与真实产物独立 Python 验证；更新 README、提示词协议、技能、Word 接口说明和设置面板说明。

### 修复与变更

- 修复 `checkWordCount` 浮点边界导致 100±10% 上限算成 111 的问题；模块 `integrate` 持久保存 `finalMarkdown` 供导出门禁核对；修订说明 level 兼容英文/中文别名；导出规则 Word 的工具名下划线经行内代码保留；创新工具补齐所需 `formatInnovationKit` 导入并使 rollback 返回顶层 verdict/total。
- 扩展路由模式 `innovation`/`data`/`research`，命令增至 11 条、工具增至 9 个；配置与 UI 校验上限对齐（候选数、放宽平均分下限 2.5、数据评分次数上限 3、字数/浮动范围等），硬边界强制固定主题与合规。
- 0.4.0 保留安装目录名 `dsh-literature-0.3.0` 以延续既有 `link:` 路径，实际包版本、界面与日志为 0.4.0。

### 配套工作区：写作流程编排器（2026-12-22 晚，不随插件包发布）

- 工作区新增 `literature-workflow/`（`workflow.mjs`、`workflow.test.mjs`、`README.md`、`CHANGELOG.md`）与工作区 `AGENTS.md` 规则：Agent 收到写作请求且插件开启时，先经 `literature_run` 进入插件流程；文体/板块/文风/字数/交付格式与当前设置不符时先询问用户；创新模式等用户选择、模块逐模块等用户批准、Word 导出与 AI 率评估仍由插件工具完成。
- 该编排器是 Agent 运行期规则 + 工作区调度层，不是插件内核钩子，不随插件安装包发布，本次未改动插件运行时源码与用户设置。2026-12-22 晚逐文件实跑原生测试 core 12、table 11、index 9、document 4、defaults 5、new-features 12、literature 9，共 62 项通过（此前文档沿用旧口径 53 项，缺 literature 9，已更正）；编排器自带 24 项 mock 测试全部通过。
- 实测发现（2026-12-22 晚）：同一宿主会话内 `literature_run({ branch: 'modern', genre: 'yilunwen' })` 仍返回“报告”，而直接加载磁盘 `index.js` 隔离调用能正确返回“议论文（argument）”；推断已运行的宿主进程缓存了更新前的旧模块，未通过重启证实。编排器在 `confirm` 校验覆盖是否真正生效，未生效则返回 `override_not_applied` 并停止，不启动创新会话。需要重载插件/刷新界面或重启 DSH 后再测。
- **自建基准补记（同日晚）**：工作区 `literature-workflow/benchmark/` 新增 `run_benchmark.mjs`、`adversarial.mjs`、`integration.mjs` 与 `evidence/runtime_probe.json`；随后隔离挂载真实磁盘源码跑通 23/23 集成检查（合成正文/评分夹具，覆盖创新、回滚、模块、真实 Word/Excel 导出），对抗/故障注入 28/42，运行中宿主探针仍暴露 `genre` 覆盖未生效且编排器 fail-closed。评分规则、逐项结果、缺陷与边界写入 [0.4.0 工作流与回归基准报告](reports/0.4.0-workflow-benchmark-2026-12-22.md)。此次仍未改运行时源码，宿主热更新问题未修复；详见 `literature-workflow/benchmark/results.json`。

## 0.3.0 — 2026-12-22

### 重大变更

- **更名与全新身份**：插件由旧史志工作更名为“文书工作”，包名 `dsh-literature`，组件 id / 命令前缀 / 技能名统一为 `literature` / `literature-*` / `literature-workflow`。不再注册旧工具名、旧斜杠命令、旧技能名与旧设置命名空间。
- **版本兼容**：`engines.dsh` 为 `>=0.3.0-rc.3 <0.4.0-0`，声明范围覆盖 DSH 0.3.0-rc.3 与 rc.4；实际安装、Host 调用及独立浏览器验收只在 0.3.0-rc.3 上执行，rc.4 未实测。客户端沿用既有 slots / configForms 注入方式。旧 0.2.0 扁平配置（`template` / `outline` / `principles`）在读取时自动迁移进 `ancient`，原有模板、篇目、原则自定义值保留；下次保存时写为新结构并移除旧字段。
- **史志设置 → 文书设置**：侧边栏与主面板改名为“文书设置”；顶部“古文写作 / 现代文写作”两个页签切换，下方为通用模块；整页间距收紧、上移，底部保留留白。输入框下方与新对话入口的开关改名为“文书模式”。

### 新增

- **古文写作板块**：志书、年鉴、专题史志文章、人物传记、大事记、地情考据、序跋碑记、文言应用文八种文种；保留并迁入体例模板（述、记、志、传、图、表、录）、篇目设计与校验、文风参考文本、十条核心编写原则权重与尺度、安全底线。
- **现代文写作板块**：按主流功能性文体分 6 大类 36 种——公务文书 9（通知、通报、报告、请示、批复、函、纪要、决定、意见）；事务文书 7（计划、总结、调查报告、简报、讲话稿、述职报告、建议提案）；议论说理 5（学术论文、理论评论、时评、杂文、演讲稿）；新闻传播 5（消息、通讯、特写、新闻评论、新媒体推文）；说明宣传 5（说明书、广告文案、策划方案、倡议书、慰问信·贺信）；职场应用 5（求职信、简历、商务邮件、工作方案、产品文案）。每种文体配置 12 项写作属性：写作目的、读者对象、表达方式、结构、逻辑推进、事实证据要求、规范约束、语体、情感语气、篇幅密度、标题样式、慎用表达；设置面板与提示词均可查看。
- **名家文风库**：30 位作家（古代 12、现代 18），按古文/现代文分支与大致风格分组，每位的适用文体、巅峰期研究说明、5 部（篇）代表作学习清单、论证/说理逻辑、风格卡、可借鉴技法。古文仅用公版短句并注明出处；现代作家只列书目与原创风格分析，不内嵌受版权保护的原文。文风供学习论证与行文逻辑，不冒充作者、不伪造引文。
- **自定义文风**：可在文书设置中按板块添加名称、风格组与参考文本；有效字数（不计空白）不少于 500 字才可保存；保存在插件配置的 `style.customStyles`，同一板块可反复选用或删除。
- **严格的表格整理**：新增 `literature_table` 工具与 `/literature-table` 命令。直接读取 .docx/.docm/.xlsx/.xlsm/.csv/.tsv/.md/.markdown/.txt 以及粘贴的 Markdown 表格；返回完整行列、Markdown 预览、来源 SHA-256 与整理统计；可另存为 .xlsx/.docx/.csv/.md。默认仅去首尾空白与删全空行，去重、向下填充、缺失占位均为显式选项；缺失只留空或标“待核实/未提供”，绝不推测补造。覆盖已有输出文件需 `allowOverwrite=true` 且先备份；不修改原输入文件。
- **本地 AI 痕迹评估与降 AI 接口**：新增 `literature_ai_rate` 工具与 `/literature-ai` 命令。评估返回 0–100 本地启发式估计分、等级、置信度、可解释特征、原因与对话末提示；人类书写风格的自然化预改写可复测前后分数。默认目标上限 10%，用户指定上限优先；提示中明确“本地启发式估计，非第三方官方检测”。提供 `applyWordRules` 与预留的 Word 规范结构化规则接口（0.1-draft），未提供规范时原样返回。
- **自动意图路由扩展**：`detectMode` 支持 `table`、`ai`、`settings` 等新模式，新增 `/literature-table`、`/literature-ai` 命令；写作完成时要求附 AI率提示，用户要求降低时按上限改写并复测。
- **说明与文档**：重写 README、提示词协议、技能，新增 Word AI 率接口说明；约定“每次大规模功能新增或大版本更迭自动进行 3 轮测试”，测试报告写入 `reports/`。

### 变更

- 设置 schema 升级到 `schemaVersion: 3`：新增 `branch`、`ancient`、`modern`、`aiRate`、`style`、`table`；`table.strictSource` 与安全底线为只读强制项。
- 工具输出继续使用可为空协议字段的 schema；命令名保持拉丁字母、数字、连字符约束。
- 默认古文文体为志书、默认现代文文体为报告、默认 AI率目标 10%、默认面板自动检测与自动执行均开启。
- 客户端 `client.js` 改为由 `scripts/client-app.js` 与服务端同一套名录/默认值构建（`scripts/build-client.mjs`），避免前后端名录漂移。
- 更新日志保留 0.2.0 与 0.1.0 历史记录，仅作沿革说明；其中旧工具、命令与技能名称已不可用。
- **文书设置内部滚动（2026-12-22 修复）**：面板设为受宿主高度约束的独立纵向滚动区（`overflow-y:auto`、`min-height:0`），内容过长时可在面板内向下滚动到安全底线与底部“确认并保存／恢复默认值”，不再被宿主裁掉下方；底部留白与窄屏媒体规则保持不变。
- **默认输出格式改为 Word / Excel（2026-12-22 修订，版本号仍 0.3.0）**：
  - 新增第四个工具 `literature_document`（`document-io.js`）：将 Markdown/纯文本书稿或报告排版为 `.docx`，支持 H1–H6 标题样式、正文首行缩进、列表、引用、代码块、分隔线、行内粗体/斜体/删除线/代码/安全链接、Markdown 表格及宽表整篇横向。默认写入会话工作目录下 `output/`，文件名优先取显式 `fileName`，否则取 `title`、正文首个 Markdown 标题或“文书成果”，同名自动加 `-2`、`-3`，不覆盖旧稿；显式 `outputPath` 仅接受 `.docx`，冲突默认拒绝，仅在 `allowOverwrite=true` 且用户确认后先写 `.bak-<时间戳>` 备份再覆盖。只排版不改写正文，空正文拒绝。
  - `literature_table` 的 `organize`/`convert` 未传 `outputPath` 时默认导出 `.xlsx`：本地输入存原表同目录 `<原名>-整理.xlsx`/`<原名>-转换.xlsx`，粘贴表存 `outputDir` 或会话 `output/` 下的 `整理结果.xlsx`/`转换结果.xlsx`；隐式默认输出自动避让 `-2`/`-3`，绝不覆盖。显式 `.xlsx/.docx/.csv/.md` 及显式路径的冲突保护、备份规则保留；`read` 仍只读、不改原件。
  - 优先顺序：用户显式指定其他格式、文件名/位置，或直接对话给正文即可时从用户；无特殊要求才使用默认 Word/Excel。默认导出属于正常成果交付，无需另等确认；覆盖已有文件、删除、外发、修改原件仍须明确确认。
  - 同步更新 `literature_run` 的 task/report/table 协议、帮助、工具描述、系统提示词协议、技能、安全底线文案（默认导出不再视为高风险写操作）；未改版本号、配置结构与设置面板行为，仅重建 `client.js` 以同步内置只读安全底线文案。
  - 本次修订验证：自动化测试 41 项（新增默认输出集成测试 5 项、Word 文档排版单元测试 4 项）全部通过；独立 Python 库与 Host 实测结果见 `reports/0.3.0-default-outputs.md`。

### 测试与已知限制

- 三轮测试的实测结果：第一轮功能主路径 32 项断言通过，并修复自动路由与 Markdown 表格往返问题；第二轮用独立 openpyxl/python-docx 文件交叉验证 18 项通过，期间发现并修复“空公式缓存被误当已计算”的缺陷，另在真实 Chrome + React 独立 harness 中通过 30 项界面交互断言（使用模拟宿主表单/插槽）；第三轮重跑构建确定性、15 个文件语法检查、32 项自动化测试、18 项独立库验证，并实际调用 Host 工具、核对 bundle 与 Hot reload。完整范围与动作详见 `reports/`。
- AI率仅为本地启发式规则估计，不等同于任何第三方官方检测，不承诺与官方结果一致或必然降至目标；Word 版降 AI 规范尚未收到，当前只预留接口。
- 表格整理保留数据与表结构，不保留原文档版式、图片、批注与图表，不做公式重算求值；旧 .doc/.xls 须先另存为 .docx/.xlsx；单文件上限 30MB、读取上限 2000 行。
- 实际 DSH 窗口验证记录：重构初期 Hot reload 后 Host 已注册新工具与技能，但原桌面窗口一度仍显示旧“史志设置”界面；后经用户完整刷新，窗口已切换为“文书设置”并验证面板内滚动到底部。更早的独立 Chrome + React harness 使用模拟的 `configForms`/`slots`，不等同于实际 DSH renderer 内验收。rc.4、真实 DSH 深色主题及移动端未实测。

## 0.2.0 — 2026-12-19

### 新增

- 自动检测与执行：新增 `shizhi_run` 工具，按自然语言任务自动识别 `task`、`report`、`score`、`check`、`memory`、`help` 六种模式；用户明确说“执行某项指令”时按指定模式执行。斜杠命令保留为显式别名，不再要求用户先输入斜杠命令。
- 文章撰写基础设置控制面板：在 DSH 插件页面的 `dsh-shizhi` 详情页中新增“文章撰写基础设置”面板，包含体例模板偏向性、篇目设计与校验、核心编写原则权重与尺度、自动检测与原则确认开关，以及只读安全底线。
- 左侧导航与主面板：在左侧导航栏新增“史志设置”条目，点击后在中央主区域打开“文章撰写基础设置”面板；插件页面不再保留独立设置面板。
- 配置表单：`Config` 根标记为 `.volatile()`，使 `@deepseek-ai/dsh-settings` 的 `volatileForm` 把 `shizhi` 命名空间登记到设置镜像；运行时通过 `config.get()` 实时读取设置，修正面板显示“当前 profile 没有提供此插件的配置命名空间”的空白问题。
- 输入框开关：在 `conversation.composer.dock` 注册“史志编撰”开关，直接读写 `autoDetect` 与 `autoExecute`；关闭后 `shizhi_run` 不再自动检测、技能提供者不再列出该技能，显式 `/shizhi` 系列命令仍可使用。
- 新对话开关：增加 `conversation.hero.frame` HOC，在新对话／空白会话的 composer seat 内注入同一个“史志编撰”开关；已有对话继续走 `conversation.composer.dock`，两处共用同一配置。
- 默认文风：改为现代白话文，文风参考默认开启并内置一段“白话叙录”示例（据用户提供的雁荡山摩崖碑刻条目书影意拟，非史料）；单条碑刻、摩崖题记默认按“题名—位置—规格—形制—年代—释文—白话叙录”条目式写作；`formatSettings` 现在把文风参考文本一并注入提示词。
- 体例模板偏向性：述、记、志、传、图、表、录七类权重，默认合计 100，系统按相对比例解释。
- 篇目设计与校验：标题来源支持自拟、AI 生成、混合三种；支持有无文风参考文本；支持篇目校验开关与严格／标准／宽松尺度。
- 核心编写原则：内置横排竖写、述而不论、详今略古（用户表述“详今古略”）、存真求实、横不缺要项纵不断主线、文风朴实、名称数据术语统一、引文注明出处、生不立传、标点规范十条默认原则；每条可调权重与尺度，并支持自定义原则增删。
- 安全底线：写入设置协议与面板，明确不编造、不伪造来源，写操作前确认，高风险动作必须明确确认，不绕过权限与审批，不把样例、模拟或 AI 生成内容冒充真实史料，不联网上传用户资料，不替代人工审查验收。
- 配置架构：新增 `Config` 模式校验与默认值；新增 `settings.js`、`auto.js`、`config.js`、`client.js`。
- GitHub 插件格式：新增 `.github/workflows/test.yml`、`.gitignore`、`CHANGELOG.md`，补全 `dsh.client` 清单与 `exports["./client"]`。

### 变更

- `index.js` 接入 `tools` 服务，注册 `shizhi_run`；`apply(ctx, config)` 读取并合并基础设置。
- 提示词注入新增“自动检测与执行”“当前基础设置”两段；README、提示词协议与技能同步更新。
- 插件版本由 0.1.0 升至 0.2.0。
- 本地测试增加自动检测、设置默认值、工具调用、客户端注册、版本与更新日志检查。

### 安全

- 自动检测只自动执行低风险写作模式与只读分析；写文件、删除、外发、付费、安装软件、修改系统权限等高风险动作仍需明确确认。
- 面板中的安全底线为只读，不能由设置关闭。

## 0.1.0 — 2026-12-19

### 新增

- 首个版本：史志工作插件 `dsh-shizhi`，包含 `shizhi-workflow` 技能、`/shizhi` 系列命令、README、插件式提示词协议与 Markdown 撰写报告。
- 六步工作流：立项与体例、资料搜集与登记、辨伪考据与资料长编、篇目与体例、初稿与总纂、审校与交付。
- 五项评分卡：真实性／证据 30、逻辑性 25、语言连贯性与标点 20、体例规范 15、资料完备性 10；85 分通过且无硬否决。
- 灵枢 contextual 节点记忆与 Mnemon 项目文档索引。
- 6 项单元测试、Word／HTML／SVG／PNG 说明文档与结构框架图。
