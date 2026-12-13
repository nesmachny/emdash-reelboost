import assert from "node:assert/strict";
import { test } from "node:test";

import { advance, type PipelinePorts } from "../src/core/pipeline.ts";
import type { StreamApi, StreamVideo } from "../src/core/stream.ts";
import { emptyReel, type Reel } from "../src/core/types.ts";
import { fakeFetch, memoryDeps } from "./memory.ts";

const THUMB = "https://c.cloudflarestream.com/uid1/thumbnails/thumbnail.jpg";
const MP4 = "https://c.cloudflarestream.com/uid1/downloads/default.mp4";

function uploading(): Reel {
	const reel = emptyReel("r1");
	reel.source = "stream";
	reel.stream = { ...reel.stream, uid: "uid1", state: "uploading" };
	return reel;
}

const readyVideo: StreamVideo = { state: "ready", reason: "", creator: "example.com", duration: 12.5, width: 1080, height: 1920, hls: "https://c.cloudflarestream.com/uid1/manifest/video.m3u8", thumbnail: THUMB };

function ports(video: StreamVideo | null, mp4Ready = true, mini: number | null = 30000, mp4Failed = false) {
	const calls: string[] = [];
	const stream: StreamApi = {
		createUpload: async () => assert.fail("no upload here"),
		video: async () => (calls.push("video"), video),
		mp4: async () => (calls.push("mp4"), { ready: mp4Ready, failed: mp4Failed, url: MP4 }),
		remove: async () => void calls.push("remove"),
	};
	const net = fakeFetch({ [`${THUMB}?time=0s&height=640`]: { bytes: 23000 }, [`${THUMB}?time=0s&width=168&height=168&fit=crop`]: { bytes: 6000 } });
	const memory = memoryDeps();
	const given: PipelinePorts = {
		stream,
		clipper: { clip: async () => (calls.push("clip"), mini === null ? null : { bytes: new ArrayBuffer(mini), mimeType: "video/mp4" }) },
		fetch: net.fetcher,
		keepMedia: memory.deps.keepMedia,
		dropMedia: memory.deps.dropMedia,
	};
	return { calls, given, kept: memory.kept, dropped: memory.dropped };
}

test("still processing at Stream: processing, nothing stored", async () => {
	const { given, kept } = ports({ ...readyVideo, state: "processing" });
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "processing");
	assert.equal(kept.length, 0);
});

test("Stream ready but no MP4 yet: still processing, the MP4 asked for once", async () => {
	const { given, calls, kept } = ports(readyVideo, false);
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "processing");
	assert.deepEqual(calls, ["video", "mp4"]);
	assert.equal(kept.length, 0);
});

test("MP4 ready: two pictures and the loop in the site's media, and the reel is ready", async () => {
	const { given, kept } = ports(readyVideo);
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "ready");
	assert.equal(reel.stream.hls, readyVideo.hls);
	assert.equal(reel.stream.mp4, MP4);
	assert.equal(reel.stream.duration, 12.5);
	assert.equal(reel.orientation, "vertical");
	assert.deepEqual(reel.mediaIds, ["m1", "m2", "m3"]);
	assert.deepEqual(
		kept.map((file) => [file.filename, file.mimeType]),
		[
			["reelboost-r1-poster.jpg", "image/jpeg"],
			["reelboost-r1-poster-small.jpg", "image/jpeg"],
			["reelboost-r1-mini.mp4", "video/mp4"],
		],
	);
	assert.equal(reel.poster, "/media/m1/reelboost-r1-poster.jpg");
	assert.equal(reel.posterSmall, "/media/m2/reelboost-r1-poster-small.jpg");
	assert.equal(reel.mini, "/media/m3/reelboost-r1-mini.mp4");
});

test("Stream's failure: failed, with its reason", async () => {
	const { given } = ports({ ...readyVideo, state: "failed", reason: "The file was not recognized as a valid video file." });
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "failed");
	assert.equal(reel.stream.reason, "The file was not recognized as a valid video file.");
});

test("Stream lost the video: failed", async () => {
	const { given } = ports(null);
	assert.equal((await advance(uploading(), given)).stream.state, "failed");
});

test("no loop could be made: tried again on the next two calls, then failed with miniVideo; kept pictures are let go", async () => {
	const { given, kept, dropped } = ports(readyVideo, true, null);
	let reel = uploading();
	for (const expected of ["processing", "processing", "failed"]) {
		reel = await advance(reel, given);
		assert.equal(reel.stream.state, expected);
	}
	assert.equal(reel.stream.reason, "miniVideo");
	assert.deepEqual(reel.mediaIds, []);
	assert.deepEqual(dropped, kept.map((file) => file.id));
});

test("the media library throwing counts as refusing: nothing it kept is left behind", async () => {
	const { given, dropped } = ports(readyVideo);
	let calls = 0;
	given.keepMedia = async (file) => {
		if (++calls === 2) throw new Error("storage is down");
		return { id: `k${calls}`, url: `/k/${file.filename}` };
	};
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "processing");
	assert.deepEqual(dropped, ["k1"]);
});

test("Stream could not make the MP4: failed", async () => {
	const { given } = ports(readyVideo, false, 30000, true);
	assert.equal((await advance(uploading(), given)).stream.state, "failed");
});

test("nothing changed at Stream: the very same reel comes back, so nothing is written", async () => {
	const processing = { ...uploading(), stream: { ...uploading().stream, state: "processing" as const } };
	const still = ports({ ...readyVideo, state: "processing" });
	assert.equal(await advance(processing, still.given), processing);
	const noMp4 = ports(readyVideo, false);
	assert.equal(await advance(processing, noMp4.given), processing);
});

test("a horizontal own video is refused: owner's rule, vertical formats only", async () => {
	const { given, kept } = ports({ ...readyVideo, width: 1920, height: 1080 });
	const reel = await advance(uploading(), given);
	assert.equal(reel.stream.state, "failed");
	assert.equal(reel.stream.reason, "notVertical");
	assert.equal(kept.length, 0);
});

test("a ready, failed or YouTube reel is left as it is and nothing is asked", async () => {
	for (const reel of [
		{ ...uploading(), stream: { ...uploading().stream, state: "ready" as const } },
		{ ...uploading(), stream: { ...uploading().stream, state: "failed" as const } },
		emptyReel("y"),
	]) {
		const { given, calls } = ports(readyVideo);
		assert.deepEqual(await advance(reel, given), reel);
		assert.deepEqual(calls, []);
	}
});
