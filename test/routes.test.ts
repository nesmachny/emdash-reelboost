import assert from "node:assert/strict";
import { test } from "node:test";

import { newCache, reelStore } from "../src/core/store.ts";
import { DEFAULT_SETTINGS, type Reel, type Settings } from "../src/core/types.ts";
import { reelboostRoutes, type ReelBoostDeps } from "../src/routes.ts";
import { as, fakeFetch, memoryDeps, refused } from "./memory.ts";

const SHORT = "https://www.youtube.com/shorts/abcDEF12345";
const LONG = "https://youtu.be/zzzzzzzzzzz";
const yt = (id: string, name: string) => `https://i.ytimg.com/vi/${id}/${name}.jpg`;

function setup(overrides: Partial<ReelBoostDeps> = {}) {
	const memory = memoryDeps(overrides);
	return { ...memory, routes: reelboostRoutes(async () => memory.deps) };
}

function fields(change: Record<string, unknown> = {}): Record<string, unknown> {
	return { name: "Welcome", source: "youtube", youtubeUrl: SHORT, locales: ["en"], texts: {}, where: "all", places: [], ...change };
}

type Routes = ReturnType<typeof reelboostRoutes>;
const save = async (routes: Routes, reel: Record<string, unknown>) => ((await routes.save!.handler(as({ reel }))) as { reel: Reel }).reel;
const list = async (routes: Routes) => ((await routes.state!.handler(as({}))) as { reels: Reel[] }).reels;

test("the page's first question: the reels, the settings, the site's languages, and what the asker may do", async () => {
	const { routes } = setup();
	assert.deepEqual(await routes.state!.handler(as({})), {
		reels: [],
		settings: DEFAULT_SETTINGS,
		site: { locales: ["en", "de"], defaultLocale: "en" },
		stream: { connected: false },
		canManage: false,
	});
	assert.equal(((await routes.state!.handler(as({}, 50))) as { canManage: boolean }).canManage, true);
});

test("a new YouTube reel gets its picture from YouTube, kept in the site's own media", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "maxresdefault")]: {} });
	const { routes, kept } = setup({ fetch: net.fetcher });
	const reel = await save(routes, fields());
	assert.deepEqual(net.calls, [yt("abcDEF12345", "oar2"), yt("abcDEF12345", "maxresdefault")]);
	assert.equal(reel.id, "r1");
	assert.equal(reel.poster, "/media/m1/reelboost-r1-poster.jpg");
	assert.equal(reel.posterSmall, reel.poster);
	assert.deepEqual(reel.mediaIds, ["m1"]);
	assert.equal(kept.length, 1);
	assert.equal(reel.on, false);
	assert.deepEqual(await list(routes), [reel]);
});

test("a link that is not a Shorts one is still shown vertical, with the best picture YouTube has", async () => {
	const net = fakeFetch({ [yt("zzzzzzzzzzz", "maxresdefault")]: { bytes: 90_000 }, [yt("zzzzzzzzzzz", "mqdefault")]: { bytes: 9000 } });
	const { routes, kept } = setup({ fetch: net.fetcher });
	const reel = await save(routes, fields({ youtubeUrl: LONG }));
	assert.equal(reel.orientation, "vertical");
	assert.deepEqual(kept.map((file) => file.size), [90_000]);
	assert.equal(reel.posterSmall, reel.poster);
	assert.deepEqual(reel.mediaIds, ["m1"]);
});

test("only the small picture exists: it serves as both, fetched once", async () => {
	const net = fakeFetch({ [yt("zzzzzzzzzzz", "mqdefault")]: { bytes: 9000 } });
	const { routes, kept } = setup({ fetch: net.fetcher });
	const reel = await save(routes, fields({ youtubeUrl: LONG }));
	assert.deepEqual(net.calls, [yt("zzzzzzzzzzz", "oar2"), yt("zzzzzzzzzzz", "maxresdefault"), yt("zzzzzzzzzzz", "mqdefault")]);
	assert.equal(kept.length, 1);
	assert.equal(reel.posterSmall, reel.poster);
});

test("YouTube's grey placeholder (a tiny file) is not taken for a picture", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "oar2")]: { bytes: 1100 }, [yt("abcDEF12345", "mqdefault")]: {} });
	const { routes } = setup({ fetch: net.fetcher });
	await save(routes, fields());
	assert.deepEqual(net.calls, [yt("abcDEF12345", "oar2"), yt("abcDEF12345", "maxresdefault"), yt("abcDEF12345", "mqdefault")]);
});

