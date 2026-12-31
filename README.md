# Codex CLI Desktop

一个面向 Windows 的现代 Codex CLI 图形工作台。它不重新实现 Agent、模型调用或工具执行器，而是由 Electron 主进程启动本机官方 `codex app-server`，通过当前版本生成的 JSON-RPC 协议绑定驱动真实会话、回合、工具事件、审批、配置与历史记录。

当前交付版本：`0.7.1`  
已验证内核：`codex-cli 0.179.0`（Windows x64）  
最近更新：2026-12-31

完整操作说明见：[使用指南.md](使用指南.md)

![深色工作台：审批、执行过程与 Git Diff](docs/screenshots/03-changes-dark.png)

> 截图由 `npm run ui:smoke` 在无窗口 Edge 中使用类型化测试夹具渲染，用于验证布局和交互；截图中的账户、会话和 Diff 不是本机真实用户数据。后端协议测试则直接连接真实 `codex.exe 0.179.0`。

## 快速开始

### 使用安装包

已生成的 Windows 安装器：

```text
release\Codex-CLI-Desktop-0.7.1-x64-Setup.exe
```

- GitHub Release 发布包：126,898,042 字节（约 121 MB，NSIS，x64）；SHA-256：`8b6e6324ee9f7357c8085b77a890f0a653aefb850ffec172b7cb4b7f2d952c1a`
- 本工作区验证构建：126,429,264 字节；SHA-256：`8DF56E557234BDC334E432C893BC9FDD92D0F7EF8D8661D37B95D4BA6BEDBA33`（不同构建的 PE 时间戳/压缩结果会使哈希不同，两者均已通过 `verify:update`）
- 安装方式：双击后选择安装目录，默认创建桌面与开始菜单快捷方式。
- 当前安装包未配置商业代码签名证书；Windows SmartScreen 可能提示未知发布者。
- 可直接转发给朋友的分享包：`release\Codex-CLI-Desktop-0.7.1-Share.zip`（包含安装器、`使用指南.md` 与 `README-分享版.txt`）。
- 分享包大小约 121 MB（126,220,391 字节），SHA-256：`20392E49C6613445693CDA09EFD846A8439F3657169AC66EFF5822281E013D16`。

应用首次启动会自动寻找官方 Codex CLI，并直接使用其原有 `CODEX_HOME`、登录状态、配置、会话与 Skills，不需要重新登录或导入会话。

### 从源码运行

要求：

- Windows 10/11 x64
- Node.js `>= 22.12` 与 npm
- 已安装官方 `@openai/codex`，或设置 `CODEX_BIN` 指向 `codex.exe`

```powershell
npm install
npm run dev
```

其他常用命令：

```powershell
npm run build          # 类型检查 + 渲染层与主进程生产构建
npm start              # 使用已构建产物启动 Electron
npm run dist:dir       # 生成 release\win-unpacked
npm run dist           # 生成 NSIS 安装包
npm run release:publish # 构建、生成更新文件并发布到 GitHub Releases
npm run verify:update  # 校验 latest.yml、app-update.yml、安装器与 SHA-512
npm run share          # 生成可直接转发给朋友的 ZIP 分享包
npm run test           # 59 项单元测试
npm run test:service   # 真实 App Server 的 CodexService 集成测试
npm run test:integration # 真实 App Server 的原始 JSON-RPC 冒烟测试
npm run ui:smoke       # 无窗口 Edge 渲染/交互冒烟与截图
npm run protocol:generate # 从本机官方 CLI 重新生成协议绑定与 Schema
```

项目级 `.npmrc` 为 Electron/Electron Builder 配置了 npmmirror 镜像，适合当前网络环境；在能直接访问 GitHub 的环境可覆盖相应环境变量。`postinstall` 只下载 Electron 运行时，不修改 Codex CLI。

### 发布 GitHub 更新

发布配置位于 `electron-builder.yml`，当前目标仓库为公开仓库 `WuuHuu189/CodexCLIDesktop`：

1. 修改 `package.json` 的版本号。
2. 将本次面向朋友的功能简介写入 `release-notes.md`，首行必须为 `# v<version>`。
3. 提交代码并创建与版本一致的标签，例如：

   ```powershell
   git tag v0.7.1
   git push origin main
   git push origin v0.7.1
   ```

4. GitHub Actions 会校验标签和说明、运行单元测试/构建/UI 冒烟、生成 NSIS、blockmap、`latest.yml`、校验 SHA-512 与资产名，然后先上传到草稿 Release，最后正式发布。
5. 已安装 `0.4.2` 及更高版本的用户会在检查更新时看到本次简介，并可在应用内下载和重启安装。

`0.4.2` 是引导版本：旧版 `0.4.1` 及更早版本没有更新器，需要先手动安装一次 `0.4.2` 或更高版本。当前发布仓库为公开仓库 `WuuHuu189/CodexCLIDesktop`；客户端只读取公开 Releases，不需要把任何令牌写进安装包。

## 本机调研结论

### 环境

调研时工作区只有 `prompt.md`，没有现有项目或 Git 仓库。本机状态：

| 项目 | 结果 |
| --- | --- |
| Node.js | `v22.13.1` |
| npm | `10.9.2` |
| Git | `2.56.0.windows.2` |
| Rust / Cargo | 未安装 |
| PATH 中的 `codex` | 未直接注册 |
| 官方独立版 Codex CLI | `codex-cli 0.179.0`（更新前为 `0.177.4`） |
| 官方二进制 | `C:\Users\Hoshi\.codex\packages\standalone\current\bin\codex.exe` |
| npm 全局旧版 Codex | `0.159.3`，未被选为运行时 |
| 桌面运行时内置 Codex | `0.167.0-alpha.4.1`，优先级低于独立版 `current` |

因此本轮选择 **Electron + React + TypeScript**，而不是缺少 Rust 工具链的 Tauri。Electron 的 Node 主进程非常适合托管 `codex app-server` 子进程、管理 Windows 路径和文件/Git，同时渲染进程只通过 preload 白名单 IPC 访问能力。

### 官方协议来源

`openai-docs` 技能的官方手册抓取在当前终端的 TLS/代理策略下失败；不过本机官方 CLI 自带协议生成器，所以直接使用更强的同版本来源：

```text
codex app-server generate-ts --experimental --out protocol/ts
codex app-server generate-json-schema --experimental --out protocol/schema
```

- `protocol/ts`：1033 个官方生成的 TypeScript 协议文件。
- `protocol/schema`：499 个官方 JSON Schema 文件。
- `protocol/VERSION.json`：记录生成时的 CLI 版本、二进制和 UTC 时间。
- `src/shared/contracts.ts` 与 `electron/codex/*` 是独立适配层；生成物更新不会把协议变动扩散到整个 UI。

### 已确认的 JSON-RPC 行为

1. App Server 使用 stdio 上的 JSON Lines；请求与响应采用 `{ id, method, params }` / `{ id, result | error }`，通知为 `{ method, params }`。消息体不需要 `jsonrpc` 字段。
2. 客户端先发送 `initialize`，声明 `experimentalApi: true`、`requestAttestation: false`、`requiredHumanApproval: true`，再发送 `initialized`。
3. 真实 `initialize` 返回 `userAgent`、`codexHome`、`platformFamily`、`platformOs`；测试用户代理包含 `codex_cli_desktop/0.179.0` 与客户端标识 `(codex_cli_desktop; 0.7.1)`。
4. 主题/流式事件由 `item/started`、`item/completed`、`item/agentMessage/delta`、`item/commandExecution/outputDelta`、`item/reasoning/*`、`turn/diff/updated`、`turn/completed` 等通知提供。
5. 审批是服务端发起的请求：主路径为 `item/commandExecution/requestApproval`、`item/fileChange/requestApproval`、`item/permissions/requestApproval`、`item/tool/requestUserInput`、`mcpServer/elicitation/request`；适配层也保留 `execCommandApproval`、`applyPatchApproval` 兼容。
6. 会话管理使用 `thread/start`、`thread/read`、`thread/list`、`thread/resume`、`thread/fork`、`thread/name/set`、`thread/archive`、`thread/unarchive`、`thread/delete`、`thread/search`、`thread/turns/list`。
7. 项目、配置、扩展能力均有官方接口：`project/*`、`config/read`、`config/value/write`、`mcpServerStatus/list`、`skills/list`、`plugin/list`、`experimentalFeature/list`、`permissionProfile/list`、`account/login/start`、`account/logout`。
8. 在隔离的空 `CODEX_HOME` 中启动的新空会话可被 `thread/read`、重命名、归档、恢复和删除，但 `thread/list` 未立即返回该空记录；UI 在 `thread/start` 响应后会把新会话直接加入列表，并在回合结束后刷新官方列表。

