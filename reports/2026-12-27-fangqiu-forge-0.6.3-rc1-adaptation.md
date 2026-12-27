# 0.6.3 · DSH 0.4.0-rc.1 定向适配核查记录

- 日期：2026-12-27（UTC+8）
- 插件：`dsh-fangqiu-forge@0.6.3`（本地工作区候选版，尚未发布 npm 或推送远端）
- 宿主：本机已安装的 DeepSeek Harness `0.4.0-rc.1`；以该安装的 Electron 运行时执行只读加载探针（报告运行时 Node `v24.22.3`）。
- 兼容声明：`engines.dsh = ">=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1"`；`engines.node = ">=22"`。

## 一、适配结论与范围

本版仅针对 DSH `0.4.0-rc.1` 做定向适配并保留 0.3.0-rc.5 起的声明基线。插件所用宿主表面在 rc.1 中仍存在或等效，因此运行时代码未做破坏性改写，写作、评分、导出、会话存储、配置键、工具名、命令名、技能名、插槽 ID 与数据格式不变。此范围不是整个 0.4.x 系列：正式版 0.4.0、0.4.0-rc.2、0.4.0-rc.0、其他预发布版及 0.5.0 均未声明支持；rc.4/rc.3 的历史政策不变，未预置或授予任何版本豁免。

## 二、实际执行的核查

### 2.1 范围解析（宿主自带 semver）

使用已安装宿主随附的 `semver` 读取本次 `package.json` 的范围并求值：

| DSH 版本 | 结果 | 说明 |
| --- | --- | --- |
| `0.3.0-rc.5`、`0.3.0`、`0.3.1`、`0.3.99` | true | 保留的 0.3.x 区间 |
| `0.4.0-rc.1` | true | 唯一新增的精确候选版本 |
| `0.3.0-rc.3`、`0.3.0-rc.4` | false | 历史停止适配版本 |
| `0.4.0-alpha.1`、`0.4.0-rc.0`、`0.4.0-rc.2` | false | 其他 0.4.0 预发布版 |
| `0.4.0`、`0.4.1`、`0.5.0` | false | 不泛化到正式版或后续版本 |

证据：工作区 `.plugin-install/fangqiu-adapt-0.6.3/evidence/host-semver-range.json`。这不等于对表中所有 true 版本逐一做完整运行验收；0.3.x 仅沿用既有兼容声明与回归，本轮重点为新装的 rc.1。

### 2.2 真宿主校验器与隔离加载探针

以 `ELECTRON_RUN_AS_NODE` 模式运行宿主程序，加载本次工作区的 `index.js`，提供带调用记录的隔离 mock 上下文（临时 `DSH_FANGQIU_SESSIONS_FILE`，不读写用户现有会话），同时导入宿主真实校验代码：

- 宿主 `dsh-tools/lib/types/entries.js` 的 `assertToolDefinition` 接受全部十项注册工具：`fangqiu_run`、`fangqiu_table`、`fangqiu_document`、`fangqiu_ai_rate`、`fangqiu_innovation`、`fangqiu_data_quality`、`fangqiu_generation`、`fangqiu_revision`、`fangqiu_research`、`fangqiu_scoring`；输出 schema 校验通过，`output.render` 为函数、`presentCall` 存在。
- 隔离探针记录十一条命令：`fangqiu-innovation`、`fangqiu-data`、`fangqiu-research`、`fangqiu`、`fangqiu-report`、`fangqiu-score`、`fangqiu-check`、`fangqiu-memory`、`fangqiu-table`、`fangqiu-ai`、`fangqiu-help`；检查注册项的 `name`、非空 `description`、`input.hint` 与 `handler` 函数元数据。该探针校验注册元数据，不声称执行了全部命令或完成真实模型对话。
- 技能提供者由 `ctx.skills.registerProvider` 创建后可列举 `fangqiu-workflow`，返回 `provider=fangqiu`、`source=bundled`、`rank=600`、`modelInvocable=true`、`userInvocable=true`，并可由 `get` 取得 definition 与正文（本次返回 25916 字符，含 rc.1 适配说明）。

证据：工作区 `.plugin-install/fangqiu-adapt-0.6.3/evidence/host-registration-probe.txt`。

### 2.3 宿主源码契约核对（静态）

对已安装 DSH `0.4.0-rc.1` 实际模块源码核对插件调用的接口，而非仅照迁移文档猜测：