test("no picture to be had: the reel is saved, and cannot be switched on", async () => {
	const { routes } = setup();
	const answer = (await routes.save!.handler(as({ reel: fields() }))) as { reel: Reel; warning?: string };
	const reel = answer.reel;
	assert.equal(reel.poster, "");
	// Review, 2026-12-11: the editor is told, not shown a bare "Saved".
	assert.equal(answer.warning, "noPicture");
	await assert.rejects(routes.toggle!.handler(as({ id: reel.id, on: true })), refused("noPicture", 409));
	assert.equal((await list(routes))[0]?.on, false);
});

test("a network that throws is a missing picture, not a failed save", async () => {
	const { routes } = setup({ fetch: async () => Promise.reject(new Error("offline")) });
	assert.equal((await save(routes, fields())).poster, "");
});

test("a reel with a problem is refused, with every problem named", async () => {
	const { routes } = setup();
	await assert.rejects(routes.save!.handler(as({ reel: fields({ youtubeUrl: "https://vimeo.com/1", name: "" }) })), (error: unknown) => {
		assert.ok(refused("invalid", 422)(error));
		assert.deepEqual((error as { details: { problems: unknown } }).details.problems, [
			{ field: "name", code: "nameRequired" },
			{ field: "youtube", code: "youtubeLink" },
		]);
		return true;
	});
	assert.deepEqual(await list(routes), []);
});

test("editing the texts of a reel keeps its picture and asks YouTube nothing", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "oar2")]: {} });
	const { routes, dropped } = setup({ fetch: net.fetcher });
	const first = await save(routes, fields());
	net.calls.length = 0;
	const second = await save(routes, fields({ id: first.id, name: "Renamed", texts: { en: { caption: "Hi" } } }));
	assert.deepEqual(net.calls, []);
	assert.equal(second.name, "Renamed");
	assert.equal(second.texts.en?.caption, "Hi");
	assert.equal(second.poster, first.poster);
	assert.deepEqual(dropped, []);
	assert.equal((await list(routes)).length, 1);
});

test("another video: the new picture is fetched and the old one leaves the media library", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "oar2")]: {}, [yt("zzzzzzzzzzz", "maxresdefault")]: {}, [yt("zzzzzzzzzzz", "mqdefault")]: {} });
	const { routes, dropped } = setup({ fetch: net.fetcher });
	const first = await save(routes, fields());
	const second = await save(routes, fields({ id: first.id, youtubeUrl: LONG }));
	assert.deepEqual(dropped, ["m1"]);
	assert.deepEqual(second.mediaIds, ["m2"]);
	assert.equal(second.orientation, "vertical");
});

test("a new reel goes to the top of the list", async () => {
	const { routes } = setup();
	await save(routes, fields({ name: "First" }));
	await save(routes, fields({ name: "Second" }));
	assert.deepEqual((await list(routes)).map((reel) => reel.name), ["Second", "First"]);
});

test("saving a reel somebody deleted meanwhile is refused", async () => {
	const { routes } = setup();
	await assert.rejects(routes.save!.handler(as({ reel: fields({ id: "nope" }) })), refused("gone", 404));
});

test("an edit does not undo what happened to the reel while it was being saved", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "oar2")]: {} });
	const { routes, kv } = setup({ fetch: net.fetcher });
	const first = await save(routes, fields());
	kv.beforeWrite = async () => {
		await reelStore(kv, newCache()).updateReels((reels) => reels.map((reel) => ({ ...reel, on: true })));
	};
	const second = await save(routes, fields({ id: first.id, name: "Renamed" }));
	assert.equal(second.name, "Renamed");
	assert.equal(second.on, true);
});

test("a playable reel is switched on and off", async () => {
	const { routes } = setup({ fetch: fakeFetch({ [yt("abcDEF12345", "oar2")]: {} }).fetcher });
	const reel = await save(routes, fields());
	assert.equal(((await routes.toggle!.handler(as({ id: reel.id, on: true }))) as { reel: Reel }).reel.on, true);
	assert.equal((await list(routes))[0]?.on, true);
	assert.equal(((await routes.toggle!.handler(as({ id: reel.id, on: false }))) as { reel: Reel }).reel.on, false);
	await assert.rejects(routes.toggle!.handler(as({ id: "nope", on: true })), refused("gone", 404));
});

test("a deleted reel takes its pictures out of the media library", async () => {
	const net = fakeFetch({ [yt("zzzzzzzzzzz", "maxresdefault")]: {}, [yt("zzzzzzzzzzz", "mqdefault")]: {} });
	const { routes, dropped } = setup({ fetch: net.fetcher });
	const reel = await save(routes, fields({ youtubeUrl: LONG }));
	assert.deepEqual(await routes.remove!.handler(as({ id: reel.id })), { removed: true });
	assert.deepEqual(dropped, ["m1"]);
	assert.deepEqual(await list(routes), []);
	assert.deepEqual(await routes.remove!.handler(as({ id: reel.id })), { removed: false });
});

