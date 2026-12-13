import assert from "node:assert/strict";
import { test } from "node:test";

import { StreamError, streamApi } from "../src/core/stream.ts";

const BASE = "https://api.cloudflare.com/client/v4/accounts/acc/stream";

/** A Stream that answers from a table and remembers every request. */
function fakeStream(answer: (url: string, init: RequestInit) => Response) {
	const seen: { url: string; init: RequestInit }[] = [];
	const fetcher = (async (url: string | URL | Request, init: RequestInit = {}) => {
		seen.push({ url: String(url), init });
		return answer(String(url), init);
	}) as typeof fetch;
	return { seen, api: streamApi(fetcher, { accountId: "acc", token: "secret" }) };
}

const json = (result: unknown, status = 200) => new Response(JSON.stringify({ success: status < 400, result, errors: [] }), { status, headers: { "content-type": "application/json" } });
const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

test("an upload is a tus direct-creator upload: 5 minutes at most, tagged with the site", async () => {
	const { seen, api } = fakeStream(() => new Response(null, { status: 201, headers: { Location: "https://upload.videodelivery.net/tus/abc", "stream-media-id": "uid1" } }));
	assert.deepEqual(await api.createUpload({ size: 1234, name: "клип.mp4", maxDurationSeconds: 300, creator: "example.com" }), { uid: "uid1", uploadUrl: "https://upload.videodelivery.net/tus/abc" });
	const { url, init } = seen[0]!;
	assert.equal(url, `${BASE}?direct_user=true`);
	assert.equal(init.method, "POST");
	assert.equal(header(init, "Authorization"), "Bearer secret");
	assert.equal(header(init, "Tus-Resumable"), "1.0.0");
	assert.equal(header(init, "Upload-Length"), "1234");
	assert.equal(header(init, "Upload-Creator"), "example.com");
	const metadata = Object.fromEntries(header(init, "Upload-Metadata")!.split(",").map((pair) => pair.split(" ")));
	assert.equal(Buffer.from(metadata.maxDurationSeconds!, "base64").toString(), "300");
	assert.equal(Buffer.from(metadata.name!, "base64").toString(), "клип.mp4");
});

