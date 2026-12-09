# 右侧 AI 剪辑交接 spec

在编辑模式的右侧工具栏内将「AI 剪辑」作为统一检查器入口接入，让用户基于当前工程状态、剪辑目标和 OpenScreen MCP 真实业务能力，生成一份可直接核对并粘贴给任意已连接 OpenScreen MCP 的 AI 助手（Codex / Antigravity / Claude Code）的任务文本。视觉规范与交互以 [HTML 原型](prototype-openscreen/index.html) 和 [预览图](prototype-openscreen/ai-preview.png) 为准，完全复用 OpenScreen V4 原生设计语言。

## 一、用户行为

| 编号 | 行为 | 预期结果 |
| --- | --- | --- |
| A1 | 在「编辑」模式点击右侧工具栏底部的「AI 剪辑」（`Sparkles` 图标）。 | AI 按钮与其他检查器按钮及「编辑片段」铅笔共处同一个右侧工具栏大框（相同 `38×38` 尺寸、悬停态与薄荷绿选中态），与其余面板互斥高亮；再次点击或点击头部收起按钮 `›` 收起面板；在时间线选中区域时自动切换为区域属性面板。切换工程后草稿与上下文自动重置。 |
| A2 | 查看顶部工程摘要卡。 | 仅展示当前工程名、`MCP` 标记、单行可展开的 `.openscreen` 工程文件路径以及动态能力徽标（入轨/素材段数、转录状态、光标轨迹、摄像头、工程术语词库），不再堆叠原始 `.mp4` 路径列表。未打开工程时提示先打开工程。 |
| A3 | 填写剪辑目标并按需组合 MCP 业务动作。 | 「本次要做」按 OpenScreen MCP 真实能力分为 3 组共 10 项：剪辑与镜头（口播粗剪与节奏、智能缩放特写、摄像头布局切换、隐私打码与标注）、字幕/章节与外观（转录与字幕校对、底部章节进度条、画幅与外观包装、多语字幕翻译）、音频与交付（音频响度与混音、导出成片与清单）。无摄像头轨道的工程自动禁用「摄像头布局切换」。勾选涉及外部文件交付的动作（多语字幕翻译 / 导出成片与清单）时显示可选「选择目录」；留空时提示 AI 写出前先确认保存路径与规格。 |
| A4 | 点击「预览任务」或「复制任务」。 | 预览弹窗与剪贴板共用同一份结构化任务文本：通过 `projectId` 与 `.openscreen` 只读定位路径（明确禁止直接改写工程文件，所有编辑一律走 MCP）路由；若工程已配置 `vocabulary` 术语词库则自动带入；核心目标优先级高于默认动作文案；默认要求先 `getCurrentDocument` 与 `createCheckpoint`，剪后用 `getContactSheet` / `getBeforeAfter`（涉及音频时结合 `getAudioReport`）做自检。「底部章节进度条」明确走 `addEffect`（WGSL 着色器 + 透明底章节 PNG + `ctx.time` 进度高亮 + 字幕 `insetY` 防遮挡）。复制失败时自动打开预览并保留完整文本供手动复制。 |
| A5 | 将任务粘贴到已连接 OpenScreen MCP 的 AI 助手执行。 | AI 助手按 `projectId` 实时编辑当前打开工程（每步支持桌面撤销）或按 `.openscreen` 索引只读素材信息；字幕校对结合词库用 `setWordText` 修正错词而不剪音频；底部章节进度条通过 `addEffect` 实时预览并与导出成片一致。 |

## 二、代码位置与接口

### 1. 模块边界

- `src/components/ai-edition/ai-edit-handoff/`：维护面板组件（`AiEditHandoffPane.tsx`）、结构化任务生成（`buildHandoffTask.ts`）、中英文文案与 MCP 能力定义（`handoffCopy.ts`）、原生 Token 局部样式（`AiEditHandoffPane.module.css`）及单元测试（`buildHandoffTask.test.ts`）。
- 视觉与颜色全部复用 `src/styles/design-tokens.css` 的 `--accent`、`--accent-on`、`--accent-soft`、`--surface-*`、`--border*`、`--fg*` token，不再写死独立深绿色或覆写检查器宽度与背景。

