import assert from "node:assert/strict";
import { test } from "node:test";

import { ADMIN_CSS } from "../src/admin/styles.ts";

/** The selectors of every rule, @media blocks opened up. */
function selectors(css: string): string[] {
	const found: string[] = [];
	for (const match of css.replace(/@media[^{]*\{/g, "").matchAll(/([^{}]+)\{[^{}]*\}/g)) {
		const head = match[1]!.trim();
		if (head.startsWith("@keyframes") || /^(from|to|\d+%)$/.test(head)) continue;
		// Commas inside :where(…) or :not(…) are part of one selector.
		let depth = 0;
		let part = "";
		for (const character of head + ",") {
			if (character === "(") depth++;
			if (character === ")") depth--;
			if (character === "," && depth === 0) {
				if (part.trim()) found.push(part.trim());
				part = "";
			} else part += character;
		}
	}
	return found;
}

test("the admin page wears the ReelBoost colours", () => {
	for (const colour of ["#7b2cbf", "#c77dff", "#ff6d00"]) assert.ok(ADMIN_CSS.toLowerCase().includes(colour), colour);
});

test("every rule is scoped to the page's own classes, so nothing leaks into the rest of the admin", () => {
	const all = selectors(ADMIN_CSS);
	assert.ok(all.length > 20);
	for (const selector of all) assert.match(selector, /^\.rb-/, selector);
});

test("no rule fights the admin with !important", () => {
	assert.equal(ADMIN_CSS.includes("!important"), false);
});

test("the corners are soft", () => {
	assert.match(ADMIN_CSS, /border-radius:1[2-8]px/);
});

test("every reel in the list has its own delete button, named for screen readers", async () => {
	const { readFileSync } = await import("node:fs");
	const list = readFileSync(new URL("../src/admin/reels.tsx", import.meta.url), "utf8");
	assert.match(list, /className="rb-arrow rb-del"[^>]*aria-label=\{fill\(t\("deleteReel"\), \{ name: reel\.name \}\)\}[^>]*onClick=\{\(\) => void remove\(reel\)\}/);
	assert.match(readFileSync(new URL("../src/admin/icons.tsx", import.meta.url), "utf8"), /\btrash:/);
	assert.ok(selectors(ADMIN_CSS).includes(".rb-del:hover:not(:disabled)"));
});
