<p align="center">
  <img src="src/renderer/assets/robi-mark.png" width="96" height="96" alt="Robi AI 应用图标">
</p>

<h1 align="center">Robi AI</h1>

<p align="center"><a href="README.md">English</a> · <a href="#快速开始">快速开始</a> · <a href="#游戏工作台">游戏工作台</a></p>

Robi AI 是一款在 Mac 上用 Codex 或 Antigravity 做游戏的桌面应用。你可以从首页挑一个喜欢的游戏点子，也可以自己写玩法。选好模型后，就能在同一个窗口里制作、试玩、继续改。游戏文件保存在你选的本地文件夹里。

![Robi AI 首页，冰蓝色横幅下方是「云海滑翔」「深海寻光」「月面快递」三张游戏点子卡片](docs/images/robi-home.png)

## 快速开始

先在 Mac 上安装 Node.js 22 和 npm 10 或更高版本，再打开「终端」，依次运行下面的命令。

```bash
git clone https://github.com/guojunyu12/Robi-AI.git
cd Robi-AI
npm ci
npm run dev
```

### 选择制作游戏的服务

打开侧栏的**账户与服务**，登录你想使用的那一项。模型菜单会列出这个账号实际可用的模型。

| 服务 | 可以做什么 | 如何连接 |
| --- | --- | --- |
| Codex | 制作网页游戏或 Godot 4 游戏 | 打开 **Codex 账户**，点击**登录**。制作游戏需要可用的图像服务，可以使用配置好的图像服务商或 Codex ImageGen。制作 Godot 游戏还需要 Godot 4 和版本匹配的 Web 导出模板。 |
| Antigravity | 制作能在浏览器里玩的单文件 Canvas 游戏 | 先安装 Antigravity 命令行工具（`agy`）。打开 **Antigravity 账户**，点击**使用 Google 登录**，再到浏览器完成授权。Robi AI 会使用这个工具的登录状态。 |

如果应用提示找不到命令行工具，可以把 `NOOBI_CODEX_BIN` 或 `NOOBI_ANTIGRAVITY_BIN` 设为对应程序的完整路径，再运行 `npm run dev`。

### 做第一个游戏

1. 点一张封面，会看到一段可以修改的玩法说明。也可以点**自己写个点子**，从空白开始。
2. 写下你希望玩家做什么。比如选「云海滑翔」，把目标改成「驾驶滑翔机穿过云层，找到三名迷路的登山者」。
3. 选好制作服务和模型，点**开始制作**，再选一个空文件夹保存游戏。

## 游戏工作台

下图是用 Antigravity 做出来的网页游戏《萤火补给站》。点**预览**可以试玩，画面下方能看到制作进度。想换玩法，就在右侧对话框里写下修改要求。点**素材**或**文件**可以查看项目内容，下次打开首页还能继续做这个游戏。

![Robi AI 工作台正在运行《萤火补给站》，游戏下方是制作进度，右侧是与 Antigravity 的制作对话](docs/images/robi-workbench.png)

## 游戏是怎么做出来的

Antigravity 会规划、编写并检查单文件网页游戏。Robi AI 在本机完成构建和自动试玩。已有的游戏如果符合这种单文件格式，也可以继续用 Antigravity 修改。

Codex 会根据点子选用 Web 或 Godot。规划角色负责拆解任务，实现角色在项目文件夹内编写游戏，审查角色检查结果，最后再由本机完成构建和试玩。

```mermaid
flowchart LR
    Idea["游戏创意 + 参考文件"] --> Preflight["能力、路由与引擎预检"]
    Preflight --> Plan["Planner<br/>只读拆解"]
    Plan --> Build["Implementer<br/>工程实现"]
    Build --> Review["Reviewer<br/>独立审查"]
    Review --> Pass{"通过？"}
    Pass -- "否" --> Repair["修复<br/>最多 3 轮"]
    Repair --> Review
    Pass -- "是" --> EngineBuild["Web 构建或<br/>Godot 导入、验证、导出"]
    EngineBuild --> Playtest["隐藏浏览器自动试玩<br/>输入、截图与错误"]
    Playtest --> Gate["宿主证明门禁"]
    Gate -. "可修复问题" .-> Repair
    Gate --> Done["本地可玩工程"]
    Gate -. "外部阻塞" .-> Blocked["Blocked"]
```

你可以在制作进度面板里看到游戏目前做到哪一步。使用 Codex 时，游戏通过审查、构建和自动试玩后才算完成。

## Fork 并定制

如果想扩展 Robi AI，可以先从下表中对应的文件入手。

