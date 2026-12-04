<p align="center">
  <img src="src/renderer/assets/robi-mark.png" width="96" height="96" alt="Robi AI app icon">
</p>

<h1 align="center">Robi AI</h1>

<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="#quick-start">Quick start</a> · <a href="#the-workbench">Workbench</a></p>

Robi AI is a macOS app for making games with Codex or Antigravity. Pick a game idea from the gallery or write your own, choose a model, then play the result in the same window. The game files stay in a folder you choose.

![Robi AI home screen with illustrated ideas for a gliding game, a submarine adventure and a lunar delivery run](docs/images/robi-home.png)

## Quick start

Install Node.js 22 and npm 10 or later on your Mac, then run these commands in Terminal.

```bash
git clone https://github.com/guojunyu12/Robi-AI.git
cd Robi-AI
npm ci
npm run dev
```

### Connect a game-making service

Open **账户与服务** (Accounts and services) in the sidebar. Sign in to the service you want to use. The model picker lists the models available to that account.

| Service | What you can make | Setup |
| --- | --- | --- |
| Codex | Web games and Godot 4 projects | Open **Codex 账户** and click **登录**. Enable an image provider or Codex ImageGen. Godot projects also require Godot 4 and matching Web export templates. |
| Antigravity | Self-contained Canvas games that run in a browser | Install the Antigravity CLI (`agy`). Open **Antigravity 账户**, click **使用 Google 登录** and finish signing in with Google in your browser. Robi AI uses the CLI’s account. |

If Robi AI cannot find your CLI, set `NOOBI_CODEX_BIN` or `NOOBI_ANTIGRAVITY_BIN` to the full path of the corresponding executable before running `npm run dev`.

### Make your first game

1. Pick an idea card to open an editable description, or click **自己写个点子** to start from scratch.
2. Describe what the player does. For example, turn the gliding game into a rescue mission where the pilot has to find three stranded hikers.
3. Select your service and model. Click **开始制作** (Start creating), then choose an empty folder for the project.

## The workbench

The screenshot shows *Firefly Supply Station* (萤火补给站), a Web game made with Antigravity. Play it in **预览** (Preview), follow production progress, or open **素材** (Assets) and **文件** (Files). To change the game, describe the change in the workbench. You can reopen the project from the home screen later.

![Firefly Supply Station running in Robi AI, with production progress below the game and the Antigravity conversation on the right](docs/images/robi-workbench.png)

## How game production works

Antigravity plans, implements and reviews a single-file Web game. Robi AI builds the result and runs an automated playtest. You can use the same workflow to revise a compatible Web project.

Codex selects Web or Godot for the idea. A Planner scopes the work, an Implementer builds the project and a Reviewer checks it before the local build and playtest.

```mermaid
flowchart LR
    Idea["Idea + reference files"] --> Preflight["Capability and engine preflight"]
    Preflight --> Plan["Planner<br/>read-only"]
    Plan --> Build["Implementer<br/>workspace-write"]
    Build --> Review["Reviewer<br/>read-only"]
    Review --> Pass{"Pass?"}
    Pass -- "No" --> Repair["Repair<br/>up to 3 rounds"]
    Repair --> Review
    Pass -- "Yes" --> EngineBuild["Web build or<br/>Godot import + export"]
    EngineBuild --> Playtest["Hidden-browser playtest<br/>inputs + screenshots + errors"]
    Playtest --> Gate["Host proof gate"]
    Gate -. "Repairable finding" .-> Repair
    Gate --> Done["Playable local project"]
    Gate -. "External blocker" .-> Blocked["Blocked"]
```

The progress panel tracks the work from the brief through verification. On the Codex route, completion requires a successful review, build and playtest.

## Fork and customize

These files are starting points for extending Robi AI.

| Goal | Start here |
| --- | --- |
| Change Antigravity generation or model selection | [Web game production](src/main/antigravityGameProduction.ts) and [CLI client](src/main/antigravityGenerationClient.ts) |
| Add or change a media provider | [`mediaProviderStore.ts`](src/main/mediaProviderStore.ts) and [`mediaGenerationService.ts`](src/main/mediaGenerationService.ts) |
| Connect a tool or internal service through MCP | [`mcpConfigManager.ts`](src/main/mcpConfigManager.ts) |
| Change Planner, Implementer, Reviewer or Repair behavior | [`promptTemplateStore.ts`](src/main/promptTemplateStore.ts) and the prompt contracts in [`gameHarness.ts`](src/main/gameHarness.ts) |
| Change the generated game scaffold and project rules | [`workspaceTemplate.ts`](src/main/workspaceTemplate.ts) |
| Build a new production experience | [`src/renderer/components`](src/renderer/components) |
| Add a new host-side dynamic tool | [`mediaToolBroker.ts`](src/main/mediaToolBroker.ts) |

