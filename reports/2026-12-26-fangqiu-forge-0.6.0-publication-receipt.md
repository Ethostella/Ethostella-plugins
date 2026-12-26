# dsh-fangqiu-forge 0.6.0 npm 发布与完整性回执

日期：2026-12-26　｜　包名：dsh-fangqiu-forge@0.6.0　｜　作者：Ethostella　｜　许可：MIT

本回执记录 0.6.0 发布后从官方 npm registry 实际回读、下载与安装验证的结果。发布归档是不可变快照；后续文档回执只同步到独立 GitHub 仓库，不重新发布或改写已归档的 0.6.0。旧包 dsh-literature 的 0.5.2 及更早归档保持不动。

## 一、官方发布状态

- 发布目标：https://registry.npmjs.org/ ，公开访问。
- 最终回读 dist-tags.latest 为 0.6.0；time["0.6.0"] 为 2026-12-26T08:51:19.299Z（UTC+8 为当日 16:51:19），time.modified 为 2026-12-26T08:51:19.521Z。
- 发布过程中，注册表在 2026-12-26T08:49:43.443Z 先出现 npm 自动创建的 0.0.0-stage 占位记录（description 为 Temporary package placeholder for staged publishing，stub=true）。截至最终回读它仍列在 versions 中，但 dist-tags.latest 明确为 0.6.0，按名安装解析到正式版本 0.6.0；本插件没有制作、推荐或使用该占位版本。
- 安装新包：npm install dsh-fangqiu-forge@0.6.0 --save-exact。npm 只分发文件，不会自动写入某个 DSH profile、替换旧包或启用插件；从旧版本迁移的步骤与兼容范围见 README 和 docs/USER_GUIDE.md。
- 官方归档元数据回读：engines.dsh 为 >=0.3.0-rc.5 <0.4.0-0，engines.node 为 >=22；正式版本 0.6.0 的 package.json 中 name 为 dsh-fangqiu-forge、version 为 0.6.0，repository 指向 git+https://github.com/Ethostella/dsh-fangqiu-forge.git，homepage 与 bugs 均指向独立仓库。未声明 deprecated。

## 二、官方归档及完整性核验

| 项目 | 实际值 |
| --- | --- |
| 官方 tarball | https://registry.npmjs.org/dsh-fangqiu-forge/-/dsh-fangqiu-forge-0.6.0.tgz |
| 下载结果 | 未认证直接下载官方归档成功，本地官方下载与本地打包归档逐字节相同 |
| 归档字节数 | 510134 bytes |
| dist.fileCount / 解包文件数 | 85 / 85 |
| dist.unpackedSize / 解包后文件字节合计 | 1490695 / 1490695 |
| dist.shasum（SHA-1） | eb8d1dec98d6a7255279f8fd71caeb1f98d17c21 |
| 独立复算 SHA-1 | 与注册表 dist.shasum 一致 |
| 归档 SHA-256 | f4f5df4c5a9c29ca8f498c04ead754639b6855b95f665c973926785898299318 |
| dist.integrity（SHA-512 Base64） | sha512-uwtLPtvshAxjd4quFlKHft/7o/VGaznrsB25EJkCpS3mri4hYdbtsIvw/OfdZQ2+rIxkAcEAVeResFhDwVhXLg== |
| 独立复算 SHA-512 | 与注册表 dist.integrity 一致 |
| 解包后 client.js | 210676 bytes，SHA-256 6954ca38103d0e67ad019bcab07f3ce0ebb0c3fd4d272af0a9caeab3180da0b5，与最终源码重建产物一致 |
| 解包后 package.json | 3730 bytes，SHA-256 f8da05002e6378b1e6d5ea775ba26d0c88d3e9f0637b0b540cb1950bb8c2d76c |

核验做法：从官方注册表读取完整版本记录，直接下载 dist.tarball 所指归档；对下载字节独立复算 SHA-1、SHA-256、SHA-512 Base64 并对照注册表 dist；再解包清点文件数、字节总数、版本/仓库/引擎元数据与 client.js 哈希。归档摘要与发布前本地 npm pack 的 85 文件、510134 bytes、SHA-1 和完整性值一致，未发布第二份 0.6.0 包。

## 三、官方安装、模块加载与包内测试