test("a picture the media library will not give up does not stop the reel from being deleted", async () => {
	const { routes, deps } = setup({ fetch: fakeFetch({ [yt("abcDEF12345", "oar2")]: {} }).fetcher });
	deps.dropMedia = async () => Promise.reject(new Error("media is away"));
	const reel = await save(routes, fields());
	assert.deepEqual(await routes.remove!.handler(as({ id: reel.id })), { removed: true });
});

test("the list is put in the order the editor dragged it into", async () => {
	const { routes } = setup();
	const a = await save(routes, fields({ name: "A" }));
	const b = await save(routes, fields({ name: "B" }));
	const c = await save(routes, fields({ name: "C" }));
	const ordered = (await routes.order!.handler(as({ ids: [a.id, "unknown", c.id] }))) as { reels: Reel[] };
	assert.deepEqual(ordered.reels.map((reel) => reel.name), ["A", "C", "B"]);
	assert.deepEqual((await list(routes)).map((reel) => reel.name), ["A", "C", "B"]);
	assert.equal(b.id, "r2");
});

test("settings are stored cleaned, by an administrator's route", async () => {
	const { routes, deps } = setup();
	const answer = (await routes.settings!.handler(as({ settings: { side: "left", gapX: 500, accent: "#C4552E" } }, 50))) as { settings: Settings };
	assert.deepEqual(answer.settings, { ...DEFAULT_SETTINGS, side: "left", accent: "#c4552e" });
	assert.deepEqual(await deps.store.settings(), answer.settings);
	assert.equal(routes.settings!.permission, "plugins:manage");
});

test("the reel routes are for editors, and no route is public", async () => {
	const { routes } = setup();
	for (const name of ["state", "save", "toggle", "order", "remove"]) {
		assert.equal(routes[name]!.permission, "content:edit_any", name);
		assert.notEqual(routes[name]!.public, true, name);
	}
	assert.equal(Object.values(routes).some((route) => route.public === true), false);
});

test("a list that keeps changing under an editor's click is a refusal to try again, not a crash", async () => {
	const { routes, kv } = setup();
	const reel = await save(routes, fields());
	const other = reelStore(kv, newCache());
	const interrupt = async (): Promise<void> => {
		await other.updateReels((reels) => reels.map((item) => ({ ...item, name: item.name + "!" })));
		kv.beforeWrite = interrupt;
	};
	kv.beforeWrite = interrupt;
	await assert.rejects(routes.order!.handler(as({ ids: [reel.id] })), refused("busy", 409));
});

test("a live reel stays live when its video is replaced and the new picture is found", async () => {
	const net = fakeFetch({ [yt("abcDEF12345", "oar2")]: {}, [yt("zzzzzzzzzzz", "mqdefault")]: {} });
	const { routes } = setup({ fetch: net.fetcher });
	const first = await save(routes, fields());
	await routes.toggle!.handler(as({ id: first.id, on: true }));
	assert.equal((await save(routes, fields({ id: first.id, youtubeUrl: LONG }))).on, true);
	assert.equal((await save(routes, fields({ id: first.id, youtubeUrl: "https://youtu.be/nopicture00" }))).on, false);
});

/** A Stream that is always ready, and remembers what it was asked. */
function readyStream() {
	const asked: string[] = [];
	const uploads: { size: number; name: string; maxDurationSeconds: number; creator: string }[] = [];
	let next = 0;
	const stream: NonNullable<ReelBoostDeps["stream"]> = {
		createUpload: async (input) => {
			uploads.push(input);
			const uid = `uid${++next}`;
			return { uid, uploadUrl: `https://upload.videodelivery.net/tus/${uid}` };
		},
		video: async (uid) => (asked.push(`video ${uid}`), { state: "ready", reason: "", creator: "example.com", duration: 9, width: 720, height: 1280, hls: `https://c/${uid}/manifest/video.m3u8`, thumbnail: `https://c/${uid}/thumbnails/thumbnail.jpg` }),
		mp4: async (uid) => ({ ready: true, failed: false, url: `https://c/${uid}/downloads/default.mp4` }),
		remove: async (uid) => void asked.push(`remove ${uid}`),
	};
	const pictures = (uid: string) => ({ [`https://c/${uid}/thumbnails/thumbnail.jpg?time=0s&height=640`]: {}, [`https://c/${uid}/thumbnails/thumbnail.jpg?time=0s&width=168&height=168&fit=crop`]: {} });
	const net = fakeFetch({ ...pictures("uid1"), ...pictures("uid2") });
	const clipper = { clip: async () => ({ bytes: new ArrayBuffer(30000), mimeType: "video/mp4" }) };
	return { stream, asked, uploads, fetch: net.fetcher, clipper };
}

