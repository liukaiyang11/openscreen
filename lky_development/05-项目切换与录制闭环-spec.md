# 项目切换与录制闭环 spec

状态为待开发确认版（对应二开计划中的 **P1 + P2**）。解决“每录一次就裂变出一个 `Recording ...` 项目”以及“顶栏缺少项目快捷切换”的问题，让 **录屏库（原料） → 项目（作品容器） → 时间线（成片顺序）** 形成完整闭环。

> **视觉与复用原则**：交互逻辑参考 [方案 A 原型](prototype-openscreen/index.html)，但 UI 风格、主题变量、图标（Lucide）、菜单与弹窗**完全沿用 OpenScreen 原生设计系统**（`EditorShellV4.module.css`、`Modals.tsx`、`RecStage.tsx`），最大化复用现有组件与状态链路，不照搬原型视觉样式。

---

## 一、分阶段范围

- **P1（顶栏项目切换 & 默认命名去 `Recording` 化）**：纯前端 + i18n，低风险，可独立验收上线。
- **P2（项目内「录制」回流当前项目）**：涉及主进程跨窗口状态交接与 `recordingImport.ts` 回流逻辑，独立提交并进行真机录屏回归。

---

## 二、用户行为

### P1：顶栏项目入口对齐与命名规范

| 编号 | 行为 | 预期结果 |
| --- | --- | --- |
| P1-1 | 点击左上角原生 `OpenScreen ▾` 应用菜单。 | **完全保留原生菜单项与快捷键**：新建项目（`⌘N`）、打开项目（`⌘O`）、保存项目（`⌘S`）以及所有原生设置/主题/语言/更新/关于项，不破坏已有菜单和原生 File 菜单行为。 |
| P1-2 | 在顶栏项目区查看当前项目、快速切换项目或重命名项目。 | • 保留当前项目名与紧邻的保存状态点（`saveDot`，已保存/未保存状态与原有一致）。<br>• **复用原生 `AppMenu` 同款浮层样式与键盘导航（`moveMenuFocus`）**，在项目名区域提供轻量项目切换下拉：列出最近项目（标题、素材/片段数、更新时间、当前打开标识），底部直接复用原有回调触发「新建项目」（打开原生 `NewProjectModal`）与「管理/打开全部…」（打开原生 `OpenProjectModal`）。<br>• 重命名当前项目继续复用原有行内编辑（`ProjectNameField`）或下拉入口，只改 `project.title`（不改磁盘 `.openscreen` 文件名）。<br>• 点击切换到另一个项目前，**强制复用现有 `promptUnsaved("open")`** 走原生 `UnsavedChangesModal` 未保存保护。<br>• 严格遵守 `EditorTopBar` 窄窗约束（800px 最小宽度及 13 语言下不挤爆中央 `媒体 / 编辑 / 录制` 模式切换器）。 |
| P1-3 | 新建项目或独立起录自动创建项目时的默认命名。 | • 独立起录自动新建项目（`recordingImport.ts`）与新建项目默认值，不再使用 `Recording 2026/...`（避免与原始录屏混淆），改为本地化的 **`未命名项目 MM/DD HH:mm`**（英文 `Untitled Project MM/DD HH:mm`）。 |

### P2：项目内「录制」回流当前项目（不裂变新项目）

| 编号 | 行为 | 预期结果 |
| --- | --- | --- |
| P2-1 | 在已打开某个项目时，切到顶栏「录制」模式（复用现有 `RecStage`）。 | • 不新增独立弹窗，直接在现有 `RecStage` 开始录制按钮附近增加原生风格的「录制完成后」去向选择器（仅在当前已有打开项目时显示）：<br>  1. **追加到当前项目时间线（默认）**：录完回到原项目，将新录屏导入并追加为时间线最后一个片段；<br>  2. **仅加入当前项目素材**：录完回到原项目，仅 `addAsset` 导入（可先看转录），不自动上时间线；<br>  3. **新建项目**：保持原有独立新建项目行为（使用 P1-3 的「未命名项目」命名）。<br>• 当前没有打开项目，或用户从桌面 HUD / 托盘直接起录时，自动走「新建项目」逻辑，不受影响。 |
| P2-2 | 从项目内开始录制并在 HUD 结束录制回到编辑器。 | • 开始录制前仍先走 `promptUnsaved("record")` 确保当前项目已保存（避免未保存编辑丢失）。<br>• 主进程在内存记录一次性交接目标 `recordingReturnTarget = { projectId, mode: "append-timeline" | "import-only" | "new-project" }`。<br>• 录完后编辑器重新打开，在 `importPendingRecording()` 中消费该交接目标：<br>  - 若 `mode` 为 `append-timeline`：加载原 `projectId` → `addAsset(screenPath, label)` → 将新素材追加到原时间线末尾（**不覆盖原有片段**），并仅对新追加的片段规划自动缩放（如开启 `autoZoom` 且非系统光标）；<br>  - 若 `mode` 为 `import-only`：加载原 `projectId` → 仅 `addAsset(screenPath, label)` → 打开后落在「媒体 → 本项目素材」并高亮新素材；<br>  - 若 `mode` 为 `new-project`：走原有新建项目流程。 |
| P2-3 | 录制取消、失败或目标工程已被删除的边界处理。 | • 在 HUD 取消录制、关闭录制栏或录制失败退出时，主进程**立即清空** `recordingReturnTarget`，防止残留状态污染下一次独立录屏。<br>• 若回到编辑器时原 `projectId` 已不存在或加载失败，优雅回退为新建项目并弹出 Toast 提示，绝不丢弃刚录好的视频文件。<br>• 仅当本次录制产生有效视频时才消费并清空交接目标。 |

