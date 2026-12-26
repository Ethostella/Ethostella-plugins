# npm 正式发布回执与核验：dsh-literature@0.5.1

> 本记录不含密码、验证码、通行密钥、访问令牌或认证链接；只记发布对象、公开注册表回执、核验结果和验证边界。2026-12-26 补记，不改变已分发内容或版本。

## 一、结论

- **发布成功**：`dsh-literature@0.5.1` 已真实发布到官方 npm 注册表。官方 `dist-tags.latest=0.5.1`，从官方 tarball 无需认证下载后重新计算的哈希与 `dist` 元数据一致。公开版本页：<https://www.npmjs.com/package/dsh-literature/v/0.5.1>。
- **GitHub 已同步**：修复与测试在提交 `b336f4a95749110c7b2f07274c663536ea5a3f96` 推送到 `Ethostella/Ethostella-plugins` 的 `main`；发布状态文档提交 `508bc163812169bc413e268f2c3dccb38ce2323a` 也已推送。两份提交的托管 CI 均读回为 `completed` / `success`。本回执及索引补记为后续文档提交。
- **范围**：修复不可信 Word/Excel 表格解析的资源耗尽问题，详见[第二轮安全自测报告](2026-12-26-security-hardening-round2.md)。npm 的 `0.5.0` 历史归档和回执保留不变，不重发旧版本。

## 二、发布授权与执行（2026-12-26，本地时间 UTC+8）

- 用户在确认正式版本为 0.5.1 后明确要求同步 GitHub 与 npm；本轮直接使用官方 npm CLI 发布，不上传到第三方注册表，也不修改用户选定的全局 registry 配置。
- 发布前官方 `npm whoami` 返回公开账号 `ethostella`；`npm view dsh-literature@0.5.1` 在发布前返回 E404，未把该结果当作永久预留。
- 非交互终端下首次提交收到 `EOTP`：HTTP PUT 401 是一次性二次验证挑战，不是发布成功。随后在 Edge 打开 npm 官方验证页；Cloudflare 校验后，官方页面显示 **Authentication Successful**。一次性凭据只保留在本机进程内存并交给官方 CLI，不写仓库、归档、证据、报告或对话；不索取、转录或代填密码、PIN、验证码、恢复码。
- 官方 CLI 带临时一次性凭据重试，服务器回复 **HTTP PUT 202**（异步受理），进程输出 `+ dsh-literature@0.5.1` 且退出码 0。受理后先短暂查得 E404，再读到 `latest=0.5.1` 与完整版本；不把 202 或瞬间 404 当成最终公开状态。

## 三、注册表回执与独立完整性校验

| 项目 | 官方注册表读数或下载实测 |
| --- | --- |
| 包 / 版本 | `dsh-literature@0.5.1`，MIT，作者 Ethostella |
| `dist-tags.latest` | `0.5.1`；`time["0.5.1"] = 2026-12-26T04:10:46.493Z`（本地 12:10:46） |
| 官方 tarball | <https://registry.npmjs.org/dsh-literature/-/dsh-literature-0.5.1.tgz> |
| 文件数 / 解包大小 | `fileCount=80`，`unpackedSize=1485621` bytes |
| 下载大小 | **509981 bytes**（无需认证，HTTP 200；IPv6 首次超时后改用 IPv4 成功） |
| `dist.shasum` / 下载 SHA-1 | `8877261dd401dd7d0e24bf568ed16a013bc01e20`（一致） |
| `dist.integrity` / 下载 SHA-512 Base64 | `sha512-NKbJKDFk2czf7shuWOs6c4THUweUOM+v6mcRxf6P0FZTv+JJt9N4AGYc58WnPmQeKpHmUtVN7rPnoZ6IIcxvbw==`（一致） |
| 下载 SHA-256 | `e6406558c9faaf2311af4917085b0229220e99a3dc0fab8abcab689f5d5551ef` |
| 下载 SHA-512（十六进制） | `34a6c9283164d9ccdfeec86e58eb3a7384c753079438cfafea6711c5fe8fd05653bfe249b7d37800661ce7c5a73e641e2a91e652d54deeb3e7a19e8821cc6f6f` |