| 目标 | 从这里开始 |
| --- | --- |
| 修改 Antigravity 游戏生成流程或模型选择 | [网页游戏制作](src/main/antigravityGameProduction.ts)和[命令行客户端](src/main/antigravityGenerationClient.ts) |
| 增加或修改媒体 Provider | [`mediaProviderStore.ts`](src/main/mediaProviderStore.ts) 与 [`mediaGenerationService.ts`](src/main/mediaGenerationService.ts) |
| 通过 MCP 连接工具或内部服务 | [`mcpConfigManager.ts`](src/main/mcpConfigManager.ts) |
| 修改 Planner、Implementer、Reviewer 或 Repair 行为 | [`promptTemplateStore.ts`](src/main/promptTemplateStore.ts) 与 [`gameHarness.ts`](src/main/gameHarness.ts) 的提示词契约 |
| 修改生成工程的脚手架与规则 | [`workspaceTemplate.ts`](src/main/workspaceTemplate.ts) |
| 构建全新的制作体验 | [`src/renderer/components`](src/renderer/components) |
| 增加宿主侧 Dynamic Tool | [`mediaToolBroker.ts`](src/main/mediaToolBroker.ts) |

适合第一次贡献的方向包括：新增 Provider 适配器、Windows/Linux 打包、示例游戏展廊、无障碍优化和更多确定性游戏模板。详见[路线图](ROADMAP.md)与[贡献指南](CONTRIBUTING.md)。

## 核心能力

### 制作工作台

- 八个可视制作阶段与实时 Agent 事件流
- 命令和文件修改审批
- 本地可玩预览、工程文件树与统一素材库
- Agent 自动选择 Web 或 Godot 4，并检查 Godot 环境与 Export Templates
- 使用宿主管理的内部时序与动画契约，不再让用户选择帧率生成策略
- 首页游戏点子卡片、浅色与深色主题，以及带预览、制作进度和对话的工作台
- 持久化项目与可恢复的 Codex Implementer 线程

### 媒体与扩展

- 可配置图片、音频与 3D REST Provider
- 必需图片生成的 Codex ImageGen 回退
- 音乐、语音、人声音效、程序化 WAV 与 Web Audio 路线
- 3D API 优先；未配置时自动生成自包含 Three.js GLB
- 上传的图片和文件可影响需求拆解、视觉方向与素材复用
- 失败素材工单保留占位、错误与尝试次数，可单项重新生成
- Codex 原生 Skills、stdio/HTTP MCP Server 与分角色提示词

### 安全边界

- Electron Renderer 开启 sandbox，只通过 typed IPC 与 Main 通信
- API Key 使用 Electron `safeStorage` 加密，保存后不会向 Renderer 回传明文
- 本地预览只绑定 `127.0.0.1`
- 对生成素材重新校验路径、symlink、MIME、大小、SHA-256 与生产代码引用

完整说明见[产品功能拆解](docs/PRODUCT_FUNCTIONS.md)与[架构文档](docs/ARCHITECTURE.md)。

## 开发与验证

```bash
npm run typecheck       # Renderer + Main 类型检查
npm test                # 单元与集成测试
npm run build           # 生产构建
npm run verify          # 类型检查 + 测试 + 生产构建
npm run smoke:ui        # 隔离数据的 Electron UI 截图
```

以下真实 smoke 会使用已登录账户，并可能消耗少量 Codex 或媒体 Provider 额度：

```bash
npm run smoke:codex
npm run smoke:harness
npm run smoke:media
npm run smoke:image
npm run smoke:model3d
npm run smoke:godot
npm run smoke:playtest
```

在本机生成未签名的 macOS DMG：

```bash
npm run package:mac
```

公网分发仍需 Developer ID 签名、Apple notarization 与 staple。

## 当前边界

- 当前支持 Web 与 Godot 4/GDScript 工程。Godot 自动交付目前使用 Compatibility renderer 的 Web 导出，尚未接通原生 macOS、Windows、Linux 可执行包。
- 当前发行目标是 macOS；Windows 与 Linux 桌面工作流在路线图中。
- Meshy、Tripo、Rodin 当前使用同步 REST 网关契约，并非全部厂商异步任务 API 的原生编排。
- 内置 Three.js 回退提供功能性低多边形自包含 GLB，不冒充外部 3D Provider 的高保真有机拓扑与贴图能力。
- 生成质量与完成率取决于模型、提示、依赖和媒体能力；不能通过证明门禁的任务会保持 `blocked`，不会伪装完成。

## 参与贡献

欢迎提升管线安全性、可移植性和可扩展性的贡献。请先阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md)，运行 `npm run verify`，再提交范围清晰的 Pull Request。安全问题请按 [`SECURITY.md`](SECURITY.md) 私下报告。

## 项目来源与许可证

Robi AI 基于 [Innate Labs 的 Noobi.ai](https://github.com/Innate-Labs/Noobi.ai) 开发。上游尚未发布许可证，原项目代码仍受默认版权规则约束。如需再分发衍生版本，请先联系上游维护者。

## 文档

- [架构](docs/ARCHITECTURE.md)
- [产品功能](docs/PRODUCT_FUNCTIONS.md)
- [Codex 源码阅读基线](docs/CODEX_SOURCE_NOTES.md)
- [路线图](ROADMAP.md)
- [贡献指南](CONTRIBUTING.md)
- [安全策略](SECURITY.md)
