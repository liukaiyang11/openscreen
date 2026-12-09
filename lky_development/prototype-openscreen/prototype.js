"use strict";

const get = (id) => document.getElementById(id);

const folders = [
	"~/Library/Application Support/openscreen/recordings",
	"~/Movies/OpenScreen 录制备份",
];

// 全局录屏库（recordings/ 里的原始素材，跨项目共享）
const recordings = [
	{
		id: "mcp",
		folder: 0,
		file: "recording-1796647618066.mp4",
		date: "2026-12-09",
		time: "09:13",
		seconds: 104,
		mb: 146,
		hasWebcam: true,
		theme: "t1",
		screen: "OpenScreen MCP",
		headline: "MCP & Skills 核心讲解",
		action: "OpenScreen MCP",
	},
	{
		id: "cli",
		folder: 0,
		file: "recording-1796647510280.mp4",
		date: "2026-12-09",
		time: "09:05",
		seconds: 72,
		mb: 92,
		hasWebcam: true,
		theme: "t2",
		screen: "Terminal · CLI",
		headline: "CLI 命令行实操演示",
		action: "Run command",
	},
	{
		id: "plugin",
		folder: 0,
		file: "recording-1796126370257.mp4",
		date: "2026-12-08",
		time: "20:01",
		seconds: 58,
		mb: 75,
		hasWebcam: true,
		theme: "t3",
		screen: "Plugin System",
		headline: "插件体系与工作流",
		action: "Install plugin",
	},
	{
		id: "captions",
		folder: 0,
		file: "recording-1796200730729.mp4",
		date: "2026-12-08",
		time: "16:39",
		seconds: 42,
		mb: 88,
		hasWebcam: true,
		theme: "t4",
		screen: "Captions",
		headline: "字幕识别与英文翻译",
		action: "English SRT",
	},
	{
		id: "zoom",
		folder: 0,
		file: "recording-1796278733672.mp4",
		date: "2026-12-07",
		time: "14:19",
		seconds: 38,
		mb: 51,
		hasWebcam: false,
		theme: "t5",
		screen: "Canvas",
		headline: "关键操作自动缩放",
		action: "Auto zoom",
	},
	{
		id: "old",
		folder: 1,
		file: "recording-1795605456458.mp4",
		date: "2026-11-30",
		time: "19:18",
		seconds: 121,
		mb: 165,
		hasWebcam: false,
		theme: "t6",
		screen: "Archive",
		headline: "早期录屏流程备份",
		action: "Backup take",
	},
];

// 多个独立项目（每个项目 = 1 个 .openscreen 文件，独立管理自己的素材集合、备注名、时间线顺序）
const projects = [
	{
		id: "proj_73e2340f",
		title: "MCP_skills_CLI_讲解",
		updatedAt: "今天 09:20",
		assetIds: ["mcp", "cli", "plugin"],
		assetLabels: {
			mcp: "01_MCP 核心概念讲解",
			cli: "02_CLI 实操演示",
			plugin: "03_插件机制补充（备选）",
		},
		clips: ["mcp", "cli"],
	},
	{
		id: "proj_13904bc5",
		title: "MCP_skills_插件讲解",
		updatedAt: "昨天 18:45",
		assetIds: ["plugin", "captions"],
		assetLabels: {
			plugin: "插件安装与目录说明",
			captions: "双语字幕导出演示",
		},
		clips: ["plugin"],
	},
	{
		id: "proj_ac11aa6d",
		title: "未命名项目 12/09 09:12",
		updatedAt: "今天 09:12",
		assetIds: ["zoom"],
		assetLabels: {},
		clips: ["zoom"],
	},
];

const titlesByDate = {
	"2026-12-09": "今天",
	"2026-12-08": "昨天",
};

const tasks = {
	trim: "口播粗剪与节奏：基于转录定位重说、口误、语气词与无效等待，用非破坏性裁剪（removeWords / addTrims）收紧节奏，对较长等待过程可配合变速（addSpeed）加速，保留关键操作及结果画面。",
	zoom: "智能缩放特写：结合录屏点击与光标轨迹（addAutoZooms / getCursorTrack / addZooms），在需要看清界面细节的操作处添加缩放，避免遮挡操作结果或出现硬切跳变。",
	layout:
		"摄像头布局切换：结合画面内容与讲解节奏，在画中画、分屏、仅屏幕或全屏摄像头之间做自然切换（addLayoutChange），避免摄像头遮挡核心演示区域。",
	annotate:
		"隐私打码与标注：先抽帧检查画面（getContactSheet / getFrames），对邮箱、Token、密码或隐私窗口添加模糊/马赛克遮罩，并在重点步骤补充文字提示或指示箭头（addAnnotation）。",
	captions:
		"转录与字幕校对：复用或运行本地转录（transcribe），先按核心目标里的专有名词配置词库（setVocabulary），逐段校对错别字（setWordText）并确认画面字幕样式与剪后时间对齐（setCaptionSettings）。",
	chapterBar:
		"底部章节进度条：根据剪后成片内容与实际播放时间划分章节，生成与成片同宽的透明底章节标题与分隔线 PNG，再通过 addEffect（WGSL shader + image()，用 ctx.time 按比例高亮播放进度与当前章节）叠加到全片底部；如同时开启画面字幕，适当提高字幕 insetY 避免与章节条重叠，并用 getFrames 抽帧核对排版与高亮位置。",
	look: "画幅与外观包装：按核心目标调整画幅比例（如 16:9 横屏 / 9:16 竖屏）、背景壁纸、圆角边框或套用风格预设（listStylePresets / applyStylePreset / setEditorSettings）。",
	translate:
		"多语字幕翻译：按核心目标指定的语言（若未指定请先向我确认目标语言，或默认英文），使用 getCaptionTranslationUnits 与 putCaptionTranslation 建立翻译层，按需导出对应语言 SRT。",
	audio:
		"音频响度与混音：调用 getAudioReport 检查整体响度、峰值与异常静音段，按需调整音量增益或配音/BGM 平衡与淡入淡出。",
	export:
		"导出成片与交付清单：按核心目标要求的画幅、清晰度与产物类型导出视频/音频（exportVideo / exportAudio）或交付 Markdown 章节清单；未指定交付目录或规格时，写出前先向我确认。",
};

const demoChapters = [
	{ title: "项目与录屏库解耦", weight: 22 },
	{ title: "多素材排轨与转录", weight: 28 },
	{ title: "MCP 自动粗剪演示", weight: 30 },
	{ title: "自检与成片导出", weight: 20 },
];

const sourceSamples = {
	mcp: [
		"这一段先讲清楚 OpenScreen 的项目和录屏库是怎么分开存的：recordings 目录放原始录屏，projects 目录放 .openscreen 工程。",
		"我们在项目里可以放多段素材，并且按时间线顺序排好，后面交给 OpenScreen MCP 就能直接按顺序做粗剪和加字幕。",
	],
	cli: [
		"接下来切到终端，演示如何用 CLI 和 MCP 把几段录屏串起来做自动化处理。",
		"注意这里保留终端输出结果的停留时间，让观众看清楚命令执行后的反馈。",
	],
	plugin: ["补充讲一下插件系统的加载顺序，以及如何把常用的剪辑提示词封装成可复用的工作流。"],
};

