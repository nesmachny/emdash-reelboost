import assert from "node:assert/strict";
import { test } from "node:test";

import { ADMIN_TEXT, widgetLabels } from "../src/core/text.ts";

test("the widget speaks Russian, English and Portuguese, and English to everyone else", () => {
	assert.equal(widgetLabels("ru").close, "Закрыть");
	assert.equal(widgetLabels("pt").close, "Fechar");
	assert.equal(widgetLabels("en").close, "Close");
	assert.deepEqual(widgetLabels("ja"), widgetLabels("en"));
	assert.deepEqual(widgetLabels("PT"), widgetLabels("pt"));
});

test("every label is filled in every language", () => {
	for (const locale of ["ru", "en", "pt"]) {
		for (const [key, value] of Object.entries(widgetLabels(locale))) assert.ok(value.length > 0, `${locale}.${key}`);
	}
});

test("the admin has the same lines in English and in Russian", () => {
	assert.deepEqual(Object.keys(ADMIN_TEXT.ru).sort(), Object.keys(ADMIN_TEXT.en).sort());
	for (const [key, value] of Object.entries(ADMIN_TEXT.ru)) assert.ok(value.length > 0, key);
});

test("every refusal an editor can get has its sentence", () => {
	for (const code of ["nameRequired", "youtubeLink", "localeRequired", "buttonUrl", "buttonHalf", "placeRequired", "notReady", "streamMissing", "miniVideo", "streamAuth", "tooLong", "gone", "busy", "failed"]) {
		assert.ok(ADMIN_TEXT.en[code], code);
		assert.ok(ADMIN_TEXT.ru[code], code);
	}
});

test("a refusal's sentence is not replaced by a field's label of the same name", () => {
	assert.match(ADMIN_TEXT.en.youtubeLink!, /not a link/);
	assert.match(ADMIN_TEXT.en.buttonUrl!, /must start/);
	assert.match(ADMIN_TEXT.ru.buttonUrl!, /должна начинаться/);
});

test("the tucked-away video has a name in every language: 'show it again'", async () => {
	const { widgetLabels } = await import("../src/core/text.ts");
	assert.equal(widgetLabels("en").show, "Show video");
	assert.equal(widgetLabels("ru").show, "Показать видео");
	assert.equal(widgetLabels("pt").show, "Mostrar vídeo");
	assert.equal(widgetLabels("ru").hide, "Свернуть видео");
});

test("ReelBoost's page warns against running together with the WhatsApp button", async () => {
	const { ADMIN_TEXT } = await import("../src/core/text.ts");
	assert.match(ADMIN_TEXT.ru.oneWidget!, /WhatsApp/);
	assert.match(ADMIN_TEXT.en.oneWidget!, /WhatsApp/);
	const { readFileSync } = await import("node:fs");
	assert.match(readFileSync(new URL("../src/admin.tsx", import.meta.url), "utf8"), /t\("oneWidget"\)/);
});
