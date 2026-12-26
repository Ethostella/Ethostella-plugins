# dsh-fangqiu-forge 0.6.1 npm 发布与同步回执

日期：2026-12-26　｜　包名：dsh-fangqiu-forge@0.6.1　｜　作者：Ethostella　｜　许可：MIT

本回执记录 0.6.1“方遒工作台”界面命名补丁发布后的官方 npm 回读、归档下载、隔离安装、自动测试与 GitHub 同步结果。发布归档是不可变快照；发布后的回执、更新日志补记与 README 状态只进入 GitHub 后续文档提交，不会改写或重发 npm 0.6.1。

## 一、本次变更与官方发布状态

- 0.6.1 将设置界面左侧导航入口、面板主标题（含加载中、不可用状态）统一为“**方遒工作台**”；右上角徽标从“文书工作 v版本”改为“**方遒工作台 v版本**”，加载/报错/帮助提示与当前文档同步。面板布局、配置键、插槽 ID、工具名、命令名和技能名不变；`engines.dsh` 仍为 `>=0.3.0-rc.5 <0.4.0-0`。
- 官方 registry：https://registry.npmjs.org/dsh-fangqiu-forge 。最终回读 `dist-tags.latest=0.6.1`，正式版本记录存在，`time["0.6.1"]=2026-12-26T09:19:55.051Z`（UTC+8 为当日 17:19:55），`time.modified=2026-12-26T09:19:55.186Z`。
- 官方记录的 `dsh-fangqiu-forge@0.6.1` 元数据：`name=dsh-fangqiu-forge`、`version=0.6.1`、作者 Ethostella、MIT、未标记 deprecated；`engines.node=>=22`、`engines.dsh=>=0.3.0-rc.5 <0.4.0-0`；repository 为 `git+https://github.com/Ethostella/dsh-fangqiu-forge.git`，homepage 与 bugs 指向同一独立仓库，无旧子目录字段。
- 安装命令：`npm install dsh-fangqiu-forge@0.6.1 --save-exact`。npm 只分发文件，不会自动写入 DSH profile、替换已安装插件或代用户重载；从旧包迁移与兼容范围见 README 和 docs/USER_GUIDE.md。

## 二、官方归档与完整性核验

| 项目 | 实际回读或复算值 |
| --- | --- |
| 官方 tarball | https://registry.npmjs.org/dsh-fangqiu-forge/-/dsh-fangqiu-forge-0.6.1.tgz |
| 下载与本地归档 | 未认证下载官方归档成功；大小同为 515326 bytes，SHA-256 相同、逐字节比对 `byteEqual=True` |
| dist.fileCount / 解包文件数 | 86 / 86 |
| dist.unpackedSize / 解包文件字节合计 | 1506516 / 1506516 |
| 独立复算 SHA-256 | `cb522e5772ae0b6d2ec095dff3b82a677ebea6c28e1b4f68bb0fa2f8e1039610` |
| dist.shasum（SHA-1）与独立复算 | `ba9f0533ba8c3466a3086be72705b568af7d94b7`，一致 |
| dist.integrity（SHA-512 Base64）与独立复算 | `sha512-FLOmyjM0j/r23bWCGxdPT5iFY6clNeagxIcOg4ietkWjhGVVdAiUrvUwQKJyYU9mGW4E2QKSVQeXHSMnLyhXEQ==`，一致 |
| 解包后 client.js | 210694 bytes，SHA-256 `56cff069d04a41970a1ed24afdea4a53fcb25599da7e1210f10e909c877882a5`，与发布前连续两次重建结果一致 |
| 解包后 package.json | 3730 bytes，SHA-256 `7058eda056c6770bb07675790096271bbfb6942dd652e6ede9c2ef7f104b9852` |

核验方法：从官方 registry 回读版本与 dist，下载 dist.tarball 指向的官方归档；独立计算 SHA-1、SHA-256、SHA-512 Base64 与本地发布归档比较；解压后清点文件数及字节合计，并核对客户端哈希、包名、版本、仓库与引擎范围。归档内 `client.js` 含新名称“方遒工作台”，扫描不含旧界面名“文书设置”。

## 三、官方安装、模块加载与包内测试

