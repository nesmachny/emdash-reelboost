import assert from "node:assert/strict";
import { test } from "node:test";

import { parseYouTube, youtubePosterCandidates, youtubeSmallPoster } from "../src/core/youtube.ts";

const ID = "abcDEF12345";

test("a Shorts link is a vertical video", () => {
	assert.deepEqual(parseYouTube(`https://www.youtube.com/shorts/${ID}`), { id: ID, vertical: true });
	assert.deepEqual(parseYouTube(`https://www.youtube.com/shorts/${ID}?si=x`), { id: ID, vertical: true });
	assert.deepEqual(parseYouTube(`https://youtube.com/shorts/${ID}/`), { id: ID, vertical: true });
});

test("the other forms of a link are horizontal videos", () => {
	for (const url of [
		`https://youtu.be/${ID}`,
		`https://youtu.be/${ID}?si=abc`,
		`https://www.youtube.com/watch?v=${ID}&t=30`,
		`https://m.youtube.com/watch?v=${ID}`,
		`https://www.youtube.com/embed/${ID}`,
		`  https://www.youtube.com/watch?feature=share&v=${ID}  `,
	]) {
		assert.deepEqual(parseYouTube(url), { id: ID, vertical: false }, url);
	}
});

test("anything that is not a YouTube video link is refused", () => {
	for (const url of [
		"",
		ID,
		"https://vimeo.com/1",
		"https://www.youtube.com/watch?v=short",
		`https://www.youtube.com/watch?v=${ID}x`,
		`https://evil.example/youtube.com/shorts/${ID}`,
		`https://youtube.com.evil.example/shorts/${ID}`,
		"javascript:alert(1)",
		"https://www.youtube.com/",
		"https://www.youtube.com/channel/UCabcDEF12345",
		`ftp://www.youtube.com/shorts/${ID}`,
	]) {
		assert.equal(parseYouTube(url), null, url);
	}
});

test("a vertical video's picture: the one in its own shape first", () => {
	assert.deepEqual(youtubePosterCandidates("X", true), ["https://i.ytimg.com/vi/X/oar2.jpg", "https://i.ytimg.com/vi/X/maxresdefault.jpg", "https://i.ytimg.com/vi/X/mqdefault.jpg"]);
});

test("a horizontal video's picture: the large one, else the small one; neither has black bars", () => {
	assert.deepEqual(youtubePosterCandidates("X", false), ["https://i.ytimg.com/vi/X/maxresdefault.jpg", "https://i.ytimg.com/vi/X/mqdefault.jpg"]);
	assert.equal(youtubeSmallPoster("X"), "https://i.ytimg.com/vi/X/mqdefault.jpg");
});

// Review, 2026-12-11: the refusal message itself suggests "youtu.be/…", without https://.
test("a link pasted without https:// is read like the full one", () => {
	assert.deepEqual(parseYouTube("youtu.be/jNQXAC9IVRw"), { id: "jNQXAC9IVRw", vertical: false });
	assert.deepEqual(parseYouTube("www.youtube.com/shorts/jNQXAC9IVRw"), { id: "jNQXAC9IVRw", vertical: true });
	assert.deepEqual(parseYouTube("youtube.com/watch?v=jNQXAC9IVRw&t=30"), { id: "jNQXAC9IVRw", vertical: false });
	assert.equal(parseYouTube("javascript:alert(1)//youtu.be/jNQXAC9IVRw"), null);
	assert.equal(parseYouTube("example.com/watch?v=jNQXAC9IVRw"), null);
});
