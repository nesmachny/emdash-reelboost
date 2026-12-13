import assert from "node:assert/strict";
import { test } from "node:test";

import type { SiteLocales } from "../src/core/match.ts";
import { DEFAULT_SETTINGS, emptyReel, type Reel } from "../src/core/types.ts";
import { canEnable, cleanReel, cleanSettings, type Problem } from "../src/core/validate.ts";

const site: SiteLocales = { locales: ["en", "de"], defaultLocale: "en" };
const LINK = "https://www.youtube.com/shorts/abcDEF12345";

function input(change: Record<string, unknown> = {}): Record<string, unknown> {
	return { name: "Welcome", source: "youtube", youtubeUrl: LINK, locales: ["en"], texts: {}, where: "all", places: [], ...change };
}

function ok(result: ReturnType<typeof cleanReel>): Reel {
	if ("problems" in result) assert.fail("refused: " + JSON.stringify(result.problems));
	return result.reel;
}

function problems(result: ReturnType<typeof cleanReel>): Problem[] {
	if ("reel" in result) assert.fail("accepted");
	return result.problems;
}

test("a new YouTube reel is taken with its video id and shape", () => {
	const reel = ok(cleanReel(input(), null, site));
	assert.equal(reel.name, "Welcome");
	assert.equal(reel.youtubeId, "abcDEF12345");
	assert.equal(reel.orientation, "vertical");
	assert.deepEqual(reel.locales, ["en"]);
	assert.equal(reel.on, false);
});

test("what only the server sets is kept from the stored reel, whatever the input says", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", posterSmall: "/s.jpg", mediaIds: ["m1"], locales: ["en"], on: true };
	const reel = ok(cleanReel(input({ id: "other", poster: "/evil.jpg", mediaIds: ["x"], on: false, stream: { uid: "stolen" } }), before, site));
	assert.equal(reel.id, "r1");
	assert.equal(reel.poster, "/p.jpg");
	assert.equal(reel.posterSmall, "/s.jpg");
	assert.deepEqual(reel.mediaIds, ["m1"]);
	assert.equal(reel.on, true);
	assert.equal(reel.stream.uid, "");
});

test("a name is required, trimmed and cut at 120 characters", () => {
	assert.deepEqual(problems(cleanReel(input({ name: "   " }), null, site)), [{ field: "name", code: "nameRequired" }]);
	assert.equal(ok(cleanReel(input({ name: "  Hi  " }), null, site)).name, "Hi");
	assert.equal(ok(cleanReel(input({ name: "x".repeat(200) }), null, site)).name.length, 120);
});

test("a link that is not a YouTube video is refused", () => {
	assert.deepEqual(problems(cleanReel(input({ youtubeUrl: "https://vimeo.com/1" }), null, site)), [{ field: "youtube", code: "youtubeLink" }]);
});

test("another video: the old poster is dropped", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", orientation: "vertical", poster: "/p.jpg", posterSmall: "/s.jpg", locales: ["en"], on: true };
	const reel = ok(cleanReel(input({ youtubeUrl: "https://youtu.be/zzzzzzzzzzz" }), before, site));
	assert.equal(reel.youtubeId, "zzzzzzzzzzz");
	assert.equal(reel.orientation, "vertical");
	assert.equal(reel.poster, "");
	assert.equal(reel.posterSmall, "");
	assert.equal(reel.on, false, "a reel without a poster cannot stay on");
});

// Owner, 2026-12-11: vertical formats only.
test("every reel is vertical, whatever shape is asked for or the link suggests", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", orientation: "vertical", poster: "/p.jpg", locales: ["en"] };
	assert.equal(ok(cleanReel(input({ orientation: "horizontal" }), before, site)).orientation, "vertical");
	assert.equal(ok(cleanReel(input({ orientation: "horizontal" }), before, site)).poster, "/p.jpg");
	assert.equal(ok(cleanReel(input({ youtubeUrl: "https://youtu.be/zzzzzzzzzzz" }), null, site)).orientation, "vertical");
	assert.equal(ok(cleanReel(input({ source: "stream", orientation: "horizontal" }), null, site)).orientation, "vertical");
});

