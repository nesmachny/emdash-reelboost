import assert from "node:assert/strict";
import { test } from "node:test";

import { newCache, reelStore, StoreBusy } from "../src/core/store.ts";
import { DEFAULT_SETTINGS, emptyReel } from "../src/core/types.ts";
import { memoryKv } from "./memory.ts";

test("a site that has stored nothing has no reels and the default settings", async () => {
	const store = reelStore(memoryKv(), newCache());
	assert.deepEqual(await store.reels(), []);
	assert.deepEqual(await store.settings(), DEFAULT_SETTINGS);
	assert.deepEqual(await store.cached(0), { reels: [], settings: DEFAULT_SETTINGS });
});

test("a change to the list is stored and read back", async () => {
	const kv = memoryKv();
	const written = await reelStore(kv, newCache()).updateReels((reels) => [...reels, emptyReel("a")]);
	assert.deepEqual(written.map((reel) => reel.id), ["a"]);
	assert.deepEqual((await reelStore(kv, newCache()).reels()).map((reel) => reel.id), ["a"]);
});

test("two writers at once: the second change is made again on top of the first, and both are kept", async () => {
	const kv = memoryKv();
	const mine = reelStore(kv, newCache());
	const theirs = reelStore(kv, newCache());
	kv.beforeWrite = async () => {
		await theirs.updateReels((reels) => [...reels, emptyReel("theirs")]);
	};
	const written = await mine.updateReels((reels) => [...reels, emptyReel("mine")]);
	assert.deepEqual(written.map((reel) => reel.id), ["theirs", "mine"]);
	assert.deepEqual((await mine.reels()).map((reel) => reel.id), ["theirs", "mine"]);
});

test("a list that keeps changing under the writer: it gives up after three tries and says so", async () => {
	const kv = memoryKv();
	const mine = reelStore(kv, newCache());
	const theirs = reelStore(kv, newCache());
	let interruptions = 0;
	const interrupt = async (): Promise<void> => {
		interruptions++;
		await theirs.updateReels((reels) => [...reels, emptyReel(`t${interruptions}`)]);
		kv.beforeWrite = interrupt;
	};
	kv.beforeWrite = interrupt;
	await assert.rejects(mine.updateReels((reels) => [...reels, emptyReel("mine")]), StoreBusy);
	assert.equal(interruptions, 3);
});

test("pages read a copy that is at most 30 seconds old", async () => {
	const kv = memoryKv();
	const page = reelStore(kv, newCache());
	const admin = reelStore(kv, newCache());
	assert.deepEqual((await page.cached(0)).reels, []);
	await admin.updateReels(() => [emptyReel("new")]);
	await admin.saveSettings({ ...DEFAULT_SETTINGS, side: "left" });
	const reads = kv.reads;
	assert.deepEqual((await page.cached(29_999)).reels, []);
	assert.equal(kv.reads, reads, "a fresh copy is not read again");
	const later = await page.cached(30_001);
	assert.deepEqual(later.reels.map((reel) => reel.id), ["new"]);
	assert.equal(later.settings.side, "left");
});

test("the copy is shared by everything in one isolate, whichever request's store reads it", async () => {
	const kv = memoryKv();
	const isolate = newCache();
	await reelStore(kv, isolate).cached(0);
	const reads = kv.reads;
	await reelStore(kv, isolate).cached(10);
	assert.equal(kv.reads, reads);
});

test("a write is seen at once where it was made", async () => {
	const kv = memoryKv();
	const store = reelStore(kv, newCache());
	await store.cached(0);
	await store.updateReels(() => [emptyReel("a")]);
	await store.saveSettings({ ...DEFAULT_SETTINGS, radius: 12 });
	const now = await store.cached(1);
	assert.deepEqual(now.reels.map((reel) => reel.id), ["a"]);
	assert.equal(now.settings.radius, 12);
});

test("settings stored by an older version are read with today's defaults for what they lack", async () => {
	const kv = memoryKv();
	await kv.compareAndSet("state:settings", null, { side: "left" });
	assert.deepEqual(await reelStore(kv, newCache()).settings(), { ...DEFAULT_SETTINGS, side: "left" });
});