const chatThreads = [
	{
		title: "Conversation 1",
		draft: "",
		messages: [
			{ speaker: "你", text: "按当前时间线顺序粗剪重复口播，保留每一步关键操作和结果画面。" },
			{
				speaker: "OpenScreen",
				text: "已读取当前项目时间线（2 个片段），我会先核对转录文本并建立检查点。",
			},
		],
	},
];

let activeProjectId = projects[0].id;
let isDirty = false;
let folderIndex = 0;
// 方案 A：默认落在「本项目素材」，以当前项目为主视角
let scope = "project";
let selectedId = "mcp";
let sourceAssetId = null;
const sourceJobs = new Set();
const readyTranscripts = new Set(["mcp", "cli", "plugin", "captions", "zoom"]);
let chatOpen = false;
let activeChat = 0;
let renamingAssetId = null;
let playback = 0;
let playbackTimer;
let toastTimer;
let mockRecordCounter = 1;

function make(tag, className, content) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (content !== undefined && content !== null && content !== "") node.textContent = content;
	return node;
}

function currentProject() {
	return projects.find((p) => p.id === activeProjectId) || projects[0];
}

function byId(id) {
	return recordings.find((r) => r.id === id);
}

function formatTime(seconds) {
	return [Math.floor(seconds / 60), seconds % 60]
		.map((part) => String(part).padStart(2, "0"))
		.join(":");
}

// 人类可读的默认录屏标题（告别 recording-1796...mp4 机器时间戳）
function humanRecordingName(rec) {
	const dayPrefix = titlesByDate[rec.date] || rec.date.slice(5);
	return dayPrefix + " " + rec.time + " 录屏";
}

// 在当前项目里显示的素材名称（优先本项目备注名，否则人类可读时间名）
function displayNameInProject(rec, project = currentProject()) {
	if (!rec) return "";
	return project.assetLabels[rec.id] || humanRecordingName(rec);
}

// 返回该素材在当前项目时间线中出现的位置编号数组（1-based），如 [1] 或 [1, 3]
function clipPositions(assetId, project = currentProject()) {
	const positions = [];
	project.clips.forEach((cid, idx) => {
		if (cid === assetId) positions.push(idx + 1);
	});
	return positions;
}

function formatPositionsLabel(positions) {
	if (!positions.length) return "";
	if (positions.length === 1) return "已在时间线 · #" + positions[0];
	return "已在时间线 · " + positions.map((n) => "#" + n).join("、");
}

function button(className, label, symbol, action) {
	const element = make("button", className, symbol);
	element.type = "button";
	element.setAttribute("aria-label", label);
	element.title = label;
	element.addEventListener("click", action);
	return element;
}

function screenArt(rec) {
	const art = make("div", "art " + rec.theme);
	const screen = make("div", "screen");
	const toolbar = make("div", "screen-toolbar");
	toolbar.append(make("i"), make("i"), make("i"), make("span", "", rec.screen));
	const shell = make("div", "screen-shell");
	const nav = make("div", "screen-nav");
	nav.append(make("i"), make("i"), make("i"), make("i"), make("i"));
	const content = make("div", "screen-content");
	content.append(
		make("b", "", rec.headline),
		make("i"),
		make("i"),
		make("i"),
		make("em", "", rec.action),
	);
	shell.append(nav, content);
	screen.append(toolbar, shell);
	art.append(screen);
	art.setAttribute("aria-hidden", "true");
	return art;
}

/* =========================
   Topbar & Project Switcher
   ========================= */
let activeInspector = "ai";
let projectPathExpanded = false;

function projectFilePath(proj) {
	return "~/Library/Application Support/openscreen/projects/" + proj.id + ".openscreen";
}

function renderProjectHeader() {
	const proj = currentProject();
	get("topProjectTitle").textContent = proj.title;
	get("timelineProjectName").textContent = proj.title;
	get("previewCaptionText").textContent = "项目预览 · " + proj.title;
	get("handoffProjectTitle").textContent = proj.title;

	const pathBtn = get("toggleProjectPath");
	const fullPath = projectFilePath(proj);
	pathBtn.setAttribute("aria-expanded", String(projectPathExpanded));
	get("handoffProjectFile").textContent = projectPathExpanded ? fullPath : proj.id + ".openscreen";

	const usedAssets = (proj.clips.length ? proj.clips : proj.assetIds)
		.map((cid) => byId(cid))
		.filter(Boolean);
	const hasWebcam = usedAssets.some((rec) => rec.hasWebcam);
	const allTranscribed =
		usedAssets.length > 0 && usedAssets.every((rec) => readyTranscripts.has(rec.id));

	const badges = [
		{
			text: proj.clips.length ? proj.clips.length + " 段入轨" : proj.assetIds.length + " 段素材",
			ready: proj.clips.length > 0,
		},
		{ text: allTranscribed ? "已有转录" : "待转录", ready: allTranscribed },
		{ text: "含光标轨迹", ready: true },
		...(hasWebcam ? [{ text: "含摄像头", ready: true }] : []),
	];
	get("handoffCapabilities").replaceChildren(
		...badges.map(({ text, ready }) =>
			make("span", "context-badge" + (ready ? " is-ready" : ""), text),
		),
	);

	const layoutLabel = get("actionLayoutLabel");
	const layoutInput = layoutLabel.querySelector("input");
	layoutLabel.dataset.disabled = String(!hasWebcam);
	layoutInput.disabled = !hasWebcam;
	if (!hasWebcam) layoutInput.checked = false;
	layoutLabel.title = hasWebcam
		? "按内容动态切换画中画、分屏或全屏镜头"
		: "当前项目素材无摄像头轨道，此项不可用";

	const list = get("projectMenuList");
	list.replaceChildren(
		...projects.map((p) => {
			const item = make("button", "project-menu-item");
			item.type = "button";
			item.role = "menuitem";
			item.setAttribute("aria-current", String(p.id === proj.id));
			item.addEventListener("click", () => switchProject(p.id));

			const main = make("div", "project-menu-item-main");
			main.append(make("span", "project-menu-item-title", p.title));
			const meta = make("span", "project-menu-item-meta");
			meta.append(
				make("span", "", p.assetIds.length + " 个素材 · " + p.clips.length + " 段入轨"),
				make("span", "", p.updatedAt),
				make("code", "", p.id),
			);
			main.append(meta);
			item.append(main);
			if (p.id === proj.id) {
				item.append(make("span", "project-menu-item-tag", "当前打开"));
			}
			return item;
		}),
	);
}

