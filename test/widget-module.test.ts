import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { WIDGET_FILE, WIDGET_INTEGRITY, WIDGET_SOURCE } from "../src/widget/source.ts";

// The widget reaches the Worker as a plain string module: a `?raw` import breaks Vite's dependency optimizer
// when the plugin is an installed package. `pnpm widget` rewrites source.ts.
test("the widget's string module is the widget file as it is now", () => {
	assert.equal(WIDGET_SOURCE, readFileSync(new URL("../src/widget/widget.js", import.meta.url), "utf8"));
});

test("nothing in the package imports a file with ?raw", () => {
	assert.doesNotMatch(readFileSync(new URL("../src/env.ts", import.meta.url), "utf8"), /\?raw/);
});

test("the widget's file name and integrity are both taken from its content", () => {
	const bytes = readFileSync(new URL("../src/widget/widget.js", import.meta.url));
	assert.equal(WIDGET_INTEGRITY, `sha384-${createHash("sha384").update(bytes).digest("base64")}`);
	assert.equal(WIDGET_FILE, `widget.${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.js`);
});

test("the current widget file is in cdn/public/reelboost, ready to publish on navale.world", () => {
	assert.equal(readFileSync(new URL(`../cdn/public/reelboost/${WIDGET_FILE}`, import.meta.url), "utf8"), WIDGET_SOURCE);
});
