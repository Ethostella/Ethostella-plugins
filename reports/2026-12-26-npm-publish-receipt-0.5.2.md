# dsh-literature 0.5.2 npm 发布与完整性回执

日期：2026-12-26　｜　包名：`dsh-literature@0.5.2`　｜　作者：Ethostella　｜　许可：MIT

本回执记录 0.5.2 发布后从官方 npm registry 实际回读的结果。发布归档是不可变快照；后续文档回执只同步到 GitHub，不重新发布或改写已归档的 0.5.2。

## 一、官方发布状态

- 发布目标：`https://registry.npmjs.org/`，公开访问。
- 回读 `dist-tags.latest` 为 `0.5.2`；`time["0.5.2"]` 为 `2026-12-26T05:43:42.162Z`（UTC+8 为当日 13:43:42），`time.modified` 为 `2026-12-26T05:43:42.336Z`。
- 安装当前版本：`npm install dsh-literature@0.5.2 --save-exact`。npm 只分发文件，不会自动写入某个 DSH profile 或启用 bundle；接入步骤与兼容声明见[使用说明](../docs/USER_GUIDE.md)及[使用协议](../docs/USAGE_AGREEMENT.md)。
- 发布包声明的运行时范围经注册表和归档内元数据双重回读：`engines.dsh` 为 `>=0.3.0-rc.5 <0.4.0-0`，`engines.node` 为 `>=22`。自 0.5.2 起不再为 rc.4 适配；rc.3 仅是最低可尝试版本，须使用者本人按宿主官方流程明确接受风险获得精确豁免，不等于受支持或已适配。

## 二、官方归档及完整性核验

| 项目 | 实际值 |
| --- | --- |
| 官方 tarball | `https://registry.npmjs.org/dsh-literature/-/dsh-literature-0.5.2.tgz` |
| 下载结果 | HTTP 200，未认证直接下载官方归档成功 |
| 归档字节数 | `520257` bytes（与注册表 `dist.unpackedSize=1511557` 的展开大小分开记录） |
| `dist.fileCount` / 解包文件数 | `82` / `82` |
| `dist.shasum`（SHA-1） | `4758ba978d500e08b2c1fd4d8c229800a00462f8` |
| 本地独立复算 SHA-1 | 与注册表 `dist.shasum` 一致 |
| 归档 SHA-256 | `d500304bcf0406a1f00f4a33f4ea1a89b76d5aacea6e5f284ec011d7e05e09dd` |
| `dist.integrity`（SHA-512 Base64） | `sha512-q1qR95pC8l7FIr/dTEeHBx+0l4/zDAsQ5e832oXRzn4AmdhtCbdYELSKGM/ewL4MU7D3XPSXFoHRDGNLZ/gALw==` |
| 本地独立复算 SHA-512 | 与注册表 `dist.integrity` 一致 |
| 解包后 `client.js` SHA-256 | `fd05ecd2394cd85482e935e9719f2f443d42507f22f6986763b1c522a772dd78`，210711 bytes，与源码重建产物一致 |
| 解包后 `package.json` SHA-256 | `df79a52e2605b56f831f012e0b480c18d22920d44e689314b3aeede8f7a42c26`，与源码元数据一致；解析回读 `name=dsh-literature`、`version=0.5.2`、引擎范围正确 |

核验做法：先用 `npm view dsh-literature@0.5.2 ... --json` 和 `npm view dsh-literature dist-tags time --json` 回读注册表；再直接下载官方 tarball，对字节分别复算 SHA-1、SHA-256、SHA-512 并对照 `dist`；最后解包并读取包内元数据与客户端哈希。解包清单未发现 `node_modules`、`.env`、`.npmrc` 或混入的 `.tgz`。归档清单与发布前 `npm pack --dry-run` 的字节数、文件数、SHA-1/integrity 一致，未发布第二份 0.5.2 包。

## 三、发布过程与证据边界

- npm 要求发布账号通过官方交互式一次性验证码验证；凭据、验证码及验证链接不写入本回执或仓库。首个 OTP 确认后 npm 调试日志显示 `PUT https://registry.npmjs.org/dsh-literature` 返回 HTTP 202、`verbose exit 0`、`info ok`，并提示包正在异步处理、可能需要几分钟才可读取。
- 异步处理初期版本端点仍返回 404，`npm view` 一度失败，重试发布也被注册表拒绝；按幂等原则没有反复提交。随后版本端点转为 HTTP 200，`npm view` 的真实回读显示 `latest=0.5.2` 与上表归档校验值；最终成功是官方 registry 与下载归档的独立回读，不把早期失败或外层命令的误报当成发布结果。
- 本回执核验的是 npm 分发归档、其元数据与本地构建产物的对应关系；不替代真实 DSH 窗口重载后验收、Office/WPS 实开或跨平台验收。适配、测试及未验证边界见[0.5.2 适配与验证记录](2026-12-26-rc5-adaptation-and-verification-0.5.2.md)。

## 四、GitHub 同步与云端运行回读

- 本轮同步提交：`919ff03cdf777f09ecfd1a3a29de985c1ef34122`（`release: dsh-literature 0.5.2 for DSH rc.5`），推送到 `https://github.com/Ethostella/Ethostella-plugins.git` 的 `main`。推送后匿名 GitHub API 回读该提交：17 个文件变化，176 行新增、61 行删除，提交信息与推送结果一致。
- 该提交触发的 GitHub Actions 工作流 `test`（run `51904844210`，event `push`）经 API 轮询从 `in_progress` 转为 `completed`，`conclusion=success`；记录见 [Actions run 51904844210](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51904844210)。这是对云端运行结论的实际回读，不是对云端原始日志的逐行审阅。
- 推送前在最终暂存源码再次全量测试：**119/119 通过**；重建 `client.js` 仍为 210711 bytes、SHA-256 `fd05ecd2394cd85482e935e9719f2f443d42507f22f6986763b1c522a772dd78`，与 npm 官方归档解包客户端一致。发布状态回执的后续文档补记仅进入 GitHub，不改变已发布 tarball 或上述哈希。