const video = (status: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
	json({ uid: "uid1", status, readyToStream: status.state === "ready", duration: 12.5, input: { width: 1080, height: 1920 }, playback: { hls: "https://c.cloudflarestream.com/uid1/manifest/video.m3u8" }, thumbnail: "https://c.cloudflarestream.com/uid1/thumbnails/thumbnail.jpg", ...extra });

test("Stream's states become the reel's four", async () => {
	const cases: [Record<string, unknown>, string][] = [
		[{ state: "pendingupload" }, "uploading"],
		[{ state: "downloading" }, "processing"],
		[{ state: "queued" }, "processing"],
		[{ state: "inprogress", pctComplete: "40" }, "processing"],
		[{ state: "ready", pctComplete: "91.000000" }, "ready"],
		[{ state: "error", errorReasonCode: "ERR_NON_VIDEO", errorReasonText: "The file was not recognized as a valid video file." }, "failed"],
	];
	for (const [status, expected] of cases) {
		const { api } = fakeStream(() => video(status));
		assert.equal((await api.video("uid1"))!.state, expected, JSON.stringify(status));
	}
	const { api } = fakeStream(() => video({ state: "ready" }));
	assert.deepEqual(await api.video("uid1"), {
		state: "ready",
		reason: "",
		creator: "",
		duration: 12.5,
		width: 1080,
		height: 1920,
		hls: "https://c.cloudflarestream.com/uid1/manifest/video.m3u8",
		thumbnail: "https://c.cloudflarestream.com/uid1/thumbnails/thumbnail.jpg",
	});
});

test("a failed video carries Stream's reason; a too long one our own", async () => {
	const failed = fakeStream(() => video({ state: "error", errorReasonCode: "ERR_MALFORMED_VIDEO", errorReasonText: "The video is malformed." }));
	assert.equal((await failed.api.video("uid1"))!.reason, "The video is malformed.");
	const long = fakeStream(() => video({ state: "error", errorReasonCode: "ERR_DURATION_EXCEED_CONSTRAINT", errorReasonText: "Video duration exceeds the max" }));
	assert.equal((await long.api.video("uid1"))!.reason, "tooLong");
});

test("a video Stream does not have is null", async () => {
	const { api } = fakeStream(() => json(null, 404));
	assert.equal(await api.video("uid1"), null);
});

test("the MP4 is asked for once, then followed until it is ready", async () => {
	let made = false;
	const { seen, api } = fakeStream((url, init) => {
		if (init.method === "POST") {
			made = true;
			return json({ default: { status: "inprogress", url: "https://c/uid1/downloads/default.mp4", percentComplete: 0 } });
		}
		return json(made ? { default: { status: "ready", url: "https://c/uid1/downloads/default.mp4", percentComplete: 100 } } : {});
	});
	assert.deepEqual(await api.mp4("uid1"), { ready: false, failed: false, url: "https://c/uid1/downloads/default.mp4" });
	assert.deepEqual(await api.mp4("uid1"), { ready: true, failed: false, url: "https://c/uid1/downloads/default.mp4" });
	assert.equal(seen.filter((call) => call.init.method === "POST").length, 1);
	assert.equal(seen[0]!.url, `${BASE}/uid1/downloads`);
});

test("removing a video that is already gone is fine", async () => {
	const { seen, api } = fakeStream(() => json(null, 404));
	await api.remove("uid1");
	assert.equal(seen[0]!.init.method, "DELETE");
	assert.equal(seen[0]!.url, `${BASE}/uid1`);
});

test("a key Stream refuses is told apart from other failures", async () => {
	for (const status of [401, 403]) {
		const { api } = fakeStream(() => json(null, status));
		await assert.rejects(api.video("uid1"), (error: unknown) => error instanceof StreamError && error.code === "streamAuth");
	}
	const { api } = fakeStream(() => json(null, 500));
	await assert.rejects(api.remove("uid1"), (error: unknown) => error instanceof StreamError && error.code === "failed");
});

test("Stream's own words for a file it cannot read become our sentence", async () => {
	const { api } = fakeStream(() => video({ state: "error", errorReasonCode: "ERR_NON_VIDEO", errorReasonText: "The file was not recognized as a valid video file." }));
	assert.equal((await api.video("uid1"))!.reason, "notVideo");
});

test("the site a video was uploaded for is read back", async () => {
	const { api } = fakeStream(() => video({ state: "ready" }, { creator: "example.com" }));
	assert.equal((await api.video("uid1"))!.creator, "example.com");
});

test("an MP4 Stream could not make is a failure, not a wait", async () => {
	const { api } = fakeStream(() => json({ default: { status: "error", url: "https://c/uid1/downloads/default.mp4", percentComplete: 0 } }));
	assert.deepEqual(await api.mp4("uid1"), { ready: false, failed: true, url: "https://c/uid1/downloads/default.mp4" });
});

test("a full Stream account is told as such when an upload is asked for", async () => {
	const { api } = fakeStream(() => new Response(JSON.stringify({ success: false, errors: [{ code: 10011, message: "Storage capacity exceeded" }] }), { status: 403 }));
	await assert.rejects(api.createUpload({ size: 1, name: "a", maxDurationSeconds: 300, creator: "x" }), (error: unknown) => error instanceof StreamError && error.code === "storageFull");
});

test("a network failure is a Stream failure, not a crash", async () => {
	const api = streamApi((async () => {
		throw new TypeError("fetch failed");
	}) as typeof fetch, { accountId: "acc", token: "t" });
	await assert.rejects(api.video("uid1"), (error: unknown) => error instanceof StreamError && error.code === "failed");
});