## 架构

```text
┌──────────────────────────── Electron Renderer ────────────────────────────┐
│ React 19 + TypeScript + Vite                                              │
│ Sidebar │ Conversation / Composer / Approvals │ Inspector / Settings      │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ window.codexDesktop（ContextBridge）
┌───────────────────────────────▼───────────────────────────────────────────┐
│ Preload：仅暴露 CodexDesktopApi 的类型化方法与事件订阅                    │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ ipcRenderer.invoke / ipcMain.handle
┌───────────────────────────────▼───────────────────────────────────────────┐
│ Electron Main                                                             │
│ CodexService（会话/设置/审批/诊断） │ DesktopService（文件/Git/编辑器）      │
│ AppServerClient（JSONL、请求关联、通知、重连）                           │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ stdio JSON-RPC
┌───────────────────────────────▼───────────────────────────────────────────┐
│ 官方 codex app-server 0.179.0                                              │
│ 模型/认证/配置/会话/沙箱/审批/MCP/Skills/Plugins/Subagents                 │
└───────────────────────────────────────────────────────────────────────────┘
```

### 目录

| 路径 | 职责 |
| --- | --- |
| `electron/codex/binaryLocator.ts` | 按 `CODEX_BIN`、standalone `current`、最新 release、daemon、npm、桌面运行时、PATH 顺序定位官方 CLI |
| `electron/codex/rpcClient.ts` | 子进程生命周期、逐行 JSON-RPC、请求超时、服务端请求、指数退避重连 |
| `electron/codex/codexService.ts` | 官方方法到 UI DTO 的适配、配置脱敏、活跃回合跟踪、设置盘点、诊断 |
| `electron/desktop/desktopService.ts` | 工作区限定的文件树/文本与图片预览、Git 状态与 Diff、外部编辑器、系统对话框 |
| `electron/updater/updateService.ts` | GitHub Releases 检查、手动下载、进度与中文错误映射；阻止后台自动下载 |
| `electron/main.ts` | 窗口、IPC 注册、事件转发、单实例、关闭前活跃任务确认 |
| `electron/preload.ts` | `contextBridge` 类型化 API；渲染进程无 Node 权限 |
| `src/state/threadEvents.ts` | 可测试的线程通知 reducer：流式文本、工具输出、文件补丁、计划、错误 |
| `src/components/*` | 会话、执行卡片、审批中心、Inspector、设置中心、Markdown/Diff 等模块 |
| `src/components/CapabilityPanels.tsx` | MCP 配置/OAuth/工具测试、Skills 启停与目录、Plugins/Marketplaces、实验功能与 Hooks 面板 |
| `src/lib/conversationExport.ts` | 单对话 Markdown 生成、HTML 打印文档与安全转义 |
| `src/lib/promptTemplates.ts` | 内置/自定义提示词模板与本机持久化 |
| `src/lib/conversationWindow.ts` | 长对话最近回合窗口与分批加载 |
| `protocol/` | 官方 CLI 生成的协议 TS/JSON Schema 与版本记录 |
| `scripts/` | 协议生成、Electron 构建、图标、打包、协议/服务/UI 冒烟 |
| `.github/workflows/release.yml` | 标签触发测试、构建、界面冒烟、GitHub Release 发布 |
| `tests/unit` | reducer、Diff 解析、Git 状态解析、版本定位测试 |
| `tests/integration` | 直接连接真实 App Server 的适配层测试 |

### 稳定性与安全设计