test("languages: only the site's, lower case, each once; one is required", () => {
	assert.deepEqual(ok(cleanReel(input({ locales: ["DE", "de", "fr", "en"] }), null, site)).locales, ["de", "en"]);
	assert.deepEqual(problems(cleanReel(input({ locales: ["fr"] }), null, site)), [{ field: "locales", code: "localeRequired" }]);
	assert.deepEqual(problems(cleanReel(input({ locales: "en" }), null, site)), [{ field: "locales", code: "localeRequired" }]);
});

test("texts are kept for the ticked languages only, trimmed and cut", () => {
	const reel = ok(cleanReel(input({
		locales: ["en"],
		texts: {
			en: { caption: "  " + "c".repeat(100), headline: "h".repeat(200), buttonText: "b".repeat(60), buttonUrl: " https://example.com/x " },
			de: { caption: "Hallo", headline: "", buttonText: "", buttonUrl: "" },
		},
	}), null, site));
	assert.deepEqual(Object.keys(reel.texts), ["en"]);
	assert.equal(reel.texts.en?.caption.length, 80);
	assert.equal(reel.texts.en?.headline.length, 120);
	assert.equal(reel.texts.en?.buttonText.length, 40);
	assert.equal(reel.texts.en?.buttonUrl, "https://example.com/x");
});

test("a ticked language without texts gets empty ones", () => {
	const reel = ok(cleanReel(input({ locales: ["en", "de"], texts: { en: { caption: "Hi" } } }), null, site));
	assert.deepEqual(reel.texts.de, { caption: "", headline: "", buttonText: "", buttonUrl: "" });
	assert.equal(reel.texts.en?.caption, "Hi");
});

test("a button link must be a web address, a mail or phone link, or a path on the site", () => {
	for (const url of ["https://wa.me/123", "http://example.com", "mailto:a@example.com", "tel:+351123", "/contact"]) {
		const reel = ok(cleanReel(input({ texts: { en: { buttonText: "Go", buttonUrl: url } } }), null, site));
		assert.equal(reel.texts.en?.buttonUrl, url);
	}
	for (const url of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "wa.me/123", "JAVASCRIPT:alert(1)"]) {
		assert.deepEqual(problems(cleanReel(input({ texts: { en: { buttonText: "Go", buttonUrl: url } } }), null, site)), [{ field: "buttonUrl", code: "buttonUrl", locale: "en" }], url);
	}
});

test("half a button is refused: a text without a link, or a link without a text", () => {
	assert.deepEqual(problems(cleanReel(input({ texts: { en: { buttonText: "Go", buttonUrl: "" } } }), null, site)), [{ field: "button", code: "buttonHalf", locale: "en" }]);
	assert.deepEqual(problems(cleanReel(input({ texts: { en: { buttonText: "", buttonUrl: "/x" } } }), null, site)), [{ field: "button", code: "buttonHalf", locale: "en" }]);
});

test("chosen places: trimmed, with a leading slash; one is required", () => {
	assert.deepEqual(ok(cleanReel(input({ where: "places", places: [" services ", "", "/blog/"] }), null, site)).places, ["/services", "/blog"]);
	assert.deepEqual(ok(cleanReel(input({ where: "places", places: ["/"] }), null, site)).places, ["/"]);
	assert.deepEqual(problems(cleanReel(input({ where: "places", places: ["  "] }), null, site)), [{ field: "places", code: "placeRequired" }]);
	assert.equal(ok(cleanReel(input({ where: "elsewhere" }), null, site)).where, "all");
});

test("every problem of a reel is reported at once", () => {
	const found = problems(cleanReel(input({ name: "", youtubeUrl: "x", locales: [] }), null, site));
	assert.deepEqual(found.map((problem) => problem.code), ["nameRequired", "youtubeLink", "localeRequired"]);
});

test("input that is not an object is refused, not thrown on", () => {
	assert.equal("problems" in cleanReel(null, null, site), true);
	assert.equal("problems" in cleanReel("reel", null, site), true);
});

test("an own-file reel may be saved before its video is uploaded, and keeps its video afterwards", () => {
	const fresh = ok(cleanReel(input({ source: "stream", youtubeUrl: "" }), null, site));
	assert.equal(fresh.source, "stream");
	assert.equal(fresh.stream.state, "none");
	const stored: Reel = { ...fresh, id: "r1", stream: { uid: "u1", state: "ready", reason: "", hls: "h", mp4: "m", duration: 9 }, poster: "/p.jpg", posterSmall: "/s.jpg", mini: "/m.mp4", on: true };
	const again = ok(cleanReel(input({ source: "stream", name: "Renamed" }), stored, site));
	assert.equal(again.stream.uid, "u1");
	assert.equal(again.mini, "/m.mp4");
	assert.equal(again.on, true);
});

