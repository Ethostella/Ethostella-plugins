# 方遒工坊 0.6.0：改名、旧会话迁移与发布前验证记录

日期：2026-12-26　｜　包：`dsh-fangqiu-forge@0.6.0`　｜　作者：Ethostella　｜　许可：MIT

> 口径：本记录书写于 0.6.0 正式发布前，只记录实际执行的本地验证。npm 发布回执、GitHub 扁平化推送与 Actions 最终结果在发布后另行核验；未执行真实 DSH 重载或 Office/WPS 实开。

## 一、改名与命名边界

- 包名、仓库归属与界面英文名为 `dsh-fangqiu-forge` / Fangqiu Forge，中文名“方遒工坊”；运行时工具前缀 `fangqiu_`、命令 `/fangqiu`、技能 `fangqiu-workflow`、提供者 `fangqiu`。当前公开仓库目标为 [Ethostella/dsh-fangqiu-forge](https://github.com/Ethostella/dsh-fangqiu-forge)，包元数据不再含 monorepo 的 `directory`。
- 设置表单 ID 为 `fangqiu`，客户端模块 id 及界面插槽同步；构建占位符为 `__FANGQIU_DATA__`。`client.js` 重建结果版本 0.6.0、7 类、42 文体、30 位名家。
- `modern.literature` 文学专项设置、`DATA.literature*` 业务数据键、评分档位 `literature`、OOXML 样式 `LiteratureBody` 等属于业务/版式语义，有意保留。历史报告与更新日志中的旧名是当时记录；旧标识扫描的有意命中只在旧路径只读兼容、回归夹具、迁移说明与历史记录中。
- 动机与起名说明据作者本人陈述记录在 [README](../README.md)：最初为父亲的文职工作需要开发，功能增长并受身边开发者开源精神影响而开源；名称由 `dsh-wenshu`、`dsh-literature` 演进为借《沁园春·长沙》“书生意气，挥斥方遒”取“方遒”，加 `forge` 尾缀。致谢保留对 Sleeping-EN 与烬月（他的 ChatGPT）的原感谢，并在“致谢”下再次感谢命名灵感的 Sleeping-EN、晟汐（Sleeping-EN 的 ds）与 Ethos（我的 ds）。

## 二、旧会话只读迁移（自动实测）

新增 `test/rename-migration.test.mjs` 4 项，与全量套件一起通过：

1. 默认目录只给 `DSH_HOME` 时，新路径是 `$DSH_HOME/dsh-fangqiu-forge/sessions.json`；旧路径有文件且新路径无文件时读取旧会话，加载信息 `sourcePath`/`migratedFrom` 指向旧文件；保存成功写入新路径，旧文件逐字节不变；重新创建状态后优先读新路径并得到更新后的标题，不再标 `migratedFrom`。
2. 显式 `filePath` 或显式 `DSH_FANGQIU_SESSIONS_FILE` 不暗读旧文件；新目录已有会话时旧会话不覆盖也不混入。
3. 自动路由识别 `/fangqiu`、`/fangqiu-score`、`/fangqiu-research`、`/fangqiu-innovation`；旧 `/literature*` 不享受别名，帮助、客户端身份、包元数据与仓库字段均为新名。
4. README 的开发原因、起名由来、原致谢、带“再次”的命名致谢与 CHANGELOG 置顶版本均可回读。

限制：迁移只在首次需要读取、且没有显式覆盖路径时启用；不自动删除旧明文文件，也不修改已有 profile 的 `link:` 物理目录名（本机历史目录为 `dsh-literature-0.3.0`）。不保留旧工具/命令别名。

## 三、自动测试、构建与依赖审计

| 检查 | 实际执行 | 结果 |
| --- | --- | --- |
| 全量回归 | 本机运行时 Node `v24.22.3`：`node --test test/*.test.mjs` | **123/123 通过，0 失败**。原 119 项含更新后的当前身份断言，加新增 4 项。 |
| Node 22 兼容 | `npm exec --registry=https://registry.npmjs.org --package=node@22 -- node --test test/*.test.mjs`，临时 Node `v22.24.0` | **123/123 通过，0 失败**。 |
| 确定性客户端构建 | `node scripts/build-client.mjs` 连续两次 | 两次均输出 version 0.6.0、7 类、42 文体、30 位作家、注入数据 210560 bytes；磁盘 `client.js` 210676 bytes，两次 SHA-256 同为 `6954ca38103d0e67ad019bcab07f3ce0ebb0c3fd4d272af0a9caeab3180da0b5`。 |
| 依赖审计 | `npm audit --registry=https://registry.npmjs.org --json` | 退出码 0，`vulnerabilities={}`，已知漏洞 0；开发锁定依赖为 schemastery 3.20.1。 |
| 打包清单 | `npm pack --dry-run --json --ignore-scripts` | `dsh-fangqiu-forge@0.6.0`，候选 85 文件，归档 510134 bytes，解包 1490695 bytes；仅运行模块、文档、报告、测试与新客户端等白名单内容，无 `node_modules`、临时 UI 目录或凭据。最终发布归档以发布后回执为准。 |

- **独立成库后的 CI 自检**：发布一致性测试修正为仅当插件位于另一个 Git 仓库子目录（外层存在 `.git`、自身无 `.git`）时读取外层 monorepo 工作流；展平后的独立仓库根读取包内自带的根工作流，不再受上层归档目录中旧 `.github` 干扰。源目录与展平暂存仓库分别运行全部测试，均为 123/123；展平仓库使用根工作流（无子目录 working-directory，Node 22 缓存锁文件在根），`client.js` 重建哈希仍一致。

测试覆盖四类会话迁移、迁移边界、旧命令不路由、新身份帮助/客户端/元数据与说明文本；不把测试通过等同于真实文章质量、官方 AI 检测、真实宿主重载或第三方安全认证。

## 四、发布前未验证项

- 已安装的 DSH 桌面窗口仍是改名前的内存模块，未在本记录中重载或重启；需用户重载/安装 0.6.0 后，以在线 `fangqiu_scoring action=rules` 返回的版本/契约为准，并另行检查设置面板、旧 profile 清理与新包加载。
- 尚未真实发布 npm 0.6.0、重命名/扁平化 GitHub 仓库或实跑云端 Actions；完成后回执单独记录，不反写为本节已执行事项。
- 未重新做 Word/WPS/Excel/LibreOffice 或 WPS 实开；版式、目录域与渲染可信度仍只据历史合成夹具实开报告，不覆盖新文章全部环境。
- 旧发布的 npm `dsh-literature` 0.5.2 及更早归档保持不动，本次也不发布其更新版本；旧 npm 包不会自动迁移到新包名。
