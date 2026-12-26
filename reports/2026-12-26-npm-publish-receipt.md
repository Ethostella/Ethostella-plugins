# npm 正式发布记录：dsh-literature@0.5.0

> 本记录不含密码、验证码、访问令牌或本机用户目录；只记发布对象、可公开核验的注册表回执与验证边界。实际发布完成后的回执补记在公开仓库主分支，npm 分发包内的此文件保留发布准备时的快照。

## 一、发布前核对（2026-12-26，本地时间 UTC+8）

- **包名与版本**：`dsh-literature@0.5.0`，非 scoped，许可证 MIT，作者 Ethostella。此前本机生成的 TGZ 从未上传 npm，因此首个对外版本仍是 0.5.0。
- **公开注册表可用性**：官方 `https://registry.npmjs.org/` 查询 `dsh-literature` 返回 E404 Not Found，官方元数据未找到公开同名包；只能证明查询时未可见，不能把 E404 解读为永久预留，也不等于已取得排他所有权。最终归属以首次成功发布后的 registry 回执与维护者列表为准。
- **账号与登录**：用户本人在 npm 官网完成账号注册、邮箱验证与 CLI 网页授权，不向助手提供密码、验证码或令牌。CLI 登录完成（exit 0），`npm whoami --registry=https://registry.npmjs.org` 返回公开账号名 `ethostella`（exit 0）；`npm access list packages --json --registry=https://registry.npmjs.org` 当时返回 `{}`（exit 0，尚未发布任何包）。
- **权限边界**：npm 对尚不存在的包没有“预先添加维护者”步骤；已核实的是登录身份有效、注册表包名可用，首次成功发布才实际创建包并确立维护权。是否触发进一步 2FA 由 npm 发布当时决定，本记录不预称发布成功。

## 二、本次发布修改

- `package.json`：移除 `private`；新增 `publishConfig: {"registry":"https://registry.npmjs.org/","access":"public"}` 与 npm 检索关键词。保持 `name`、`version` 0.5.0、`license` MIT、`author`、`exports`、`files`、开发依赖锁定不变。
- `README.md`、`docs/USER_GUIDE.md`：补精确安装命令 `npm install dsh-literature@0.5.0 --save-exact`、官方 registry 与 MIT 声明；说明 npm 只分发文件，DSH 仍需在匹配的 profile 接入并启用 bundle。
- `test/release-consistency.test.mjs`：新增 npm 元数据与安装说明回归，确保公开包不得有 private、registry 指向官方、版本与锁文件一致、元数据不含凭据字段。
- `CHANGELOG.md`：在同一 0.5.0 版本下记录首个正式 npm 发布准备，保留此前真实运行、实开证据及其边界。

## 三、发布执行与回读

- 状态：待执行。发布前最终源码测试、确定性构建、打包内容与归档哈希见执行时命令输出；实际 `npm publish` 回执、完整性、文件数、解包数与公开安装回读在发布成功后补记。

## 四、必须保持的验证边界

- npm 发布和 registry 元数据可证明公开分发版本存在、与所上传归档完整性一致；不等同于独立安全审计、全平台 Office 实开或真实 DSH 从 npm 安装加载的端到端验收。
- 用户自行注册账号；本流程不请求、不代填、不落盘明文密码/验证码/令牌，不把认证配置写入仓库或报告。