### 2. 复用入口和接线

| 环节 | 现有入口 | 接入方式 |
| --- | --- | --- |
| 右侧工具栏与检查器 | `FloatingInspector` | 将 `"ai"` 并入 `Facet` 联合类型；按钮放入 `.facetRail` 末尾，共享同一套展开/收起/互斥高亮与 `.inspector` 面板容器。 [右侧检查器](../src/components/ai-edition/v4/FloatingInspector.tsx) · [编辑器外壳](../src/components/ai-edition/NewEditorShell.tsx) |
| 工程上下文与能力感知 | `useProjectStore`、`useHasRecordedCursor`、工程路径 IPC | 读取当前工程标题、`projectId`、时间线片段概览、转录状态、摄像头轨道、光标轨迹、`project.vocabulary` 术语库，以及 `.openscreen` 绝对路径。 [工程状态](../src/lib/ai-edition/store/projectStore.ts) · [桌面入口](../electron/ipc/handlers.ts) |
| 交付目录 | 系统目录选择窗口 | 仅在勾选「多语字幕翻译」或「导出成片与清单」时展示可选目录选择与清除；留空不阻塞预览与复制。 |
| 复制任务 | `window.electronAPI.copyToClipboard` | 复用桌面剪贴板写入接口，失败回退到只读预览弹窗。 |
| 执行、着色器与导出 | OpenScreen MCP 全部文档/媒体/字幕/着色器工具 | 任务覆盖粗剪、缩放、布局、标注打码、词库与字幕校对（`setVocabulary` / `setWordText` / `setCaptionSettings`）、底部章节进度条（`addEffect` + `effect.image`）、画幅外观、多语翻译（`putCaptionTranslation` / `exportCaptions`）、音频报告（`getAudioReport`）、视觉自检（`getContactSheet` / `getBeforeAfter`）与成片导出（`exportVideo` / `exportAudio`）。 [MCP 架构](../technical-documentation/architecture/mcp-server.md) · [着色器契约](../electron/mcp/effects-contract.ts) |

## 三、验收

1. **A1、A2（UI 统一与工程卡精简）。** 对照 [预览图](prototype-openscreen/ai-preview.png) 核对右侧 7 图标工具栏共处同一容器、互斥选中态、头部字号与薄荷绿主色；确认顶部工程卡只展示工程名、可展开 `.openscreen` 路径与能力徽标，无原始 `.mp4` 路径堆叠。
2. **A3（MCP 能力分组与动态状态）。** 验证只填目标、只选动作、两者都空三种校验状态；验证无摄像头工程自动禁用「摄像头布局切换」；验证勾选「多语字幕翻译」或「导出成片与清单」时才显示交付目录选择与清除。
3. **A4（任务文本与预览弹窗）。** 核对任务文本包含 `projectId`、`.openscreen` 只读路径、工程术语库（如有）、核心目标优先声明、`createCheckpoint` 与视觉/音频自检要求，且不包含原始 `.mp4` 路径列表；核对「底部章节进度条」包含 `addEffect` + `ctx.time` + `insetY` + `getFrames` 要求；验证复制成功与失败回退。
4. **A5（MCP 联调）。** 将任务粘贴到已连接的 AI 助手，验证 `getCurrentDocument`、`createCheckpoint`、在线编辑与桌面撤销、字幕校对/翻译导出及成片导出。

## 四、测试与复验命令

```sh
npx tsc --noEmit
npx tsc -p tsconfig.test.json --noEmit
npm run lint
npx vitest --run src/components/ai-edition/ai-edit-handoff/buildHandoffTask.test.ts src/components/ai-edition/v4/FloatingInspector.test.tsx
```

完整桌面端验收脚本（需先构建渲染端）：

```sh
npm run build-vite
node lky_development/scripts/check-ai-edit-handoff.mjs
```
