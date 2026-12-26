# dsh-fangqiu-forge 0.6.2 npm 发布与同步回执

日期：2026-12-26　｜　包名：dsh-fangqiu-forge@0.6.2　｜　作者：Ethostella　｜　许可：MIT

本回执记录 0.6.2 手书题字图标补丁发布后的官方 npm 回读、归档下载、隔离安装、自动测试与 GitHub 同步结果。发布归档是不可变快照；发布后的本回执、更新日志补记与 README 发布状态只进入 GitHub 后续文档提交，不会改写或重发 npm 0.6.2。

## 一、本次变更与官方发布状态

- 0.6.2 将插件库图标换为作者在本次会话提供的“方遒”手书题字照片：1250×1250 RGB JPEG，94187 bytes，SHA-256 `71b4f37a046914e955dd4c0c007da88b7c4db2b5bf246163a05d93d67f88cf5a`。以原图字节落盘为 `icon.jpg`，不重绘、不裁切、不重编码；`exports["./icon"]` 与发布 `files` 指向 `icon.jpg`，旧 `icon.svg` 从包中移除。仅换插件库图标，左侧导航栏单线书本图标、界面布局、工具名、命令名、技能名、配置键与会话格式不变。
- 官方 registry：https://registry.npmjs.org/dsh-fangqiu-forge 。最终回读 `dist-tags.latest=0.6.2`，正式版本记录存在，`time["0.6.2"]=2026-12-26T09:54:04.377Z`（UTC+8 为当日 17:54:04），`time.modified=2026-12-26T09:54:04.567Z`。
- 官方记录的 `dsh-fangqiu-forge@0.6.2` 元数据：`name=dsh-fangqiu-forge`、`version=0.6.2`、作者 Ethostella、MIT、未标记 deprecated；`engines.node=>=22`、`engines.dsh=>=0.3.0-rc.5 <0.4.0-0`；repository 为 `git+https://github.com/Ethostella/dsh-fangqiu-forge.git`，homepage 与 bugs 指向同一独立仓库。官方回读导出表中 `./icon` 为 `./icon.jpg`。
- 安装命令：`npm install dsh-fangqiu-forge@0.6.2 --save-exact`。npm 只分发文件，不会自动写入 DSH profile、替换已安装插件或代用户重载；新图标需要重载/重启当前 DSH 后才可能显示在已安装列表中，实际界面显示见第六节验证边界。

## 二、官方归档与完整性核验

| 项目 | 实际回读或复算值 |
| --- | --- |
| 官方 tarball | https://registry.npmjs.org/dsh-fangqiu-forge/-/dsh-fangqiu-forge-0.6.2.tgz |
| 下载与本地归档 | 未认证下载官方归档成功；大小同为 612019 bytes，SHA-256 相同、逐字节比对 `byteEqual=True` |
| dist.fileCount / 解包文件数 | 87 / 87 |
| dist.unpackedSize / 解包文件字节合计 | 1614362 / 1614362 |
| 独立复算 SHA-256 | `ab57bd5efaf1ed7febf2106987b4aa0812bbefad8cdb2e2cc9d19ed7e66fe4d7` |
| dist.shasum（SHA-1）与独立复算 | `005f54df855b1c5b3aa11d1236f7f2dc30483602`，一致 |
| dist.integrity（SHA-512 Base64）与独立复算 | `sha512-DYSGs1FhllvW9q05JMDQ5W0MCFtOF5dcdzCyXVcvW63BZ4Wjlhjb9Eq+/pMQwawILd9b4gnZi6a/NnGu0VF2Lw==`，一致 |
| 解包后 client.js | 210694 bytes，SHA-256 `10798028ac7cd774dcb3e3a071bd7f4b951c194165c00d6b9496ddc243e6cc54`，与发布前连续两次重建结果一致 |
| 解包后 icon.jpg | 94187 bytes，SHA-256 `71b4f37a046914e955dd4c0c007da88b7c4db2b5bf246163a05d93d67f88cf5a`，与作者所供原图字节哈希一致 |
| 解包后 package.json | 3730 bytes，SHA-256 `206090e648268609abe3b902fe6127cb4acf92d370031d7246e5c796f5d0dfdb` |

核验方法：从官方 registry 回读版本与 dist，下载 dist.tarball 指向的官方归档；独立计算 SHA-1、SHA-256、SHA-512 Base64 并与注册表及本地发布归档比较；解压至隔离目录后清点全部普通文件数与字节合计，复算关键文件哈希。确认归档含 `icon.jpg` 且不含 `icon.svg`。归档不带 `package-lock.json`，与 npm 发布文件清单一致。

## 三、官方安装、模块加载与包内测试

