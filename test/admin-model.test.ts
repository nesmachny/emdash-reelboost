import assert from "node:assert/strict";
import { test } from "node:test";

import { adminLanguage, draftOf, fill, inputOf, moved, problemAt, say, statusOf, canSave } from "../src/admin/model.ts";
import { emptyReel, type Reel } from "../src/core/types.ts";
import { cleanReel } from "../src/core/validate.ts";

const site = { locales: ["en", "de"], defaultLocale: "en" };

test("the admin speaks Russian to a Russian admin and English to everyone else", () => {
	assert.equal(adminLanguage("ru"), "ru");
	assert.equal(adminLanguage("ru-RU"), "ru");
	assert.equal(adminLanguage("pt"), "en");
	assert.equal(adminLanguage(""), "en");
	assert.equal(adminLanguage(undefined), "en");
});

test("a sentence is looked up by its key, in English when a language lacks it, and the key itself at worst", () => {
	assert.equal(say("ru", "nameRequired"), "Дайте ролику название.");
	assert.equal(say("en", "nameRequired"), "Give the reel a name.");
	assert.equal(say("ru", "no-such-key"), "no-such-key");
});

test("placeholders in a sentence are filled, the rest is left alone", () => {
	assert.equal(fill("{done} of {total}", { done: 3, total: 10 }), "3 of 10");
	assert.equal(fill("{missing} stays", {}), "{missing} stays");
});

test("a new reel's form starts with the site's main language and the whole site", () => {
	const draft = draftOf(null, site);
	assert.equal(draft.id, "");
	assert.deepEqual(draft.locales, ["en"]);
	assert.equal(draft.where, "all");
	assert.equal(draft.source, "youtube");
	assert.equal(draft.youtubeUrl, "");
	assert.equal(draft.placesText, "");
});

test("a stored reel's form gives its video back as a link, and its places one per line", () => {
	const reel: Reel = { ...emptyReel("r1"), name: "A", youtubeId: "abcDEF12345", orientation: "vertical", locales: ["de"], where: "places", places: ["/services", "/"] };
	const draft = draftOf(reel, site);
	assert.equal(draft.youtubeUrl, "https://www.youtube.com/shorts/abcDEF12345");
	assert.equal(draftOf({ ...reel, orientation: "horizontal" }, site).youtubeUrl, "https://youtu.be/abcDEF12345");
	assert.equal(draft.placesText, "/services\n/");
	assert.deepEqual(draft.locales, ["de"]);
});

test("the form's changes do not touch the reel it was made from", () => {
	const reel: Reel = { ...emptyReel("r1"), name: "A", locales: ["en"], texts: { en: { caption: "Hi", headline: "", buttonText: "", buttonUrl: "" } } };
	const draft = draftOf(reel, site);
	draft.locales.push("de");
	draft.texts.en!.caption = "Changed";
	assert.deepEqual(reel.locales, ["en"]);
	assert.equal(reel.texts.en?.caption, "Hi");
});

test("what the form sends is what the server accepts, and saves back to the same form", () => {
	const draft = { ...draftOf(null, site), name: "Welcome", youtubeUrl: "https://youtu.be/abcDEF12345", locales: ["en", "de"], where: "places" as const, placesText: " /services \n\n/blog\n" };
	draft.texts = { en: { caption: "Hi", headline: "", buttonText: "Go", buttonUrl: "/go" } };
	const input = inputOf(draft);
	assert.deepEqual(input.places, ["/services", "/blog"]);
	const saved = cleanReel(input, null, site);
	assert.ok("reel" in saved);
	const again = draftOf({ ...saved.reel, id: "r1" }, site);
	assert.equal(again.placesText, "/services\n/blog");
	assert.equal(again.texts.en?.buttonUrl, "/go");
	assert.deepEqual(again.texts.de, { caption: "", headline: "", buttonText: "", buttonUrl: "" });
});

test("a new reel's form sends no id", () => {
	assert.equal("id" in inputOf(draftOf(null, site)), false);
	assert.equal(inputOf(draftOf({ ...emptyReel("r9"), locales: ["en"] }, site)).id, "r9");
});

