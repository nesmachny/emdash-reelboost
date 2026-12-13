import assert from "node:assert/strict";
import { test } from "node:test";

import { mediaClipper, type MediaPort } from "../src/core/clip.ts";

/** A media binding that remembers what it was asked, and fails as told. */
function fakeMedia(fail: (given: number) => boolean) {
	const asked: { given: number; transform: unknown; output: unknown }[] = [];
	const media: MediaPort = {
		input(stream) {
			return {
				transform(transform) {
					return {
						output(output) {
							const read = new Response(stream).arrayBuffer();
							return {
								async media() {
									const given = (await read).byteLength;
									asked.push({ given, transform, output });
									if (fail(given)) throw Object.assign(new Error("MEDIA_TRANSFORMATION_ERROR 9402"), { code: 9402 });
									return new Response(new Uint8Array(30000)).body!;
								},
								async contentType() {
									return "video/mp4";
								},
							};
						},
					};
				},
			};
		},
	};
	return { asked, media };
}

function fakeNet(size: number) {
	const ranges: (string | null)[] = [];
	const fetcher = async (_url: string, init?: RequestInit) => {
		const range = new Headers(init?.headers).get("Range");
		ranges.push(range);
		const end = range ? Math.min(Number(range.split("-")[1]) + 1, size) : size;
		return new Response(new Uint8Array(end), { status: range ? 206 : 200 });
	};
	return { ranges, fetcher };
}

test("the loop is cut from the first 16 MB of the MP4: a 168 px square, 5 s, silent", async () => {
	const net = fakeNet(150_000_000);
	const { asked, media } = fakeMedia(() => false);
	const clip = await mediaClipper(media, net.fetcher).clip("https://c/uid/downloads/default.mp4");
	assert.equal(clip!.mimeType, "video/mp4");
	assert.equal(clip!.bytes.byteLength, 30000);
	assert.deepEqual(net.ranges, ["bytes=0-16777215"]);
	assert.equal(asked[0]!.given, 16777216);
	assert.deepEqual(asked[0]!.transform, { width: 168, height: 168, fit: "cover" });
	assert.deepEqual(asked[0]!.output, { mode: "video", time: "0s", duration: "5s", audio: false });
});

test("when the start alone is not enough, the whole file is tried once", async () => {
	const net = fakeNet(40_000_000);
	const { asked, media } = fakeMedia((given) => given < 40_000_000);
	assert.ok(await mediaClipper(media, net.fetcher).clip("https://c/x.mp4"));
	assert.deepEqual(net.ranges, ["bytes=0-16777215", null]);
	assert.equal(asked.length, 2);
});

test("nothing works: null, not an error", async () => {
	const net = fakeNet(150_000_000);
	const { media } = fakeMedia(() => true);
	assert.equal(await mediaClipper(media, net.fetcher).clip("https://c/x.mp4"), null);
	const offline = mediaClipper(fakeMedia(() => false).media, async () => new Response("no", { status: 502 }));
	assert.equal(await offline.clip("https://c/x.mp4"), null);
});
