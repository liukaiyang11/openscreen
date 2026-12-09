# 素材工作区 spec

状态为待开发确认版。把「浏览录屏、挑选素材、加入时间线、播放检查」做成现有桌面编辑器的一条完整流程。界面以 [HTML 原型的媒体页](prototype-openscreen/index.html) 及原型图（[素材列表](prototype-openscreen/media-preview.png) · [来源转录](prototype-openscreen/media-transcript-preview.png)）为参考。代码总体边界见[二开方案](02-二开方案.md)。

## 一、用户行为

| 编号 | 行为 | 预期结果 |
| --- | --- | --- |
| M1 | 打开「媒体」，在「录制目录」与「当前项目」之间切换。 | 「录制目录」默认使用应用当前录制位置，只列出该目录顶层的录屏主视频（自动排除摄像头配套视频与会话/光标等伴随文件）。「当前项目」沿用项目已导入的视频和可入轨的静帧，并保留原有的「导入媒体」按钮以从任意位置导入外部视频或静帧。切换浏览目录只影响素材库的浏览位置，不改动应用录制保存位置。未打开工程时仍可浏览「录制目录」，点击导入或入轨时提示先打开工程。 |
| M2 | 按显示名或文件名搜索，按录制时间切换新旧顺序，点卡片看详情。 | 卡片按录制日期分组（「今天」「昨天」及其他日期），显示真实显示名或文件名、时间、大小，以及「已在时间线」状态；有数据时显示视频缩略图和时长，读取中或元数据暂缺时显示占位且不阻塞交互。有录制元数据（`.session.json`）时使用实际录制时间，其余使用文件修改时间。无结果、空目录、目录不可读各有明确反馈。 |
| M3 | 查看来源转录，调整语言并重新生成，维护名称和术语。 | 已导入素材复用工程里该素材的来源转录、检测语言、项目词表（`vocabulary`）和重选语言重跑，并展示进度或失败原因；静帧不显示转录区。目录中尚未导入的录屏点开详情时，提供「导入到项目」（仅导入，不入轨）与「＋ 添加到时间线」入口；单独导入后即可生成与查看转录。 |
| M4 | 编辑素材显示名。 | 首版以项目内显示名（`asset.label`）为范围，不重命名磁盘原文件。仅对已导入当前项目的素材开放「✎ 重命名」入口（尚未导入项目的目录卡片隐藏或禁用重命名，避免产生会改原文件名的误解）。修改后在「录制目录」「当前项目」、详情面板和时间线同步显示，重开工程保持生效。 |
| M5 | 点卡片上的「＋」、详情页「添加到时间线」或把卡片拖到下方时间线。 | 按规范化路径匹配当前工程素材：已导入则直接复用其素材 ID（不重复建 asset）；首次使用的录屏先导入，再把返回的实际素材 ID 交给现有入轨队列。三条入口共享同一入轨逻辑，均追加到时间线末尾。对同一路径的快速重复触发合并为一次导入；文件移走、导入失败或处理中切换工程时终止本次入轨，不产生无效片段或跨工程写入。 |
| M6 | 入轨后切到「编辑」，播放、暂停或拖动播放头。 | 通过现有编辑预览播放真实项目，可以看到刚加入的片段和工程的实际剪辑结果。首版在「编辑」模式完成项目预览；卡片缩略图和来源转录用于在「媒体」模式选片。 |

## 二、代码位置与接口

### 1. 新增模块

放在 `src/components/ai-edition/media-workspace/`。按职责拆分工作区容器、卡片列表、详情面板、缩略图/时长懒加载以及统一入轨协调逻辑，新增样式限制在工作区目录内。搜索词、排序方式、来源切换（录制目录 / 当前项目）、当前浏览目录和选中卡片属于界面状态；项目素材、显示名、转录与时间线继续由现有工程状态管理。文案提供简体中文与英文（沿用现有 i18n 或独立双语文案模块，确保 `npm run i18n:check` 通过）。

