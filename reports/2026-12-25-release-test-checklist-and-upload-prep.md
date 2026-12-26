# dsh-literature 0.5.0：发布前测试清单、做法与执行记录

日期：2026-12-25  
发布目标：准备上传到公开仓库 Ethostella-plugins 的 dsh-literature 子目录  
目标仓库：https://github.com/Ethostella/Ethostella-plugins

> **2026-12-26 后续状态**：暂存提交已真实推送到 `main`，GitHub Actions 的 `test` 作业实际运行并成功，M-04 已关闭；证据与边界见文末「八、2026-12-26 真实推送与 GitHub Actions 实跑补记」。第二至七节保留 2026-12-25 准备时的原始记录，不代表当前仍处于未推送状态。

## 一、结论与边界

- 本次可自动执行的发布前检查已补齐：105 项自动化测试在 Node 24 与 Node 22 均通过；官方 npm 漏洞源审计为 0 个已知漏洞；客户端产物可重复构建；GitHub Actions 配置通过 YAML 解析与结构断言。
- 已准备可推送的本地提交：保留远端初始提交历史，在根目录增加仓库说明、MIT 许可与工作流，将插件放在 dsh-literature 子目录；不改写远端、不执行真实推送。
- 仓库匿名可读，远端初始提交存在且为公开仓库。当前环境没有可用的非交互 GitHub 凭据，因此无法验证账号写入权限、分支保护、Actions 实际运行或推送；这些项目保留为未验证，不把本地准备写成已上传。
- 本次没有重载真实 DSH 宿主，也没有重新在真实 Office/WPS 中打开导出文件；自动化测试与真实桌面验收分开记录。历史验收文档不充当本次重做结果。
- 本文只记录实际执行过的检查。命令从插件包根目录或暂存仓库的 dsh-literature 子目录运行。

## 二、发布准备检查（已完成）

| 编号 | 要检查什么 | 具体做法 | 本次记录 |
|---|---|---|---|
| R-01 | 包身份、版本、入口与导出 | 读取 package.json，核对名称、0.5.0 版本、Node 引擎、私有标记、bin/exports/files；由 release-consistency 测试回读帮助、协议、评分运行时与设置面板 | 通过；版本单一来源一致，私有包不误发 npm |
| R-02 | 公开仓库元数据 | 配置 repository、homepage、bugs；确认 npm audit/pack 仍可运行，补丁文件白名单包含新增报告 | 通过；package.json 指向 monorepo 的 dsh-literature 子目录与 Issues |
| R-03 | 远端状态与历史 | 匿名调用 GitHub REST 检查仓库，浅克隆默认分支并检查提交、跟踪文件 | 公开仓库存在，main 基于初始提交；仅跟踪初始 README；无同历史冲突 |
| R-04 | 上传文件范围与历史保留 | 复制远端 .git 后在独立暂存库新增文件；git add -A、git status、git diff --cached --check、文件数清点 | 提交已创建，跟踪 80 个文件；不包含 node_modules、临时 UI 产物或压缩包；保留基线历史。git diff --cached --check 非零：部分原有参考文本/测试尾随空格及本报告 Markdown 行尾双空格被提示；不阻断上传、未为此改写嵌入原文，属非功能性格式提示 |
| R-05 | 公开文本隐私 | 对暂存树检索本机用户名、Windows 用户目录、Windows 应用数据目录名、个人邮箱账号、常见 GitHub/OpenAI 风格的令牌格式；对唯一被跟踪的 DOCX 解压读取 word/document.xml 并扫描 | 普通文本 0 命中；DOCX 正文 0 命中；只是针对已知标识的模式检查，不等同完整熵扫描或取证 |
| R-06 | 文档与变更记录 | 核对根 README、插件 README、CHANGELOG、LICENSE、本报告链接；确认发布准备工作单列且不改变 0.5.0 功能 | 已完成；不虚构发布版本或已上传状态 |
| R-07 | 工作流语法与结构 | 用 yaml@2.8.2 严格解析根和插件内两份工作流，并断言触发器、只读权限、Node 22、npm 缓存路径、子目录默认工作目录、命令序列与固定 action SHA | 两份均解析通过；根工作流默认在 dsh-literature 运行；未执行真实 Actions |