---

## 三、代码位置与复用接口

### 1. P1 复用入口与接线

| 环节 | 现有入口 | 接入方式 |
| --- | --- | --- |
| 顶栏项目快捷切换 | [`EditorTopBar.tsx`](../src/components/ai-edition/v4/EditorTopBar.tsx) / [`EditorShellV4.module.css`](../src/components/ai-edition/v4/EditorShellV4.module.css) | 复用 `AppMenu` 的浮层定位、圆角、阴影、主题色及 `moveMenuFocus` 键盘导航；项目槽位在保持固定最大宽度的前提下，提供切换下拉触发器 + 原有 `ProjectNameField` 行内改名 + `saveDot`。不新增宽按钮，保障 800px 窗口宽度下 `.modeSwitch` 不被挤压。 |
| 项目列表与切换回调 | [`NewEditorShell.tsx`](../src/components/ai-edition/NewEditorShell.tsx) | 复用 `nativeBridgeClient.aiEdition.listProjects()`、已有的 `handleOpenProject(id)`（经 `promptUnsaved` 保护）、`requestProjectDialog("new")` 与 `requestProjectDialog("open")`，下拉打开时按需刷新列表。 |
| 默认项目名与多语言 | [`recordingImport.ts`](../src/components/ai-edition/recordingImport.ts) / `src/i18n/locales/*/editor.json` | 提取项目默认命名纯函数（避免硬编码 `Recording ...`），所有 13 个 locale 补齐对应键并通过 `npm run i18n:check`。 |

### 2. P2 主进程与渲染端协议

| 环节 | 现有入口 | 接入方式 |
| --- | --- | --- |
| 录制去向选择 UI | [`RecStage.tsx`](../src/components/ai-edition/v4/RecStage.tsx) / [`NewEditorShell.tsx`](../src/components/ai-edition/NewEditorShell.tsx) | `RecStage` 接收可选的 `currentProjectTitle` 与 `returnMode` / `onReturnModeChange` props，沿用 `RecStage` 现有分段控件/行样式，无打开项目时不渲染。 |
| 跨窗口回流目标传递 | [`electron/ipc/handlers.ts`](../electron/ipc/handlers.ts) / [`electron/preload.ts`](../electron/preload.ts) / [`electron/electron-env.d.ts`](../electron/electron-env.d.ts) | 扩展 `startNewRecording(options?: { returnTarget?: RecordingReturnTarget })`（向后兼容无参调用）；在主进程维护内存态 `pendingRecordingReturnTarget`，通过 `getCurrentRecordingSession()` 一并返回（或独立 getter），在录制取消、HUD 关闭不录、或导入消费完成时清零。 |
| 回流导入与追加时间线 | [`recordingImport.ts`](../src/components/ai-edition/recordingImport.ts) | `importPendingRecording()` 读取 `returnTarget`：当存在有效 `projectId` 且 `mode !== "new-project"` 时，调用 `useProjectStore.getState().loadProject(projectId)` → `addAsset(screenPath, label)`；若 `mode === "append-timeline"`，通过现有时间线追加逻辑（与 `handleDropAsset` / `appendClip` 同源）在末尾插入新片段（使用合理占位时长并由 `loadedmetadata` / `fix-webm-duration` 校准真实时长），**禁止调用 `replaceTimeline` 覆盖旧片段**。 |

---

## 四、验收标准

### P1 验收

