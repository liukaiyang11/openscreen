// Run after "npm run build-vite", from the OpenScreen checkout or any cwd.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { _electron as electron, expect } from "@playwright/test";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";

const root = fileURLToPath(new URL("../../", import.meta.url));
const scratch = await realpath(await mkdtemp(path.join(tmpdir(), "openscreen-handoff-")));
const userData = path.join(scratch, "profile");
const recordings = path.join(userData, "recordings");
const deliveryFolder = path.join(scratch, "本期 成片");
const source = path.join(recordings, "演示 录屏.webm");

async function localPort() {
	const server = createServer();
	await new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", resolve);
	});
	const { port } = server.address();
	await new Promise((resolve, reject) =>
		server.close((error) => (error ? reject(error) : resolve())),
	);
	return port;
}

async function native(page, action, payload) {
	const response = await page.evaluate(
		({ action, payload }) =>
			window.electronAPI.invokeNativeBridge({
				requestId: crypto.randomUUID(),
				domain: "aiEdition",
				action,
				payload,
			}),
		{ action, payload },
	);
	assert(response.ok, response.error?.message);
	assert.notEqual(response.data.success, false, response.data.error);
	return response.data;
}

async function call(client, name, args) {
	const result = await client.callTool({ name, arguments: args });
	const text = result.content.map((part) => part.text ?? "").join("\n");
	assert(!result.isError, `${name} failed: ${text}`);
	return JSON.parse(text);
}

async function openProject(editor, title) {
	await editor.getByRole("button", { name: "OpenScreen", exact: true }).click();
	await editor.getByRole("menuitem", { name: "Open project" }).click();
	await editor.getByRole("dialog").getByText(title, { exact: true }).click();
}