const upload = async (routes: Routes, id: string) => (await routes.upload!.handler(as({ id, size: 5000, filename: "clip.mp4" }))) as { uploadUrl?: string; reel: Reel };
const status = async (routes: Routes, id: string) => ((await routes.status!.handler(as({ id }))) as { reel: Reel }).reel;

test("an own file without Stream on the site: refused with the sentence that says so", async () => {
	const { routes } = setup();
	const reel = await save(routes, fields());
	await assert.rejects(routes.upload!.handler(as({ id: reel.id, size: 5000, filename: "clip.mp4" })), refused("streamMissing", 409));
});

test("an upload: Stream hands out the address, the reel waits for the file and is off", async () => {
	const fake = readyStream();
	const { routes } = setup(fake);
	const reel = await save(routes, fields());
	const answer = await upload(routes, reel.id);
	// The admin page may not talk to Stream (EmDash's admin CSP allows its own host only): the address stays on the site.
	assert.equal(answer.uploadUrl, undefined);
	assert.deepEqual(fake.uploads, [{ size: 5000, name: "clip.mp4", maxDurationSeconds: 300, creator: "example.com" }]);
	assert.equal(answer.reel.source, "stream");
	assert.equal(answer.reel.stream.uid, "uid1");
	assert.equal(answer.reel.stream.state, "uploading");
	assert.equal(answer.reel.on, false);
	assert.equal(answer.reel.youtubeId, "");
	assert.deepEqual((await list(routes))[0]!.stream.uid, "uid1");
});

test("status follows Stream until the reel is ready, and keeps the result", async () => {
	const fake = readyStream();
	const { routes, kept } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	const ready = await status(routes, reel.id);
	assert.equal(ready.stream.state, "ready");
	assert.notEqual(ready.mini, "");
	assert.equal((await list(routes))[0]!.stream.state, "ready");
	assert.deepEqual(kept.map((file) => file.filename), [`reelboost-${reel.id}-poster.jpg`, `reelboost-${reel.id}-poster-small.jpg`, `reelboost-${reel.id}-mini.mp4`]);
	assert.equal(((await routes.toggle!.handler(as({ id: reel.id, on: true }))) as { reel: Reel }).reel.on, true);
});

test("a second file replaces the first: its Stream video and its pictures go", async () => {
	const fake = readyStream();
	const { routes, dropped } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	const first = await status(routes, reel.id);
	await upload(routes, reel.id);
	assert.ok(fake.asked.includes("remove uid1"));
	for (const id of first.mediaIds) assert.ok(dropped.includes(id), id);
});

test("removing an own-file reel removes its video from Stream", async () => {
	const fake = readyStream();
	const { routes } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	await routes.remove!.handler(as({ id: reel.id }));
	assert.ok(fake.asked.includes("remove uid1"));
});

test("the page knows Stream is connected", async () => {
	const { routes } = setup(readyStream());
	assert.deepEqual(((await routes.state!.handler(as({}))) as { stream: unknown }).stream, { connected: true });
});

test("what the editor saves while the video is being finished is kept", async () => {
	const fake = readyStream();
	const { routes, kv } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	kv.beforeWrite = async () => {
		await save(routes, fields({ id: reel.id, source: "stream", name: "Renamed meanwhile" }));
	};
	const ready = await status(routes, reel.id);
	assert.equal(ready.stream.state, "ready");
	assert.equal(ready.name, "Renamed meanwhile");
});

test("a poll that finds nothing new writes nothing", async () => {
	const fake = readyStream();
	fake.stream.video = async () => ({ state: "processing", reason: "", creator: "example.com", duration: 0, width: 0, height: 0, hls: "", thumbnail: "" });
	const { routes, kv } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	await status(routes, reel.id);
	const writes = kv.writes;
	await status(routes, reel.id);
	assert.equal(kv.writes, writes);
});

test("an own-file reel switched to YouTube lets its Stream video go", async () => {
	const fake = readyStream();
	const { routes } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	await save(routes, fields({ id: reel.id }));
	assert.ok(fake.asked.includes("remove uid1"));
});

