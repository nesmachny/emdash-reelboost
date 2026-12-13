import assert from "node:assert/strict";
import { test } from "node:test";

import { emptyReel } from "../src/core/types.ts";
import { createReelBoost, REELBOOST_PLUGIN_ID, REELBOOST_VERSION } from "../src/index.ts";
import { memoryDeps } from "./memory.ts";

test("the plugin as EmDash sees it: its id, what it asks for, its routes and its admin page", () => {
	const { deps } = memoryDeps();
	const plugin = createReelBoost({ deps: async () => deps });
	assert.equal(plugin.id, REELBOOST_PLUGIN_ID);
	assert.equal(plugin.id, "reelboost");
	assert.equal(plugin.version, REELBOOST_VERSION);
	for (const capability of ["hooks.page-fragments:register", "media:read", "media:write", "network:request"]) {
		assert.ok((plugin.capabilities as string[]).includes(capability), capability);
	}
	assert.deepEqual(Object.keys(plugin.routes).sort(), ["chunk", "order", "remove", "save", "settings", "state", "status", "toggle", "upload", "uploaded"]);
	assert.deepEqual(plugin.admin.pages, [{ path: "/", label: "ReelBoost", icon: "play-circle" }]);
	for (const host of ["i.ytimg.com", "api.cloudflare.com"]) assert.ok(plugin.allowedHosts.includes(host), host);
});

test("through the plugin, a page with a live reel gets the widget and a failing page hook breaks nothing", async () => {
	const { deps } = memoryDeps();
	await deps.store.updateReels(() => [{ ...emptyReel("r1"), name: "A", source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", locales: ["en"], on: true }]);
	const plugin = createReelBoost({ deps: async () => deps });
	const hook = plugin.hooks["page:fragments"] as unknown as { handler: (event: unknown, ctx: unknown) => Promise<unknown>; errorPolicy?: string };
	assert.equal(hook.errorPolicy, "continue");
	const found = (await hook.handler({ page: { url: "https://example.com/", path: "/", locale: "en" } }, {})) as { key: string }[];
	assert.deepEqual(found.map((item) => item.key), ["reelboost-config", "reelboost-widget"]);
});

test("a widget address must be https, so a typo cannot put the widget on an unsafe address", () => {
	assert.throws(() => createReelBoost({ widgetBase: "http://navale.world/reelboost" }), /https/);
	assert.doesNotThrow(() => createReelBoost({ widgetBase: "https://navale.world/reelboost" }));
});

test("by default the widget comes from navale.world; a site may ask for it inline instead", async () => {
	const { deps } = memoryDeps();
	await deps.store.updateReels(() => [{ ...emptyReel("r1"), name: "A", source: "youtube", youtubeId: "abcDEF12345", poster: "/p.jpg", locales: ["en"], on: true }]);
	const run = async (plugin: ReturnType<typeof createReelBoost>) => {
		const hook = plugin.hooks["page:fragments"] as unknown as { handler: (event: unknown, ctx: unknown) => Promise<{ kind: string; src?: string }[]> };
		return (await hook.handler({ page: { url: "https://example.com/", path: "/", locale: "en" } }, {}))[1]!;
	};
	const shared = await run(createReelBoost({ deps: async () => deps }));
	assert.equal(shared.kind, "external-script");
	assert.match(shared.src!, /^https:\/\/navale\.world\/reelboost\/widget\.[0-9a-f]{12}\.js$/);
	assert.equal((await run(createReelBoost({ deps: async () => deps, widgetBase: null }))).kind, "inline-script");
});