test("changing the source drops the other source's video", () => {
	const stored: Reel = { ...emptyReel("r1"), name: "A", source: "stream", locales: ["en"], stream: { uid: "u1", state: "ready", reason: "", hls: "h", mp4: "m", duration: 9 }, poster: "/p.jpg", posterSmall: "/s.jpg", mini: "/m.mp4", on: true };
	const youtube = ok(cleanReel(input(), stored, site));
	assert.equal(youtube.stream.uid, "");
	assert.equal(youtube.mini, "");
	assert.equal(youtube.poster, "");
	assert.equal(youtube.on, false);
	const back = ok(cleanReel(input({ source: "stream" }), { ...youtube, poster: "/y.jpg" }, site));
	assert.equal(back.youtubeId, "");
	assert.equal(back.poster, "");
});

test("settings out of range fall back to the defaults, one by one", () => {
	assert.deepEqual(cleanSettings({ side: "top", gapX: -5, gapY: 9999, accent: "red", radius: "x" }), DEFAULT_SETTINGS);
	assert.deepEqual(cleanSettings(null), DEFAULT_SETTINGS);
	assert.deepEqual(cleanSettings({ side: "left", gapX: 8, gapY: 140, accent: "#C4552E", radius: 0 }), { side: "left", gapX: 8, gapY: 140, accent: "#c4552e", radius: 0 });
	assert.deepEqual(cleanSettings({ side: "left", gapX: 33.6, accent: "#fff" }), { ...DEFAULT_SETTINGS, side: "left", gapX: 34 });
});

test("a reel is switched on only when it can play", () => {
	const playable: Reel = { ...emptyReel("r1"), source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg" };
	assert.equal(canEnable(playable), null);
	// A YouTube reel without its picture says so: "the video is not ready" would be wrong for it.
	assert.deepEqual(canEnable({ ...playable, poster: "" }), { field: "video", code: "noPicture" });
	assert.deepEqual(canEnable({ ...emptyReel("r2"), source: "stream" }), { field: "video", code: "notReady" });
});

test("a place pasted with its language prefix or as a full address is reduced to the path", () => {
	assert.deepEqual(ok(cleanReel(input({ where: "places", places: ["/de/services", "https://example.com/en/blog/?utm=x#top", "/pricing?x=1"] }), null, site)).places, ["/services", "/blog", "/pricing"]);
	assert.deepEqual(ok(cleanReel(input({ where: "places", places: ["/services", "services/", "/de/services"] }), null, site)).places, ["/services"]);
});

test("pictures that are dropped are no longer listed as the reel's media", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", mediaIds: ["m1"], locales: ["en"] };
	assert.deepEqual(ok(cleanReel(input({ youtubeUrl: "https://youtu.be/zzzzzzzzzzz" }), before, site)).mediaIds, []);
});

test("the stored reel is not changed by cleaning", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", mediaIds: ["m1"], locales: ["en"] };
	const copy = structuredClone(before);
	cleanReel(input({ name: "New", youtubeUrl: "https://youtu.be/zzzzzzzzzzz", locales: ["de"] }), before, site);
	assert.deepEqual(before, copy);
});

test("an older horizontal reel, saved again, turns vertical and gives up its picture, so a vertical one is fetched", () => {
	const before: Reel = { ...emptyReel("r1"), name: "Old", source: "youtube", youtubeId: "abcDEF12345", orientation: "horizontal", poster: "/p.jpg", posterSmall: "/s.jpg", mediaIds: ["m1", "m2"], locales: ["en"] };
	const turned = ok(cleanReel(input({ orientation: "horizontal" }), before, site));
	assert.equal(turned.orientation, "vertical");
	assert.equal(turned.poster, "");
	assert.deepEqual(turned.mediaIds, []);
});

test("a Cyrillic place is stored one way, whether typed or pasted as a full address", () => {
	assert.deepEqual(ok(cleanReel(input({ where: "places", places: ["/услуги", "https://example.com/en/%D1%83%D1%81%D0%BB%D1%83%D0%B3%D0%B8/"] }), null, site)).places, ["/услуги"]);
});