- **按名隔离安装**：在空目录执行 `npm install dsh-fangqiu-forge@0.6.2 --registry=https://registry.npmjs.org/ --ignore-scripts --no-audit --no-fund --save-exact`，退出码 0，输出 `added 4 packages in 7s`。Node `v24.22.3` / npm `11.19.1`；`npm ls --depth=1` 回读直接依赖 `dsh-fangqiu-forge@0.6.2`，peer 依赖解析为 `@deepseek-ai/schemastery@3.20.1`。隔离安装生成的锁条目 `resolved` 指向上述官方 tarball（版本 `0.6.2`），integrity 与官方 `dist.integrity` 一致。安装目录内 `client.js`、`icon.jpg`、`package.json` 的 SHA-256 与官方解包文件一致。
- **模块加载烟雾**：在官方按名安装的包目录实际 import `config.js`、`version.js`、`scoring.js`、`index.js` 成功。读到 `installedVersion=0.6.2`、`PACKAGE_VERSION=0.6.2`、配置导出 `Config` 为函数，入口导出 `apply`、`buildProtocol` 为函数，`COMMANDS` 为对象、`HELP_TEXT` 为字符串，评分的 `getScoringCatalog` 为函数；另实际 import `version.js` 并回读 `exports["./icon"]=./icon.jpg`、icon 94187 bytes 与原图哈希、`icon.svg` 不存在、发布 `files` 为 40 项。该检查只验证模块可解析加载与包内元数据，不等于真实宿主已完成界面验收。
- **原样运行官方安装包测试**：在官方按名安装的包目录执行 `npm test`，共 125 项，**123 通过、2 失败、0 skipped、0 cancelled**。两个失败均在 `test/release-consistency.test.mjs`，因为 npm 分发包不带 `package-lock.json`：一项断言“缺少发布文件: package-lock.json”，另一项读取该锁文件报 ENOENT。其余 123 项通过，未修改官方安装目录或官方归档来掩盖失败。
- **补充锁文件的隔离验证副本**：把官方安装包复制到同一隔离安装依赖下的另一验证副本，只在副本内补入本次源码的 `package-lock.json`（SHA-256 `00f11b6208291e90989776d04efbb93ee6787ed911414161cd7c33005ab16438`），再执行 `npm test`：**125/125 通过、0 失败、0 skipped、0 cancelled**。这仅说明官方包代码在补锁副本中的表现，不改变原样安装的 123/125 结论，也不声称官方归档自带锁文件。

## 四、发布过程与凭据边界

- 发布使用本机官方 npm CLI 的标准网页一次性验证授权流程。核验目标版本 0.6.2 发布前不存在（当时 latest=0.6.1）；CLI 返回成功并提示官方可能还需数分钟处理。随后注册表刷新期间 latest 一度仍读到 0.6.1，轮询亦遇到若干连接超时；没有改包、没有重发，等待传播后最终回读为 0.6.2，并以官方元数据、tarball 与隔离安装回执为准。
- 一次性口令只通过内存交回官方 CLI；GitHub 同步使用本机既有 git 凭据，仅驻留进程内存。临时口令、挑战链接、账号凭据与 token 均未写入日志、回执或仓库。

## 五、GitHub 同步与云端验证

- 本地独立仓库先提交等价发布源码 `4b760254d5006693cd8f3d2a26055ca9caf5e5b9`（`release: use Fangqiu calligraphy plugin icon (0.6.2)`，父提交 `8ee763ad44ec9ce5c9292856b44f5cd56550a97d`），tree 为 `bced780023e76e52fc21ebb7f8755dae63869943`。该提交共 16 个文件改动：新增 `icon.jpg`、删除 `icon.svg`，其余为版本、客户端、文档、技能说明与测试同步。
- 使用 GitHub 官方 Git Data API，以本机既有凭据上传改动并创建等价 tree/commit，非强制更新独立仓库 `Ethostella/dsh-fangqiu-forge` 的 `main`。GitHub 权威回读 `main=b59d617e4cc58d11198331c878cba66f4a92c979`，消息同上，tree `bced780023e76e52fc21ebb7f8755dae63869943` 与本地提交一致，父提交为原远端 `main`。服务端把作者/提交者时间规范为 UTC，故 API 创建提交的 SHA 与本地等价提交不同，但文件树、改动内容、消息与父提交一致。
- 该正式源码提交触发的公开 GitHub Actions `test` 工作流 [run 51930566465](https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51930566465) 已回读为 `completed/success`（event=push）。这里只回读云端运行结论，未下载云端原始日志。
- 本回执、更新日志补记与 README 发布状态随后作为普通文档提交同步到同一仓库；它们不进入已发布的 npm 0.6.2 tarball，不改变归档字节、哈希、客户端、源码或测试结论，也不二次发布 0.6.2。

## 六、验证边界

已核实：npm 正式版本/时间/dist-tags、官方归档下载与三项摘要、归档文件清单及图标/client 哈希、官方按名隔离安装、模块加载烟雾、包内自动测试原样与补锁副本结果、GitHub `main` 提交/文件树与 Actions 结论。未据此声称：当前已打开的 DSH 进程已重载到 0.6.2，或已在真实已登录宿主窗口确认插件库/设置列表的新图标已显示；也未重做真实 Office/WPS 实开、第三方盲评或跨平台人工验收。新图标字节、JPEG 结构、解码及导出元数据有自动检查，真实宿主的视觉呈现仍需重载或重启后实机确认。