function setAppMenuOpen(open) {
	get("appMenu").hidden = !open;
	get("appMenuBtn").setAttribute("aria-expanded", String(open));
}

function setProjectMenuOpen(open) {
	get("projectMenu").hidden = !open;
	get("projectSwitcherBtn").setAttribute("aria-expanded", String(open));
}

function renderSaveDot() {
	const dot = get("saveDot");
	dot.dataset.dirty = String(isDirty);
	dot.title = isDirty
		? "有未保存更改（可按 ⌘S 或在 OpenScreen 菜单点击「保存项目」）"
		: "项目已保存";
}

function markDirty() {
	isDirty = true;
	renderSaveDot();
}

function saveCurrentProject() {
	setAppMenuOpen(false);
	const proj = currentProject();
	isDirty = false;
	proj.updatedAt = "刚刚";
	renderSaveDot();
	renderProjectHeader();
	showStatus("已保存项目「" + proj.title + "」（写入 " + proj.id + ".openscreen）");
}

function renderOpenProjectDialog() {
	const current = currentProject();
	const list = get("openProjectList");
	list.replaceChildren(
		...projects.map((p) => {
			const row = make("div", "open-project-row");
			row.dataset.active = String(p.id === current.id);

			const main = make("div", "open-project-row-main");
			const titleLine = make("div", "open-project-row-title");
			titleLine.append(make("span", "", p.title));
			if (p.id === current.id) {
				titleLine.append(make("span", "project-menu-item-tag", "当前打开"));
			}
			const meta = make("div", "open-project-row-meta");
			meta.append(
				make("span", "", p.assetIds.length + " 个素材 · " + p.clips.length + " 段入轨"),
				make("span", "", p.updatedAt),
				make("code", "", p.id + ".openscreen"),
			);
			main.append(titleLine, meta);

			const actions = make("div", "open-project-row-actions");
			if (p.id !== current.id) {
				actions.append(
					button("button primary", "打开项目 " + p.title, "打开", () => {
						get("openProjectDialog").close();
						switchProject(p.id);
					}),
				);
			}
			if (projects.length > 1) {
				actions.append(
					button("button", "删除项目 " + p.title + "（保留本机录屏原文件）", "删除", () => {
						const idx = projects.findIndex((item) => item.id === p.id);
						if (idx === -1) return;
						projects.splice(idx, 1);
						if (activeProjectId === p.id) {
							activeProjectId = projects[0].id;
							selectedId = projects[0].clips[0] || projects[0].assetIds[0] || recordings[0].id;
							sourceAssetId = null;
						}
						renderAll();
						renderOpenProjectDialog();
						showStatus("已删除项目「" + p.title + "」（recordings/ 中的原始录屏已保留）");
					}),
				);
			}

			row.append(main, actions);
			return row;
		}),
	);
}

function openProjectDialog() {
	setAppMenuOpen(false);
	setProjectMenuOpen(false);
	renderOpenProjectDialog();
	get("openProjectDialog").showModal();
}

function switchProject(projectId) {
	if (projectId === activeProjectId) {
		setProjectMenuOpen(false);
		return;
	}
	activeProjectId = projectId;
	isDirty = false;
	const proj = currentProject();
	selectedId = proj.clips[0] || proj.assetIds[0] || recordings[0].id;
	if (sourceAssetId && scope === "project" && !proj.assetIds.includes(sourceAssetId)) {
		sourceAssetId = null;
	}
	setProjectMenuOpen(false);
	renderAll();
	showStatus("已切换至项目「" + proj.title + "」（素材备注名与时间线均独立隔离）");
}

/* =========================
   Media Header & Scope Tabs
   ========================= */
function renderMediaHeading() {
	const proj = currentProject();
	const isProjectView = scope === "project";
	const inTimelineUniqueCount = new Set(proj.clips).size;
	const folderRecordings = recordings.filter((r) => r.folder === folderIndex);

	get("projectScope").setAttribute("aria-pressed", String(isProjectView));
	get("folderScope").setAttribute("aria-pressed", String(!isProjectView));
	get("projectScopeCount").textContent = String(proj.assetIds.length);
	get("folderScopeCount").textContent = String(folderRecordings.length);

	get("libraryTitle").textContent = isProjectView ? "本项目素材" : "本机录屏库";
	const pill = get("scopePill");
	pill.textContent = isProjectView
		? "当前项目专属 · 可改素材备注名"
		: "全局共享原料仓 · 仅挑选加入";
	pill.classList.toggle("global", !isProjectView);

	get("projectSubline").hidden = !isProjectView;
	get("folderSubline").hidden = isProjectView;
	get("projectSummaryLine").textContent =
		"当前项目「" +
		proj.title +
		"」共包含 " +
		proj.assetIds.length +
		" 个素材（其中 " +
		inTimelineUniqueCount +
		" 个已上时间线，共 " +
		proj.clips.length +
		" 个片段）";

	get("pickFromLibraryBtn").hidden = !isProjectView;
	get("importExternalBtn").hidden = !isProjectView;
	get("chooseFolder").hidden = isProjectView;
}

/* =========================
   Media Cards (Strict Plan A Separation)
   ========================= */