## 三、依赖、构建与静态检查（已完成）

| 编号 | 要检查什么 | 具体做法 | 本次记录 |
|---|---|---|---|
| B-01 | 依赖漏洞 | npm audit --json 默认镜像失败后，显式切换官方 https://registry.npmjs.org 重跑；检查 auditReportVersion、vulnerabilities、元数据计数 | 官方源退出码 0；auditReportVersion 2；info/low/moderate/high/critical 均 0，总计 0；prod 1、dev 3、总依赖数 3 |
| B-02 | 默认镜像限制 | 保留默认镜像 npm audit 原始输出，不把镜像未实现审计端点误写成发现漏洞 | 镜像返回 security advisories 端点 HTTP 404 / NOT_IMPLEMENTED；因此发布审计须使用官方源或后续修复的镜像 |
| B-03 | JavaScript 语法 | 递归枚举插件内 .js/.mjs（排除 node_modules），逐个执行 Node --check | 43 个文件检查通过，0 失败 |
| B-04 | 设置面板构建可复现 | 构建前记录 client.js 哈希与字节数，连续运行两次 scripts/build-client.mjs，再比较输出与磁盘哈希 | 输出均为 version 0.5.0、7 类、42 文体、30 位名家、210595 文本字节；磁盘 210711 字节，SHA-256 5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940，前后一致 |
| B-05 | CI 的 Node 22 运行时 | 通过 npm exec 临时取得 Node v22.24.0，不全局安装；在暂存插件目录运行全部 node --test 与构建并比对哈希 | 105 通过、0 失败、0 跳过；退出码 0；构建输出与哈希同 Node 24 结果 |
| B-06 | 独立安装与测试环境 | 复制到暂存库后 npm ci --ignore-scripts --no-audit --no-fund；重跑 npm test、构建；在最终提交后的干净克隆/解包归档再复验 | 通过；初次复制若未安装依赖会出现缺包失败，安装后恢复；该预期环境问题已排除，不混作测试失败 |

## 四、自动化测试矩阵（已完成：105/105）

统一命令：npm test。每个套件的具体测试名称同时是断言清单；下表给出数量、覆盖范围与结果。