- `dsh-tools`：工具定义要求 `output.schema` / `output.render`；插件十工具已由上述真实校验器实测通过。
- `dsh-agent-loop`：`agent.steer(input)` 与 `agent.inject(input)` 仍存在，分别以 wakeup=true/false 向当前 inbox 的 next-step 入队；插件命令处理器的 `agent.steer` / `agent.inject` 调用仍可用。
- `dsh-llm`：`createMessage` 接收消息对象并冻结；未发现拒绝 `source.kind="fangqiu"` 的校验点，摘要边界 `CONTEXT_SUMMARY_MAX_CHARS=120` 与插件 notice 用法相容。未据此声称真实模型已消费并生成回复。
- `dsh-client-ui-renderer` / `dsh-client-ui-slots`：`SlotRegistry.inject(key, callback)` 仍等待 slot 声明并接受返回 disposer 的回调；保留插件对 `main`（key=`fangqiu`）、`sidebar.panellist`（id=`fangqiu`、order=25）等注册键。
- `dsh-client-ui-sidebar` / `dsh-client-ui-conversation` / `dsh-client-ui-settings`：面板列表、`main` keyed slot、输入框 dock、hero frame 及 `ConfigFormController` 的 `getSnapshot/subscribe/mutate` 等接口与插件现有适配函数相容。客户端源码文件未改，仅由构建脚本注入新版本并生成 `client.js`。

### 2.4 自动回归与构建产物

| 检查 | 实际命令 / 方法 | 结果 |
| --- | --- | --- |
| 主运行时全量测试 | 报告宿主随附 Node `v24.22.3`：`node --test test/*.test.mjs` | 127/127 通过，0 失败 |
| npm 脚本全量测试 | 系统 Node `v24.22.1`：`npm.cmd test`（脚本展开为同一测试入口） | 127/127 通过，0 失败 |
| Node22 兼容 | 临时 Node `v22.24.0`：`node --test test/*.test.mjs` | 127/127 通过，0 失败 |
| 版本与文档一致性 | `test/core.test.mjs`、`test/release-consistency.test.mjs`、新增 `test/rc1-adaptation.test.mjs` | 包、锁、动态运行时指纹、README、说明、协议、技能与日志同步；npm 安装说明固定为已发布 0.6.2 并明示 0.6.3 尚未发布 |
| 客户端重建 | `node scripts/build-client.mjs` 多次；分别用 Node24 与 Node22 | `client.js` 磁盘 210694 bytes，SHA-256 `059c6b25d9bb3f083adabfbb5bdff2769aab4f670467066cfb505b75aaa91bff`；内嵌 `DATA.packageVersion=0.6.3`，7 类、42 文体、30 文风 |
| 语法 | `node --check client.js`、`index.js`、`scoring-tool.js` 及修改的测试模块 | 通过 |

新增两项测试覆盖：1）版本/锁/描述严格使用精确范围并反向排除宽范围；2）各使用者文档与技能说明同步 rc.1 边界、保留 rc.4/rc.3 历史政策、npm 可安装版本仍为 0.6.2。原有 125 项保留并更新当前版本断言，未放宽安全、隐私、路径、文档或导出断言。

测试与哈希日志：工作区 `.plugin-install/fangqiu-adapt-0.6.3/evidence/`（`node24-tests.txt`、`npm-test.txt`、`node22-tests.txt`、`client-build.txt`、`client-hash.txt`）。

## 三、未验证边界

1. **未在真实已登录宿主中重载 0.6.3 并人工逐项点击/截图验收**：探针在隔离上下文调用真实宿主校验器与加载插件入口，不能证明整个 DSH 窗口挂载、主题布局、交互或全部功能在 rc.1 上无回归。实际浏览器界面验收须由使用者重载后完成，或另做真实宿主自动化验收。
2. **未真实调用模型验证 `agent.steer/inject` 端到端生成**：核对的是 rc.1 源码契约与插件注册结果；模型接口、系统提示、工具调用与 UI 展示的真实会话仍需人工或后续端到端测试。
3. **未重做 Office/WPS 实开、评分独立盲评、跨平台检查或 GitHub Actions 实跑**：本版仅版本/兼容声明与文档同步，不改变导出实现；历史实开记录仍指当时版本，不冒充本轮验证。未上传 npm 或 GitHub，未宣称新版本已发布。
4. **Node22 测试与构建使用了临时取得的官方 npm `node@22` 二进制**；不修改项目运行依赖，最终运行环境要求仍为 `engines.node >=22`。