- `npm view dsh-literature@0.5.1 version dist --json --registry=https://registry.npmjs.org/ --prefer-online` 退出码 0；官方包元数据端点实际读回 HTTP 200，`versions` 当时含 `0.5.0`、`0.5.1` 与 npm 已有的 `0.0.0-stage` 自动占位条目。占位条目不是本项目发行版，本轮只发布 0.5.1。
- 公网归档下载为临时验证副本；再次读取磁盘文件的大小及 SHA-1/SHA-256/SHA-512 与上表一致，并独立核对 Base64 编码等于 `integrity`。解包后除测试时补充的锁文件外，逻辑文件数为 80。
- 这是 npm 分发内容与元数据完整性的核验；未做 npm provenance 构建证明，不把注册表签名或哈希一致扩展为安全认证。

## 四、自动回归与实际分发包的测试边界

- **源码仓库**：插件根目录及发布暂存仓库的插件子目录均运行全量 Node 测试，**119 tests / 119 pass / 0 fail**（系统 Node v24.22.1）。`client.js` 由构建脚本重建，版本注入 0.5.1，磁盘 210595 bytes，SHA-256 `06554925d0d0ecdf52bb27b5d003f84e0e8ef089ac6b7fc892dc822a0e5e3465`；本回执只改说明文档，不改代码或客户端。
- **托管 CI**：上面两份提交对应 push 触发的 [run 51893577042](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51893577042) 与 [run 51893633077](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51893633077)，GitHub API 读回均 `completed` / `success`。仓库工作流配置为 Node 22，执行安装、测试、客户端重建与 diff、打包检查。这里报告的是实际运行状态；未下载云端原始测试日志，不把本地 119 项说成从云端日志逐个读得。
- **官方 tarball 原样解包**：在隔离验证目录安装锁定的三个开发用途包（`npm install --ignore-scripts --no-package-lock --no-save --no-audit --no-fund`，显式官方 registry）后，系统 Node v24.22.1 跑全量得到 **119 tests / 117 pass / 2 fail**。两项失败都在 `test/release-consistency.test.mjs`，原因是 npm 发布物按设计不含 `package-lock.json`：测试“0.5.0 安全发布治理”要求该文件存在而被 `缺少发布文件: package-lock.json` 拒绝；测试“0.5.0 npm 正式发布”读取它时触发 `ENOENT`。属于仓库自检假定锁文件同在的适用性边界，不是运行时代码、设置面板或导出功能报错；但因此不能写成“官方 tarball 原样解包即 119 全绿”。
- **补充隔离验证**：仅在已解包验证副本中从同一源码仓库复制 `package-lock.json`（副本与原锁 SHA-256 均为 `4ef6ba7568c114fcebe2763889a7bdf1fc0785fbb84d9ea60295fe44b0ddb2b2`），之后重跑同一全量命令得 **119 pass / 0 fail**。未修改、重新打包或重发官方 tarball；该补充结果不等同于原样解包的首次结果，也不计入云端日志。

## 五、验证边界与未变更事项

- 这些证据证明官方 npm 版本公开可下载、回执哈希一致、GitHub 源码与 CI 状态；不证明运行中的 DSH 已热重载或已从 npm 重装验收，也不证明修复后版本再次通过真实 Office/WPS/Excel 实开。此前关于真实宿主与桌面应用的结论仍按其原版本、原证据范围解读。
- 本轮未新增独立安全审计、全平台测试、模糊测试或依赖漏洞重审，也未把“解析上限拒绝”宣传为消除所有资源耗尽或安全风险。使用者需实际更新到 0.5.1 并重载插件才在新进程运行本轮修复。
- 凭据不落盘：临时 OTP 仅在进程内存中往返，认证辅助脚本及浏览器截图属本地临时证据，不随 npm 包或仓库发布。
