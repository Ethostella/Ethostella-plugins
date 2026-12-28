# 方遒工坊 0.6.3 · npm 发布与完整性回执

- 核验日期：2026-12-28（UTC+8）
- 包名与版本：`dsh-fangqiu-forge@0.6.3`，npm 分发标签 `latest`，公开访问。
- 结论：**GitHub `main` 源码与 npm 官方归档均为 0.6.3；实际下载的官方归档与已测试、已记录的候选逐字节一致。**本回执只陈述实际完成的发布、回读、哈希与测试，不把自动验证扩展为真机宿主或全部写作功能的验收。

## 一、正式发布与注册表回读

- 发布前从最终本地源码用官方 npm CLI `pack --json --ignore-scripts` 生成候选 `dsh-fangqiu-forge-0.6.3.tgz`，再以已安装的官方 npm CLI（npm `11.19.1`、Node `v24.22.1`）向 `https://registry.npmjs.org/` 发布该归档，`--access public`。未手工构造注册表上传请求或替换候选字节。
- 交互验证由用户本人在 npm 官方验证页完成，使用账户已有的通行密钥/安全密钥机制。官方客户端事务日志只摘取三行状态证据：`GET` 包元数据 `200`，首次 `PUT` 发布 `401`（一次性口令挑战），完成验证后对同一归档的 `PUT` 返回 `202` 受理。认证材料仅在本地官方客户端与用户浏览器间处理；本仓库、归档、回执及证据摘录不含一次性口令、密码、令牌、PIN 或恢复码。
- `PUT 202` 是异步受理，不是立即可读。后台只读轮询官方版本端点，受理期间观察到 `404` 与个别请求超时；至本地 `2026-12-28 12:43:44`（`2026-12-28T04:43:44.148Z`）轮询第 11 次返回 `200` 且版本为 `0.6.3`。没有因传播延迟重新提交、改包或覆盖同版本。注册表 `time["0.6.3"]` 为 `2026-12-28T04:43:28.931Z`，`dist-tags.latest` 回读为 `0.6.3`。
- `engines` 回读：`dsh: ">=0.3.0-rc.5 <0.4.0-0 || 0.4.0-rc.1"`，`node: ">=22"`。这是包声明范围；运行验收边界见[0.6.3 rc.1 适配核查记录](2026-12-27-fangqiu-forge-0.6.3-rc1-adaptation.md)。

## 二、官方归档下载与完整性

从注册表返回的 `dist.tarball` 直接匿名下载 `https://registry.npmjs.org/dsh-fangqiu-forge/-/dsh-fangqiu-forge-0.6.3.tgz`，HTTP `200`，对实际下载的字节分别复算：

| 项目 | 官方发布回读 / 实算结果 |
| --- | --- |
| 压缩包大小 | `622394` bytes |
| 文件数 / 解包大小 | `90` 文件 / `1646340` bytes |
| SHA-1（`dist.shasum`） | `4f389421582104f8a59542aa5e156c7ef06ec527` |
| SHA-256（下载归档实算） | `eb89fc8bf56266509539fbb19f638b3e55632728d01751ef1f64492c0d2ed903` |
| SHA-512（`dist.integrity`） | `sha512-R/nkpRjzObVmbKlD2jxFkizXAqMnmhuHC2qMgaC9UV/jq4X5G6lyl6kU7KxIu0B7e+Nrcvxl+GcG1oFBm4Yt6g==` |
| 与发布前候选比较 | 下载字节与候选逐字节相同；SHA-256 同为 `eb89fc8b…d2ed903` |
| 解包后的 `client.js` | `210694` bytes，SHA-256 `059c6b25d9bb3f083adabfbb5bdff2769aab4f670467066cfb505b75aaa91bff`，与已构建候选一致 |

官方 `dist` 返回两项 registry 签名元数据。它们连同哈希和官方传输可证明所下载归档与本次候选一致；本轮**未配置 npm provenance 构建来源证明**，不把 registry 签名或摘要一致写成独立安全审计或可复现构建认证。

## 三、官方归档回归与证据边界

