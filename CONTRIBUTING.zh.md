# 参与 CiteCiter 开发

[English](CONTRIBUTING.md)

CiteCiter 是外部 [DSH](https://github.com/deepseek-ai/deepseek-harness) 插件，遵循 DSH 的[架构](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)和[插件规范](https://github.com/deepseek-ai/deepseek-harness/blob/master/AGENTS.md)，并以所构建的 DSH 版本为准核对接口。产品规则见 [docs/product.zh.md](docs/product.zh.md)。

## 环境与检查

使用 Node.js `^24.22.3 || >=26.13.1` 和 pnpm `11.21.0`。

```sh
pnpm install --frozen-lockfile
pnpm check:git-entry     # 根目录的 Git 安装入口与包 manifest 一致
pnpm check:readme        # 包内 README 与仓库 README 一致
pnpm peers check
pnpm typecheck           # 用主 SDK 检查 Host 与 Client
pnpm typecheck:desktop   # 用桌面版兼容基线 SDK 检查同一套源码
pnpm test                # 单元测试（会先编译）
pnpm build               # 重新生成提交在仓库中的 lib/
```

CI 在 Ubuntu 和 Windows 上运行同样的命令。`pnpm --dir packages/citeciter dev` 监听源码并重新构建，不会启动 DSH。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `packages/citeciter/` | 插件本身：`src/`（顶层是 Host 代码，`client/` 是浏览器代码）、`tests/`、`scripts/` 和提交在仓库中的构建产物 `lib/` |
| `packages/citeciter-compat-desktop/` | 私有、只用于编译检查的 manifest，固定桌面版兼容基线 SDK，供 `typecheck:desktop` 使用 |
| 根目录 `package.json` | Git 安装入口，由包 manifest 生成 |
| `docs/product.zh.md` | 产品规则 |

## 两套 SDK 基线

包的 `devDependencies` 固定主 SDK（目前为 DSH `0.3.0-rc.1`），`peerDependencies` 列出插件支持的全部 DSH 版本。`citeciter-compat-desktop` 固定桌面版兼容基线 SDK（`0.3.0-alpha.1`），`scripts/check-desktop.mjs` 用它编译同一套 Host 和 Client 源码。Host 与 Client 是两个独立的 TypeScript 程序（`tsconfig.host.json`、`tsconfig.client.json`），因为两侧声明了同名的服务。

## DSH 兼容范围

DSH 安装和启动时检查 `engines.dsh`。该字段与所有 DSH peer 统一声明 `>=0.3.0-alpha.1 <0.3.1-0`，上限的 `-0` 排除下一版本的预发布版。两套 SDK 的编译检查不能代替真实宿主验证。

`DSH compatibility` 工作流每天检查 `latest`、`next` 和 `alpha` 标签。低于下限的版本可能缺少所需的 SDK 包，直接跳过；其余版本由 `scripts/use-sdk.mjs` 切换 SDK 后构建并测试。范围内的安装或检查失败会创建 issue，高于上限的结果仅在运行摘要中预警。

适配新版本时，运行 `node packages/citeciter/scripts/use-sdk.mjs <版本>`，更新 `engines.dsh` 和各 DSH peer 的范围，再运行 `pnpm sync:git-entry` 和 `pnpm install --no-frozen-lockfile`。检查 Cordis、Schemastery 和 `cordis-plugin-*` 各自的版本，修复不兼容处，运行全部检查并在真实宿主中验证。只有 `src/` 不再引用某个包时才删除对应的 peer。

## 提交构建产物与 Git 安装

`lib/*.js` 和 `lib/types/**/*.d.ts` 是发布文件，提交在仓库中，Git 安装直接使用它们，不需要构建。修改源码后要先重新构建再提交。`tsc` 为打包器生成的中间文件 `lib/types/**/*.js` 已被忽略。

pnpm 的 Git 安装读取仓库根目录，并且不认 `publishConfig.directory`，所以根目录的 `package.json` 镜像包 manifest，路径指向 `packages/citeciter/`。只修改 `packages/citeciter/package.json`，然后运行 `pnpm sync:git-entry`。根目录脚本使用 `pnpm --dir packages/citeciter`；两个 manifest 同名，不要用 `--filter` 按包名选择。

只修改仓库根目录的 README。`pnpm sync:readme` 生成 `packages/citeciter/README.md`（英文，显示在 npm 上）和 `README.zh.md`，并把 Markdown 与 HTML 标签中的相对链接和图片改写到发布标签。README 的图片放在 `assets/`：在真实 DSH 中以 2 倍缩放拍摄的 WebP 截图，中英文各一张（`*.zh.webp`、`*.en.webp`）。

## 架构

行为都放在插件贡献和 DSH 公开的服务上，不修改宿主的 Agent Loop。每个 Topic 都是一个原生 DSH 会话，保存在来源会话的 `citeciter/` 目录中，不出现在宿主的会话列表里。

| 部分 | 模块 |
| --- | --- |
| Host 入口与 Remote API | `index.ts`、`service.ts`、`typert.*.ts`、`host-settings-adapter.ts` |
| Topic 用例 | `topic-runtime.ts`（创建、准入队列、问答、删除、模型路由） |
| 原生会话 | `host-session-adapter.ts`、`citer-session-world.ts`、`citer-session-store.ts`、`citer-agent-registry.ts`、`host-agent-modules.ts` |
| 存储 | `source-storage.ts`、`topic-index.ts`、`topic-deletion-receipts.ts`、`owned-session-cleanup.ts`、`legacy-migration.ts`、`session-migration.ts`、`session-format-guard.ts` |
| 日志投影 | `topic-log.ts`、`topic-history.ts`、`tool-events.ts`、`tool-approval-projection.ts`、`message-projection.ts`、`topic-stream.ts` |
| 证据与来源 | `observer.ts`、`citation-mapping.ts`、`evidence-text.ts`、`source-session.ts`、`source-read-tool.ts`、`documents.ts`、`document-tools.ts`、`document-access.ts` |
| 草稿与问答 | `draft-*.ts`、`question-draft-*.ts`、`topic-questions.ts`、`topic-question-bridge.ts`、`blocking-question-recovery.ts`、`question-reply.ts` |
| 板书与学习 | `board.ts`、`blackboard-tool.ts`、`board-capture*.ts`、`learning*.ts` |
| Client | `client/index.ts` 组装各个 controller；`client/components/` 中的 React 组件只接收快照和回调，不自行查找 Cordis 服务 |

有三处有意保留的宿主适配，它们各自隔离在一个模块里，不要扩散：

- `citer-session-access.ts` 在插件运行期间包装宿主的 `sessions.flush`，把 Citer 自己的会话写入它们自己的存储，并通过公开的 `llm/stream` 事件在每次模型请求前做检查点。它还包装 `sessions.get`：在 Topic Agent 自己的 `agent/request` 瀑布流内（由一个前置的、Agent 作用域的监听器用 `AsyncLocalStorage` 标记），宿主存储会为该 Topic 返回会话，因为 dsh-codex-connect 等插件在这里检查活动 Agent 的会话是否就是宿主存储里的会话。其他地方，包括模型调用本身，`get` 和 `list` 的结果不变，所以 Topic 不会进入会话列表、宿主的标题服务和会话日志上传。卸载时恢复两个原始方法。
- `host-agent-modules.ts` 通过 Profile 的依赖解析加载宿主的 AgentLoop、SessionStore、标题服务、首条消息标题生成器和 scope 工厂，使桌面版和通过符号链接启动的 CLI 共用同一个模块实例。每个 Topic 的会话环境按 `dsh-base` 给宿主会话的同一套配置挂载标题生成器。
- `client/host-dock.ts` 及其 CSS 为面板预留布局空间，关闭时恢复宿主样式。

启动开销不能随用户的会话数增长。宿主服务没有初始化步骤，DSH 打开前从不等待 Citer；Topic 运行时在后台启动，每个请求自己等待它就绪。`SourceStorage.discover()` 只遍历一次 JSONL 根目录，逐个会话目录检查 `citeciter/owner.json`；它从不调用后端按会话定位的 `resolveCurrentLog`，因为后者对每个 id 都要扫描所有项目目录。校验不通过的来源只跳过并记警告。

`TopicIndex` 只记住位置，不缓存元数据。每次读取仍要核对 Topic 归属和删除标记。`TopicHistory` 根据 DSH 的不可变事件快照和已落盘流式消息的渲染标识判断历史能否复用。版本匹配时，`get` 只返回当前控制状态、问题和流式尾行。同一运行中 Session 的日志直接追加时，可以只替换已提交消息中变化的尾段；客户端先核对基准版本和行数，再接上流式尾行。不能确认影响范围的跨轮修改、版本跳跃或宿主重启均回退到完整快照。版本标识只在进程内有效，不写入磁盘，也不用于授权。

`client/companion-poll.ts` 统一管理各界面的可见性和刷新计时器。对话视图先合并工具子调用、过滤上下文，再按页挂载消息；不会截断客户端快照，也不改变模型看到的历史。

其他规则：注册都是 effect（`ctx.effect()`、`ctx.on()`），随所有者一起释放；waterfall 监听器除非有意接管请求，否则必须调用 `next()`；在文件、网络和配置边界校验数据，同进程的类型化调用直接信任；模型可见的输入必须能从 Topic 日志重建；读取已保存的设置时逐字段解析，忽略其他版本的字段。

## 测试

`packages/citeciter/tests/` 中的单元测试使用 `node:test`，针对编译输出 `lib/types/` 运行，`pnpm test` 会先编译。测试纯逻辑（引用定位、日志投影、草稿合并、设置与元数据解析），不使用假的模型提供者。

静态检查和单元测试不能证明功能可用。用户可见的改动要在真实 DSH 中用真实模型验证：把打包或 Git 构建安装到一个 Profile，在实际界面中操作，并检查写出的 Topic 文件。同一个 DSH 主目录不要同时运行两个宿主进程。

改动侧栏布局时，在隔离的 DSH Web 环境打开一个包含引用、编号列表和用量信息的历史 Topic。等回复结束后，把 Playwright 的 Chromium 页面传给[浏览器回归检查](packages/citeciter/tests/browser/tab-layout.mjs)，调用 `await checkTabLayout(page)`。它会检查紧凑布局的高度边界，并采样浏览器布局次数和主线程占用，不会发送消息。

在同一空闲的 Web 页面上，调用 `await checkIdleRefresh(page)` 检查历史复用、队列和截图请求。新打开一个包含超过 120 条可见文字消息的 Topic，调用 `await checkEarlierMessages(page)` 检查加载上一页时的选区和滚动锚点。用 `CITER_INDEX_BENCH=1 pnpm test` 可以额外运行多来源索引基准，耗时只用于诊断，不作为通过阈值。

## 发布

1. 修改 `packages/citeciter/package.json` 中的 `version`，运行 `pnpm sync:git-entry` 和 `pnpm sync:readme`。
2. 把 `CHANGELOG.md` 中 `Unreleased` 下的内容移到新版本和日期下。
3. 运行全部检查、`pnpm build` 和 `pnpm --dir packages/citeciter pack`。
4. 在真实 DSH 中验证打包结果。
5. 指定 registry 和标签发布：`npm publish <tarball> --registry=https://registry.npmjs.org --tag <tag>`。
6. 合并到 `main`，打上 `v<version>` 标签，用同一个 tarball 创建 GitHub Release。

不要提交凭据、`.env`、`.npmrc`、会话数据、截图或 tarball。

MIT License.