- **按名实际安装**：在隔离空目录中执行 npm install dsh-fangqiu-forge@0.6.0 --registry=https://registry.npmjs.org/ --ignore-scripts --no-audit --no-fund --save-exact，退出码 0，added 4 packages in 14s。npm ls 回读直接依赖为 dsh-fangqiu-forge@0.6.0，解析到上述官方 tarball；peer 依赖自动解析为 @deepseek-ai/schemastery@3.20.1，并带其两个传递依赖。目录内 package.json 回读实际安装版本 0.6.0，安装后的 client.js 大小和哈希与官方归档一致。
- **模块加载烟雾**：从隔离安装目录实际 import config.js、version.js、scoring.js、index.js，退出码 0；读取到 Config、PACKAGE_VERSION 等版本导出、getScoringCatalog 与注册函数等导出。这只是模块解析/加载烟雾，不代替在真实 DSH 宿主重载插件和逐项界面/工具验收。
- **原样运行官方安装包测试**：在隔离安装目录执行 npm test，Node 为 v24.22.3。结果 123 项：121 通过、2 失败、0 skipped。两个失败均位于 test/release-consistency.test.mjs，原因均为 npm 分发包不带 package-lock.json：一项断言缺少发布文件 package-lock.json，另一项读取该锁文件报 ENOENT。未发现其他失败，未修改官方安装目录或归档以掩盖失败。
- **补充锁文件的隔离验证**：把官方安装目录复制到另一个隔离目录，仅向验证副本补入本次已提交源码的 package-lock.json（与源码锁 SHA-256 一致），再执行 npm test：123/123 通过，0 失败、0 skipped。该结果只说明官方包内代码在补锁副本中的测试表现，不改写原样安装的 121/123 结论，也不声称官方归档自带锁文件。

## 四、发布过程、可见性与凭据边界

- 首次直接运行官方 npm CLI 发布遇到 EOTP（This operation requires a one-time password），当时版本端点尚不可见。随后使用本机官方 npm CLI 的标准交互式 Web 一次性验证流程：由官方挑战打开浏览器完成授权，只在进程内存中把临时一次性口令交回官方 CLI，发布返回成功（退出码 0）并提示包正在处理、可能需要几分钟可见。临时口令、挑战链接与账号凭据不写入日志、回执或仓库；保存的发布日志仅含脱敏状态与 npm 公共包内容通知。
- 发布后的注册表可见性存在延迟：最终回读先显示最新 0.0.0-stage 占位，随后出现 0.6.0 且 dist-tags.latest=0.6.0。首次按名安装曾得到 ETARGET；未改包重投，稍后用新缓存并优先在线重查已能看到 0.6.0，随后按名安装成功。最终状态以上述官方注册表、下载归档及安装回读为准，不把早期中间态当作最终结果。
- 验证边界：本回执只覆盖 npm 分发归档、注册表元数据、隔离安装/模块加载及包内自动测试。未据此声称当前打开的 DSH 进程已重载到 0.6.0，也未重做真实 Office/WPS 实开、第三方盲评或跨平台验收。

## 五、GitHub 独立仓库与同步

- 原 monorepo 在 GitHub 原地改名为独立仓库 Ethostella/dsh-fangqiu-forge（公开，默认分支 main；改名后仓库 id 不变）。迁移前在本地保存完整 monorepo bundle 备份并校验；用 git subtree split 提取 dsh-literature 的插件历史为扁平根目录，再同步已定名的 0.6.0 源码，旧 Git 提交历史中当时的旧名不误改。
- 正式源码提交 f6dea4761b6620db0ad314478e56f4a94a52a314（release: rename plugin to dsh-fangqiu-forge 0.6.0）已推送到该独立仓库 main。公开 GitHub API 回读根目录直接包含运行时、客户端、docs、skills、locale、reports、scripts、test 与 .github，无旧 dsh-literature 外层子目录。
- 该提交触发的公开 GitHub Actions 工作流 test（run 51923814271，event=push）已回读为 completed/success：https://github.com/Ethostella/dsh-fangqiu-forge/actions/runs/51923814271 。这里只回读云端运行结论，未下载云端原始日志。
- 本回执、README 发布状态与更新日志回执是发布后的文档补记，随后以普通提交同步到 GitHub；它们不属于已发布的 npm 0.6.0 tarball，不改变上述归档字节、哈希、客户端或运行时逻辑。
