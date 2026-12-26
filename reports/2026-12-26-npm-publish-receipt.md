# npm 正式发布记录：dsh-literature@0.5.0

> 本记录不含密码、验证码、访问令牌或本机用户目录；只记发布对象、可公开核验的注册表回执与验证边界。实际发布完成后的回执补记在公开仓库主分支，npm 分发包内的此文件保留发布准备时的快照。

## 一、发布前核对（2026-12-26，本地时间 UTC+8）

- **包名与版本**：`dsh-literature@0.5.0`，非 scoped，许可证 MIT，作者 Ethostella。此前本机生成的 TGZ 从未上传 npm，因此首个对外版本仍是 0.5.0。
- **公开注册表可用性**：官方 `https://registry.npmjs.org/` 查询 `dsh-literature` 返回 E404 Not Found，官方元数据未找到公开同名包；只能证明查询时未可见，不能把 E404 解读为永久预留。最终归属以首次成功发布后的 registry 回执与维护者列表为准。
- **账号与登录**：用户本人在 npm 官网完成账号注册、邮箱验证与 CLI 网页授权，不向助手提供密码、验证码或令牌。CLI 登录完成（exit 0），`npm whoami --registry=https://registry.npmjs.org` 返回公开账号名 `ethostella`（exit 0）；`npm access list packages --json --registry=https://registry.npmjs.org` 当时返回 `{}`（exit 0，尚未发布任何包）。
- **权限边界**：npm 对尚不存在的包没有“预先添加维护者”步骤；已核实的是登录身份有效、注册表包名可用，首次成功发布才实际创建包并确立维护权。

## 二、本次发布修改

- `package.json`：移除 `private`；新增 `publishConfig: {"registry":"https://registry.npmjs.org/","access":"public"}` 与 npm 检索关键词。保持 `name`、`version` 0.5.0、`license` MIT、`author`、`exports`、`files`、开发依赖锁定不变。
- `README.md`、`docs/USER_GUIDE.md`：补精确安装命令 `npm install dsh-literature@0.5.0 --save-exact`、官方 registry 与 MIT 声明；说明 npm 只分发文件，DSH 仍需在匹配的 profile 接入并启用 bundle。
- `test/release-consistency.test.mjs`：新增 npm 元数据与安装说明回归，确保公开包不得有 private、registry 指向官方、版本与锁文件一致、元数据不含凭据字段。
- `CHANGELOG.md`：在同一 0.5.0 版本下记录首个正式 npm 发布，保留此前真实运行、实开证据及其边界。

## 三、发布执行与回读（已完成）

### 3.1 推送、CI 与候选归档

