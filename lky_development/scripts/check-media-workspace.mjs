// Run after "npm run build-vite", from the OpenScreen checkout or any cwd.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { _electron as electron, expect } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const scratch = await realpath(await mkdtemp(path.join(tmpdir(), "openscreen-media-ws-")));
const userData = path.join(scratch, "profile");
const recordings = path.join(userData, "recordings");
const altFolder = path.join(scratch, "archive-recordings");

const sampleFixture = path.join(root, "tests/fixtures/sample.webm");
const takeA = path.join(recordings, "recording-alpha.webm");
const takeAWebcam = path.join(recordings, "recording-alpha-webcam.webm");
const takeB = path.join(recordings, "recording-beta.webm");
const altTake = path.join(altFolder, "archive-take.webm");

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

let app;
let startupErrors = "";

try {
	await mkdir(recordings, { recursive: true });
	await mkdir(altFolder, { recursive: true });
	await copyFile(sampleFixture, takeA);
	await copyFile(sampleFixture, takeAWebcam);
	await copyFile(sampleFixture, takeB);
	await copyFile(sampleFixture, altTake);

	await writeFile(
		path.join(recordings, "recording-alpha.session.json"),
		JSON.stringify({
			screenVideoPath: takeA,
			webcamVideoPath: takeAWebcam,
			createdAt: Date.now() - 10_000,
		}),
	);
	await writeFile(
		`${takeA}.cursor.json`,
		JSON.stringify({ version: 2, provider: "native", samples: [], assets: [] }),
	);
	await writeFile(
		path.join(recordings, "recording-beta.session.json"),
		JSON.stringify({
			screenVideoPath: takeB,
			createdAt: Date.now() - 86_400_000,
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
		throw new Error(`Could not start isolated OpenScreen app.\n${startupErrors}`, { cause: error });
	});

	await app.evaluate(({ app, dialog }, testProfile) => {
		if (app.getPath("userData") !== testProfile) {
			throw new Error("Expected isolated test profile");
		}
		const origShowOpen = dialog.showOpenDialog.bind(dialog);
		dialog.showOpenDialog = (...args) => {
			const options = args.at(-1);
			if (
				options?.properties?.includes("openDirectory") &&
				globalThis.mockBrowsePick !== undefined
			) {
				const chosen = globalThis.mockBrowsePick;
				globalThis.mockBrowsePick = undefined;
				return Promise.resolve(
					chosen ? { canceled: false, filePaths: [chosen] } : { canceled: true, filePaths: [] },
				);
			}
			return origShowOpen(...args);
		};
	}, userData);

	await hud.waitForFunction(() => Boolean(window.electronAPI?.switchToEditor));
	await hud.evaluate(() => localStorage.setItem("openscreen-locale", "en"));
	const editorReady = app.waitForEvent("window", {
		predicate: (win) => win.url().includes("windowType=editor"),
	});
	await hud
		.evaluate(() => window.electronAPI.switchToEditor())
		.catch((error) => {
			if (!/closed|destroyed/i.test(error.message)) throw error;
		});
	const editor = await editorReady;
	await editor.waitForLoadState("domcontentloaded");

	// Seed a blank project and load it.
	const { document: created } = await native(editor, "document.create", {
		title: "Media Workspace Test",
	});
	const projectId = created.project.id;
	await editor.getByRole("button", { name: "OpenScreen", exact: true }).click();
	await editor.getByRole("menuitem", { name: "Open project" }).click();
	await editor.getByRole("dialog").getByText("Media Workspace Test", { exact: true }).click();

	// Switch to Media mode.
	await editor.getByRole("tab", { name: "Media", exact: true }).click();

	// M7: With an open project, Media defaults to "Project media" (empty for a fresh project).
	await expect(editor.getByRole("heading", { level: 1, name: "Project media" })).toBeVisible();
	await expect(editor.getByText("No media in this project yet.")).toBeVisible();

	// Switch to "Recordings library" via the empty-state CTA.
	await editor.getByRole("button", { name: "Pick from recordings" }).first().click();
	await expect(editor.getByRole("heading", { level: 1, name: "Recordings library" })).toBeVisible();

	// M1 & M2: Main recordings visible, companion webcam & session files excluded.
	await expect(editor.getByText("recording-alpha.webm")).toBeVisible();
	await expect(editor.getByText("recording-beta.webm")).toBeVisible();
	await expect(editor.getByText("recording-alpha-webcam.webm")).toHaveCount(0);

	// M8: Recordings library cards must NOT show rename pencil buttons.
	await expect(
		editor.locator("article[draggable='true']").getByRole("button", { name: /^Rename / }),
	).toHaveCount(0);

	// Search & sort
	const searchBox = editor.getByRole("searchbox", { name: "Search media" });
	await searchBox.fill("beta");
	await expect(editor.getByText("recording-beta.webm")).toBeVisible();
	await expect(editor.getByText("recording-alpha.webm")).toHaveCount(0);
	await searchBox.fill("");

	const sortSelect = editor.getByRole("combobox", { name: "Sort by recording time" });
	await sortSelect.selectOption("oldest");
	const cardTitles = await editor.locator("article[draggable='true'] h3").allTextContents();
	assert.deepEqual(cardTitles, ["recording-beta.webm", "recording-alpha.webm"]);
	await sortSelect.selectOption("newest");

	// Cancel folder switch keeps current recordings dir; confirming switches browse dir only.
	await app.evaluate(() => {
		globalThis.mockBrowsePick = null;
	});
	await editor.getByRole("button", { name: "Switch folder" }).click();
	await expect(editor.getByText("recording-alpha.webm")).toBeVisible();

	await app.evaluate((_electron, dir) => {
		globalThis.mockBrowsePick = dir;
	}, altFolder);
	await editor.getByRole("button", { name: "Switch folder" }).click();
	await expect(editor.getByText("archive-take.webm")).toBeVisible();

	// Verify application's recordings save dir is untouched.
	const savedRecDir = await editor.evaluate(() => window.electronAPI.getRecordingsDir());
	assert.equal(await realpath(savedRecDir.path), recordings);

	// Switch back to default recordings dir.
	await app.evaluate((_electron, dir) => {
		globalThis.mockBrowsePick = dir;
	}, recordings);
	await editor.getByRole("button", { name: "Switch folder" }).click();
	await expect(editor.getByText("recording-alpha.webm")).toBeVisible();

	// M3 & M4 & M8: Open detail of unimported recording, import without adding to timeline.
	await editor
		.getByRole("button", { name: /Open source transcript for recording-alpha\.webm/ })
		.click();
	await expect(
		editor.getByRole("button", { name: "Import to project", exact: true }),
	).toBeVisible();
	await editor.getByRole("button", { name: "Import to project", exact: true }).click();
	await expect(editor.getByRole("button", { name: "Import to project", exact: true })).toHaveCount(
		0,
	);

	let proj = await native(editor, "document.get", { projectId });
	assert.equal(proj.document.assets.length, 1);
	assert.equal(proj.document.timeline.clips.length, 0);

	// Switch to Project media to rename the imported asset (disk file untouched).
	await editor.getByRole("button", { name: /Project media/ }).click();
	await expect(editor.getByText("In project (not on timeline)")).toBeVisible();
	await editor.getByRole("button", { name: "Rename recording-alpha.webm" }).click();
	const renameInput = editor.getByLabel("Display name");
	await renameInput.fill("Alpha Walkthrough");
	await editor.getByRole("button", { name: "Save name" }).click();
	await expect(editor.getByText("Alpha Walkthrough").first()).toBeVisible();
	assert((await stat(takeA)).isFile(), "Original file on disk must remain at original path");

	// M5 & M9: Click '+' on imported card -> shows '#1' order badge, then drag unimported card from library -> '#2'.
	await editor.getByRole("button", { name: "Add to timeline Alpha Walkthrough" }).click();
	await expect(editor.getByText("In timeline · #1").first()).toBeVisible();

	await editor.getByRole("button", { name: /Recordings library/ }).click();
	await expect(editor.getByText("In timeline · #1").first()).toBeVisible();
	await expect(
		editor.locator("article[draggable='true']").getByRole("button", { name: /^Rename / }),
	).toHaveCount(0);

	// Simulate dragging the unimported directory card (recording-beta.webm) onto the timeline drop zone.
	const dropped = await editor.evaluate((recordingPath) => {
		const target = document.querySelector("[class*='tlClips']");
		if (!target) return false;
		const dataTransfer = new DataTransfer();
		dataTransfer.setData("application/x-axcut-recording-path", recordingPath);
		target.dispatchEvent(
			new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer }),
		);
		target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
		return true;
	}, takeB);
	assert.equal(dropped, true, "Expected timeline clip drop zone to be mounted in Media mode");
	await expect
		.poll(
			async () =>
				(await native(editor, "document.get", { projectId })).document.timeline.clips.length,
		)
		.toBe(2);
	await expect(editor.getByText("In timeline · #2").first()).toBeVisible();

	// Re-adding Alpha Walkthrough adds a 3rd clip reusing the same assetId (still 2 assets total, badge '#1, #3').
	await editor.getByRole("button", { name: /Project media/ }).click();
	await editor.getByRole("button", { name: "Add to timeline Alpha Walkthrough" }).click();
	await expect
		.poll(
			async () =>
				(await native(editor, "document.get", { projectId })).document.timeline.clips.length,
		)
		.toBe(3);
	await expect(editor.getByText("In timeline · #1, #3").first()).toBeVisible();

	proj = await native(editor, "document.get", { projectId });
	assert.equal(
		proj.document.assets.length,
		2,
		"Re-adding an imported recording must reuse assetId",
	);
	await expect(editor.getByText("Alpha Walkthrough").first()).toBeVisible();
	await expect(editor.getByText("recording-beta.webm").first()).toBeVisible();

	// M6: Switch to Edit mode and confirm editor timeline reflects clips, and undo removes last clip.
	await editor.getByRole("tab", { name: "Edit", exact: true }).click();
	await expect(editor.getByText("Alpha Walkthrough").first()).toBeVisible();

	await editor.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
	await expect
		.poll(
			async () =>
				(await native(editor, "document.get", { projectId })).document.timeline.clips.length,
		)
		.toBe(2);

	console.log("PASS: Media Workspace desktop e2e checks (M1–M9) succeeded.");
} finally {
	await app?.close().catch(() => undefined);
	await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
}