### 2. 复用入口和接线

| 环节 | 现有入口 | 接入方式 |
| --- | --- | --- |
| 媒体页挂载 | `NewEditorShell` 的 `media` 分支和 `MediaStage` | 在媒体分支挂载工作区，保留已有「导入媒体」外部文件/静帧导入与项目素材转录逻辑。 [编辑器外壳](../src/components/ai-edition/NewEditorShell.tsx) · [媒体页](../src/components/ai-edition/v4/MediaStage.tsx) |
| 录制目录浏览与安全放行 | `window.electronAPI.getRecordingsDir`、主进程媒体批准白名单（`approveFilePath` / `isPathAllowed`）、`mediaLinksRegistry` | 用已有接口读取初始录制目录；主进程新增专用浏览目录选择与目录扫描 IPC。主进程维护已批准的浏览目录（初始含当前 `RECORDINGS_DIR`，原生对话框选择新目录时加入），拒绝渲染端传入任意未批准路径；扫描仅读顶层常规视频文件，结合 `.session.json` 的 `webcamVideoPath`、`mediaLinksRegistry` 和 `*-webcam.*` 命名规则过滤摄像头配套视频，并对返回的主录屏调用 `approveFilePath` 放行读取。 [桌面接口](../electron/preload.ts) · [录制文件访问](../electron/ipc/handlers.ts) · [配套关联表](../electron/media/mediaLinksRegistry.ts) |
| 缩略图与时长懒加载 | 渲染端 `<video>` / `<canvas>` 与现有 `toFileUrl` | 目录扫描优先立即返回文件系统与 `.session.json` 元数据（路径、规范化路径、文件名、大小、录制时间）；缩略图与视频时长在渲染端按可见区（`IntersectionObserver`）懒加载、限制并发（如 2–3 路）并按路径+修改时间+大小缓存。切换目录或卸载时取消未完成任务并释放资源，失败时优雅回退占位。 |
| 导入、显示名和转录 | `useProjectStore.addAsset`、`saveDocument` 和 `useTranscriptionStore.request` | 真实录屏沿用 `addAsset` 链路，由现有流程自动关联摄像头与光标配套数据；重命名通过读取最新 store 文档更新对应 `asset.label` 并调用 `saveDocument` 持久化（带历史记录）。导入与改名在异步返回前校验当前 `projectId` 未变化。 [工程状态](../src/lib/ai-edition/store/projectStore.ts) · [转录状态](../src/lib/ai-edition/store/transcriptionStore.ts) |
| 入轨和拖放 | `handleDropAsset(assetId)` 和 `V4Timeline.onDropAsset` | 已导入项目素材继续使用 `application/x-axcut-asset`；目录条目使用独立 MIME（如 `application/x-axcut-recording-path`）。`V4Timeline` 投放区补齐目录条目的接收回调，统一交由入轨协调器处理：规范化路径查重 →（未导入时按路径合并并发 `addAsset`）→ 校验 `projectId` → 调用 `handleDropAsset(assetId)`。 [编辑器外壳](../src/components/ai-edition/NewEditorShell.tsx) · [时间线](../src/components/ai-edition/v4/V4Timeline.tsx) |
| 项目播放 | `Preview`、编辑器的播放控制和时间线 | 沿用现有「编辑」模式进入工程预览，用同一项目检查播放、定位及入轨结果。 [项目预览](../src/components/ai-edition/Preview.tsx) |

## 三、验收