function renderCard(rec) {
	const proj = currentProject();
	const isProjectView = scope === "project";
	const inProject = proj.assetIds.includes(rec.id);
	const positions = clipPositions(rec.id, proj);
	const inTimeline = positions.length > 0;
	const customLabel = proj.assetLabels[rec.id];

	const card = make("article", "media-card");
	card.dataset.id = rec.id;
	card.dataset.state = inTimeline ? "timeline" : inProject ? "imported" : "library";
	card.draggable = true;
	card.setAttribute("aria-current", String(rec.id === selectedId));
	card.addEventListener("dragstart", (event) => {
		event.dataTransfer.setData("application/x-openscreen-demo", rec.id);
		event.dataTransfer.effectAllowed = "copy";
	});
	card.addEventListener("click", (event) => {
		if (event.target.closest("button")) return;
		openSource(rec.id);
	});

	// Thumbnail
	const thumb = make("div", "thumbnail");
	thumb.tabIndex = 0;
	thumb.setAttribute("role", "button");
	thumb.setAttribute("aria-label", "查看 " + displayNameInProject(rec, proj) + " 详情与转录");
	thumb.setAttribute("aria-controls", "sourcePanel");
	thumb.setAttribute("aria-expanded", String(rec.id === sourceAssetId));
	thumb.addEventListener("keydown", (event) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		openSource(rec.id);
	});
	thumb.append(screenArt(rec), make("code", "duration", formatTime(rec.seconds)));
	if (inTimeline) {
		thumb.append(make("span", "thumb-order-badge", positions.map((n) => "#" + n).join(" / ")));
	}
	if (rec.hasWebcam) {
		thumb.append(make("span", "thumb-cam-badge", "含摄像头"));
	}

	// Metadata
	const metadata = make("div", "media-text");
	// Tab 1（本项目素材）显示本项目备注名；Tab 2（本机录屏库）显示人类可读录屏时间名（若当前项目有备注则在次行提示）
	const primaryTitle = isProjectView ? displayNameInProject(rec, proj) : humanRecordingName(rec);
	const name = make("h3", "media-name" + (isProjectView ? " editable" : ""), primaryTitle);
	if (isProjectView) {
		name.title = primaryTitle + " · 双击修改本项目备注名";
		let nameClick;
		name.addEventListener("click", (event) => {
			event.stopPropagation();
			clearTimeout(nameClick);
			if (event.detail === 1) {
				nameClick = setTimeout(() => {
					if (name.isConnected) openRenameAsset(rec.id, false);
				}, 280);
			}
		});
		name.addEventListener("dblclick", (event) => {
			event.stopPropagation();
			clearTimeout(nameClick);
			openRenameAsset(rec.id, true);
		});
	} else {
		name.title = rec.file + "（原始录屏文件，不会在全局库中修改单项目备注名）";
	}

	// 原始磁盘文件名始终可见（小字副标题），建立清晰认知
	const rawSub = make(
		"div",
		"media-raw-sub",
		!isProjectView && customLabel ? "本项目备注：" + customLabel + " · " + rec.file : rec.file,
	);
	rawSub.title = rec.file;

	const details = make("div", "media-meta");
	details.append(make("time", "time", rec.time), make("span", "", rec.mb + " MB"));

	if (inTimeline) {
		const chip = make("span", "status-chip is-timeline");
		chip.append(make("i", "dot"), document.createTextNode(formatPositionsLabel(positions)));
		details.append(chip);
	} else if (inProject) {
		const chip = make("span", "status-chip is-imported");
		chip.append(make("i", "dot"), document.createTextNode("已在本项目（未上轨）"));
		details.append(chip);
	}

	metadata.append(name, rawSub, details);

	// Actions: strictly different between Tab 1 (Project) and Tab 2 (Global Library)!
	const actions = make("div", "card-actions");
	if (isProjectView) {
		// Tab 1（本项目素材）：有 ✎ 修改本项目备注名 + ＋ 添加到时间线 + （未入轨时可移出本项目）
		actions.append(
			button("icon-button", "修改本项目备注名（不改磁盘原文件）", "✎", () =>
				openRenameAsset(rec.id, true),
			),
			button("icon-button", "添加到时间线末尾", "＋", () => addClip(rec.id)),
		);
		if (!inTimeline) {
			actions.append(
				button("icon-button danger", "从本项目移除（不删除本机原文件）", "×", () =>
					removeAssetFromProject(rec.id),
				),
			);
		}
	} else {
		// Tab 2（本机录屏库）：绝不放 ✎ 铅笔！只提供「导入」/「＋ 入轨」挑选操作
		if (!inProject) {
			actions.append(
				button("pill-action", "仅导入到当前项目，先看转录不上轨", "导入", () => importOnly(rec.id)),
				button("pill-action primary", "导入并添加到当前项目时间线", "＋ 入轨", () =>
					addClip(rec.id),
				),
			);
		} else if (!inTimeline) {
			actions.append(
				button("pill-action primary", "添加到当前项目时间线", "＋ 入轨", () => addClip(rec.id)),
			);
		} else {
			actions.append(
				button("pill-action", "再添加一段到当前项目时间线", "＋ 再加", () => addClip(rec.id)),
			);
		}
	}

	const body = make("div", "media-card-body");
	body.append(metadata, actions);
	card.append(thumb, body);
	return card;
}

function renderGallery() {
	const proj = currentProject();
	const query = get("search").value.trim().toLowerCase();
	const compareDirection = get("sort").value === "newest" ? -1 : 1;

	const baseList =
		scope === "project"
			? recordings.filter((r) => proj.assetIds.includes(r.id))
			: recordings.filter((r) => r.folder === folderIndex);

	const visible = baseList
		.filter((rec) => {
			if (!query) return true;
			const haystack = [
				rec.file,
				humanRecordingName(rec),
				proj.assetLabels[rec.id] || "",
				rec.headline,
			]
				.join(" ")
				.toLowerCase();
			return haystack.includes(query);
		})
		.sort((a, b) => compareDirection * (a.date + a.time).localeCompare(b.date + b.time));

	const gallery = get("gallery");
	gallery.replaceChildren();

	if (!visible.length) {
		const emptyBox = make("div", "empty");
		if (query) {
			emptyBox.append(make("p", "", "没有匹配的素材。"));
		} else if (scope === "project") {
			emptyBox.append(
				make("p", "", "当前项目「" + proj.title + "」还没有导入任何素材。"),
				button("button primary", "去本机录屏库挑选素材", "去「本机录屏库」挑选录屏 →", () =>
					setScope("folder"),
				),
			);
		} else {
			emptyBox.append(make("p", "", "当前录屏目录还没有视频。"));
		}
		gallery.append(emptyBox);
		return;
	}

	for (const date of new Set(visible.map((rec) => rec.date))) {
		const day = make("section", "day");
		const dayHeading = make("div", "day-heading");
		dayHeading.append(
			make("h2", "", titlesByDate[date] || date),
			make("small", "", titlesByDate[date] ? date : ""),
		);
		const grid = make("div", "grid");
		grid.append(...visible.filter((rec) => rec.date === date).map(renderCard));
		day.append(dayHeading, grid);
		gallery.append(day);
	}
}

/* =========================
   Timeline (with live #1/#2 reordering)
   ========================= */
function renderTimeline() {
	const proj = currentProject();
	const list = get("clipList");
	list.replaceChildren();

	const totalSec = proj.clips.reduce((acc, cid) => acc + (byId(cid)?.seconds || 0), 0);
	get("clipCount").textContent = proj.clips.length + " 个片段 · 总时长 " + formatTime(totalSec);

	for (const [index, cid] of proj.clips.entries()) {
		const rec = byId(cid);
		if (!rec) continue;
		const label = displayNameInProject(rec, proj);
		const item = make("div", "clip");

		const labelWrap = make("div", "clip-label-wrap");
		labelWrap.append(
			make("span", "clip-index", "#" + (index + 1)),
			make("span", "clip-name", label + " · " + formatTime(rec.seconds)),
		);
		labelWrap.title = "#" + (index + 1) + " " + label + "（原文件：" + rec.file + "）";

		const tools = make("div", "clip-tools");
		const moveLeft = button("", "把片段 #" + (index + 1) + " 往前移", "←", () =>
			moveClip(index, -1),
		);
		moveLeft.disabled = index === 0;
		const moveRight = button("", "把片段 #" + (index + 1) + " 往后移", "→", () =>
			moveClip(index, 1),
		);
		moveRight.disabled = index === proj.clips.length - 1;
		const removeBtn = button("", "从时间线移除片段 #" + (index + 1), "×", () => {
			proj.clips.splice(index, 1);
			renderAll();
			showStatus("已从时间线移除片段（素材仍保留在「本项目素材」中）");
		});

		tools.append(moveLeft, moveRight, removeBtn);
		item.append(labelWrap, tools);
		list.append(item);
	}

	if (!proj.clips.length) {
		list.append(
			make(
				"div",
				"clip empty-track",
				"暂无片段 — 从「本项目素材」或「本机录屏库」拖入素材，或点卡片「＋」",
			),
		);
	}
}

