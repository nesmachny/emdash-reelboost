import assert from "node:assert/strict";
import { test } from "node:test";

import { isPlayable, pickReel, placeMatches, resolveLocale, stripLocale, type SiteLocales } from "../src/core/match.ts";
import { emptyReel, type Reel } from "../src/core/types.ts";

const site: SiteLocales = { locales: ["en", "de"], defaultLocale: "en" };

function youtube(id: string, change: Partial<Reel> = {}): Reel {
	return { ...emptyReel(id), source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", locales: ["en"], on: true, ...change };
}

function own(id: string, change: Partial<Reel> = {}): Reel {
	return {
		...emptyReel(id),
		source: "stream",
		stream: { uid: "u1", state: "ready", reason: "", hls: "https://v.example/h.m3u8", mp4: "https://v.example/v.mp4", duration: 30 },
		poster: "/p.jpg",
		posterSmall: "/s.jpg",
		mini: "/m.mp4",
		locales: ["en"],
		on: true,
		...change,
	};
}

test("the page's language: what EmDash says, else the path's first segment, else the default", () => {
	assert.equal(resolveLocale("de", "/x", site), "de");
	assert.equal(resolveLocale("DE", "/x", site), "de");
	assert.equal(resolveLocale(null, "/de/x", site), "de");
	assert.equal(resolveLocale(null, "/DE/x", site), "de");
	assert.equal(resolveLocale(null, "/x", site), "en");
	assert.equal(resolveLocale("fr", "/x", site), "en");
	assert.equal(resolveLocale("fr", "/de/x", site), "de");
});

test("a path loses its language prefix and its trailing slash", () => {
	assert.equal(stripLocale("/de/services/a/", site), "/services/a");
	assert.equal(stripLocale("/de", site), "/");
	assert.equal(stripLocale("/de/", site), "/");
	assert.equal(stripLocale("/", site), "/");
	assert.equal(stripLocale("", site), "/");
	assert.equal(stripLocale("/services", site), "/services");
	assert.equal(stripLocale("/services/", site), "/services");
	assert.equal(stripLocale("/design", site), "/design");
	assert.equal(stripLocale("/en/pricing", site), "/pricing");
});

test("a place covers its page and everything under it; \"/\" is the home page only", () => {
	assert.equal(placeMatches("/", "/"), true);
	assert.equal(placeMatches("/", "/services"), false);
	assert.equal(placeMatches("/services", "/services"), true);
	assert.equal(placeMatches("/services/", "/services/a"), true);
	assert.equal(placeMatches("/services", "/servicesx"), false);
	assert.equal(placeMatches("services", "/services/a"), true);
	assert.equal(placeMatches("/Services", "/services"), true);
	assert.equal(placeMatches("", "/"), false);
	assert.equal(placeMatches("   ", "/services"), false);
});

test("a YouTube reel plays with a video id and a poster", () => {
	assert.equal(isPlayable(youtube("a")), true);
	assert.equal(isPlayable(youtube("a", { poster: "" })), false);
	assert.equal(isPlayable(youtube("a", { youtubeId: "" })), false);
});

test("an own file plays when it is ready and has a poster, a mini video and a source", () => {
	assert.equal(isPlayable(own("a")), true);
	assert.equal(isPlayable(own("a", { mini: "" })), false);
	assert.equal(isPlayable(own("a", { poster: "" })), false);
	assert.equal(isPlayable(own("a", { stream: { ...own("a").stream, state: "processing" } })), false);
	assert.equal(isPlayable(own("a", { stream: { ...own("a").stream, hls: "", mp4: "" } })), false);
	assert.equal(isPlayable(own("a", { stream: { ...own("a").stream, hls: "" } })), true);
});

test("the first reel in the list that fits the page is shown", () => {
	const reels = [youtube("first"), youtube("second")];
	assert.equal(pickReel(reels, "en", "/pricing")?.id, "first");
	assert.equal(pickReel([...reels].reverse(), "en", "/pricing")?.id, "second");
});

test("a reel that is off, in another language, or not playable is passed over", () => {
	assert.equal(pickReel([youtube("off", { on: false }), youtube("next")], "en", "/")?.id, "next");
	assert.equal(pickReel([youtube("de", { locales: ["de"] }), youtube("next")], "en", "/")?.id, "next");
	assert.equal(pickReel([own("processing", { stream: { ...own("x").stream, state: "processing" } }), youtube("next")], "en", "/")?.id, "next");
	assert.equal(pickReel([own("no-mini", { mini: "" }), youtube("next")], "en", "/")?.id, "next");
});

test("a reel for chosen places shows there and nowhere else", () => {
	const reels = [youtube("services", { where: "places", places: ["/services", "/"] }), youtube("everywhere")];
	assert.equal(pickReel(reels, "en", "/services/wardrobe")?.id, "services");
	assert.equal(pickReel(reels, "en", "/")?.id, "services");
	assert.equal(pickReel(reels, "en", "/blog")?.id, "everywhere");
});

test("no reel fits: nothing is shown", () => {
	assert.equal(pickReel([], "en", "/"), null);
	assert.equal(pickReel([youtube("de", { locales: ["de"] })], "en", "/"), null);
	assert.equal(pickReel([youtube("places", { where: "places", places: [] })], "en", "/"), null);
});

// Review, 2026-12-11: EmDash's page.path is percent-encoded; an editor types a place in plain letters.
test("a place typed in Cyrillic matches the page, whose path arrives percent-encoded", () => {
	const page = stripLocale("/en/%D1%83%D1%81%D0%BB%D1%83%D0%B3%D0%B8/", site);
	assert.equal(placeMatches("/услуги", page), true);
	assert.equal(placeMatches("/%D1%83%D1%81%D0%BB%D1%83%D0%B3%D0%B8", stripLocale("/en/услуги/shopping", site)), true);
	assert.equal(placeMatches("/услуги", stripLocale("/en/%E0%A4%A", site)), false);
});