test("a Stream video uploaded for another site is never deleted from here", async () => {
	const fake = readyStream();
	const original = fake.stream.video;
	fake.stream.video = async (uid) => ({ ...(await original(uid))!, creator: "another-site.example" });
	const { routes } = setup(fake);
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	await routes.remove!.handler(as({ id: reel.id }));
	assert.equal(fake.asked.includes("remove uid1"), false);
});

/** Stream's tus endpoint in memory: PATCHes at the right offset, HEAD says how much it has. */
function tusEndpoint() {
	let stored = 0;
	const seen: { url: string; method: string; offset: string | null; size: number; type: string | null }[] = [];
	const fetch: ReelBoostDeps["fetch"] = async (url, init = {}) => {
		const headers = new Headers(init.headers);
		const method = init.method ?? "GET";
		const size = init.body instanceof Uint8Array ? init.body.byteLength : 0;
		seen.push({ url, method, offset: headers.get("upload-offset"), size, type: headers.get("content-type") });
		if (headers.get("tus-resumable") !== "1.0.0") return new Response(null, { status: 412 });
		if (method === "HEAD") return new Response(null, { status: 200, headers: { "Upload-Offset": String(stored) } });
		if (Number(headers.get("upload-offset")) !== stored) return new Response(null, { status: 409 });
		stored += size;
		return new Response(null, { status: 204, headers: { "Upload-Offset": String(stored) } });
	};
	return { fetch, seen };
}

const piece = (routes: Routes, id: string, offset: number, bytes: Uint8Array) =>
	routes.chunk!.handler({ ...as(bytes), request: new Request(`https://example.com/_emdash/api/plugins/reelboost/chunk?id=${id}&offset=${offset}`, { method: "POST" }) }) as Promise<{ status: number; offset: number | null }>;

test("the file goes to Stream through the site: each piece is sent on to the reel's upload address", async () => {
	const fake = readyStream();
	const net = tusEndpoint();
	const { routes } = setup({ ...fake, fetch: net.fetch });
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	assert.deepEqual(await piece(routes, reel.id, 0, new Uint8Array(3000)), { status: 204, offset: 3000 });
	assert.deepEqual(await piece(routes, reel.id, 3000, new Uint8Array(2000)), { status: 204, offset: 5000 });
	assert.deepEqual(net.seen.filter((call) => call.method !== "GET"), [
		{ url: "https://upload.videodelivery.net/tus/uid1", method: "PATCH", offset: "0", size: 3000, type: "application/offset+octet-stream" },
		{ url: "https://upload.videodelivery.net/tus/uid1", method: "PATCH", offset: "3000", size: 2000, type: "application/offset+octet-stream" },
	]);
});

test("a piece at the wrong offset: Stream's 409 reaches the page, which asks where the upload stopped", async () => {
	const fake = readyStream();
	const net = tusEndpoint();
	const { routes } = setup({ ...fake, fetch: net.fetch });
	const reel = await save(routes, fields());
	await upload(routes, reel.id);
	await piece(routes, reel.id, 0, new Uint8Array(1000));
	assert.deepEqual(await piece(routes, reel.id, 0, new Uint8Array(1000)), { status: 409, offset: null });
	assert.deepEqual(await routes.uploaded!.handler(as({ id: reel.id })), { status: 200, offset: 1000 });
	assert.equal(net.seen.at(-1)!.method, "HEAD");
});

test("pieces only for a reel that waits for its file", async () => {
	const fake = readyStream();
	const net = tusEndpoint();
	const { routes } = setup({ ...fake, fetch: net.fetch });
	const reel = await save(routes, fields());
	await assert.rejects(piece(routes, reel.id, 0, new Uint8Array(10)), refused("gone", 409));
	await assert.rejects(piece(routes, "nope", 0, new Uint8Array(10)), refused("gone", 404));
	await upload(routes, reel.id);
	await assert.rejects(piece(routes, reel.id, -1, new Uint8Array(10)), refused("invalid", 422));
	await status(routes, reel.id);
	await assert.rejects(piece(routes, reel.id, 0, new Uint8Array(10)), refused("gone", 409));
	await assert.rejects(routes.uploaded!.handler(as({ id: reel.id })), refused("gone", 409));
	assert.deepEqual(net.seen.filter((call) => call.method !== "GET"), []);
});

test("the piece route takes raw bytes up to 8 MB; the others stay JSON", () => {
	const { routes } = setup();
	assert.deepEqual(routes.chunk!.request, { body: "bytes", maxBytes: 8 * 1024 * 1024 });
	assert.equal(routes.chunk!.permission, "content:edit_any");
	assert.equal(routes.uploaded!.request?.body, "json");
});