function moveClip(index, delta) {
	const proj = currentProject();
	const target = index + delta;
	if (target < 0 || target >= proj.clips.length) return;
	const [moved] = proj.clips.splice(index, 1);
	proj.clips.splice(target, 0, moved);
	renderAll();
	showStatus("已调整时间线顺序：#" + (target + 1) + " " + displayNameInProject(byId(moved), proj));
}

/* =========================
   Source Detail Drawer
   ========================= */
function selectAsset(id) {
	if (id === selectedId) return;
	selectedId = id;
	for (const card of get("gallery").querySelectorAll(".media-card")) {
		card.setAttribute("aria-current", String(card.dataset.id === id));
	}
	renderPreview();
}

function renderSource() {
	const proj = currentProject();
	const rec = byId(sourceAssetId);
	const panel = get("sourcePanel");
	panel.hidden = !rec;

	for (const card of get("gallery").querySelectorAll(".media-card")) {
		card
			.querySelector(".thumbnail")
			.setAttribute("aria-expanded", String(card.dataset.id === sourceAssetId));
	}
	if (!rec) return;

	const inProject = proj.assetIds.includes(rec.id);
	const positions = clipPositions(rec.id, proj);
	const inTimeline = positions.length > 0;
	const running = sourceJobs.has(rec.id);
	const ready = readyTranscripts.has(rec.id);

	get("sourceName").textContent = inProject
		? displayNameInProject(rec, proj)
		: humanRecordingName(rec);
	get("sourceRawFile").textContent = rec.file;
	// 只有已导入当前项目的素材，详情里才提供「修改本项目备注名」的铅笔
	get("sourceRenameBtn").hidden = !inProject;

	const badges = get("sourceBadges");
	badges.replaceChildren();
	if (inTimeline) {
		badges.append(make("span", "badge-green", formatPositionsLabel(positions)));
	} else if (inProject) {
		badges.append(make("span", "badge-blue", "已在本项目（未上轨）"));
	} else {
		badges.append(make("span", "", "未加入当前项目"));
	}
	badges.append(make("span", "", formatTime(rec.seconds) + " · " + rec.mb + " MB"));
	if (rec.hasWebcam) {
		badges.append(make("span", "", "含摄像头 webcam.webm"));
	}

	get("sourceAdd").textContent = inTimeline ? "＋ 再添加一段到时间线" : "＋ 添加到当前项目时间线";
	get("sourceImportOnly").hidden = inProject;
	get("sourceUnimportedNotice").hidden = inProject;
	get("sourceTranscriptSection").hidden = !inProject;

	if (inProject) {
		get("sourceStatus").textContent = running
			? "正在生成示例转录…"
			: ready
				? "转录已就绪"
				: "尚未转录";
		get("sourceStatus").classList.toggle("ready", ready && !running);
		get("sourceDetected").textContent = ready && !running ? "检测到的语言：中文" : "";
		get("sourceRegenerate").disabled = running;
		const lines = sourceSamples[rec.id] || [
			"这段录制对应原文件 " +
				rec.file +
				"，当前在项目中的备注名为「" +
				displayNameInProject(rec, proj) +
				"」。先确认口播与画面内容，再排入时间线交给 MCP 剪辑。",
		];
		const content = ready ? lines : ["点击重新生成，查看示例转录文本。"];
		get("sourceText").replaceChildren(...content.map((line) => make("p", "", line)));
	}
}

function openSource(id) {
	const wasClosed = sourceAssetId === null;
	sourceAssetId = id;
	selectAsset(id);
	renderSource();
	if (wasClosed && window.matchMedia("(max-width: 720px)").matches) {
		get("sourcePanel").scrollIntoView({ block: "nearest" });
	}
}

function closeSource(restoreFocus = false) {
	const card = get("gallery").querySelector(
		'.media-card[data-id="' + sourceAssetId + '"] .thumbnail',
	);
	sourceAssetId = null;
	renderSource();
	if (restoreFocus) card?.focus({ preventScroll: true });
}

function regenerateSource() {
	const id = sourceAssetId;
	if (!id || sourceJobs.has(id)) return;
	const language = get("sourceLanguage").selectedOptions[0].textContent;
	sourceJobs.add(id);
	renderSource();
	setTimeout(() => {
		sourceJobs.delete(id);
		readyTranscripts.add(id);
		if (sourceAssetId === id) {
			renderSource();
			showStatus("已模拟重新转录（" + language + "）");
		}
	}, 550);
}

/* =========================
   Project Asset Mutations
   ========================= */
function importOnly(id) {
	const proj = currentProject();
	const rec = byId(id);
	if (!rec) return;
	if (!proj.assetIds.includes(id)) {
		proj.assetIds.push(id);
		markDirty();
	}
	selectAsset(id);
	renderAll();
	showStatus(
		"已将「" +
			humanRecordingName(rec) +
			"」导入当前项目（未上时间线），可在「本项目素材」中备注名称和查看转录",
	);
}

function addClip(id) {
	const proj = currentProject();
	const rec = byId(id);
	if (!rec) return;
	if (!proj.assetIds.includes(id)) {
		proj.assetIds.push(id);
	}
	proj.clips.push(id);
	markDirty();
	selectAsset(id);
	renderAll();
	get("clipList").scrollLeft = get("clipList").scrollWidth;
	showStatus(
		"已将「" + displayNameInProject(rec, proj) + "」添加到时间线第 #" + proj.clips.length + " 段",
	);
}

function removeAssetFromProject(id) {
	const proj = currentProject();
	if (proj.clips.includes(id)) {
		showStatus("请先从下方时间线移除该片段，再移出本项目");
		return;
	}
	proj.assetIds = proj.assetIds.filter((aid) => aid !== id);
	delete proj.assetLabels[id];
	if (sourceAssetId === id) sourceAssetId = null;
	markDirty();
	renderAll();
	showStatus("已从当前项目移出（本机录屏库里的原文件不受影响）");
}

/* =========================
   Rename Asset (Project-Local) & Project
   ========================= */
function openRenameAsset(id, openDialog) {
	if (!openDialog) {
		openSource(id);
		return;
	}
	const proj = currentProject();
	const rec = byId(id);
	if (!rec || !proj.assetIds.includes(id)) return;
	renamingAssetId = id;
	const field = get("renameValue");
	field.setCustomValidity("");
	field.value = displayNameInProject(rec, proj);
	get("renameProjectScopeLabel").textContent = proj.title;
	get("renameRawFileHint").textContent = rec.file;
	get("renameDialog").showModal();
	field.select();
}