1. **原生菜单零回归**：点击 `OpenScreen ▾` 依次测试「新建项目（`⌘N`）」「打开项目（`⌘O`）」「保存项目（`⌘S`）」，与改动前行为完全一致；未保存修改时 `saveDot` 变脏，保存后恢复。
2. **顶栏项目快捷切换**：点击顶栏项目切换下拉，展示当前全部项目及素材/片段数；当当前项目有未保存改动时切换其他项目，触发原生 `UnsavedChangesModal`；确认切换后媒体页素材备注名、时间线和编辑预览全部切换为目标项目且互不污染；从下拉底部可直达原生 `NewProjectModal` 与 `OpenProjectModal`。
3. **窄窗与双主题**：在 800px 窗口宽度、中英文切换、明暗双主题下，顶栏无溢出或裁切。
4. **自动化检查**：补齐单测（默认项目命名、顶栏切换回调与未保存拦截），并通过 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npm run lint`、`npm run i18n:check` 及相关 Vitest 测试。

### P1 实现与验收记录

- 已在 [`EditorTopBar.tsx`](../src/components/ai-edition/v4/EditorTopBar.tsx) / [`EditorShellV4.module.css`](../src/components/ai-edition/v4/EditorShellV4.module.css) / [`NewEditorShell.tsx`](../src/components/ai-edition/NewEditorShell.tsx) 实现复用原生 `AppMenu` 样式与键盘导航的顶栏项目快捷切换（保持 `.projectSlot` 固定宽度不挤压模式切换器，切项目经 `promptUnsaved("open")` 保护，底部直达原生 `NewProjectModal` / `OpenProjectModal`，完全保留 `OpenScreen ▾` 新建/打开/保存菜单）；并在 [`recordingImport.ts`](../src/components/ai-edition/recordingImport.ts) 将录屏自动新建项目默认名改为 `formatDefaultProjectTitle`（本地化「未命名项目 MM/DD HH:mm」），全部 17 个语言包补齐 `topbar.switchProject`。
- 已通过 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npx biome check src/ electron/`、`npm run i18n:check`，以及 6 个测试文件共 127 条 Vitest 用例（含新增 `ProjectSwitcherMenu` 与 `formatDefaultProjectTitle` 用例）。

### P2 验收

1. **单测覆盖（`recordingImport.test.ts` 等）**：
   - `append-timeline`：加载已有含 2 个片段的项目后，新录屏追加为第 3 个片段，原有前 2 个片段与已有剪辑/缩放完全保留；
   - `import-only`：新录屏加入 `document.assets`，原有 `timeline.clips` 不变；
   - `targetProjectId` 已被删除：自动回退为新建「未命名项目」并正常导入新录屏，不丢素材；
   - 取消录制后再次从桌面 HUD 独立录屏：不受上次残留 `returnTarget` 影响，正常走新建项目。
2. **真机录屏回归（macOS）**：
   - 打开已有项目（如含 1 段素材）→ 切「录制」→ 选「追加到当前项目时间线」→ 真实录屏 5 秒停止 → 编辑器自动回到原项目，时间线变为 2 段且播放/摄像头/光标均正常，项目列表未增加新的 `Recording ...` 项目；
   - 重复测试「仅加入当前项目素材」与「HUD 中取消录制」两条路径；
   - 退出编辑器后直接从桌面 HUD 独立录屏 → 确认正常创建「未命名项目 …」且无残留串写。

### P2 实现与验收记录

- 已在 [`recordingSession.ts`](../src/lib/recordingSession.ts)、[`electron-env.d.ts`](../electron/electron-env.d.ts)、[`preload.ts`](../electron/preload.ts) 与 [`handlers.ts`](../electron/ipc/handlers.ts) 打通主进程一次性 `pendingRecordingReturnTarget` 跨窗口协议（并在 `startNewRecording` 重置、`switch-to-hud`、`switch-to-editor` 无会话、`set-current-recording-session(null)` 与 `recording-outcome` 非 `ready` 时清零防串写）。
- 已在 [`RecStage.tsx`](../src/components/ai-edition/v4/RecStage.tsx) 新增原生 `.recRow`「录制完成后」去向选择器（仅打开项目时显示，沿用原生 `recSelect` 与 17 个 locale `rec.*` 文案），并在 [`NewEditorShell.tsx`](../src/components/ai-edition/NewEditorShell.tsx) 与 [`recordingImport.ts`](../src/components/ai-edition/recordingImport.ts) 完成 `append-timeline`（追加末尾不覆盖旧片段）、`import-only`（仅入素材仓并落到「媒体 → 本项目素材」）、`new-project` 与原项目缺失回退新建逻辑。
- 已通过 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npx biome check src/ electron/`、`npm run i18n:check`、6 个测试文件共 156 条 Vitest 单测，以及 `npm run build-vite && node lky_development/scripts/check-media-workspace.mjs` 回归；真机 5 秒录屏回归待重开开发版窗口手测确认。