- 将实际下载的归档解包至隔离核验目录，补入本工程的 `package-lock.json`（npm 分发包本身不带该文件），并把 `node_modules` 指向已经按锁文件安装的测试依赖；从解包包目录以 Node `v24.22.1` 执行 `node --test test/*.test.mjs`，实际统计 **127 项：127 通过、0 失败、0 cancelled、0 skipped**。
- 这是**补锁验证副本**的结果，不声称“官方原样包不改动即 127/127”：直接安装的归档不自带锁文件，需补锁/依赖环境才能复跑这组含锁一致性的测试。补锁与依赖链接只发生在隔离副本，不修改官方下载归档，不回写注册表；测试本身也不替代真实宿主加载验收。
- 发布前最终本地源码在 Node `v24.22.3`、系统 Node `v24.22.1`、临时 Node `v22.24.0` 三组各 127/127；详情见适配记录及工作区证据。发布后工作区只更新发布状态文档、回执与对应测试断言，不更改运行时逻辑或重建 `client.js`。更新后的工作区实际在系统 Node `v24.22.1`（npm `11.19.1`）、宿主随附 Node `v24.22.3`、临时 Node `v22.24.0` 三组全量复跑，均为 **127/127 通过、0 失败**。

## 四、GitHub 同步与不可变归档说明

- 0.6.3 适配源码已通过 GitHub 官方 Git Data API 非强制更新到 `Ethostella/dsh-fangqiu-forge` 的 `main`：源码提交 `d985a0d78854d854cbadfa320bbb6de4f5a09cdf`（树 `926e4c15df5ebe7ed642d0aab5a0fb853cedf2b8`），此前回执记录的 `test` 工作流运行 `52190118158` 为 `completed / success`。随后状态更正文档提交 `c3330b3cf9ea2f88409f471488bff4542f0d0064`（树 `ae419ee800cb0a606e82fc6efb3bae52b0569689`）只纠正发布状态，不改版本或运行代码。
- 本次发布后的回执、README、使用说明、更新日志、适配报告及状态断言作为后续文档提交同步到同一 `main`；其父提交是上述 `c3330b3…`，不重写历史。该后续提交的 SHA 与 Actions 运行结果以发布工作区证据/仓库历史为准，不将“准备推送”写成“已经推送成功”。
- **已发布归档不可覆盖**。注册表中的 0.6.3 归档取自正式发布前的候选，包内脏 README、使用说明、更新日志与适配报告仍保留“尚未发布”的当时状态；它们可与发布前自动测试对应，不能当作发布后的状态声明。发布后的更正写入工作区源码与 GitHub `main`；npm 仍分发同一版本，未另发版本或尝试覆写已发布归档。GitHub 文档更新也不会自动重载已运行的 DSH。
- 后续新安装可使用 `npm install dsh-fangqiu-forge@0.6.3 --save-exact`；安装只写文件，不自动接入 profile、启用插件或刷新已打开宿主。确认实际加载版本仍应查看界面徽标或只读工具的 `runtime.packageVersion` / `runtime.contract`。

## 五、核验证据与未声称事项

- 工作区证据目录：`.plugin-install/fangqiu-publish-0.6.3-2026-12-28/evidence/`。候选打包清单 `npm-pack-final.txt`；官方事务状态摘录 `npm-publish-transaction-status.txt`；发布客户端脱敏输出 `npm-publish-final.log`；异步等待回读 `npm-async-visibility-wait.txt`；官方元数据、下载三摘要与逐字节比较 `npm-official-verification.txt`；官方归档补锁副本测试 `npm-official-unpacked-tests.txt`；GitHub 远端基线读取与恢复树校验也保存在同目录。
- 已核实：npm 正式版本与 `latest`、发布时间、引擎声明、官方归档下载及三项摘要、解包客户端哈希、补锁副本自动回归、GitHub `main` 的源码/状态更正提交与已记录的 Actions 结论。
- 未据此声称：当前桌面 DSH 已重载 0.6.3；真实已登录宿主窗口或全部模型/工具/主题已完成人工逐项验收；在 rc.1 上重做 Office/WPS 实开、独立盲评或跨平台测试；npm 归档包含发布后的文档。未创建 GitHub Release、标签、新版本或 npm provenance；这些不是本次“同步到 npm 和 GitHub”的既成事实。
