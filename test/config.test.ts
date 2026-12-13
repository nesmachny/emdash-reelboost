import assert from "node:assert/strict";
import { test } from "node:test";

import { configScript, widgetConfig } from "../src/core/config.ts";
import { DEFAULT_SETTINGS, emptyReel, type Reel } from "../src/core/types.ts";

const reel: Reel = {
	...emptyReel("r1"),
	name: "Welcome",
	source: "youtube",
	youtubeId: "abcDEF12345",
	poster: "/p.jpg",
	locales: ["en", "de"],
	texts: { en: { caption: "Hi", headline: "How it works", buttonText: "Book", buttonUrl: "https://example.com/book" } },
	on: true,
};

test("a language without texts: no caption, no headline, no button", () => {
	const config = widgetConfig(reel, DEFAULT_SETTINGS, "de", "/de/x", "0.1.0");
	assert.equal(config.reel.caption, "");
	assert.equal(config.reel.headline, "");
	assert.equal(config.reel.cta, null);
});

test("a language with texts gets them, and the button when it has both a text and a link", () => {
	const config = widgetConfig(reel, DEFAULT_SETTINGS, "en", "/x", "0.1.0");
	assert.equal(config.reel.caption, "Hi");
	assert.equal(config.reel.headline, "How it works");
	assert.deepEqual(config.reel.cta, { text: "Book", url: "https://example.com/book", whatsapp: false });
	assert.equal(config.v, "0.1.0");
	assert.equal(config.path, "/x");
	assert.deepEqual(config.settings, DEFAULT_SETTINGS);
});

test("the bubble's picture falls back to the large poster", () => {
	assert.equal(widgetConfig(reel, DEFAULT_SETTINGS, "en", "/", "1").reel.posterSmall, "/p.jpg");
	assert.equal(widgetConfig({ ...reel, posterSmall: "/s.jpg" }, DEFAULT_SETTINGS, "en", "/", "1").reel.posterSmall, "/s.jpg");
});

test("the page gets what the widget needs and nothing of the admin's", () => {
	const config = widgetConfig(reel, DEFAULT_SETTINGS, "en", "/", "1") as unknown as Record<string, Record<string, unknown>>;
	assert.equal("mediaIds" in config.reel!, false);
	assert.equal("locales" in config.reel!, false);
	assert.equal("texts" in config.reel!, false);
	assert.equal("stream" in config.reel!, false);
});

test("an editor's text cannot close the script it is written into", () => {
	const hostile = { ...reel, texts: { en: { caption: "</script><b>\"x\"\u2028&", headline: "", buttonText: "", buttonUrl: "" } } };
	const script = configScript(widgetConfig(hostile, DEFAULT_SETTINGS, "en", "/", "1"));
	assert.equal(script.toLowerCase().includes("</script"), false);
	assert.equal(script.includes("<"), false);
	assert.equal(script.includes("\u2028"), false);
	assert.ok(script.startsWith("window.__reelboost="));
	assert.ok(script.endsWith(";"));
	const payload = JSON.parse(script.slice("window.__reelboost=".length, -1));
	assert.equal(payload.reel.caption, "</script><b>\"x\"\u2028&");
});

// Owner, 2026-12-11: a WhatsApp button is always WhatsApp's own green, whatever the site's accent.
test("a button that opens WhatsApp is marked as such; others are not", () => {
	const cta = (buttonUrl: string) => widgetConfig({ ...reel, texts: { en: { ...reel.texts.en!, buttonUrl } } }, DEFAULT_SETTINGS, "en", "/", "1").reel.cta;
	for (const url of ["https://wa.me/351910000000", "https://WA.ME/351910000000?text=Hi", "https://api.whatsapp.com/send?phone=351910000000", "https://whatsapp.com/channel/x", "https://www.whatsapp.com/", "whatsapp://send?phone=1"]) {
		assert.equal(cta(url)?.whatsapp, true, url);
	}
	for (const url of ["https://example.com/wa.me", "https://wa.me.example.com/", "https://notwhatsapp.com/", "/contact", "tel:+351910000000"]) {
		assert.equal(cta(url)?.whatsapp, false, url);
	}
});