test("a reel moves up or down one place, and not past either end", () => {
	assert.deepEqual(moved(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
	assert.deepEqual(moved(["a", "b", "c"], "b", 1), ["a", "c", "b"]);
	assert.deepEqual(moved(["a", "b", "c"], "a", -1), ["a", "b", "c"]);
	assert.deepEqual(moved(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
	assert.deepEqual(moved(["a", "b", "c"], "x", 1), ["a", "b", "c"]);
});

test("a reel is dropped before another one where the editor let it go", () => {
	assert.deepEqual(moved(["a", "b", "c", "d"], "d", "b"), ["a", "d", "b", "c"]);
	assert.deepEqual(moved(["a", "b", "c", "d"], "a", "c"), ["b", "a", "c", "d"]);
	assert.deepEqual(moved(["a", "b"], "a", "a"), ["a", "b"]);
});

test("the server's problems are found by field, and by language for a button", () => {
	const problems = [{ field: "name", code: "nameRequired" }, { field: "button", code: "buttonHalf", locale: "de" }];
	assert.equal(problemAt(problems, "name"), "nameRequired");
	assert.equal(problemAt(problems, "button", "de"), "buttonHalf");
	assert.equal(problemAt(problems, "button", "en"), null);
	assert.equal(problemAt(problems, "places"), null);
});

test("what the list says about each reel", () => {
	const youtube: Reel = { ...emptyReel("a"), youtubeId: "abcDEF12345", poster: "/p.jpg", locales: ["en"] };
	assert.equal(statusOf({ ...youtube, on: true }), "live");
	assert.equal(statusOf(youtube), "off");
	assert.equal(statusOf({ ...youtube, poster: "" }), "noPicture");
	const own: Reel = { ...emptyReel("b"), source: "stream", locales: ["en"] };
	assert.equal(statusOf(own), "noVideo");
	assert.equal(statusOf({ ...own, stream: { ...own.stream, uid: "u", state: "uploading" } }), "uploading");
	assert.equal(statusOf({ ...own, stream: { ...own.stream, uid: "u", state: "processing" } }), "processing");
	assert.equal(statusOf({ ...own, stream: { ...own.stream, uid: "u", state: "failed", reason: "x" } }), "failed");
});

test("a reel is looked at on the site at its first place, in its first language", async () => {
	const { siteAddress } = await import("../src/admin/model.ts");
	const reel: Reel = { ...emptyReel("a"), locales: ["de"], where: "places", places: ["/services", "/blog"] };
	assert.equal(siteAddress(reel, site), "/de/services");
	assert.equal(siteAddress({ ...reel, where: "all" }, site), "/de/");
	assert.equal(siteAddress(reel, { locales: ["en"], defaultLocale: "en" }), "/services");
});

test("languages are named in the admin's language, by their code when unknown", async () => {
	const { languageName } = await import("../src/admin/model.ts");
	assert.equal(languageName("de", "en"), "German");
	assert.equal(languageName("ru", "ru"), "Русский");
});

// Review, 2026-12-11: a YouTube reel whose picture could not be fetched must be savable again, unchanged, to retry.
test("Save is offered for a new reel, for changes, and for a YouTube reel still without its picture", () => {
	const youtube = { ...emptyReel("r1"), source: "youtube" as const, youtubeId: "abcDEF12345" };
	assert.equal(canSave({ dirty: false, stored: null }), true);
	assert.equal(canSave({ dirty: true, stored: youtube }), true);
	assert.equal(canSave({ dirty: false, stored: { ...youtube, poster: "/p.jpg" } }), false);
	assert.equal(canSave({ dirty: false, stored: youtube }), true);
	assert.equal(canSave({ dirty: false, stored: { ...emptyReel("r2"), source: "stream" as const } }), false);
});

test("a file can be picked whenever none is going up in this tab, even when an old upload never finished", async () => {
	const { canPick, shouldPoll } = await import("../src/admin/model.ts");
	for (const state of ["none", "uploading", "ready", "failed"] as const) assert.equal(canPick(state, false), true, state);
	assert.equal(canPick("uploading", true), false);
	assert.equal(canPick("processing", false), false);
	assert.equal(shouldPoll("processing", false), true);
	assert.equal(shouldPoll("uploading", false), true, "the file went up, Stream may still say pendingupload for a moment");
	assert.equal(shouldPoll("uploading", true), false, "while this tab sends the file there is nothing to ask");
	assert.equal(shouldPoll("ready", false), false);
});