Good first directions include a new provider adapter, Windows/Linux packaging, sample-game galleries, accessibility improvements, and additional deterministic game templates. See the [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md).

## What is inside

### Production workbench

- eight visible production stages and a live Agent event stream
- command and file-change approvals
- playable loopback preview, project files, and a unified asset library
- Agent-selected Web or Godot 4 workspace with environment and export-template checks
- host-managed timing and animation contracts without a user-facing FPS strategy selector
- a game-idea gallery, light and dark themes, and a workbench with preview, progress and conversation panels
- persistent projects and resumable Codex Implementer threads

### Media and extension layer

- configurable image, audio and 3D REST providers
- Codex ImageGen fallback for required image generation
- music, speech, vocal effects, procedural WAV and Web Audio paths
- API-first self-contained GLB generation with a procedural Three.js fallback
- image and file attachments that influence planning, visual direction and asset reuse
- retryable asset work orders that preserve placeholders after generation failures
- native Codex Skills, stdio/HTTP MCP servers, and role-specific prompt customization

### Trust boundaries

- sandboxed Electron Renderer with typed IPC only
- API keys sealed by Electron `safeStorage` and never returned to the Renderer after saving
- localhost-only preview server bound to `127.0.0.1`
- path, symlink, MIME, size, SHA-256 and production-reference validation for generated assets

Read the full [product capability map](docs/PRODUCT_FUNCTIONS.md) and [architecture guide](docs/ARCHITECTURE.md).

## Codex architecture at a glance

```mermaid
flowchart LR
    User["Creator<br/>prompt + assets"] --> Renderer["React Renderer<br/>workbench · approvals · preview"]

    subgraph Desktop["Electron desktop"]
        Renderer <-->|"typed IPC"| Main["Electron Main<br/>trusted host"]
        Main --> Harness["Game Harness"]
        Main --> Preview["Loopback preview"]
        Main --> Playtest["Experience evaluator"]
        Main --> Environment["Godot environment manager"]
        Main --> Broker["Media tool broker"]
        Main --> Gate["Asset store + host attestation"]
    end

    Harness <-->|"JSONL · stdio"| Codex["Codex App Server"]
    Codex --> Agents["Planner · Implementer · Reviewer"]
    Agents --> Workspace["Web or Godot 4 workspace"]
    Broker --> Providers["Image · audio · 3D providers"]
    Providers --> Gate
    Gate --> Workspace
    Preview --> Workspace
    Playtest --> Preview
    Environment --> Godot["Godot 4<br/>headless import · validate · export"]
    Godot --> Workspace
```

## Development

```bash
npm run typecheck       # renderer + main process
npm test                # unit and integration tests
npm run build           # production renderer and main bundles
npm run verify          # typecheck + tests + production build
npm run smoke:ui        # isolated Electron UI screenshot
```

The following smoke tests use a signed-in Codex account and may consume a small amount of Codex or media-provider quota:

```bash
npm run smoke:codex
npm run smoke:harness
npm run smoke:media
npm run smoke:image
npm run smoke:model3d
npm run smoke:godot
npm run smoke:playtest
```

To produce an unsigned macOS DMG locally:

```bash
npm run package:mac
```

Public distribution still requires Developer ID signing, Apple notarization and stapling.

## Current boundaries

- Web and Godot 4/GDScript workspaces are supported. Godot delivery currently targets a Compatibility-renderer Web export; automatic native macOS, Windows and Linux exports are not connected yet.
- macOS is the current release target. Windows and Linux desktop workflows are on the roadmap.
- Meshy, Tripo and Rodin currently use a synchronous REST gateway contract rather than native asynchronous job orchestration for every vendor.
- The built-in Three.js fallback produces functional low-poly, self-contained GLB assets; it does not claim provider-level high-fidelity organic topology or texturing.
- Quality and completion depend on the selected model, prompt, dependencies and available media routes. A run that cannot satisfy the proof gate remains `blocked` instead of being presented as complete.

## Contributing

Contributions that make the pipeline safer, more portable or easier to extend are welcome. Please read [`CONTRIBUTING.md`](CONTRIBUTING.md), run `npm run verify`, and open a focused pull request. Security reports should follow [`SECURITY.md`](SECURITY.md).

## Project origin and license

Robi AI is a fork of [Innate Labs’ Noobi.ai](https://github.com/Innate-Labs/Noobi.ai). The upstream project has not published a license, and its code remains under the default copyright rules. Contact the upstream maintainers before redistributing a derivative.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Product capabilities](docs/PRODUCT_FUNCTIONS.md)
- [Codex source-reading notes](docs/CODEX_SOURCE_NOTES.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