function openRenameProject() {
	setAppMenuOpen(false);
	setProjectMenuOpen(false);
	const proj = currentProject();
	const field = get("renameProjectValue");
	field.setCustomValidity("");
	field.value = proj.title;
	get("renameProjectFileHint").textContent = proj.id + ".openscreen";
	get("renameProjectDialog").showModal();
	field.select();
}

function openNewProject() {
	setAppMenuOpen(false);
	setProjectMenuOpen(false);
	if (get("openProjectDialog").open) get("openProjectDialog").close();
	const now = new Date();
	const pad = (n) => String(n).padStart(2, "0");
	const defaultTitle =
		"未命名项目 " +
		pad(now.getMonth() + 1) +
		"/" +
		pad(now.getDate()) +
		" " +
		pad(now.getHours()) +
		":" +
		pad(now.getMinutes());
	const field = get("newProjectValue");
	field.setCustomValidity("");
	field.value = defaultTitle;
	get("newProjectDialog").showModal();
	field.select();
}

function openRecordDialog() {
	const proj = currentProject();
	get("recordTargetProject1").textContent = proj.title;
	get("recordNoteValue").value = "";
	get("recordDialog").showModal();
}

/* =========================
   Preview, Modes, Chat, MCP Task
   ========================= */
function currentPreviewDuration() {
	const proj = currentProject();
	const rec = byId(selectedId) || byId(proj.clips[0]) || byId(proj.assetIds[0]) || recordings[0];
	return rec ? rec.seconds : 100;
}

function isChapterBarEnabled() {
	const input = document.querySelector('input[name="action"][value="chapterBar"]');
	return Boolean(input && input.checked);
}

function updateChapterBarOverlay() {
	const overlay = document.querySelector("#videoPreview .chapter-bar-overlay");
	if (!overlay) return;
	const total = Math.max(1, currentPreviewDuration());
	const ratio = Math.min(1, Math.max(0, (playback || 26) / total));
	const progress = overlay.querySelector(".chapter-bar-progress");
	if (progress) progress.style.width = (ratio * 100).toFixed(1) + "%";
	let acc = 0;
	const segs = overlay.querySelectorAll(".chapter-bar-seg");
	demoChapters.forEach((chapter, idx) => {
		const start = acc / 100;
		acc += chapter.weight;
		const end = acc / 100;
		const seg = segs[idx];
		if (seg)
			seg.classList.toggle(
				"is-active",
				ratio >= start && (ratio < end || idx === demoChapters.length - 1),
			);
	});
}

function buildChapterBarOverlay() {
	const bar = make("div", "chapter-bar-overlay");
	bar.setAttribute("aria-hidden", "true");
	bar.append(make("div", "chapter-bar-progress"));
	demoChapters.forEach((chapter) => {
		const seg = make("span", "chapter-bar-seg", chapter.title);
		seg.style.flex = String(chapter.weight);
		bar.append(seg);
	});
	return bar;
}

function updatePlayback() {
	get("playbackTime").textContent = formatTime(playback);
	updateChapterBarOverlay();
}

function stopPlayback() {
	clearInterval(playbackTimer);
	playbackTimer = undefined;
	get("play").textContent = "▶";
	get("play").setAttribute("aria-label", "播放示例进度");
}

function renderPreview() {
	const proj = currentProject();
	const rec = byId(selectedId) || byId(proj.clips[0]) || byId(proj.assetIds[0]) || recordings[0];
	if (!rec) return;
	const nodes = [screenArt(rec)];
	if (isChapterBarEnabled()) nodes.push(buildChapterBarOverlay());
	get("videoPreview").replaceChildren(...nodes);
	get("playbackTotal").textContent = formatTime(rec.seconds);
	playback = 0;
	stopPlayback();
	updatePlayback();
}

function setMode(mode) {
	const mediaActive = mode === "media";
	get("mediaView").hidden = !mediaActive;
	get("editView").hidden = mediaActive;
	get("mediaTab").setAttribute("aria-pressed", String(mediaActive));
	get("editTab").setAttribute("aria-pressed", String(!mediaActive));
	get("toggleChat").hidden = mediaActive;
	get("timelineHint").textContent = mediaActive
		? "可用片段上的 ← / → 调整顺序，或从上方拖入素材"
		: "成片顺序同步给编辑预览与 OpenScreen MCP";
	if (mediaActive) stopPlayback();
}

function setScope(nextScope) {
	scope = nextScope;
	const proj = currentProject();
	if (sourceAssetId && scope === "project" && !proj.assetIds.includes(sourceAssetId)) {
		sourceAssetId = null;
	}
	renderAll();
}

function toggleChat(force) {
	chatOpen = force ?? !chatOpen;
	get("chatPanel").hidden = !chatOpen;
	get("toggleChat").setAttribute("aria-pressed", String(chatOpen));
}

function setChatHistory(open) {
	get("chatHistoryList").hidden = !open;
	get("chatHistory").setAttribute("aria-expanded", String(open));
}

function renderChat() {
	const thread = chatThreads[activeChat];
	get("chatTitle").textContent = thread.title;
	get("chatDraft").value = thread.draft;
	get("chatSend").disabled = !thread.draft.trim();
	const log = get("chatMessages");
	log.replaceChildren(
		...thread.messages.map(({ speaker, text }) => {
			const turn = make("div", "chat-turn" + (speaker === "你" ? " user-turn" : ""));
			turn.append(make("b", "", speaker), make("p", "", text));
			return turn;
		}),
	);
	log.scrollTop = log.scrollHeight;
	get("chatHistoryList").replaceChildren(
		...chatThreads.map(({ title }, index) => {
			const item = button("button", "打开 " + title, title, () => {
				activeChat = index;
				renderChat();
				setChatHistory(false);
			});
			item.setAttribute("aria-current", String(index === activeChat));
			return item;
		}),
	);
}

function setInspector(panel) {
	activeInspector = panel;
	const aiActive = panel === "ai";
	const settingsActive = panel === "settings";
	get("aiPanel").hidden = !aiActive;
	get("settingsPanel").hidden = !settingsActive;
	get("showAI").setAttribute("aria-pressed", String(aiActive));
	get("showSettings").setAttribute("aria-pressed", String(settingsActive));
}

function toggleInspector(panel) {
	setInspector(activeInspector === panel ? null : panel);
}

function renderFolder() {
	get("activeFolder").textContent = folders[folderIndex] + "/";
}

function showStatus(message) {
	const status = get("status");
	clearTimeout(toastTimer);
	status.textContent = message;
	toastTimer = setTimeout(() => {
		status.textContent = "";
	}, 3600);
}