- **按名隔离安装**：在空目录执行 `npm install dsh-fangqiu-forge@0.6.1 --registry=https://registry.npmjs.org/ --ignore-scripts --no-audit --no-fund --save-exact`，退出码 0，输出 `added 4 packages in 6s`。`npm ls dsh-fangqiu-forge @deepseek-ai/schemastery --depth=1` 回读直接依赖 `dsh-fangqiu-forge@0.6.1`，resolved 指向上述官方 tarball；peer 依赖解析为 `@deepseek-ai/schemastery@3.20.1`。安装目录内的版本、client.js 大小与 SHA-256 均与官方归档一致。
- **模块加载烟雾**：在隔离安装目录实际 import `config.js`、`version.js`、`scoring.js`、`index.js` 成功。读到 `installedVersion=0.6.1`、`PACKAGE_VERSION=0.6.1`、配置导出 `Config`，入口导出 `apply`、`COMMANDS`、`HELP_TEXT`、`buildProtocol` 与注册函数，评分的 `getScoringCatalog` 为可调用函数。该检查只验证模块可解析加载，不等于真实宿主已完成界面验收。
- **原样运行官方安装包测试**：Node `v24.22.3` 下在已安装的包目录执行 npm test：共 124 项，**122 通过、2 失败、0 skipped、0 cancelled**。两个失败均在 `test/release-consistency.test.mjs`，因为 npm 分发包不带 `package-lock.json`：一项断言“缺少发布文件: package-lock.json”，另一项读取该锁文件报 ENOENT。其余 122 项通过，未修改官方安装目录或官方归档来掩盖失败。
- **补充锁文件的隔离验证副本**：把隔离安装复制到另一验证副本，只在副本内补入本次源码的 `package-lock.json`（SHA-256 `4fd25338600123985f4c44dc110f2d817e0cea99b171b673f0d768d4e62785c8`），再执行 npm test：**124/124 通过、0 失败、0 skipped**。这仅说明官方包代码在补锁副本中的表现，不改变原样安装的 122/124 结论，也不声称官方归档自带锁文件。

## 四、发布过程与凭据边界

- 发布使用本机官方 npm CLI 的标准网页一次性验证授权流程。核验目标版本 0.6.1 发布前不存在（当时 latest=0.6.0）；发布返回成功并提示官方可能还需数分钟处理。随后的一段注册表刷新延迟期间，latest 仍读到 0.6.0，未改包、未重发；后台等待注册表传播后回读为 0.6.1，并以最终官方元数据、tarball 与安装回执为准。
- 一次性口令只通过内存交回官方 CLI；GitHub API 回退使用本机既有 git 凭据，仅驻留进程内存。临时口令、挑战链接、账号凭据与 token 均未写入日志、回执或仓库。

## 五、GitHub 同步与云端验证

- 本地独立仓库先提交等价源码 `3f83b6f6236d473736534ca65342eccd64fe00d8`（`release: rename settings UI to Fangqiu Workbench 0.6.1`，父提交 `ddfd587d13e10d6038bbbc3aac47206c73a0c5a5`）。普通 `git push` 与远端查询因本机到 github.com:443 连接重置/超时失败；没有把本地提交误报为已推送。
- 改用 GitHub 官方 Git Data API：用既有 git 凭据核验登录账号 Ethostella、目标仓库 `permissions.push=true`，以 23 个改动文件生成 blob 并创建新 tree/commit，非强制更新 `main`。GitHub 权威回读 `main=60859187a73882de39a3ba295350d20ffc770b00`，消息同上；tree 为 `917825d0f89878362ff5f2bbca1eade37799e404`，与本地提交 tree 完全一致；父提交为原远端 main。服务端把作者/提交者时间规范为 `2026-12-26T09:13:05Z`，因此 API 创建提交的 SHA 与本地等价提交不同，但文件树、变更内容、消息与父提交一致。
- 该正式源码提交触发的公开 GitHub Actions `test` 工作流 [run 51927714292](https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51927714292) 已回读为 `completed/success`（event=push）。这里只回读云端运行结论，未下载云端原始日志。
- 本回执、更新日志补记与 README 发布状态随后作为普通文档提交同步到同一仓库；它们不进入已发布的 npm 0.6.1 tarball，不改变归档字节、哈希、客户端、源码或测试结论，也不二次发布 0.6.1。

## 六、验证边界

已核实：npm 正式版本/时间/dist-tags、官方归档下载与三项摘要、隔离安装、模块加载、包内自动测试及补锁副本测试、GitHub main 提交/文件树与 Actions 结论。未据此声称：当前已打开的 DSH 进程已重载到 0.6.1 或已在真实已登录宿主窗口逐项视觉验收；也未重做真实 Office/WPS 实开、第三方盲评或跨平台人工验收。界面标题/徽标的行为证据来自源码、构建产物断言与自动回归测试，不代替实机验收。