let app;
let client;
let startupErrors = "";
try {
	await mkdir(recordings, { recursive: true });
	await mkdir(deliveryFolder);
	await copyFile(path.join(root, "tests/fixtures/sample.webm"), source);
	await writeFile(
		`${source}.cursor.json`,
		JSON.stringify({
			version: 2,
			provider: "native",
			samples: [{ timeMs: 0, cx: 0.5, cy: 0.5, cursorType: "arrow" }],
			assets: [],
		}),
	);
	const launcher = path.join(scratch, "launch.cjs");
	const main = pathToFileURL(path.join(root, "dist-electron/main.js"));
	await writeFile(
		launcher,
		[
			'const { app } = require("electron");',
			`app.setPath("userData", ${JSON.stringify(userData)});`,
			`app.setAppPath(${JSON.stringify(root)});`,
			`import(${JSON.stringify(main.href)});`,
		].join("\n"),
	);
	app = await electron.launch({
		args: [launcher, `--user-data-dir=${userData}`, "--lang=en-US"],
		env: {
			...process.env,
			ELECTRON_USER_DATA_DIR: userData,
			HEADLESS: "true",
			LANG: "en_US.UTF-8",
			LC_ALL: "en_US.UTF-8",
		},
	});
	app.process().stderr?.on("data", (data) => {
		startupErrors += data;
	});
	const hud = await app.firstWindow().catch((error) => {
		throw new Error(`Could not start the isolated OpenScreen app.\n${startupErrors}`, {
			cause: error,
		});
	});
	await app.evaluate(({ app, dialog, ipcMain }, testProfile) => {
		if (app.getPath("userData") !== testProfile)
			throw new Error("Expected an isolated test profile");
		ipcMain.removeHandler("clipboard:write-text");
		ipcMain.handle("clipboard:write-text", (_event, text) => {
			if (globalThis.rejectHandoffCopy) throw new Error("Clipboard test failure");
			globalThis.handoffClipboard = text;
		});
		const showOpenDialog = dialog.showOpenDialog.bind(dialog);
		dialog.showOpenDialog = (...args) => {
			const options = args.at(-1);
			if (options.properties?.includes("openFile") && globalThis.testProjectFile) {
				globalThis.projectPickerDefault = options.defaultPath;
				return Promise.resolve({ canceled: false, filePaths: [globalThis.testProjectFile] });
			}
			if (!options.properties?.includes("openDirectory")) return showOpenDialog(...args);
			globalThis.deliveryPickerProperties = options.properties;
			const picked = globalThis.testDeliveryFolder;
			globalThis.lastDeliveryPickerResult = picked ?? null;
			return Promise.resolve({ canceled: !picked, filePaths: picked ? [picked] : [] });
		};
	}, userData);

	await hud.waitForFunction(() => Boolean(window.electronAPI?.switchToEditor));
	await hud.evaluate(() => localStorage.setItem("openscreen-locale", "en"));
	const editorReady = app.waitForEvent("window", {
		predicate: (window) => window.url().includes("windowType=editor"),
	});
	await hud
		.evaluate(() => window.electronAPI.switchToEditor())
		.catch((error) => {
			if (!/closed|destroyed/i.test(error.message)) throw error;
		});
	const editor = await editorReady;
	const panelScreenshotPath = process.env.OPENSCREEN_HANDOFF_PANEL_SCREENSHOT;
	if (panelScreenshotPath) await editor.setViewportSize({ width: 1440, height: 1200 });

	const rail = editor.getByRole("button", { name: "AI Editing", exact: true });
	await rail.click();
	await expect(editor.getByText("Open a project to prepare an editing task.")).toBeVisible();

	const title = "中文 项目 A";
	const { document: first } = await native(editor, "document.create", { title });
	const projectId = first.project.id;
	const projects = path.join(userData, "projects");
	const projectFile = path.join(projects, `${projectId}.openscreen`);
	const { document: withAsset } = await native(editor, "document.addAsset", {
		projectId,
		path: source,
		label: "中文 录屏",
	});
	const assetId = withAsset.assets[0].id;
	const clipId = "clip-handoff-test";
	await native(editor, "document.save", {
		document: {
			...withAsset,
			timeline: {
				...withAsset.timeline,
				clips: [
					{
						id: clipId,
						assetId,
						sourceStartSec: 0,
						sourceEndSec: 1,
						timelineStartSec: 0,
						timelineEndSec: 1,
						origin: "user",
					},
				],
			},
			transcripts: [
				{
					assetId,
					language: "fr",
					segments: [
						{
							id: "span",
							kind: "speech",
							startSec: 0.2,
							endSec: 0.7,
							text: "Bonjour",
							wordIds: ["word"],
						},
					],
					words: [{ id: "word", segmentId: "span", text: "Bonjour", startSec: 0.2, endSec: 0.7 }],
				},
			],
		},
	});
	const { document: second } = await native(editor, "document.create", { title: "另一个 项目 B" });
	await openProject(editor, title);
	if (!(await editor.getByRole("heading", { name: "AI Editing" }).count())) await rail.click();
	const clipTool = editor.getByRole("button", { name: "Edit clip", exact: true });
	const composition = editor.getByRole("button", { name: "Composition", exact: true });
	const originalRail = clipTool.locator("..");
	await expect(originalRail.getByRole("button", { name: "Cursor", exact: true })).toBeVisible();
	await expect(rail).toBeVisible();
	await expect(rail).toHaveAttribute("aria-pressed", "true");
	await expect(composition).toHaveAttribute("aria-pressed", "false");
	assert.deepEqual(
		await originalRail
			.getByRole("button")
			.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))),
		["Composition", "Camera layout", "Audio", "Cursor", "Transcript", "Edit clip", "AI Editing"],
	);
	const screenshotPath = process.env.OPENSCREEN_HANDOFF_SCREENSHOT;
	if (screenshotPath) {
		await originalRail.screenshot({ path: screenshotPath });
	}
	await rail.click();
	await expect(rail).toHaveAttribute("aria-pressed", "false");
	await rail.click();
	await expect(rail).toHaveAttribute("aria-pressed", "true");

	const preview = editor.getByRole("button", { name: "Preview task" });
	const copy = editor.getByRole("button", { name: "Copy task" });
	const goal = editor.getByRole("textbox", { name: "Editing goal" });
	const dialog = editor.getByRole("dialog", { name: "Preview task" });
	const text = dialog.getByRole("textbox");
	const closePreview = () => dialog.getByRole("button", { name: "Close", exact: true }).click();
	await preview.click();
	await expect(editor.getByRole("alert")).toHaveText(
		"Enter an editing goal or select at least one action.",
	);
	await goal.fill("保留操作结果");
	await preview.click();
	assert.match(await text.inputValue(), /保留操作结果/);
	assert(!(await text.inputValue()).includes("## Requested Actions"));
	await closePreview();
	await expect(dialog).toBeHidden();

	await goal.clear();
	await editor.getByRole("checkbox", { name: "Bottom chapter bar" }).check();
	await editor.getByRole("checkbox", { name: "Translate subtitles" }).check();
	await editor.getByRole("checkbox", { name: "Export video & notes" }).check();
	const panel = editor.getByRole("region", { name: "AI Editing" });
	await expect(panel.getByText(`${projectId}.openscreen`, { exact: true })).toBeVisible();
	await panel.getByRole("button", { name: `${projectId}.openscreen` }).click();
	await expect(panel.getByText(projectFile, { exact: true })).toBeVisible();
	assert.equal(JSON.parse(await readFile(projectFile, "utf8")).project.id, projectId);
	if (panelScreenshotPath) {
		await goal.fill("剪掉重说、口误和无效等待，保留关键操作及结果。");
		await panel.screenshot({ path: panelScreenshotPath });
		await goal.clear();
	}

	const choose = panel.getByRole("button", { name: "Choose folder" });
	await choose.click();
	assert.deepEqual(await app.evaluate(() => globalThis.deliveryPickerProperties), [
		"openDirectory",
		"createDirectory",
	]);
	await preview.click();
	const withoutFolder = await text.inputValue();
	assert(withoutFolder.includes("No delivery folder was specified"));
	assert(!withoutFolder.includes(deliveryFolder));
	await dialog.getByRole("button", { name: "Copy task" }).click();
	await expect(dialog).toBeHidden();
	assert.equal(await app.evaluate(() => globalThis.handoffClipboard), withoutFolder);

	await app.evaluate((_electron, directory) => {
		globalThis.testDeliveryFolder = directory;
	}, deliveryFolder);
	await choose.click();
	await expect
		.poll(() => app.evaluate(() => globalThis.lastDeliveryPickerResult))
		.toBe(deliveryFolder);
	await expect(panel.getByText(deliveryFolder, { exact: true })).toBeVisible();
	await preview.click();
	const task = await text.inputValue();
	for (const part of [
		projectId,
		projectFile,
		deliveryFolder,
		"createCheckpoint",
		"addEffect",
		"exportCaptions",
		"exportVideo",
		"getContactSheet",
	]) {
		assert(task.includes(part), `Missing in preview: ${part}`);
	}
	assert(!task.includes(source), "Task should not dump raw recording paths");
	assert(!task.includes(`"${recordings}"`) && !task.includes(`"${projects}"`));
	await dialog.getByRole("button", { name: "Copy task" }).click();
	await expect(dialog).toBeHidden();
	assert.equal(await app.evaluate(() => globalThis.handoffClipboard), task);
	await panel.getByRole("button", { name: "Clear folder" }).click();
	await copy.click();
	await expect.poll(() => app.evaluate(() => globalThis.handoffClipboard)).toBe(withoutFolder);
	await choose.click();
	await expect(panel.getByText(deliveryFolder, { exact: true })).toBeVisible();

	await app.evaluate(() => {
		globalThis.rejectHandoffCopy = true;
	});
	await copy.click();
	await expect(dialog.getByRole("alert")).toContainText("Could not copy");
	assert.equal(await text.inputValue(), task);
	await closePreview();
	await expect(dialog).toBeHidden();

	await goal.fill("只属于第一个工程的草稿");
	await openProject(editor, second.project.title);
	if (!(await editor.getByRole("heading", { name: "AI Editing" }).count())) await rail.click();
	await expect(goal).toHaveValue("");
	await expect(editor.getByRole("checkbox", { name: "Export video & notes" })).not.toBeChecked();
	await goal.fill("测试第二个工程");
	await preview.click();
	assert((await text.inputValue()).includes(second.project.id));
	assert(!(await text.inputValue()).includes(projectId));
	await closePreview();
	await expect(dialog).toBeHidden();

	await editor.getByRole("button", { name: "Chat panel" }).click();
	await expect(editor.getByRole("button", { name: "Chat panel" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await editor.getByRole("button", { name: "Chat panel" }).click();
	await editor.getByRole("button", { name: "Camera layout" }).click();
	await expect(rail).toHaveAttribute("aria-pressed", "false");
	console.log(
		"Panel, validation, preview, clipboard failure, project switching and adjacent controls passed.",
	);

	await app.evaluate((_electron, file) => {
		globalThis.testProjectFile = file;
	}, projectFile);
	await editor.getByRole("button", { name: "OpenScreen", exact: true }).click();
	await editor.getByRole("menuitem", { name: "Open project" }).click();
	await editor.getByRole("dialog").getByRole("button", { name: "Browse files…" }).click();
	await expect.poll(() => app.evaluate(() => globalThis.projectPickerDefault)).toBe(projects);
	await expect(editor.getByRole("dialog")).toBeHidden();
	await native(editor, "mcp.setPort", { port: await localPort() });
	await native(editor, "mcp.setAllowEdits", { allowEdits: true });
	const status = await native(editor, "mcp.setEnabled", { enabled: true });
	assert(status.running && status.token, status.error ?? "Expected a running test MCP server");
	client = new Client({ name: "OpenScreen handoff acceptance", version: "1.0.0" });
	await client.connect(
		new StreamableHTTPClientTransport(new URL(status.url), {
			requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
		}),
	);
	const getDocument = () => call(client, "getCurrentDocument", { projectId });
	await call(client, "createCheckpoint", { projectId });
	await call(client, "setClipRange", { projectId, clipId, sourceEndSec: 0.8 });
	assert.equal((await getDocument()).clips[0].sourceEndSec, 0.8);
	await editor.getByRole("button", { name: "Undo", exact: true }).click();
	await expect.poll(async () => (await getDocument()).clips[0].sourceEndSec).toBe(1);

	const translation = await call(client, "getCaptionTranslationUnits", {
		projectId,
		assetId,
		language: "en",
	});
	const units = translation.assets[0].units;
	assert(units.length > 0);
	await call(client, "putCaptionTranslation", {
		projectId,
		assetId,
		language: "en",
		units: units.map(({ id }) => ({ id, text: "Hello" })),
	});
	const srt = path.join(deliveryFolder, "交接验收.en.srt");
	await call(client, "exportCaptions", { projectId, path: srt, language: "en" });
	const captions = await readFile(srt, "utf8");
	assert.match(captions, /00:00:00,200 --> 00:00:00,700\s+Hello/);

	const mp4 = path.join(deliveryFolder, "交接验收.mp4");
	await call(client, "exportVideo", { projectId, path: mp4, quality: "good", fps: 30 });
	const input = new Input({ source: new BufferSource(await readFile(mp4)), formats: ALL_FORMATS });
	try {
		const video = await input.getPrimaryVideoTrack();
		assert(video, "Export should contain a video track");
		const { averagePacketRate } = await video.computePacketStats();
		assert(Math.abs(averagePacketRate - 30) < 0.1, `Unexpected frame rate: ${averagePacketRate}`);
		const duration = await input.computeDuration();
		assert(Math.abs(duration - 1) <= 1 / 30, `Unexpected playback duration: ${duration}`);
	} finally {
		input.dispose();
	}
	console.log("Local MCP checkpoint, live edit, Undo, timed English SRT and MP4 passed.");
} finally {
	await client?.close();
	await app?.close();
	await rm(scratch, { recursive: true, force: true });
}