1. **M1、M2（目录扫描、过滤、筛选与懒加载）。** 打开含 MP4、WebM、`-webcam` 摄像头配套文件、`.session.json` 和 `.cursor.json` 的测试目录，只给录屏主视频建卡，真实录制时间优先取自 `.session.json` 并按日期正确分组。切换目录、取消原生选择保留原目录、按名称搜索、切换新旧排序均生效；空目录与目录不可读有明确反馈；视频缩略图与时长可渐进显示且元数据缺失时正常占位。打开录制设置确认原录制保存位置未被改动；未打开工程时浏览正常，触发导入/入轨有明确提示；「当前项目」下仍可通过「导入媒体」导入外部视频或静帧。
2. **M3、M4（详情导入、转录与显示名）。** 打开未导入录屏的详情，先单独「导入到项目」（不入轨），确认自动/手动触发转录、可修改项目词表与重选语言重跑，且转录状态归属正确素材。未导入卡片不提供重命名；对已导入素材编辑显示名后，在「录制目录」「当前项目」、详情与时间线同步更新，重开工程保留新名称，原磁盘文件留在原路径且文件名不变。
3. **M5（统一入轨与并发保护）。** 从目录卡片用「＋」添加一条录屏，再拖一条录屏到下方时间线，确认卡片展示「已在时间线」标识，每次成功动作只产生一个对应片段，同一已导入录屏再次添加复用原 `assetId` 不产生重复素材。快速连续触发同一未导入录屏时只发起一次导入。文件移走、导入失败或处理中切换工程时，时间线不出现无效片段或跨工程写入。
4. **M6（编辑预览与回归）。** 切到编辑模式播放并定位到新片段，撤销一次入轨，再重开项目核对素材和时间线状态。补齐关键单元测试（主进程目录扫描/过滤/权限校验、前端并发入轨与切工程保护）及隔离环境的桌面端到端验收脚本，并确认 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npm run lint`、`npm run i18n:check` 与相关测试通过。

## 四、首版实现与验收记录

- 新增模块放在 [`media-workspace/`](../src/components/ai-edition/media-workspace/)，主进程目录扫描、配套文件过滤和目录白名单逻辑放在 [`recordingLibrary.ts`](../electron/media/recordingLibrary.ts)，通过 [`handlers.ts`](../electron/ipc/handlers.ts) 与 [`preload.ts`](../electron/preload.ts) 暴露专用浏览 IPC（`media-workspace:choose-directory`、`media-workspace:list-directory`）。
- [`NewEditorShell.tsx`](../src/components/ai-edition/NewEditorShell.tsx) 在 `media` 分支挂载 `MediaWorkspace`，并与 [`V4Timeline.tsx`](../src/components/ai-edition/v4/V4Timeline.tsx) 共用同一套入轨协调器（`createRecordingIngestCoordinator`），覆盖路径规范化查重、同路径并发去重、切工程防跨写，以及已导入素材 `ASSET_MIME` 与目录条目 `RECORDING_PATH_MIME` 双拖放接线。
- 单测覆盖主进程扫描与权限校验（`recordingLibrary.test.ts`）、入轨协调与辅助工具（`recordingIngest.test.ts`）、组件交互（`MediaWorkspace.test.tsx`）以及文档写入审计（`documentWriteAudit.test.ts`）。
- [桌面验收脚本](scripts/check-media-workspace.mjs) 在隔离的临时配置下端到端验证了 M1–M6：主录屏扫描与摄像头/会话伴随文件过滤、搜索与新旧排序、切换/取消浏览目录且不影响录制保存目录、详情单独导入与项目内显示名重命名（磁盘原文件不变）、卡片「＋」与拖放时间线入轨及复加去重、切入编辑模式与撤销。

在 Fork 根目录运行以下命令可复验。

```sh
npm run build-vite
node lky_development/scripts/check-media-workspace.mjs
```

---

## 五、方案 A 收口迭代（P0：项目优先与消除心智冲突）

首版上线后，实际使用暴露出两个心智冲突：① 媒体页默认落在全局「录制目录」，导致“上（当前项目顶栏）— 中（全局录屏目录）— 下（当前项目时间线）”割裂；② 在全局「录制目录」卡片上出现 `✎` 重命名按钮，容易让用户误以为在改全局录屏文件名（实际只改当前项目内 `asset.label`）。

本迭代仅收口 `src/components/ai-edition/media-workspace/` 及配套文案/验收，**完全沿用 OpenScreen 现有视觉风格与 `MediaWorkspace.module.css` 主题变量**（明暗主题自适应、Lucide 图标、原生 Dialog/Tooltip），不引入原型静态浅色样式，不改动主进程 IPC 协议。交互逻辑参考 [方案 A 原型](prototype-openscreen/index.html)。

### 1. 增量用户行为

| 编号 | 行为 | 预期结果 |
| --- | --- | --- |
| M7 | 打开「媒体」模式，在「本项目素材」与「本机录屏库」两个视角之间切换。 | • 存在已打开项目时，默认选中第一个 Tab **`本项目素材 (N)`**（无打开项目时回退到 **`本机录屏库 (M)`**）。<br>• 两个 Tab 均显示实时数量徽标，标题区与副标题随视角切换清晰说明归属：「本项目素材」展示当前项目名称与已入轨统计，右上角提供「从录屏库挑选」（一键切到次 Tab）与原有「导入媒体」；「本机录屏库」展示目录路径与「全局共享原料仓」说明，右上角保留「切换目录」。<br>• 「本项目素材」为空时展示空态引导按钮，一键跳转「本机录屏库」。 |
| M8 | 在两个视角下执行重命名、导入、入轨与移出操作。 | • **「本机录屏库」视角彻底移除卡片上的 `✎` 重命名入口**（且不允许双击改名），只保留明确动作：未导入显示「导入」+「＋ 入轨」，已导入未入轨显示「＋ 入轨」，已入轨显示「＋」。<br>• **仅在「本项目素材」视角卡片（`✎` 按钮 / 双击标题）及已导入素材的右侧详情面板内**允许修改当前项目的素材备注名（`asset.label`）；重命名弹窗明确展示当前项目名与磁盘原文件名，提示“仅在当前项目生效，不改原文件名”。<br>• 「本项目素材」中**尚未进入时间线**的素材支持「从本项目移出」（从 `document.assets` 移除，**不删除**磁盘原文件与伴随文件）；已在时间线上的素材先提示从时间线移除。 |
| M9 | 辨识录屏卡片内容与多素材的时间线顺序。 | • 卡片标题采用分层展示：在「本项目素材」优先显示自定义备注名（`asset.label`），未手动命名且文件名为默认 `recording-<时间戳>.*` 时，主标题友好展示人类可读录制时间（如 `09:13 录屏` / `Today 09:13 Recording`），原始文件名始终作为次行小字保留（外部导入的非时间戳文件名则直接展示文件名）；在「本机录屏库」主标题展示可读录制时间/原文件名，若当前项目已为其设置备注名，在次行附带轻量提示。<br>• 卡片清晰区分三态：**未加入**（普通边框）→ **已在本项目（未上轨）**（状态标）→ **已在时间线**（高亮边框 + 缩略图左上角与元信息区同步显示 `#1` / `#2` 顺序编号；同一素材在时间线出现多次时显示 `#1、#3`），随时间线增删或拖拽重排实时更新。 |

