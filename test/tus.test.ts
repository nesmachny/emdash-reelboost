import assert from "node:assert/strict";
import { test } from "node:test";

import { tusUpload } from "../src/admin/tus.ts";

interface Sent { method: string; offset: number; size: number; headers: Record<string, string> }

/** A tus server in memory: it takes PATCHes at the right offset and answers HEAD with what it has. */
function server(options: { failAt?: number[] } = {}) {
	let stored = 0;
	let calls = 0;
	const sent: Sent[] = [];
	const fetch = async (url: string, init: RequestInit = {}) => {
		calls++;
		const headers = Object.fromEntries(new Headers(init.headers).entries());
		const method = init.method ?? "GET";
		if (options.failAt?.includes(calls)) {
			// The connection breaks halfway: half the chunk arrived.
			if (method === "PATCH") stored += Math.floor(((init.body as Blob).size) / 2);
			throw new TypeError("network down");
		}
		assert.equal(url, "https://upload.example/abc");
		assert.equal(headers["tus-resumable"], "1.0.0");
		if (method === "HEAD") {
			sent.push({ method, offset: stored, size: 0, headers });
			return new Response(null, { status: 200, headers: { "Upload-Offset": String(stored) } });
		}
		const offset = Number(headers["upload-offset"]);
		const size = (init.body as Blob).size;
		sent.push({ method, offset, size, headers });
		if (offset !== stored) return new Response(null, { status: 409 });
		stored += size;
		return new Response(null, { status: 204, headers: { "Upload-Offset": String(stored) } });
	};
	return { fetch, sent, stored: () => stored };
}

const file = new Blob([new Uint8Array(250)]);
const noWait = async () => {};

test("a file is sent in chunks, each at the offset the server has, with progress after each", async () => {
	const tus = server();
	const progress: number[] = [];
	await tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch: tus.fetch, onProgress: (sent) => progress.push(sent), wait: noWait });
	assert.deepEqual(tus.sent.map((item) => [item.method, item.offset, item.size]), [["PATCH", 0, 100], ["PATCH", 100, 100], ["PATCH", 200, 50]]);
	assert.equal(tus.sent[0]!.headers["content-type"], "application/offset+octet-stream");
	assert.deepEqual(progress, [100, 200, 250]);
	assert.equal(tus.stored(), 250);
});

test("after a broken connection it asks the server where it stopped and goes on from there", async () => {
	const tus = server({ failAt: [2] });
	await tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch: tus.fetch, wait: noWait });
	// The second PATCH breaks after 50 of its 100 bytes: HEAD finds 150, and the rest goes from there.
	assert.deepEqual(tus.sent.map((item) => [item.method, item.offset, item.size]), [["PATCH", 0, 100], ["HEAD", 150, 0], ["PATCH", 150, 100]]);
	assert.equal(tus.stored(), 250);
});

test("it gives up after the last retry, with the reason", async () => {
	const tus = server({ failAt: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
	await assert.rejects(tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch: tus.fetch, wait: noWait, retries: 3 }), /network down/);
});

test("a refusal from the server is not retried", async () => {
	let calls = 0;
	const fetch = async () => {
		calls++;
		return new Response("gone", { status: 404 });
	};
	await assert.rejects(tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch, wait: noWait }), /404/);
	assert.equal(calls, 1);
});

test("an aborted upload stops and says so", async () => {
	const tus = server();
	const controller = new AbortController();
	const sending = tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch: tus.fetch, wait: noWait, signal: controller.signal, onProgress: () => controller.abort() });
	await assert.rejects(sending, { name: "AbortError" });
	assert.equal(tus.sent.length, 1);
});

test("a server that keeps disagreeing about the offset is given up on, not asked forever", async () => {
	let calls = 0;
	const fetch = async (_url: string, init: RequestInit = {}) => {
		calls++;
		if (calls > 50) throw new Error("looping");
		return init.method === "HEAD" ? new Response(null, { status: 200, headers: { "Upload-Offset": "0" } }) : new Response(null, { status: 409 });
	};
	await assert.rejects(tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch, wait: noWait, retries: 3 }), /offset/);
	assert.ok(calls <= 10, String(calls));
});

// Review, 2026-12-11: one 502/503/429 from Stream must not throw away a half-sent 500 MB video.
test("a passing server error or a rate limit is waited out and the upload resumes", async () => {
	let stored = 0;
	let calls = 0;
	const sent: string[] = [];
	const fetch = async (_url: string, init: RequestInit = {}) => {
		calls++;
		sent.push(`${init.method}:${calls}`);
		if (calls === 2) return new Response(null, { status: 503 });
		if (calls === 3) return new Response(null, { status: 429 });
		if (init.method === "HEAD") return new Response(null, { status: 200, headers: { "Upload-Offset": String(stored) } });
		stored += (init.body as Blob).size;
		return new Response(null, { status: 204, headers: { "Upload-Offset": String(stored) } });
	};
	await tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch, wait: noWait });
	assert.equal(stored, 250);
});

test("a server answer without Upload-Offset is an error, not a silent restart from zero", async () => {
	const fetch = async () => new Response(null, { status: 204 });
	await assert.rejects(tusUpload({ url: "https://upload.example/abc", file, chunkSize: 100, fetch, wait: noWait }), /offset/);
});