| 套件（test/） | 数量 | 主要检查内容 | 做法与结果 |
|---|---:|---|---|
| core.test.mjs | 12 | 包身份与版本、7 类 42 文体与 30 位名家、设置迁移、AI 率、路由、工具 schema | 直接导入模块断言目录与契约；12 通过 |
| table.test.mjs | 11 | CSV/TSV/Markdown、引号转义、去重/填充默认值、ZIP、XLSX、DOCX 表格、合并单元格、旧格式拒绝 | 构造样本生成后回读保真与错误分支；11 通过 |
| index.test.mjs | 9 | 工具与 11 个斜杠命令注册、技能提供者、run/table/ai_rate 路由、locale | 工具层调用并回读结果；9 通过 |
| document.test.mjs | 4 | Markdown 到 DOCX、OOXML 结构、段落与强调、字数/文本保真 | 导出后用 Office 类读取器回读；4 通过 |
| defaults.test.mjs | 5 | 默认设置、导出不覆盖与自动避让、默认输出目录行为 | 临时目录实际写文件并核对；5 通过 |
| new-features.test.mjs | 12 | 角度创新、回滚与冻结门禁、字数、逻辑模块、数据质量评分、修订对照、调研边界、协议、OOXML 预检 | 集成场景驱动请求/响应与文件回读；12 通过 |
| literature.test.mjs | 11 | 文学设置、说明文/议论文专项协议、设置面板、导出客户端的契约 | 组合工具执行与设置对象断言；11 通过 |
| scoring.test.mjs | 8 | 五维 100 分制、红线否决、扣分理由强制、分数档位、ScoreManager、创新/数据统计、六表工作簿 | 单元测试加真实 XLSX 回读；8 通过 |
| enhancements.test.mjs | 7 | 分文体权重、引文逐字回对与预检、评分会话、统计工作簿与图表扩展、规则预检 | 模拟数据运行评分与统计后用读取器验证；7 通过 |
| session-store.test.mjs | 7 | 三类会话落盘回读、损坏文件保留、畸形记录兼容、容量淘汰、并发串行、写失败恢复、工具回执 | 临时目录真实读写与故障注入；7 通过 |
| office-enhancements.test.mjs | 5 | 通用版式不回退、公文仿宋与分级字体、学术摘要顺序与页眉页脚、可选开关、工具透传与冻结门禁 | 检查 DOCX 部件 XML 与实际落盘；5 通过 |
| regressions.test.mjs | 3 | 修订与评分工具契约的回归保护 | 调用既有入口检查返回与输出；3 通过 |
| release-consistency.test.mjs | 6 | 版本/文档/产物同步、兼容基线与豁免、署名和材料归属、安全发布治理、公开文本隐私 | 源码/文档/产物交叉检查；6 通过；根工作流存在时额外检查子目录命令与缓存路径 |
| security-hardening.test.mjs | 5 | F-01/F-07 路径限制与缺失上下文失败关闭；F-02/F-08 ZIP 与 OOXML 高压缩/加密/多卷/重名/CRC 等拒绝；F-03 CSV 注入中和；F-05 并发原子写与覆盖备份 | 恶意输入、隔离临时目录、并发与损坏样本；5 通过 |

说明：个别单测名称保留历史 0.4.4 标签，不代表包版本倒退；release-consistency 同时断言实际版本为 0.5.0。测试数由 Node test runner 汇总，与源码中的 test 条目逐套件核对为 105。

## 五、打包与实际交付物复验（已完成）

| 编号 | 要检查什么 | 具体做法 | 本次记录 |
|---|---|---|---|
| D-01 | npm 包内容预览 | npm pack --dry-run，检查 tarball 清单、版本、是否误带依赖/临时目录/本地路径 | 见下一项实际 pack；只纳入 files 白名单，包含新增本报告 |
| D-02 | 可安装归档 | 在准备目录实际 npm pack，记录归档字节数、包内文件数与 SHA-256；归档留在 Git 忽略的发布目录，不提交进仓库 | 归档生成成功；校验值另存交付校验和，不写入会改变归档的循环数据 |
| D-03 | 归档可解包、无缺件 | 独立干净目录解包，核对 package.json、全部白名单文件、client.js 哈希、测试文件与本报告；将仓库副本的 package-lock.json 提供给解包目录（npm 归档默认不包含 package-lock）后执行 npm ci，再重跑全量测试与构建 | 首次解包运行暴露 1 项 Windows 测试清理偶发异常（见下）；加固清理后最终归档复验 105/105 通过，构建哈希一致，无缺件，发布文本隐私扫描 0 命中 |
| D-04 | 暂存提交后的新鲜克隆 | git commit 后从本地仓库重新 clone（只取已提交内容），npm ci 并用 Node 24、Node 22 运行测试和构建；核对工作树干净 | 最终提交克隆的 Node 24 与 Node 22 全量测试均 105/105，构建哈希一致，已跟踪工作树无改动 |

