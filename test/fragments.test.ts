import assert from "node:assert/strict";
import { test } from "node:test";

import { configScript, widgetConfig } from "../src/core/config.ts";
import { WIDGET_FILE, WIDGET_INTEGRITY, WIDGET_SOURCE } from "../src/widget/source.ts";
import { DEFAULT_SETTINGS, emptyReel, type Reel } from "../src/core/types.ts";
import { pageFragments } from "../src/fragments.ts";
import { memoryDeps } from "./memory.ts";

const reel: Reel = {
	...emptyReel("r1"),
	name: "Welcome",
	source: "youtube",
	youtubeId: "abcDEF12345",
	poster: "/p.jpg",
	locales: ["en"],
	texts: { en: { caption: "Hi", headline: "", buttonText: "", buttonUrl: "" } },
	on: true,
};

function event(path: string, locale: string | null = null) {
	return { page: { url: `https://example.com${path}`, path, locale, kind: "custom" as const, pageType: "page", title: null, description: null, canonical: null, image: null } };
}

async function hookWith(reels: Reel[], widgetBase?: string) {
	const memory = memoryDeps();
	await memory.deps.store.updateReels(() => reels);
	const hook = pageFragments(async () => memory.deps, { widgetBase });
	return { ...memory, run: (path: string, locale: string | null = null) => Promise.resolve(hook(event(path, locale), {} as never)) };
}

// EmDash 1.6 refuses a raw plugin route whose content type is a script, so the widget cannot be served as its own
// file: it goes into the page, after its configuration. It waits for the page's load event before doing anything.
test("a page with a reel gets its configuration and then the widget itself, both inline in the head", async () => {
	const { run } = await hookWith([reel]);
	assert.deepEqual(await run("/pricing", "en"), [
		{ kind: "inline-script", placement: "head", key: "reelboost-config", code: configScript(widgetConfig(reel, DEFAULT_SETTINGS, "en", "/pricing", "0.1.0")) },
		{ kind: "inline-script", placement: "head", key: "reelboost-widget", code: WIDGET_SOURCE },
	]);
});

// A site given a widget address (Navale's sites: https://navale.world/reelboost) loads the widget as a file the
// browser keeps: its name carries a hash of its content, and `integrity` makes the browser refuse any other file.
test("with a widget address, the page gets its configuration and the widget as a checked file from there", async () => {
	const { run } = await hookWith([reel], "https://navale.world/reelboost/");
	assert.deepEqual(await run("/pricing", "en"), [
		{ kind: "inline-script", placement: "head", key: "reelboost-config", code: configScript(widgetConfig(reel, DEFAULT_SETTINGS, "en", "/pricing", "0.1.0")) },
		{ kind: "external-script", placement: "head", key: "reelboost-widget", src: `https://navale.world/reelboost/${WIDGET_FILE}`, defer: true, attributes: { integrity: WIDGET_INTEGRITY, crossorigin: "anonymous" } },
	]);
});

test("the admin never gets the widget, and the store is not even read for it", async () => {
	const { run, kv } = await hookWith([reel]);
	const reads = kv.reads;
	assert.equal(await run("/_emdash/admin/plugins/reelboost"), null);
	assert.equal(await run("/_emdash"), null);
	assert.equal(kv.reads, reads);
});

test("a page no reel is meant for gets nothing", async () => {
	assert.equal(await (await hookWith([])).run("/"), null);
	assert.equal(await (await hookWith([{ ...reel, on: false }])).run("/"), null);
	assert.equal(await (await hookWith([{ ...reel, where: "places", places: ["/services"] }])).run("/blog"), null);
});

test("the page's language is read from its address when EmDash does not say it", async () => {
	const german: Reel = { ...reel, id: "de", locales: ["de"], texts: { de: { caption: "Hallo", headline: "", buttonText: "", buttonUrl: "" } }, where: "places", places: ["/leistungen"] };
	const { run } = await hookWith([german, reel]);
	const found = (await run("/de/leistungen/farbe")) as { code?: string }[];
	assert.ok(found[0]?.code?.includes("Hallo"));
	const english = (await run("/leistungen")) as { code?: string }[];
	assert.ok(english[0]?.code?.includes('"caption":"Hi"'));
});

test("the settings travel with the reel", async () => {
	const memory = await hookWith([reel]);
	await memory.deps.store.saveSettings({ ...DEFAULT_SETTINGS, side: "left", accent: "#c4552e" });
	const found = (await memory.run("/")) as { code?: string }[];
	assert.ok(found[0]?.code?.includes('"side":"left"'));
	assert.ok(found[0]?.code?.includes("#c4552e"));
});

test("a store that fails leaves the page without the widget, and unbroken", async () => {
	const memory = memoryDeps();
	const broken = { ...memory.deps, store: { ...memory.deps.store, cached: async () => Promise.reject(new Error("the database is away")) } };
	const hook = pageFragments(async () => broken);
	assert.equal(await hook(event("/"), {} as never), null);
});

test("a plugin that cannot even start leaves the page unbroken", async () => {
	const hook = pageFragments(async () => Promise.reject(new Error("no bindings")));
	assert.equal(await hook(event("/"), {} as never), null);
});

test("a page without a path is given by its address", async () => {
	const { run } = await hookWith([{ ...reel, where: "places", places: ["/services"] }]);
	const memory = await hookWith([{ ...reel, where: "places", places: ["/services"] }]);
	const hook = pageFragments(async () => memory.deps);
	const found = await hook({ page: { ...event("/x").page, path: "", url: "https://example.com/services/a?x=1" } }, {} as never);
	assert.equal(Array.isArray(found), true);
	assert.equal(await run("/x"), null);
});