function buildTask() {
	const proj = currentProject();
	const goal = get("goal").value.trim();
	const selectedTasks = Array.from(
		document.querySelectorAll("input[name=action]:checked:not(:disabled)"),
		(input) => input.value,
	);
	if (!goal && !selectedTasks.length) {
		get("goal").focus();
		showStatus("请填写剪辑目标或勾选处理项");
		return "";
	}
	const clipOverview = proj.clips.length
		? proj.clips
				.map((cid, index) => {
					const rec = byId(cid);
					return (
						"#" +
						(index + 1) +
						" " +
						displayNameInProject(rec, proj) +
						"（" +
						formatTime(rec.seconds) +
						"）"
					);
				})
				.join(" → ")
		: "当前时间线尚无片段";

	const sections = [
		[
			"请通过 OpenScreen MCP 处理以下工程：",
			"- 工程名称：" + proj.title,
			"- projectId：" + proj.id,
			"- 工程文件（仅作只读定位或索引原始素材路径用，编辑一律通过 MCP 执行，切勿直接改写该文件）：" +
				JSON.stringify(projectFilePath(proj)),
			"- 当前时间线概览：" + clipOverview,
		].join("\n"),
	];

	if (goal) {
		sections.push("## 核心目标（优先级最高，如与下方默认动作冲突以本节为准）\n" + goal);
	}

	if (selectedTasks.length) {
		sections.push(
			"## 本次执行的业务动作\n" +
				selectedTasks.map((key, index) => index + 1 + ". " + tasks[key]).join("\n"),
		);
	}

	const checks = [
		"- 先调用 getCurrentDocument 确认当前工程、素材与时间线状态；开始任何修改前先创建检查点（createCheckpoint）。",
		"- 修改完成后，调用 getContactSheet 或 getBeforeAfter 抽检关键帧，确认画面、缩放、字幕与遮罩无明显异常。" +
			(selectedTasks.includes("audio") ? "同时结合 getAudioReport 核对响度与静音段。" : ""),
	];
	if (selectedTasks.includes("export") || selectedTasks.includes("translate")) {
		checks.push("- 若涉及向本机写出文件且未指定目录或规格，写出前请先向我确认保存路径与导出参数。");
	}
	checks.push("- 完成后简述主要改动、自检结果、实际产出路径以及未能完成的事项。");
	sections.push("## 执行与验收规范\n" + checks.join("\n"));

	return sections.join("\n\n");
}

function showTask(text) {
	const box = get("taskText");
	box.value = text;
	if (!get("taskDialog").open) get("taskDialog").showModal();
	box.scrollTop = 0;
}

async function copyTask(text) {
	if (!text) return;
	const dialog = get("taskDialog");
	const copiedMsg = "任务已复制，粘贴到已连接 OpenScreen MCP 的 AI 助手即可";
	if (location.protocol === "file:") {
		showTask(text);
		get("taskText").select();
		if (document.execCommand("copy")) {
			dialog.close();
			showStatus(copiedMsg);
			return;
		}
		showStatus("任务文本已选中，可手动复制");
		return;
	}
	try {
		await navigator.clipboard.writeText(text);
		if (dialog.open) dialog.close();
		showStatus(copiedMsg);
	} catch {
		showTask(text);
		get("taskText").focus();
		get("taskText").select();
		showStatus("任务文本已选中，可手动复制");
	}
}

function renderAll() {
	renderProjectHeader();
	renderSaveDot();
	renderFolder();
	renderMediaHeading();
	renderGallery();
	renderTimeline();
	renderSource();
	renderPreview();
}

/* =========================
   Event Bindings
   ========================= */
get("appMenuBtn").addEventListener("click", (event) => {
	event.stopPropagation();
	setProjectMenuOpen(false);
	setAppMenuOpen(get("appMenu").hidden);
});
get("appNewProject").addEventListener("click", openNewProject);
get("appOpenProject").addEventListener("click", openProjectDialog);
get("appSaveProject").addEventListener("click", saveCurrentProject);

get("projectSwitcherBtn").addEventListener("click", (event) => {
	event.stopPropagation();
	setAppMenuOpen(false);
	setProjectMenuOpen(get("projectMenu").hidden);
});
document.addEventListener("click", (event) => {
	if (!event.target.closest(".project-switcher-wrap")) {
		setProjectMenuOpen(false);
	}
	if (!event.target.closest(".brand-menu-wrap")) {
		setAppMenuOpen(false);
	}
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape") {
		setAppMenuOpen(false);
		setProjectMenuOpen(false);
	}
	if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
		const key = event.key.toLowerCase();
		if (key === "s") {
			event.preventDefault();
			saveCurrentProject();
		} else if (key === "o") {
			event.preventDefault();
			openProjectDialog();
		} else if (key === "n") {
			event.preventDefault();
			openNewProject();
		}
	}
});
get("renameProjectBtn").addEventListener("click", openRenameProject);
get("menuOpenProjectBtn").addEventListener("click", openProjectDialog);
get("newProjectBtn").addEventListener("click", openNewProject);
get("openDialogNewBtn").addEventListener("click", openNewProject);

get("mediaTab").addEventListener("click", () => setMode("media"));
get("editTab").addEventListener("click", () => setMode("edit"));
get("recordTab").addEventListener("click", openRecordDialog);

get("projectScope").addEventListener("click", () => setScope("project"));
get("folderScope").addEventListener("click", () => setScope("folder"));
get("pickFromLibraryBtn").addEventListener("click", () => setScope("folder"));
get("importExternalBtn").addEventListener("click", () => {
	showStatus("演示：正式版会打开系统文件选择器导入外部 MP4/MOV/图片到当前项目");
});

get("showAI").addEventListener("click", () => toggleInspector("ai"));
get("showSettings").addEventListener("click", () => toggleInspector("settings"));
get("collapseAI").addEventListener("click", () => setInspector(null));
get("collapseSettings").addEventListener("click", () => setInspector(null));
get("toggleProjectPath").addEventListener("click", () => {
	projectPathExpanded = !projectPathExpanded;
	renderProjectHeader();
});
document
	.querySelector('input[name="action"][value="chapterBar"]')
	.addEventListener("change", () => {
		renderPreview();
	});
get("closeSource").addEventListener("click", () => closeSource(true));
get("sourceRenameBtn").addEventListener("click", () => openRenameAsset(sourceAssetId, true));
get("sourceAdd").addEventListener("click", () => addClip(sourceAssetId));
get("sourceImportOnly").addEventListener("click", () => importOnly(sourceAssetId));
get("sourceRegenerate").addEventListener("click", regenerateSource);

get("toggleChat").addEventListener("click", () => toggleChat());
get("chatHistory").addEventListener("click", () => setChatHistory(get("chatHistoryList").hidden));
get("chatNew").addEventListener("click", () => {
	chatThreads.push({ title: "Conversation " + (chatThreads.length + 1), draft: "", messages: [] });
	activeChat = chatThreads.length - 1;
	renderChat();
	setChatHistory(false);
	get("chatDraft").focus();
});
get("chatDraft").addEventListener("input", (event) => {
	chatThreads[activeChat].draft = event.target.value;
	get("chatSend").disabled = !event.target.value.trim();
});
get("chatForm").addEventListener("submit", (event) => {
	event.preventDefault();
	const thread = chatThreads[activeChat];
	if (!thread.draft.trim()) return;
	thread.messages.push(
		{ speaker: "你", text: thread.draft.trim() },
		{
			speaker: "OpenScreen",
			text: "这是内置聊天的示例回复。正式应用会按当前项目的时间线与转录直接执行。",
		},
	);
	thread.draft = "";
	renderChat();
});