**复验中实际发现并处理的测试清理问题**：最终归档首次解包运行结果为 104 通过、1 失败。失败发生在 security-hardening.test.mjs 的 F-05 测试 finally 阶段，Windows 递归删除临时目录报 ENOTEMPTY: directory not empty；功能断言在此之前均已通过，但测试进程仍正确以失败退出。只在测试清理处为 rm 增加 maxRetries: 10、retryDelay: 50（与既有 session-store 测试清理策略一致），未降低任何功能断言、未改动生产写入逻辑。加固后插件根目录全套件连续重复 10 次均为 105 通过/0 失败/0 跳过，再重新打包与解包复验。此为黑盒现象与修复验证，不把清理重试描述为根因已被系统调用追踪证明。

## 六、仍需在真实环境完成的验收（未验证）

以下不是失败项，而是当前环境无法真实执行或有意识未代做的事项；不建议用自动化通过替代它们。

| 编号 | 要测试什么 | 具体做法 | 当前状态 |
|---|---|---|---|
| M-01 | 真实 DSH 宿主加载升级 | 重载插件或重启 DSH，确认 0.5.0 被实际加载；打开「文书设置」，检查三页签、渐进折叠、保存后重开保留、重置、控制台无错误 | 本次未重载真实宿主；历史隔离静态预览与单元测试不等于已登录 GUI 验收 |
| M-02 | 设置面板窄屏与键盘可达性 | 在真实 GUI 的普通/窄窗口检查无横向溢出、底部操作栏不挡内容、Tab 顺序、焦点可见、屏幕阅读器可识别控件 | 本次未做真实桌面人工/辅助技术测试，列发布后补验 |
| M-03 | Office/WPS 实际渲染 | 分别导出通用版式与公文/学术预设 DOCX，以及评分统计 XLSX；用真实 Word/WPS 打开，检查字体回退、目录更新、分页、页码、图表显示、打印预览 | 本次未重做；XML/OOXML/回读测试保证结构与内容，不能证明各客户端排版像素 |
| M-04 | GitHub Actions 实际运行 | 推送暂存提交或开 PR，在 GitHub 观察根工作流在 ubuntu-latest / Node 22 上执行安装、全测、构建、产物差异检查、npm pack 预览 | **已于 2026-12-26 实际运行并通过**（run `51882683287`，`test` 作业全部步骤 success）；云端日志原文未下载，边界见第八节。 |
| M-05 | 远端写入权限、保护与协作设置 | 已登录且获授权的账号执行推送或受保护分支 PR；检查仓库规则、是否允许直推、secret scanning、Actions 权限 | 非交互凭据不可用，写入权限未验证；匿名访问不能读取保护规则 |
| M-06 | 从干净机器按公开说明安装 | 推送后由另一干净环境拉取仓库的 dsh-literature，npm ci、npm test、按 DSH 插件加载方式启用，完成一次真实文书工具调用 | 待公开上传后做；当前只证明暂存归档/克隆可独立测试 |
| M-07 | 跨平台与大样本 | 在 Linux/macOS DSH 环境复测；用大文档、大表格与高并发保存验证内存、超时与浏览器响应 | 本次仅 Windows 环境；Node 22/24 逻辑测试不等于跨平台 GUI 烟测 |
| M-08 | 安全外延 | 推送后开启并观察 GitHub 依赖告警/密钥扫描（若账号支持）；定期用官方源重跑 npm audit；真实不可信素材在隔离环境验证 | 本次审计只表示当日官方已知漏洞 0，不等于渗透测试或未来无漏洞保证 |
| M-09 | npm 正式发布与版本标签 | 若未来公开安装，需先决定取消私有并评估官方发布；GitHub Release、标签、校验和与更新日志一并核验 | 本次范围是可上传 GitHub 源码准备，未发布 npm、未打远端标签 |

## 七、上传准备判定

1. 本地内容与自动化检查：满足上传准备条件，暂存分支保留原远端历史，无凭据或密钥进入暂存文件。
2. 远端仓库：已确认公开存在且默认分支为 main；由于当前环境无可用非交互登录，未执行真实上传，写权限与分支保护仍未核实。
3. 下一步由拥有写权限的账号在已登录环境审阅本地提交、执行 git push；更新只涉及本插件源码、文档、测试、根说明与只读 CI，不触碰其他仓库或用户项目。真正推送、Actions 结果和真实宿主/Office 验收完成前，不应对外宣称「已发布并全平台验证」。

