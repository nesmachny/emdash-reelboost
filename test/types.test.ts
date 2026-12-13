import assert from "node:assert/strict";
import { test } from "node:test";

import { DEFAULT_SETTINGS, emptyReel } from "../src/core/types.ts";

test("a new reel is off, for the whole site, without a video or a language", () => {
	const reel = emptyReel("r1");
	assert.equal(reel.id, "r1");
	assert.equal(reel.on, false);
	assert.equal(reel.where, "all");
	assert.equal(reel.stream.state, "none");
	assert.deepEqual(reel.locales, []);
});

test("two new reels share no arrays or objects", () => {
	const a = emptyReel("a");
	const b = emptyReel("b");
	a.locales.push("en");
	a.places.push("/x");
	a.stream.uid = "u";
	assert.deepEqual(b.locales, []);
	assert.deepEqual(b.places, []);
	assert.equal(b.stream.uid, "");
});

test("the default settings: bottom right, 20 px from both edges, dark accent, 28 px corners", () => {
	assert.deepEqual(DEFAULT_SETTINGS, { side: "right", gapX: 20, gapY: 20, accent: "#2d2d2d", radius: 28 });
});