get("search").addEventListener("input", renderGallery);
get("sort").addEventListener("change", renderGallery);

get("chooseFolder").addEventListener("click", () => {
	const options = folders.map((folder, index) => {
		const label = make("label", "folder-option");
		const radio = document.createElement("input");
		radio.type = "radio";
		radio.name = "folder";
		radio.value = String(index);
		radio.checked = folderIndex === index;
		label.append(radio, make("code", "", folder + "/"));
		return label;
	});
	get("folderOptions").replaceChildren(...options);
	get("folderDialog").showModal();
});
get("folderForm").addEventListener("submit", (event) => {
	event.preventDefault();
	folderIndex = Number(new FormData(event.target).get("folder"));
	get("search").value = "";
	setScope("folder");
	get("folderDialog").close();
	showStatus("已切换本机录屏目录");
});

get("renameForm").addEventListener("submit", (event) => {
	event.preventDefault();
	const field = get("renameValue");
	const nextName = field.value.trim();
	if (!nextName) {
		field.setCustomValidity("请输入素材备注名");
		field.reportValidity();
		return;
	}
	const proj = currentProject();
	proj.assetLabels[renamingAssetId] = nextName;
	markDirty();
	get("renameDialog").close();
	renderAll();
	showStatus("已更新当前项目的素材备注名（磁盘原文件未改名，其他项目不受影响）");
});
get("renameValue").addEventListener("input", (event) => event.target.setCustomValidity(""));

get("renameProjectForm").addEventListener("submit", (event) => {
	event.preventDefault();
	const field = get("renameProjectValue");
	const nextTitle = field.value.trim();
	if (!nextTitle) {
		field.setCustomValidity("请输入项目名称");
		field.reportValidity();
		return;
	}
	currentProject().title = nextTitle;
	markDirty();
	get("renameProjectDialog").close();
	renderAll();
	showStatus("已重命名项目为「" + nextTitle + "」（.openscreen 磁盘文件名保持不变）");
});
get("renameProjectValue").addEventListener("input", (event) => event.target.setCustomValidity(""));

get("newProjectForm").addEventListener("submit", (event) => {
	event.preventDefault();
	const field = get("newProjectValue");
	const title = field.value.trim();
	if (!title) {
		field.setCustomValidity("请输入项目名称");
		field.reportValidity();
		return;
	}
	const newId = "proj_" + Math.random().toString(16).slice(2, 10);
	projects.unshift({
		id: newId,
		title,
		updatedAt: "刚刚",
		assetIds: [],
		assetLabels: {},
		clips: [],
	});
	activeProjectId = newId;
	isDirty = false;
	sourceAssetId = null;
	scope = "project";
	get("newProjectDialog").close();
	renderAll();
	showStatus("已创建新项目「" + title + "」，现在可从「本机录屏库」挑选素材加入");
});
get("newProjectValue").addEventListener("input", (event) => event.target.setCustomValidity(""));

get("recordForm").addEventListener("submit", (event) => {
	event.preventDefault();
	const proj = currentProject();
	const dest = new FormData(event.target).get("recordDest");
	const note = get("recordNoteValue").value.trim();
	const now = new Date();
	const pad = (n) => String(n).padStart(2, "0");
	const newRecId = "rec_new_" + mockRecordCounter++;
	const stamp = Date.now();
	const timeStr = pad(now.getHours()) + ":" + pad(now.getMinutes());
	const newRec = {
		id: newRecId,
		folder: 0,
		file: "recording-" + stamp + ".mp4",
		date: "2026-12-09",
		time: timeStr,
		seconds: 46,
		mb: 64,
		hasWebcam: true,
		theme: ["t1", "t2", "t3", "t4", "t5", "t6"][mockRecordCounter % 6],
		screen: "New Recording",
		headline: note || "项目内补录片段",
		action: "Recorded",
	};
	recordings.unshift(newRec);
	readyTranscripts.add(newRecId);

	if (dest === "timeline" || dest === "project") {
		proj.assetIds.push(newRecId);
		if (note) proj.assetLabels[newRecId] = note;
		if (dest === "timeline") {
			proj.clips.push(newRecId);
		}
		scope = "project";
	} else {
		scope = "folder";
	}

	selectedId = newRecId;
	get("recordDialog").close();
	setMode("media");
	renderAll();

	if (dest === "timeline") {
		showStatus(
			"新录屏已存入录屏库，并直接追加到「" +
				proj.title +
				"」时间线 #" +
				proj.clips.length +
				"（未新建项目）",
		);
	} else if (dest === "project") {
		showStatus("新录屏已存入录屏库并加入「" + proj.title + "」素材仓（未上轨，未新建项目）");
	} else {
		showStatus("新录屏已仅存入「本机录屏库」，当前项目未受影响");
	}
});

for (const closeButton of document.querySelectorAll("[data-close]")) {
	closeButton.addEventListener("click", () => closeButton.closest("dialog").close());
}

get("play").addEventListener("click", () => {
	if (playbackTimer) {
		stopPlayback();
		return;
	}
	const proj = currentProject();
	const rec = byId(selectedId) || byId(proj.clips[0]) || recordings[0];
	const duration = rec ? rec.seconds : 60;
	if (playback === duration) playback = 0;
	updatePlayback();
	get("play").textContent = "Ⅱ";
	get("play").setAttribute("aria-label", "暂停示例进度");
	playbackTimer = setInterval(() => {
		playback++;
		updatePlayback();
		if (playback === duration) stopPlayback();
	}, 1000);
});

const timeline = get("timeline");
timeline.addEventListener("dragover", (event) => {
	if (!event.dataTransfer.types.includes("application/x-openscreen-demo")) return;
	event.preventDefault();
	timeline.classList.add("drag-over");
	event.dataTransfer.dropEffect = "copy";
});
timeline.addEventListener("dragleave", (event) => {
	if (!timeline.contains(event.relatedTarget)) timeline.classList.remove("drag-over");
});
timeline.addEventListener("drop", (event) => {
	event.preventDefault();
	timeline.classList.remove("drag-over");
	addClip(event.dataTransfer.getData("application/x-openscreen-demo"));
});

get("previewTask").addEventListener("click", () => {
	const text = buildTask();
	if (text) showTask(text);
});
get("copyTask").addEventListener("click", () => copyTask(buildTask()));
get("copyPreview").addEventListener("click", () => copyTask(get("taskText").value));

renderAll();
renderChat();
setInspector(location.hash === "#ai" ? "ai" : "settings");
if (location.hash === "#ai") setMode("edit");