- `AppServerClient` 为每次连接维护 generation，旧进程退出不会污染新连接；意外退出时拒绝挂起请求并按 1/2/4/8/15/30 秒退避重连。
- `CodexService` 为每个 App Server 进程维护“已加载线程”集合：`thread/start`、`thread/fork` 与首次 `thread/resume` 会登记，重复或并发 resume 被合并/跳过；重连和 `thread/closed` 会清空对应登记。这样不会对同一线程重复申请独占写锁。
- 如果线程写锁由另一个 Codex 客户端持有，官方 App Server 会拒绝当前进程 resume。UI 会明确提示先中断或关闭占用会话的终端/桌面窗口，或新建会话；不会绕过硬锁或破坏另一客户端正在执行的任务。
- `CodexService` 在真实 `turn/started` / `turn/completed` 上维护活跃回合集合。窗口关闭时若有任务运行，主进程弹出原生确认；确认退出会先向所有活跃回合发送 `turn/interrupt`，再关闭子进程。
- `initialize` 主动声明客户端需要人工处理官方审批；UI 只对服务端请求返回对应协议响应，不绕过 Codex 沙箱与审批。
- 窗口启用 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`，并设置 CSP。外部链接只允许 `http/https/mailto` 并通过系统浏览器打开。
- 文件读取、文件树、Git 与预览限制在官方项目根目录内；解析符号链接后再次校验，防止越出工作区。
- Git 通过 `execFile` 调用，不拼接 shell；外部编辑器与文件管理器走受控启动。
- 认证状态只显示类型、邮箱/套餐等公开元数据，不读取、不复制、不持久化 `auth.json` 或 token。
- `config/read` 的展示数据递归脱敏；MCP/配置中名称含 token、secret、password、API key、Authorization、cookie 的值显示为掩码。
- 默认值写入只调用官方 `config/value/write` 写 `config.toml`，不维护另一套模型配置。主题等纯界面偏好保存在 Chromium 本地存储。
- 更新器只访问公开 GitHub Releases，不在客户端内嵌 GitHub 令牌；`autoDownload` 强制关闭，只有用户点击后才下载。安装前检查活跃回合与待审批请求，明确确认后先停止 App Server 再静默安装，不修改 `CODEX_HOME` 或本机界面偏好。

## 功能映射表

状态说明：**已实现**＝真实接口和交互闭环；**部分实现**＝已有真实只读/子集能力；**未实现**＝当前版本尚未提供 UI 或动作；**官方不提供**＝协议没有该数据/能力。

### 1. 工作区与会话

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 添加本地项目并选择目录 | 已实现 | 原生目录对话框 → `project/create`；可编辑项目名称 |
| 切换多个项目与“所有项目” | 已实现 | 项目过滤同时考虑 `projectId` 与根目录 `cwd` |
| 重命名/移除项目记录 | 已实现 | `project/update`、`project/delete`；不删除目录和会话 |
| 最近打开项目/会话 | 已实现 | 官方 `project/list`、`thread/list` 排序；应用不另存会话数据库 |
| 显示 Git 状态 | 已实现 | 分支、ahead/behind、逐文件状态 |
| 新建会话 | 已实现 | `thread/start` + 官方项目关联 |
| 恢复会话/历史 | 已实现 | `thread/read(includeTurns)`，分页历史回退到 `thread/turns/list`；发送前 `thread/resume` |
| 搜索项目与对话 | 已实现 | 本地即时匹配项目名称/根目录；对话内容继续使用官方 `thread/search` 并显示片段 |
| 置顶项目/对话 | 已实现 | 右键或项目 `…` 菜单置顶；置顶项排在前面并显示图钉，分隔线区分“其他对话”，偏好保存在本机 |
| 项目/对话右键菜单 | 已实现 | 项目：置顶、在此新建、重命名/管理、打开目录、复制路径；对话：置顶、重命名、分叉、归档/恢复、复制 ID、永久删除 |
| 重命名会话 | 已实现 | `thread/name/set` |
| 分叉会话 | 已实现 | `thread/fork`；空前叉行为由官方决定 |
| 归档/恢复/删除 | 已实现 | `thread/archive`、`thread/unarchive`、`thread/delete`；归档对话禁用输入并显示“恢复会话并继续”，删除有二次确认 |
| 多个客户端同时写同一活跃会话 | 官方不支持 | 官方使用独占 writer lock；应用会识别冲突并提示释放占用或新建会话，不会绕过写锁 |
| 沙箱外项目目录自动发现 | 未实现 | 应保持显式用户授权，不扫描任意磁盘 |

### 2. AI 对话与任务

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 流式回复 | 已实现 | `item/agentMessage/delta` 增量更新并自动滚动 |
| Markdown / GFM / 代码高亮 / 复制 | 已实现 | `react-markdown`、`remark-gfm`、`rehype-highlight` |
| 图片附件 | 已实现 | 原生多选、预览、移除；通过 `localImage` 输入传给官方内核 |
| 任意文件附件 | 部分实现 | 官方 `UserInput` 没有通用文件上传类型；非图片文件目前需在消息中引用路径，未做非官方包装 |
| 中断 | 已实现 | `turn/interrupt` |
| 继续任务 | 已实现 | 对空闲官方会话恢复后发送新回合；中断后可继续发送 |
| 追加指令 | 已实现 | 活跃回合用 `turn/steer`；运行中只追加文本，附件在下一回合添加 |
| 任务状态和历史 | 已实现 | 回合/条目状态、耗时、错误、计划、工具、最终消息 |
| 优化器/队列调度 UI | 部分实现 | 后端协议有 `thread/queue/*`，当前 UI 只在活跃回合使用官方 steer，未暴露完整队列管理 |

### 3. Agent 执行过程

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 当前 Agent 状态 | 已实现 | 顶栏运行状态、会话旋转标记、Inspector 活跃回合/计划 |
| 官方推理摘要/推理事件 | 已实现 | 展示 `item/reasoning/summary*` 与 `textDelta` 可提供的内容，折叠显示 |
| 完整隐藏思维链 | 官方不提供 | 只展示官方模型实际发出的推理摘要/事件，不推测或伪造内部推理 |
| 文件读取/修改 | 已实现 | `fileChange` 条目、变更类型、逐文件 Diff、回合聚合 Diff |
| 终端命令与输出 | 已实现 | 命令、cwd、状态、退出码、耗时、ANSI 彩色输出、流式 delta |
| 交互式终端输入 | 已实现 | 右侧 Inspector“终端”页签内嵌真实 ConPTY + xterm，可直接输入命令、使用方向键与 Ctrl+C、调整窗口尺寸和复制粘贴；原外部终端入口继续保留 |
| 通用工具调用 | 已实现 | `dynamicToolCall`、`functionCallOutput`、`webSearch` 等折叠卡片 |
| MCP 调用 | 已实现 | server/tool、参数、状态、进度与结果 JSON |
| Subagent 执行 | 已实现 | `collabAgentToolCall`、`subAgentActivity` 及 agent 状态展示 |
| 错误、重试、完成 | 已实现 | 默认成功的命令、文件变更、MCP/Subagent 不再重复显示“完成/已应用”，仅在运行中、退出异常、失败、拒绝或中断时显示醒目状态；回合尾注只保留时间与耗时 |
| 实时协议事件检查器 | 已实现 | 右侧“过程”页显示线程相关通知，可展开原始 params |
| `codex-file-citation` 文件引用 | 已实现 | 将 `:codex-file-citation{...}` 渲染为可点击标签；支持 `path`、`purpose=source/output`、`artifact_kind`、`page_number`、`sheet`、`range`、`mode`，点击后由系统默认程序打开；代码块/占位符不转换；可执行脚本类型不直接运行 |
| Mermaid 图表 | 已实现 | ` ```mermaid ` 图表动态加载本地渲染器、严格安全模式输出 SVG；可展开查看与复制源码 |
| LaTeX 公式 | 已实现 | `$...$` 与 `$$...$$` 通过 KaTeX 和本地字体渲染，支持离线显示 |
| Markdown 图片灯箱 | 已实现 | 点击图片全屏放大，支持背景点击、关闭按钮与 `Esc` |
| 单对话导出 | 已实现 | 顶栏导出 Markdown、HTML、PDF；HTML/PDF 转义用户内容并使用独立打印样式 |
| 提示词模板 | 已实现 | 6 个内置模板、自定义模板保存与删除；仅保存在本机 `localStorage` |
| 长对话窗口渲染 | 已实现 | 默认渲染最近 30 轮，每次按 20 轮加载更早历史，减少长会话 DOM 开销 |
| 其他 Codex 自定义显示指令 | 未发现 | 扫描官方 0.179 协议、本地会话、归档会话及官方 PDF/文档/表格/演示 Skills 文档，只发现 `codex-file-citation`；未发现第二种 `:codex-*` 显示指令 |

### 4. 审批与权限

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 命令审批 | 已实现 | 命令原文、审批原因、cwd、官方 `availableDecisions` |
| 超长命令审批 | 已实现 | 审批卡片不收缩；右侧显示可拖动竖向滚动条，支持滚轮、点击轨道与键盘滚动；滚到底部后完整显示全部审批按钮 |
| 允许一次/本会话允许/拒绝/取消 | 已实现 | 严格返回官方 decision 枚举；对象型 execpolicy/network 选项原样回传 |
| 文件修改审批 | 已实现 | 展示 `itemId` 对应变更与 Diff，可逐项展开 |
| 额外权限审批 | 已实现 | 区分回合/会话范围；拒绝时授予空权限集合，不扩大权限 |
| 用户输入请求 | 已实现 | 选项按钮、其他文本、敏感输入密码框，映射为官方 answers |
| MCP elicitation | 部分实现 | URL、内容与原始 Schema 展示，支持 accept/decline/cancel；复杂表单仅回传空 content，未做动态表单生成 |
| 旧版 exec/apply_patch 审批 | 已实现 | 转换为官方 `ReviewDecision` |
| 当前对话审批 | 已实现 | 底部审批卡片持续呼吸高亮，Inspector 审批徽标同步脉冲 |
| 后台/跨项目审批提醒 | 已实现 | 侧栏常驻审批横幅、对话区顶部警告条、项目与对话“待审批”徽标、顶栏计数、窗口标题 `(n) 等待审批`；点击横幅/徽标直接跳到目标对话 |
| 系统级远离窗口提醒 | 已实现 | 审批到达且窗口未聚焦/最小化时闪烁任务栏并发送 Windows 系统通知；点击通知恢复窗口并跳转到对应对话。窗口重新失焦时若仍有待审批会再次闪烁。可在设置中独立关闭审批系统通知 |
| 提醒自动清理 | 已实现 | 提交允许/拒绝/取消或收到 `serverRequest/resolved` 时同步移除卡片、徽标、横幅、标题计数、系统通知和任务栏闪烁 |
| 后台对话完成提醒 | 已实现 | `turn/completed` 且不是当前对话时，记录完成事件并显示绿色侧栏横幅、对话区顶部“查看结果”条、项目/对话“已完成”徽标、顶栏计数和标题 `(n) 已完成` |
| 完成通知跳转与已读 | 已实现 | 点击绿色横幅、顶栏完成计数或 `turn/completed` 系统通知会选中对应对话并清除该完成提醒；点击普通会话列表同样视为已读 |
| 完成系统通知 | 已实现 | 窗口未聚焦/最小化时，按完成/中断/失败状态发送 Windows 系统通知；可通过设置独立开关。子代理线程不会污染主对话完成列表 |
| 当前沙箱/审批策略 | 已实现 | 顶栏切换，回合覆盖与 `thread/settings/update`；完全访问前有原生风格确认 |
| 绕过官方审批 | 明确不实现 | 所有响应回到 `codex app-server`，由官方内核决定如何继续 |

### 5. 文件与代码

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 懒加载项目文件树 | 已实现 | 目录逐层读取、目录优先排序、隐藏 `.git/node_modules` |
| 文本/代码预览 | 已实现 | 语言高亮、2 MB 截断提示、二进制识别 |
| 图片预览 | 已实现 | PNG/JPEG/GIF/WebP/BMP，限制大小 |
| 外部编辑器/资源管理器 | 已实现 | 优先 `codex`/`cursor`/`windsurf`/`CODEX_DESKTOP_EDITOR`，回退系统默认应用 |
| Git 工作区 Diff | 已实现 | 暂存区 + 工作区，可按文件过滤，支持刷新与自动刷新 |
| Agent 修改汇总 | 已实现 | 本会话 `fileChange` 条目列表与单文件 Diff |
| 回合聚合 Diff | 已实现 | 消费 `turn/diff/updated` |
| 修改前后双栏合并视图 | 部分实现 | 已有统一 Diff 的新增/删除/行号展示，未做双栏并排编辑器 |
| 文件内容编辑/保存 | 未实现 | 当前为安全只读预览，编辑由外部编辑器或 Agent 完成 |

### 6. Codex 设置中心

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 深色/浅色主题 | 已实现 | 顶栏与设置中心均可切换并持久化 |
| 自定义主题色 | 已实现 | 支持 `#RGB`、`#RRGGBB`、无 `#` 输入与系统取色器；非法值不会覆盖当前设置 |
| 预选主题色 | 已实现 | 11 个预选色：星云蓝、极光青、翡翠绿、青柠绿、琥珀金、落日橙、玫瑰红、樱花粉、紫罗兰、电光靛、冰川灰 |
| 主题色可读性校正 | 已实现 | 根据深/浅主题自动校正强调色亮度，并选择高对比前景色用于主要按钮、徽标与品牌标记 |
| 背景图与自动配色 | 已实现 | 支持 PNG/JPG/GIF/WebP/BMP（最大 16 MB）；上传后缩放采样、量化主色并自动应用主题色，可重新提取或移除背景；新增 0–100% 可见度/不透明度滑杆（默认 82%），实时生效并持久化到 `codex-desktop-background-opacity`；图片 Blob 仅保存在本机 IndexedDB |
| 系统通知开关 | 已实现 | “审批与输入请求”和“后台对话完成”两个独立开关；偏好保存在 `codex-desktop-notification-preferences` 并同步到 Electron 主进程。关闭仅停用 Windows 系统通知，应用内横幅/徽标不变 |
| 模型目录与推理强度 | 已实现 | `model/list`；顶栏按模型提供官方 effort 选项 |
| 默认模型/推理/审批/沙箱写入 | 已实现 | `config/value/write` 写 `model`、`model_reasoning_effort`、`approval_policy`、`sandbox_mode` |
| 当前生效配置与来源层 | 已实现 | `config/read(includeLayers)`，敏感值脱敏 |
| Profiles | 部分实现 | 展示官方配置层合并结果、Permission Profiles 说明与可用状态；官方没有独立 Profile 写接口，未伪造编辑能力 |
| 认证状态 | 已实现 | ChatGPT/API Key/Bedrock/GCP 类型、套餐、workspace、邮箱等公开元数据 |
| ChatGPT 浏览器登录 | 已实现 | `account/login/start` → 系统浏览器 → 监听 `account/login/completed` → 自动刷新 |
| 退出登录 | 已实现 | 二次确认后 `account/logout` |
| API Key 录入/切换 | 未实现 | 为避免密钥进入渲染进程，继续使用官方 `codex login`/CLI |
| 权限 Profiles 列表 | 已实现 | `permissionProfile/list`，显示允许状态与描述 |
| MCP Servers | 已实现 | 详情、重新加载、OAuth、工具测试、Resource 读取、新增/编辑/删除官方配置；已有 Token/密码不回显 |
| Skills | 已实现 | `skills/list`、`skills/config/write`、`skills/extraRoots/set`；支持启停、强制重扫、额外目录与错误展示 |
| Plugins | 已实现 | 官方搜索、详情、安装、卸载、reconcile 与安装状态刷新；全局启用状态以官方返回为准 |
| 功能开关与 Hooks | 已实现 | `experimentalFeature/enablement/set` 进程级开关；`hooks/list` 展示事件、处理类型、命令、来源与信任状态，Hooks 只读 |
| CLI 版本与路径 | 已实现 | 自动定位、版本探测、Server User-Agent、重连次数、最后连接时间 |
| CLI 自动更新 | 未实现 | 不在应用中修改原 CLI 安装；可在 CLI 官方流程更新后重连 |
| 日志与诊断 | 已实现 | 最近 1000 条进程/RPC 日志、`server/diagnostics`、打开 `CODEX_HOME` |
| Review 启动 | 未实现 | 可显示官方 Review 进入/退出条目；`review/start` 选择目标 UI 尚未接入 |
| Hooks 写管理 / Apps / Workspace 管理 | 未实现 | Hooks 已只读盘点；直接编辑高风险 Hook 及完整 Apps/Workspace 管理列入下一阶段 |

### 7. 工作台效率、布局与分享

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 可拖动侧栏边界 | 已实现 | 220–460 px；拖动时显示主题色反馈，双击恢复默认宽度 |
| 可拖动 Inspector 边界 | 已实现 | 300–620 px；与侧栏一起按窗口尺寸自动限制，保证对话区至少约 480 px |
| 布局宽度持久化 | 已实现 | 左右宽度写入本机 `codex-desktop-sidebar-width` / `codex-desktop-inspector-width` |
| 大量项目/对话查找 | 已实现 | 项目名/路径搜索、官方全文会话搜索、项目分组、命中高亮、打开后定位首个匹配、置顶排序与右键高频操作 |
| 当前目录内嵌终端 | 已实现 | 右侧“终端”页签直接从会话 cwd 或项目根目录启动真实 PowerShell，支持交互输入、彩色输出、回滚、重启与尺寸同步；切到其他 Inspector 页签不会终止会话，切换工作区时自动重启到新目录；仅允许已授权工作区路径 |
| 当前目录外部终端 | 已实现 | 继续保留侧栏“工作区”标题按钮与项目右键菜单，可从会话 cwd/项目根目录启动 Windows Terminal（如已安装）或 PowerShell；内嵌终端工具栏也提供“外部打开” |
| 新年问候弹窗 | 已实现 | 每年本地时间 12 月 31 日至次年 1 月 4 日首次打开时显示一次“下一年份新年快乐”；关闭后记录 `codex-desktop-new-year-seen`，同一跨年活动不再重复，下一年活动 ID 更新后重新显示；适配深浅主题、减少动态效果并支持按钮、背景和 `Esc` 关闭 |
| 背景图片本地持久化 | 已实现 | 使用 IndexedDB 保存 Blob，重启后恢复；不写入 Codex 配置、会话或源码目录 |
| 一键生成分享包 | 已实现 | `npm run share` 生成包含安装器与中文使用说明的 ZIP，不包含个人数据 |
| GitHub 一键更新 | 已实现 | `electron-updater` 检查公开 GitHub Releases；显示功能简介、手动下载、进度与安全重启安装；不后台自动下载 |
| 云端构建/发布流程 | 已实现 | `.github/workflows/release.yml` 在 `v*` 标签上验证版本与更新说明、运行单元测试/构建/UI 冒烟，并发布 EXE、blockmap、`latest.yml` |

## 测试结果

以下均为本轮实际执行结果。

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过，0 个 TypeScript 错误 |
| `npm run build` | 通过；Vite 主包约 2.01 MB（gzip 约 633 KB），Mermaid 使用动态分包，KaTeX 字体随包本地提供 |
| `npm test` | 17 个测试文件、59 项通过；新增新年活动日期边界、每个跨年周期仅弹一次、下一年重新显示与存储异常降级测试，并保留终端、对话导出、长对话窗口、提示词模板、Mermaid/KaTeX、更新、citation、主题色、背景色、Diff 与线程 reducer 覆盖 |
| `npm run test:integration` | 通过；真实 `codex.exe 0.179.0`：initialize、model/list、account/read、config/read、permissionProfile/list、project/list、thread/list、skills/list、experimentalFeature/list、server/diagnostics、thread/start 及重命名/归档/恢复/删除均成功 |
| `npm run test:service` | 7 项通过；真实 `CodexService`：原有会话/写锁/归档流程、Hooks 与 Plugin 目录读取、隔离 `CODEX_HOME` 下的 MCP 配置写入、读取、删除与重载 |
| `npm run ui:smoke` | 通过；无窗口 Edge，1520×960；新增新年弹窗视觉、焦点、按钮/关闭键、同一活动跨日不重复、下一年重新显示、1 月 5 日过期隐藏；保留内嵌终端、搜索分组高亮、Mermaid/公式、图片灯箱、导出、提示词模板、能力中心、滚动修复、审批、更新与归档等覆盖；33 张截图 |
| `npm run verify:update` | 通过；确认 `latest.yml`、`app-update.yml`、安装器资产名、blockmap、Release 说明、ASAR 版本与 SHA-512 全部一致 |
| Windows 目录打包 | 通过；`release\win-unpacked`，`app.asar` 约 7.4 MB，另含 `app.asar.unpacked` 中的原生 node-pty/ConPTY 二进制约 6.4 MB |
| 原生 PTY 运行 | 通过；分别用 Electron 45 开发运行时与 `release\win-unpacked` 打包运行时启动 PowerShell，`ELECTRON_PTY_OK` / `PACKAGED_PTY_OK` 均返回 |
| Windows NSIS 安装包 | 通过；本地构建 126,429,264 字节，GitHub Actions 发布版本 126,898,042 字节；两者均含 blockmap 并通过 `verify:update` |
| 分享 ZIP | 通过；`release\Codex-CLI-Desktop-0.7.1-Share.zip`，126,220,391 字节，含安装器、完整使用指南与中文分享说明 |

测试隔离原则：真实 App Server 测试使用临时/工作区内独立 `CODEX_HOME`，没有复制用户 `auth.json`，没有改动原始 `.codex/config.toml`、安装或会话数据库；临时目录在测试后清理。

### 运行环境已知问题

在当前受控 Codex 终端内直接启动开发态 Electron 时，Electron 45 的 `install_dir_access.cc` 检查会因工作区继承的特殊 AppContainer/沙箱 ACL 报错，系统弹出 `electron.exe 应用程序错误`；同一限制也使开发态窗口无法在本终端内完成真实 GUI 点击验收。该问题发生在 Electron 业务主进程加载之前，**不是应用代码异常或 Codex CLI 异常**。

本轮采用了两种不受该限制影响的实测：

1. 后端：用 Node/Vitest 直接运行真实适配层和真实官方 `codex.exe`。
2. 前端：用无窗口 Edge + 类型化 IPC 夹具验证真实 React 构建产物的交互与布局。

安装包已成功生成并检查 ASAR/可执行文件版本资源，但尚未在普通 Windows 用户会话中完成“安装后首次启动 → 真实账户 → 实际发送模型回合”的最终点击验收。这是交付前最重要的剩余验证项。

### 0.1.1 修复：重复 resume 导致 `already has an active writer`

`0.1.0` 在每次发送前都会再次调用 `thread/resume`。对于新建会话的首次发送和已有会话的后续发送，线程已经由当前 App Server 加载并持有官方独占写锁，重复 resume 因而失败。`0.1.1` 将“确保线程已加载”移入 `sendTurn`，只在当前进程尚未加载该线程时 resume；并发首次 resume 会合并为一次请求，并在 `thread/closed`、断线或重连时使缓存失效。真实集成测试已覆盖重复调用、并发调用、重连后首次恢复以及另一客户端持有写锁四种情况。

如果 `0.1.1` 或更高版本仍提示“另一个 Codex 客户端或后台任务正在运行”，说明该会话确实被 Codex TUI、官方桌面应用或另一个后台进程占用。官方协议不允许两个 writer 同时写同一会话；请先在那个客户端中结束任务/关闭窗口，或回到本应用新建会话。

### 0.1.2 更新：十六进制主题色与预选色

- 设置中心新增“主题与主题色”页，可在深色/浅色主题之间切换。
- 支持 `#RGB`、`#RRGGBB`，也接受不带 `#` 的 3/6 位写法；例如 `09F` 会归一化为 `#0099ff`，`fb7185` 会归一化为 `#fb7185`。
- 内建 11 个预选色与系统原生取色器，并支持一键恢复默认星云蓝 `#70A9FF`。
- 用户输入色号保存在 Chromium 本地存储 `codex-desktop-accent`；不会写入 Codex `config.toml`、项目目录或会话历史。
- `deriveAccentPalette` 会按 WCAG 相对亮度把用户选择的色号校正为当前主题下可读的强调色，同时生成 `--accent-soft`、`--accent-border` 与 `--on-accent`，主要按钮、标签、焦点、选择状态与预览均会即时更新。
- 输入非法色号会显示中文校验提示并保留当前主题色；六位输入过程中的中间状态不会被误保存。

### 0.2.0 更新：查找置顶、右键菜单、可拖拽分区、背景图配色与分享包

1. **搜索与置顶**：搜索框同时过滤项目名称/根目录，并继续调用官方 `thread/search` 搜索对话。项目和对话均可置顶/取消置顶；置顶项优先排序，显示图钉，并在对话区用“其他对话”分隔线区分。偏好保存到本机 `codex-desktop-pinned-projects` / `codex-desktop-pinned-threads`，不写 Codex 配置。
2. **右键菜单**：项目和对话均支持右键；项目 `…` 按钮也复用同一菜单。项目菜单含置顶、在此新建会话、重命名/管理、打开目录、复制路径；对话菜单含置顶、重命名、分叉、归档/恢复、复制 ID、永久删除。点击外部、滚动、缩放、窗口失焦或按 Esc 会关闭菜单。
3. **可拖拽边界**：左侧栏与 Inspector 各有一条可拖动分隔条，分别约束在 220–460 px 与 300–620 px；拖动时显示主题色高亮并实时更新宽度。双击恢复默认宽度，窗口缩小时会自动让步以保证主对话区宽度。宽度持久化到本地 `codex-desktop-sidebar-width` / `codex-desktop-inspector-width`。
4. **背景图与自动配色**：设置中心 → 主题与主题色 → 背景图与自动配色。支持 PNG/JPG/GIF/WebP/BMP，最大 16 MB。图片经 96 px 采样、按饱和度与中间调加权量化，选择主强调色并自动应用；可“重新提取主题色”或移除背景。背景 Blob 保存在本机 IndexedDB `codex-desktop-preferences`，主题色仍保存于 `codex-desktop-accent`；应用重启后恢复，不会上传或写入 Codex、项目与会话。
5. **减少冗余完成状态**：成功是默认状态，不再逐项显示“完成/已应用/completed”。命令仅在运行中、退出码非 0、失败或拒绝时显示状态；文件变更、MCP、Subagent 同样只突出非成功/进行中状态。回合尾注只显示时间与耗时，失败或中断才附加状态。完整成功信息仍保留在可展开详情和协议事件中。
6. **分享给朋友**：执行 `npm run share` 会在 `release\Codex-CLI-Desktop-<version>-Share.zip` 生成可转发压缩包，内含当前版本安装器与 `README-分享版.txt`。
   - 直接把该 ZIP 发给朋友；文件较大时上传到 OneDrive、Google Drive、百度网盘或阿里云盘后分享链接。
   - 朋友电脑需要 Windows 10/11 x64。应用复用官方 Codex CLI；若朋友尚未安装，先安装 Node.js 22+，在终端执行 `npm install -g @openai/codex` 与 `codex login`（或安装官方 Codex 桌面应用），再运行本安装器。
   - 安装器未签名，SmartScreen 提示时需核对来源后选择“更多信息 → 仍要运行”；正式大范围分发应配置代码签名证书。
   - 分享包只包含应用，不含你的账户凭据、配置、会话、项目、背景图或置顶偏好，朋友会以自己本机的 Codex 环境启动。

### 0.3.0 更新：多任务审批强提醒

- **当前对话**：审批卡片边框与阴影持续以琥珀色呼吸高亮；Inspector 审批页的数字徽标同步闪烁。
- **后台对话**：对话区顶部新增常驻审批警告条，显示待审批会话名与“任务已暂停”，并提供“立即查看”按钮；切换到其他会话后，该警告条会继续提示剩余后台审批。
- **侧栏全局入口**：新建会话下方常驻“有操作正在等待审批”横幅，显示审批总数与最早就绪的对话；点击直接跳转。侧栏对话行显示 `待审批` 徽标，所属项目显示带数量的盾牌徽标。
- **顶栏与窗口标题**：顶栏计数改为可点击的“n 项待审批”；窗口标题变为 `(n) 等待审批 · Codex CLI Desktop`，即使窗口最小化也能在任务栏看到。
- **系统级提醒**：审批到达且主窗口未聚焦时调用 `flashFrame(true)` 闪烁 Windows 任务栏，并通过 Electron `Notification` 发送系统通知；点击通知会恢复/聚焦窗口并跳转到对应对话。窗口仍有待审批时再次失焦会重新闪烁。
- **自动同步清理**：允许、拒绝、取消或收到 `serverRequest/resolved` 后，审批卡片、侧栏横幅、项目/对话徽标、顶栏计数、窗口标题、系统通知与任务栏闪烁一起消失。
- **减弱动态效果**：遵循 `prefers-reduced-motion`，关闭呼吸、脉冲与缩放动画，但保留静态琥珀色警示。

### 0.3.1 更新：对话完成展示、跳转与系统通知开关

- **后台完成通道**：收到根对话的 `turn/completed` 且该对话不是当前选中项时，增加绿色完成提醒：侧栏常驻“后台对话已完成”横幅、对话区顶部“查看结果”条、顶栏 `n 项已完成`、项目绿色计数徽标、对话行 `已完成` 徽标，以及窗口标题 `(n) 已完成`。
- **完成提醒跳转**：点击侧栏横幅、顶部完成条、顶栏完成计数或系统完成通知都会选中对应对话；打开后该完成提醒自动标记已读并清除。点击普通会话列表也会清除该对话的完成提醒；删除对话同步清理。
- **完成/中断/失败系统通知**：窗口最小化或不在前台时，后台任务结束会发送 Windows 系统通知；标题和正文区分完成、中断、失败，点击通知恢复窗口并跳转。子代理线程的完成事件不会进入主对话完成列表。
- **审批系统通知继续保留**：审批、权限、用户输入等请求在窗口未聚焦/最小化时继续发送系统通知并闪烁任务栏。
- **通知开关**：设置中心 → 常规与默认值 → 系统通知，提供“审批与输入请求”和“后台对话完成”两个独立开关，保存在 `codex-desktop-notification-preferences` 并同步到主进程。关闭开关只停用 Windows 系统通知，应用内审批/完成横幅与跳转入口始终保留。
- **可访问性**：审批使用琥珀色与盾牌图标，完成使用绿色与对勾图标；两类提醒在颜色、文案与跳转按钮上明确区分，并继续遵循减弱动态效果设置。

### 0.3.2 更新：背景图可见度/不透明度调节

- 设置中心 → 主题与主题色 → 背景图与自动配色新增“背景图可见度（不透明度）”滑杆，范围 `0%–100%`。
- 数值越高背景图越清晰，数值越低越透明；默认值由原先偏淡的视觉效果提高到 **82%**。
- 拖动时实时更新 `--app-background-opacity`，背景伪元素立即采用对应实际透明度，深色/浅色主题一致。
- 数值保存在本机 `codex-desktop-background-opacity`，刷新或重启后恢复；移除背景时保留该偏好，下次上传沿用。
- 未设置背景图时滑杆显示为禁用；上传或选择背景图后自动可用。
- `使用指南.md` 与分享包内说明同步更新到 `0.3.2`。

### 0.4.0 更新：0.179.0 协议与可点击文件引用

- **0.179.0 协议刷新**：以本机官方 `codex-cli 0.179.0` 重新运行 `generate-ts` / `generate-json-schema`；当前生成物为 1033 个 TypeScript 文件与 499 个 Schema。真实 `CodexService` 和原始 JSON-RPC 冒烟测试均在 0.179.0 下通过。
- **可点击文件引用组件**：新增 remark 插件，把纯文本中的 `:codex-file-citation{...}` 转成内联文件标签；ReactMarkdown 不再显示原始指令。
- **完整属性支持**：支持 `path`、`purpose="source|output"`、`artifact_kind`、`page_number`、`sheet`、`range`、`mode`，属性顺序不限；显示 PDF/Word/Excel/PPT/图片/源码等对应图标、用途和定位信息。
- **打开文件**：新增 `desktop:openFilePath` IPC，安全白名单内的本地文件通过 Electron `shell.openPath` 由 Windows 默认程序打开；`http/https` 引用交给系统浏览器。文件不存在或打开失败时标签进入错误态，可再次点击重试。
- **安全限制**：不直接打开 `.exe`、`.cmd`、`.bat`、`.ps1` 等可执行或脚本类型；在线 `mode="live"` artifact 也只显示引用，不会误当成本机路径。
- **不误解析**：Markdown 代码块、行内代码以及 `path="..."`、`<returned artifactRef>`、`/absolute/path/...` 示例都不转换。
- **未渲染情况复查**：扫描官方协议、本地会话/归档会话和 PDF/Documents/Spreadsheets/Presentations Skills 文档，真正由客户端识别的 Codex 自定义显示指令只有 `codex-file-citation`；`codex-cli` 只是普通文本，`:import{...}` 是 JavaScript 语法。通用 Markdown 中 Mermaid 围栏仍按代码显示，LaTeX `$...$`/`$$...$$` 尚未公式化，原始 HTML 出于安全原因仍跳过。

### 0.4.1 更新：归档对话恢复保护

- **已知归档时禁止误发送**：从“查看已归档会话”打开对话后，输入区显示琥珀色提示“该对话已归档”，输入框禁用，并说明恢复后才能继续发送消息。
- **一键恢复并继续**：提示条提供“恢复会话并继续”按钮，调用官方 `thread/unarchive`；恢复成功后提示条与禁用状态自动解除，并返回活动会话列表，保留全部历史记录与项目文件。
- **跨客户端归档兜底**：若对话刚在 Codex TUI、官方桌面应用或其他客户端中被归档，本应用在发送时识别官方 `is archived` / `codex unarchive` 错误并切换为恢复提示，不再直接暴露原始 JSON-RPC 错误。
- **错误翻译覆盖完整**：`thread/resume`、`turn/start` 与未加载线程重试路径均会把 archived 错误转换为固定提示，同时继续保留 active writer 等已有中文诊断。
- **验证**：真实 `codex.exe 0.179.0` 集成测试新增“归档 → 重连清缓存 → 发送被识别 → 恢复 → 可再次 resume”流程；界面冒烟测试新增归档提示、禁用输入与恢复按钮交互断言。

### 0.4.2 更新：GitHub Releases 一键更新

- **引导版本**：`0.4.2` 是首个包含更新器的版本；`0.4.1` 及更早版本需要手动安装一次，之后可直接在应用内更新。
- **检查策略**：启动 15 秒后检查一次，之后每 12 小时检查；设置中心“版本与更新”提供手动检查，不启用后台自动下载。
- **更新展示**：发现新版本后显示对话区横幅、功能简介与完整 Release 说明；显示下载百分比、传输量、速度与下载完成状态。
- **安全安装**：用户点击“下载更新”后才开始传输；下载完成后点击“立即重启并安装”。若存在运行中的回合或待审批请求，会先确认，再中断并等待 Codex App Server 停止，随后静默安装并重启。
- **GitHub Actions**：推送 `v*` 标签后校验版本号与 `release-notes.md`，执行单元测试、生产构建与界面冒烟，再通过公开 GitHub Releases 发布 EXE、blockmap 和 `latest.yml`。
- **错误处理**：GitHub 限流、断网、404 与更新配置缺失均转换为中文提示；详细日志写入应用日志目录的 `updater.log`。
- **数据安全**：更新器不在客户端内嵌 GitHub 令牌，不修改 `CODEX_HOME`、认证、配置、会话、项目或本地界面偏好。

### 0.4.3 更新：审批长命令竖向滚动条

- **修复按钮被裁掉**：审批卡片作为纵向 Flex 子项不再被压缩，超长命令会保留完整内容高度，避免 `overflow: hidden` 直接裁掉底部操作区。
- **自定义竖向拖动条**：审批堆栈超过 42vh 时，右侧显示独立轨道和高亮滑块；可按住滑块上下拖动，也可点击轨道跳转。
- **多种滚动方式**：支持鼠标滚轮、聚焦审批区后的键盘方向键、`PageUp` / `PageDown`；原生滚动条隐藏，避免与自定义滑块重复。
- **滚到底部显示按钮**：拖动滑块到最下方后，“允许一次”“本会话允许”“拒绝”“取消任务”等操作完整出现在审批区底部；短命令不显示滚动条。
- **验证**：UI 冒烟测试实际拖动自定义滑块，断言初始按钮在视口下方、`aria-valuenow` 到 100、滑块位于轨道底部且全部按钮进入可见区域。

### 0.5.0 更新：Codex 能力中心与输出滚动稳定性

- **MCP 管理**：新增官方配置读取、MCP 新增/编辑/删除、完整状态刷新、重新加载、OAuth 登录、工具测试和 Resource 读取；编辑已有配置时只显示环境变量/Header 键名，敏感值不回显。
- **Skills 管理**：调用 `skills/config/write` 与 `skills/extraRoots/set`，支持启用/停用、强制重扫和额外扫描目录管理。
- **Plugins 与 Marketplaces**：调用官方 `plugin/search/read/install/uninstall/reconcile` 与 `marketplace/add/upgrade/remove`，支持搜索安装、卸载、状态修复和市场管理。
- **实验功能与 Hooks**：调用 `experimentalFeature/enablement/set` 切换进程级实验开关；调用 `hooks/list` 只读展示事件、处理器、命令、来源与信任状态；配置页补充 Permission Profiles 说明。
- **滚动跳动修复**：流式输出时每帧最多执行一次瞬时粘底，移除反复启动的 `scroll-behavior: smooth`；使用 `ResizeObserver` 跟踪最终 Markdown/代码高亮高度变化，并关闭浏览器自动滚动锚点。
- **验证**：真实 0.179.0 集成测试在隔离 `CODEX_HOME` 中完成 MCP 配置写入/删除；UI 测试验证能力中心多步操作以及最终输出时滚动距离始终保持在底部。

### 0.6.0 更新：对话与文档能力

- **Mermaid 与公式**：支持 ` ```mermaid ` 本地动态渲染、源码查看/复制；支持 KaTeX 行内和块级 LaTeX 公式与本地字体。
- **图片灯箱**：Markdown 图片点击后全屏放大，支持背景点击、关闭按钮和 `Esc`。
- **对话导出**：顶栏支持 Markdown、HTML、PDF；导出 HTML/PDF 转义用户内容并使用独立打印样式，PDF 由隐藏沙箱窗口生成。
- **提示词模板**：内置 6 个高频模板，支持把当前输入保存为自定义模板并仅持久化到本机 `localStorage`。
- **搜索增强**：结果按项目分组、显示数量、高亮命中词；打开结果后定位首个正文匹配位置。
- **长对话窗口**：默认渲染最近 30 轮，每次按 20 轮加载更早历史，降低长会话 DOM 与高亮开销。
- **验证**：15 个测试文件、51 项单元测试通过；真实 0.179.0 服务测试 7 项；UI 冒烟测试 31 张截图。

### 0.6.1 更新：MCP 状态修正与当前目录终端

- **MCP 状态识别**：当官方 App Server 的 `runtimeStatus` 为 `null` 但已发现工具时，界面显示“已连接”而不是“未知状态”；存在 `toolsError` 时显示“启动失败”。
- **当前目录终端**：侧栏“工作区”标题新增终端按钮，优先使用当前会话 cwd，否则使用选中项目根目录；项目右键菜单也提供“在项目目录打开终端”。
- **终端启动策略**：Windows 优先尝试 Windows Terminal，未安装时使用 PowerShell，再回退 `cmd.exe`；仅在官方项目白名单或已授权工作区内启动。
- **验证**：界面回归覆盖“runtimeStatus 为空但工具已加载”的 MCP 卡片，以及侧栏终端按钮传入正确工作目录。

### 0.7.0 更新：右侧内嵌终端与原有外部终端并存

- **右侧内嵌终端**：Inspector 新增“终端”页签，用 `node-pty`/Windows ConPTY 启动真实 PowerShell，再由 xterm 直接显示彩色输出和接收键盘输入；支持方向键、Ctrl+C、窗口尺寸同步、回滚、复制粘贴与重启。
- **会话与工作区行为**：在 Inspector 其他页签之间切换不会终止命令；切换项目或对话时自动切换到新工作目录；终端只在已授权工作区内启动，窗口或应用退出时统一清理。
- **保留外部终端**：侧栏“工作区”标题右侧按钮、项目右键菜单“在项目目录打开终端”全部保留；内嵌终端工具栏也提供“外部打开”，方便在 Windows Terminal、PowerShell 或 cmd 中继续。
- **打包修正**：保留预编译原生 PTY 模块到 `app.asar.unpacked`，关闭针对带空格项目路径失败的强制重编译，并验证打包运行时能真实启动 PowerShell。
- **验证**：16 个测试文件、55 项单元测试通过；Electron/打包运行时 ConPTY 实测通过；32 张界面截图与内嵌终端完整交互回归通过。

### 0.7.1 更新：新年祝福弹窗

- **定时问候**：每年本地时间 12 月 31 日至次年 1 月 4 日，首次打开应用时先显示独立的新年祝福弹窗，并自动显示下一年年份。
- **每个跨年活动只弹一次**：关闭后把 `2026-new-year` 这样的活动 ID 写入本机 `codex-desktop-new-year-seen`；同一活动窗口内换日或重启都不再重复，下一年使用新活动 ID 后会重新出现。
- **关闭与主题适配**：支持主按钮、右上角关闭、点击背景和 `Esc`；适配深色/浅色、自定义主题色及“减少动态效果”，不需要联网资源。
- **验证**：17 个测试文件、59 项单元测试通过；33 张界面截图通过，并固定时钟验证 12 月 31 日显示、同一活动 1 月 1 日不重复、2027 年底重新显示及 1 月 5 日过期隐藏。

其他已知事项：

- 安装包未签名，正式分发应配置 EV/OV 证书与时间戳。
- Mermaid 已动态分包，但渲染主包仍约 2 MB；后续可进一步拆分设置中心、高亮与低频率面板。
- Vite/Chromium 的环境使配置读取需要真实用户目录写权限；应用正常安装到本地用户目录时由官方 CLI 管理这些写入。

## 技术决策与取舍

1. **官方 App Server 优先**：所有状态变更走带版本生成物的官方方法；仅文件树读取/Git Diff/外部编辑器使用本地 Node/Electron 能力，因为这些是 IDE 周边能力，不替代 Agent。
2. **协议适配层独立于 UI**：渲染进程不拼 JSON-RPC，也不认识官方枚举的细节；服务层输出稳定 DTO，协议升级主要影响 `electron/codex/codexService.ts` 与 `contracts.ts`。
3. **不另存会话/配置**：会话、项目、模型、MCP、Skills、Plugins 全部从官方接口获取；应用只在 Chromium 本地存储主题、置顶、分栏宽度与背景图等纯界面偏好。
4. **原子通知 reducer**：将流式/生命周期通知做成纯函数，便于对复杂事件顺序做单元测试；原始通知同时保留给 Inspector 诊断。
5. **关闭行为保守**：活跃任务退出需要确认并发送官方中断；不做后台静默杀进程或绕过审批。
6. **只携带必要的原生运行时**：React/Markdown 等在构建时打入 Vite 产物，主进程/Preload 由 esbuild 打包；唯一保留的运行时 `node_modules` 是必须加载原生 `.node` 的 node-pty/ConPTY 模块，并单独解包到 `app.asar.unpacked`。安装器因此比纯 ASAR 版本增加约 3 MB。
7. **离线可复现打包**：`scripts/package.mjs` 从 `.electron-cache` 复制官方 Electron zip 到 `.electron-dist`，配置 `electronDist`，避免打包器再次访问 GitHub；安装器辅助工具走镜像并缓存在工作区。
8. **审批提醒多层但单一事实源**：所有徽标、横幅和标题都由 App Server 的待处理 `serverRequest` 派生；系统通知与任务栏闪烁由主进程对同一请求 ID 维护，响应或 `serverRequest/resolved` 时统一清理，避免界面显示与实际审批状态脱节。
9. **完成提醒按会话聚合、查看即已读**：完成事件按 `threadId` 合并，重复完成只保留最新一条；完成列表是当前应用会话内的未读工作队列，不写入 Codex 历史。系统通知仅由主进程在窗口非活动时显示，且分别受审批/完成偏好控制。
10. **更新不打断任务**：`electron-updater` 不自动下载；安装前必须处理活动回合和待审批请求，等待 `codexService.stop()` 完成后再交给 NSIS。更新源是公开 GitHub Releases，发布凭据只存在于 GitHub Actions。
11. **能力管理走官方内核**：MCP、Skills、Plugins、实验功能都通过生成的官方 RPC 修改，不直接拼接第二套配置数据库；写入后重新读取官方状态，敏感值只在主进程配置对象内保留。

## 下一阶段任务

按优先级建议：

1. 在普通 Windows 桌面会话中安装并执行首次真实 E2E：登录、新建项目、发送真实回合、命令/文件审批、中断、关闭时任务确认。
2. 接入 Review 启动对话框（`review/start` 的 uncommittedChanges/baseBranch/commit/custom 目标）。
3. 完善真实 MCP OAuth、第三方 Plugin 市场和 Profiles 写入能力；为能力修改增加配置备份/回滚 UI。
4. 支持回合队列管理与多终端标签页、非图片附件与文件夹拖放。
5. 将长对话窗口升级为真正按可视区域虚拟化，并继续拆分设置中心/Markdown/高亮代码。
6. 配置 Windows 代码签名、稳定/Beta 发布通道与安装版升级 E2E。
7. 每次官方 Codex CLI 更新后运行 `npm run protocol:generate`、`npm run test:integration`、`npm run test:service`，再更新适配层与功能映射表。
8. 继续完善 Profiles 的官方支持的编辑/选择能力、Apps/Workspace 管理，以及真实 MCP OAuth 与第三方 Plugin 市场的端到端验证。

## 更多截图

| 深色主题：执行过程与审批 | 浅色主题：审批与 Git Diff |
| --- | --- |
| ![深色审批](docs/screenshots/02-approval-workbench-dark.png) | ![浅色审批](docs/screenshots/04-approval-workbench-light.png) |

| 深色空工作台 | 浅色设置中心 |
| --- | --- |
| ![空工作台](docs/screenshots/01-empty-workbench-dark.png) | ![设置中心](docs/screenshots/05-settings-light.png) |

| 浅色主题：11 个预选色 | 深色主题：十六进制自定义玫瑰红 |
| --- | --- |
| ![预选色](docs/screenshots/06-accent-presets-light.png) | ![自定义主题色](docs/screenshots/08-accent-custom-dark.png) |

| 项目右键菜单 | 置顶排序 |
| --- | --- |
| ![项目右键菜单](docs/screenshots/09-context-menu-project.png) | ![置顶排序](docs/screenshots/10-pinned-sidebar.png) |

| 拖动分隔条调整左右宽度 | 背景图自动提取主题色 |
| --- | --- |
| ![可拖拽分区](docs/screenshots/11-resizable-panels.png) | ![背景图自动配色](docs/screenshots/12-background-settings-dark.png) |

![应用背景图后的工作台与精简完成状态](docs/screenshots/13-workbench-background.png)

![后台审批强提醒：侧栏常驻横幅、项目计数、对话徽标与顶部警告条](docs/screenshots/14-background-approval-alert.png)

| 后台对话完成提醒与跳转 | 系统通知独立开关 |
| --- | --- |
| ![后台对话完成提醒](docs/screenshots/15-background-completion-alert.png) | ![系统通知开关](docs/screenshots/16-notification-settings-light.png) |

![Markdown 中的来源与输出文件引用组件](docs/screenshots/17-file-citations-dark.png)

![已归档对话的恢复提示与禁用输入区](docs/screenshots/18-archived-restore-guard.png)

![设置中心：版本与 GitHub 更新说明](docs/screenshots/19-update-settings-dark.png)

![更新下载完成后正在重启并安装](docs/screenshots/20-update-installing-dark.png)

| 超长审批命令：滚动条在顶部 | 拖到最下方显示审批按钮 |
| --- | --- |
| ![超长命令滚动条顶部](docs/screenshots/21-approval-long-command-scroll-top.png) | ![超长命令滚动条底部](docs/screenshots/22-approval-long-command-scroll-bottom.png) |

| MCP 能力管理与工具测试 | Skills 启停与目录管理 |
| --- | --- |
| ![MCP 能力中心](docs/screenshots/23-mcp-capability-light.png) | ![Skills 能力中心](docs/screenshots/24-skills-capability-light.png) |

| Plugins 搜索安装与 Marketplaces | 实验功能与 Hooks |
| --- | --- |
| ![Plugins 能力中心](docs/screenshots/25-plugins-capability-light.png) | ![实验功能与 Hooks](docs/screenshots/26-features-hooks-light.png) |

![全文搜索按项目分组并高亮命中词](docs/screenshots/27-search-grouped-results.png)

![Mermaid 图表与 LaTeX 行内/块级公式](docs/screenshots/28-markdown-mermaid-math.png)

![Markdown 图片全屏灯箱](docs/screenshots/29-image-lightbox.png)

| 当前对话导出 Markdown / HTML / PDF | 内置与自定义提示词模板 |
| --- | --- |
| ![导出菜单](docs/screenshots/30-export-menu.png) | ![提示词模板](docs/screenshots/31-prompt-templates.png) |

![右侧 Inspector 内嵌 PowerShell 终端，保留原外部终端入口](docs/screenshots/32-embedded-terminal.png)

![每年 12 月 31 日至 1 月 4 日首次打开时的 2027 新年祝福弹窗](docs/screenshots/33-new-year-greeting.png)