### 2. 代码范围与复用约束

| 模块 | 复用与修改方式 |
| --- | --- |
| `mediaWorkspaceTypes.ts` | 扩展 `MediaWorkspaceItem` 增加 `timelineIndices: number[]`（1-based 片段位置列表）与 `readableTitle` 推导纯函数（仅格式化 `recording-<13位时间戳>` 形态，普通外部文件名原样保留）；新增 `withoutUnreferencedAsset(doc, assetId)` 纯函数供移出未入轨素材使用。 |
| `MediaWorkspace.tsx` | 默认 `scope` 改为有打开项目时优先 `"project"`；按 `scope` 渲染清晰的视角标题、计数与右上角动作；接入「移出未入轨素材」（走 `saveDocument(..., { history: true })`，支持 `Cmd+Z` 撤销）。样式全部复用现有 CSS 变量（`--surface`、`--fg-1`、`--fg-2`、`--accent`、`--border`）。 |
| `MediaCard.tsx` | 接收 `scope` 参数：在 `"folder"` 视角下**不渲染** `Pencil` 重命名按钮与双击改名，改为「导入」+「＋ 入轨」明确操作；缩略图左上角复用 `durationBadge` 同风格渲染 `#1` 顺序角标；三态徽标与次行原文件名遵循原生暗/亮双主题对比度。 |
| `MediaDetailPanel.tsx` | 仅当 `item.asset` 存在时显示「修改备注名」入口（复用现有重命名弹窗），未导入时继续展示「仅导入本项目」与「＋ 添加到时间线」双入口。 |
| `mediaWorkspaceCopy.ts` | 对齐中文/英文双语新文案（`本项目素材` / `本机录屏库`、`素材备注名`、`已在时间线 · #1`、`移出本项目` 等）。 |