## 八、2026-12-26 真实推送与 GitHub Actions 实跑补记

本节追加于上述准备检查之后，`m03511` 的第三项测试对应原 M-04。

### 8.1 同步源码与推送

- 将最终插件源码镜像到暂存库的 `dsh-literature/` 后，Git 显示 17 个既有跟踪文件修改、3 个新增文件，即 `typography.js`、`test/runtime-rules-sync.test.mjs`、`test/typography-export.test.mjs`。
- 提交 `85ae0775f2fb6e01710051a381794b2e27208d68`（`Fix bilingual typography exports and sync runtime rules`）创建后，暂存库 `main` 领先远端 2 个提交，工作树干净。推送前在该目录重跑 `npm test` 为 **114/114 通过**、`npm run build:client` 成功且重建 `client.js` 与提交内容无差异（SHA-256 `5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940`）。
- 本机直连 GitHub 超时且命令行没有可用凭据，因此使用桌面已登录的 GitHub Desktop：添加 `staging-repo` 为本地仓库、确认当前仓库为 `Ethostella-plugins` 的 `main` 且显示 2 个待推送提交，点击 **Push origin**。随后 `git status --short --branch` 显示 `## main...origin/main`，`git ls-remote origin refs/heads/main` 返回 `85ae0775f2fb6e01710051a381794b2e27208d68`。没有绕过凭据、修改远端保护规则或改写历史。

### 8.2 Actions 实跑证据

- 公开 API 读取提交 `85ae077` 的 workflow run：ID `51882683287`，名称 `test`，事件 `push`，attempt 1，`status=completed`，`conclusion=success`；创建时间 `2026-12-26T02:16:03Z`，更新时间 `2026-12-26T02:16:19Z`。运行页：[Actions run 51882683287](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51882683287)。
- 该 run 有且仅有 1 个作业 `test`（ID `160405512954`），在托管 `ubuntu-latest` runner 上 `completed/success`，起止 `02:16:10Z`–`02:16:18Z`；作业页：[test job 160405512954](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51882683287/job/160405512954)。
- 作业步骤逐项 `success`：Set up job → actions/checkout → actions/setup-node → Install locked development dependencies → Run all test suites → Rebuild settings client from source → Verify committed client matches source → Check package contents → Post setup-node → Post checkout → Complete job。因此根工作流确实在 GitHub 托管环境执行了依赖安装、测试、重建、产物差异检查和打包预览，而不只是本地 YAML 校验通过。
- 原始 API 回执保存在发布准备证据目录：`actions-run-51882683287.json`、`actions-jobs-51882683287.json`、`actions-check-runs-85ae077.json`。

### 8.3 此次已关闭与仍未验证

- **已关闭**：原 M-04。另实际观察到此登录账号能够向该仓库 `main` 推送，但只证明这一次成功；分支保护、协作者权限与其他账号权限未审计。
- **未取得**：匿名下载 Actions 云日志被 GitHub 以 `Must have admin rights to Repository.` 拒绝（回执 `actions-logs-download-response.json`）。所以本节能确认 run/作业/各步骤 success，但不能引用云端日志中的具体测试条数或原始输出；本地同提交在 Node 24 实跑 114/114，工作流配置为 Node 22，两者不混写为云端日志。
- **仍待人工/其他环境**：M-01 真实宿主重载后的新版设置与运行时、M-02 窄屏与辅助技术、M-03 重载后新导出在 Word/WPS/Excel 的真实打开、M-06 从干净机器按公开说明安装使用、M-07 跨平台/大样本、M-08 安全外延、M-09 npm 正式发布与标签。本次是公开源码推送及 CI 实跑验证，不等同于全平台发布或 Office 验收完成。
