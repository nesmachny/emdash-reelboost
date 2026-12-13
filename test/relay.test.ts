import assert from "node:assert/strict";
import { test } from "node:test";

import { siteRelay } from "../src/admin/relay.ts";
import { tusUpload } from "../src/admin/tus.ts";

/** The site's two routes, as the admin page reaches them: Stream behind them is a tus server in memory. */
function site(options: { down?: number[] } = {}) {
	let stored = 0;
	let calls = 0;
	const asked: string[] = [];
	const fetch = async (url: string, init: RequestInit = {}) => {
		calls++;
		const headers = new Headers(init.headers);
		asked.push(`${init.method} ${url}`);
		assert.equal(init.method, "POST");
		assert.equal(headers.get("x-emdash-request"), "1");
		assert.equal(init.credentials, "same-origin");
		if (options.down?.includes(calls)) return new Response("busy", { status: 503 });
		const wrap = (status: number, offset: number | null) => Response.json({ success: true, data: { status, offset } });
		if (url.startsWith("/_emdash/api/plugins/reelboost/uploaded")) {
			assert.deepEqual(JSON.parse(String(init.body)), { id: "r1" });
			return wrap(200, stored);
		}
		const query = new URL(url, "https://site.example").searchParams;
		assert.equal(new URL(url, "https://site.example").pathname, "/_emdash/api/plugins/reelboost/chunk");
		assert.equal(query.get("id"), "r1");
		assert.equal(headers.get("content-type"), "application/octet-stream");
		const size = (init.body as Blob).size;
		if (Number(query.get("offset")) !== stored) return wrap(409, null);
		stored += size;
		return wrap(204, stored);
	};
	return { fetch, asked, stored: () => stored };
}

const file = new Blob([new Uint8Array(250)]);
const noWait = async () => {};

test("the whole file reaches Stream through the site's routes, piece by piece", async () => {
	const fake = site();
	const progress: number[] = [];
	await tusUpload({ url: "r1", file, chunkSize: 100, fetch: siteRelay("r1", fake.fetch), onProgress: (sent) => progress.push(sent), wait: noWait });
	assert.equal(fake.stored(), 250);
	assert.deepEqual(progress, [100, 200, 250]);
	assert.ok(fake.asked.every((line) => line.startsWith("POST /_emdash/api/plugins/reelboost/")));
});

test("the site answering 503 is waited out: the page asks where the upload stopped and goes on", async () => {
	const fake = site({ down: [2] });
	await tusUpload({ url: "r1", file, chunkSize: 100, fetch: siteRelay("r1", fake.fetch), wait: noWait });
	assert.equal(fake.stored(), 250);
	assert.ok(fake.asked.some((line) => line.includes("/uploaded")));
});

test("a refusal by the site stops the upload with its words", async () => {
	let calls = 0;
	const refusing = async () => (calls++, Response.json({ error: { message: "no such reel", details: { code: "gone" } } }, { status: 409 }));
	await assert.rejects(tusUpload({ url: "r1", file, chunkSize: 100, fetch: siteRelay("r1", refusing), wait: noWait }), /answered 422/);
	assert.equal(calls, 1);
});