### 3. P0 增量验收条目

1. **默认视角与 Tab 切换（M7）**：打开含素材的项目进入「媒体」，默认落在「本项目素材 (N)」；新建空项目进入「媒体」展示空态引导且点击后切到「本机录屏库 (M)」；无打开项目时直接展示「本机录屏库」。
2. **重命名边界收敛（M8）**：切到「本机录屏库」，核对任意卡片（无论是否已导入）均不存在 `✎` 重命名按钮；切回「本项目素材」，`✎` 正常打开备注名弹窗且修改后同步更新卡片、详情和时间线，磁盘原文件不变；对未上轨素材执行「从本项目移出」后从当前项目消失、本机录屏库原文件仍在，且 `Cmd+Z` 可撤销移出。
3. **可读标题与 `#1/#2` 实时联动（M9）**：导入两条 `recording-<时间戳>.mp4` 并依次入轨，卡片分别显示 `#1` 与 `#2`；在底部 `V4Timeline` 调换顺序或删除第 1 段，卡片角标与状态立即同步更新；外部自定义文件名的视频保留原名不被误格式化。
4. **原生视觉与双主题回归**：在亮色与暗色主题下核对卡片、角标、按钮和详情面板样式与 `EditorShellV4` 一致；运行 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npm run lint`、`npm run i18n:check`、更新后的 `MediaWorkspace.test.tsx` 与 `node lky_development/scripts/check-media-workspace.mjs` 全部通过。

### 4. P0 实现与验收记录

- 已在 [`mediaWorkspaceTypes.ts`](../src/components/ai-edition/media-workspace/mediaWorkspaceTypes.ts)、[`mediaWorkspaceCopy.ts`](../src/components/ai-edition/media-workspace/mediaWorkspaceCopy.ts)、[`MediaCard.tsx`](../src/components/ai-edition/media-workspace/MediaCard.tsx)、[`MediaDetailPanel.tsx`](../src/components/ai-edition/media-workspace/MediaDetailPanel.tsx)、[`MediaWorkspace.tsx`](../src/components/ai-edition/media-workspace/MediaWorkspace.tsx) 与 [`MediaWorkspace.module.css`](../src/components/ai-edition/media-workspace/MediaWorkspace.module.css) 完成收口，样式全部沿用 OpenScreen 原生 CSS 变量与 Lucide 图标，并在 [`documentWriteAudit.test.ts`](../src/lib/ai-edition/store/documentWriteAudit.test.ts) 登记了 `handleRemoveFromProject` 历史写入。
- 已通过 `npx tsc --noEmit`、`npx tsc -p tsconfig.test.json --noEmit`、`npm run lint`、`npm run i18n:check`、相关 Vitest 单测（4 个测试文件 45 条用例全过），以及 `npm run build-vite && node lky_development/scripts/check-media-workspace.mjs`（`M1–M9` 桌面端到端全过）。