- 发布前改动已提交并推送 `origin/main`：`7fa75af2e6d579889eb51f0172256cffb909ca3d`。GitHub Actions `test`（push）[run 51885567003](https://github.com/Ethostella/Ethostella-plugins/actions/runs/51885567003) 的状态经 API 读回为 `completed` / `success`；作业输出所列检出、Node、锁依赖安装、测试、客户端重建、提交物 diff 核对与打包检查步骤均为 `success`。未读取云端原始测试日志；本地同源码全量 115/115 通过。
- 实际上传的是先在本地构建并核验的候选 `dsh-literature-0.5.0.tgz`，没有在服务器重新打包。归档 498206 bytes；npm 回执 `size=498206`、`unpackedSize=1456151`、`entryCount=78`、`files` 列 78 项、`bundled=[]`。

### 3.2 发布授权与瞬时凭据

- 账号刚完成注册时资料 `tfa=false`。第一次 `npm publish` 被服务器以 HTTP 403 / `E403` 拒绝，提示需要双重验证或具备相应权限的令牌；该次未发布。用户本人随后在 npm 官网启用 `auth-and-writes` 双重验证，并经 API 读回模式确认。
- 第二次调用收到 `EOTP`，要求一次性网页验证。用户本人通过刚设置的通行密钥/安全密钥在 npm 浏览器页面完成确认。一次性授权只在本机进程内存中取回并交给 npm CLI；未写入仓库、归档、报告或对话。此记录不复述任何认证链接、验证码、密码、PIN、恢复码或访问令牌。

### 3.3 实际发布

- `npm publish <候选TGZ> --registry=https://registry.npmjs.org/ --access public` 退出码 **0**，npm 返回“Your package is being processed and may take a few minutes to become available.”。这是异步受理的发布回执，随后另行轮询公开注册表确认可读。
- 发布回执对象：`id=dsh-literature@0.5.0`、`name=dsh-literature`、`version=0.5.0`、`filename=dsh-literature-0.5.0.tgz`。
- 回执哈希与发布前候选完全相同：`shasum=bce358a72b8c0713ab82e511b81f53e1d3900be4`；`integrity=sha512-08+6Jnx7pwUNqEltuU7ZwkMJglW56Crx8UjjRhGTDwBvYf0Gch9itFW4A4mSmFPthH+gc1qlMsSc5pizVKObEw==`。

### 3.4 官方注册表公开回读

- 官方元数据 `https://registry.npmjs.org/dsh-literature` 与版本端点 `https://registry.npmjs.org/dsh-literature/0.5.0` 最终均返回 HTTP 200；`npm view dsh-literature@0.5.0 ... --json --registry=https://registry.npmjs.org/` 退出码 0。受理后轮询先出现短暂的 404，随后变为 200；未把受理提示误报为立即可得。
- 注册表记载：`dist-tags.latest=0.5.0`，许可证 MIT，作者 Ethostella；`maintainers` 仅有公开账号 `ethostella`，`npm owner ls dsh-literature` 同样只列该维护者，`npm access list packages --json` 返回 `dsh-literature: read-write`。npm 的公开元数据会显示维护者联系方式，本报告不转录该联系方式。
- 注册表 `time.0.5.0 = 2026-12-26T02:55:47.719Z`（UTC；本地 10:55:47）；发布者记录为 `ethostella`。首次公开读到版本的时间不冒充分发完成时刻。
- 注册表公开的 `dist`：`tarball=https://registry.npmjs.org/dsh-literature/-/dsh-literature-0.5.0.tgz`、`fileCount=78`、`unpackedSize=1456151`、`shasum` 与 `integrity` 均与候选逐字匹配，并带有 npm 注册表签名。
- 透明说明：异步发布的注册表元数据还保留一个版本键 `0.0.0-stage`，其 `description` 为 “Temporary package placeholder for staged publishing”；它是 npm 的发布占位记录，不是本项目开发的发行版。`dist-tags.latest` 指向 `0.5.0`，实际安装与下列回读都锁定 `0.5.0`。
- 无需认证从上述官方 tarball URL 下载得到 HTTP 200、498206 bytes、`application/octet-stream`；SHA-256 `77eb4d39113869a32fc7b153cba464c468377017bbeadc5e942b8323fa2f8728`，SHA-1 与 `shasum` 相同，SHA-512 Base64 与 `integrity` 前缀后的摘要相同；与本地候选逐字节相同（independent byte equality）。

### 3.5 全新目录的公开安装回读

- 使用独立临时消费目录（自有 package.json，不触及工作区或全局依赖）、全新空 npm cache、显式官方 registry 执行 `npm install dsh-literature@0.5.0 --save-exact --ignore-scripts --no-audit --no-fund`，退出码 0（added 4 packages）。消费端依赖锁定为精确的 `"dsh-literature": "0.5.0"`。
- 安装后的包为 `dsh-literature@0.5.0`、`license=MIT`、无 `private`、`publishConfig` 指向官方 registry/public；`client.js` 210711 bytes，SHA-256 `5f4750e65bcadfb78dcc03314567567aecc6123d21d2010739764859625ba940`，与已验证设置面板构建一致。
- 从该公开安装的包成功导入 `dsh-literature`、`dsh-literature/genres`、`dsh-literature/scoring`：主入口导出 11 个键且含 `buildProtocol` 函数；说明文专项键为 `shuomingwen`，例证密度文体键 8 个，`scoreFiveDimensions` 为函数。这是模块导入冒烟，不等同于真实 DSH 进程装载或 UI 验收。

### 3.6 分发包快照与仓库补记

- 已发布 TGZ 不可覆盖：其中 `README.md` 的 npm 安装说明与公开元数据已是正式发布口径，而 `CHANGELOG.md`、本报告、仓库根 README 在归档内仍是发布准备时快照（本报告当时第三节为“待执行”）。本节及之后的状态只回填到公开 GitHub 仓库的后续文档提交，不改变已发布的包内源码、设置面板或哈希，也未为此另发新版本。实际状态以公开仓库最新回执和 npm 注册表为准。

## 四、必须保持的验证边界

- npm 发布和 registry 元数据可证明公开分发版本存在、由账号 `ethostella` 维护、与所上传归档完整性一致；不等同于独立安全审计、全平台 Office 实开或真实 DSH 从 npm 安装加载的端到端验收。
- 本次未在发布后重跑 Word/WPS/Excel 实开，也未把新安装的 npm 包接入当前 DSH profile 做真实宿主重启验收；发布前已有的实开证据与其限制保留在对应报告。未配置 npm provenance 构建证明；已核实的是注册表回执、签名元数据、下载哈希、公开安装与模块导入。
- 用户自行注册账号并完成双重验证；本流程未请求、未代填、未输出或落盘明文密码、验证码、恢复码或访问令牌，不把认证配置写入仓库、发布归档或报告。
