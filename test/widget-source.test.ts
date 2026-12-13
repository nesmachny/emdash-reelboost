import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../src/widget/widget.js", import.meta.url), "utf8");

/** The text of a top-level function of the widget, braces matched. */
function bodyOf(name: string): { start: number; end: number } {
	const start = source.indexOf(`function ${name}(`);
	assert.notEqual(start, -1, `the widget has no function ${name}`);
	let depth = 0;
	for (let index = source.indexOf("{", start); index < source.length; index++) {
		if (source[index] === "{") depth++;
		if (source[index] === "}" && --depth === 0) return { start, end: index };
	}
	throw new Error(`function ${name} is not closed`);
}

test("editors' texts are never written as HTML and nothing is evaluated", () => {
	for (const banned of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"]) {
		assert.equal(source.includes(banned), false, banned);
	}
});

test("no other host is named anywhere but in the function that runs on the visitor's click", () => {
	const player = bodyOf("openPlayer");
	const hosts = [...source.matchAll(/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|be|tv)\b/gi)].filter((match) => match[0] !== "www.w3.org");
	assert.ok(hosts.length > 0, "the player names YouTube's privacy host");
	for (const match of hosts) {
		assert.equal(match[0], "www.youtube-nocookie.com");
		assert.ok(match.index > player.start && match.index < player.end, `${match[0]} is named outside openPlayer`);
	}
});

test("the player is opened from a click only", () => {
	const calls = [...source.matchAll(/openPlayer\(/g)].length;
	assert.equal(calls, 2, "one definition and one call");
	const open = bodyOf("open");
	const call = source.lastIndexOf("openPlayer(");
	assert.ok(call > open.start && call < open.end, "openPlayer is called from open()");
	assert.match(source, /addEventListener\("click", open\)/);
});

test("the widget waits for the page to finish loading and can be hidden for the visit", () => {
	assert.match(source, /requestIdleCallback/);
	assert.match(source, /"load"/);
	assert.match(source, /reelboost-hidden/);
	assert.match(source, /prefers-reduced-motion: reduce/);
});

test("the script stays small", () => {
	assert.ok(Buffer.byteLength(source) < 30_000, `${Buffer.byteLength(source)} bytes`);
});

test("the reel's internal name goes to analytics only, never into what a visitor's screen reader says", () => {
	const source = readFileSync(new URL("../src/widget/widget.js", import.meta.url), "utf8");
	assert.doesNotMatch(source, /(title|aria-label)[^;\n]*reel\.name/);
});

// Owner, 2026-12-11: after Escape the focus comes back to the bubble and a rectangle was drawn round the circle
// and its caption together. Keyboard focus is shown as a ring round the circle only.
test("keyboard focus on the bubble is a ring round the circle, not a box round circle and caption", () => {
	const source = readFileSync(new URL("../src/widget/widget.js", import.meta.url), "utf8");
	assert.match(source, /\.bubble:focus-visible\{outline:none\}/);
	assert.match(source, /\.bubble:focus-visible \.circle\{outline:3px solid var\(--ink\);outline-offset:3px\}/);
});

test("a WhatsApp button is WhatsApp's green with its logo, not the site's accent", () => {
	assert.match(source, /\.cta\.wa\{[^}]*background:#25d366/i);
	assert.match(source, /reel\.cta\.whatsapp \? "cta wa" : "cta"/);
	assert.match(source, /whatsapp: \{\s*fill: \[/);
});

// Owner, 2026-12-11: the close and sound buttons were nearly invisible over a light or busy video.
test("the player's close and sound buttons are solid white with a dark icon and a shadow, whatever the video", () => {
	const rule = /"\.bar button\{([^"]*)\}"/.exec(source)?.[1] ?? "";
	assert.match(rule, /background:#fff[;}]?/);
	assert.match(rule, /color:#1d1d1f/);
	assert.match(rule, /box-shadow:/);
	assert.match(rule, /width:36px;height:36px/);
	assert.doesNotMatch(rule, /rgba\(0,0,0,\.45\)/);
});

// Owner, 2026-12-11: the cross must not take the widget away for good; it tucks it into a small tab at the
// screen's edge, which brings the bubble back. A reload keeps it tucked; the next visit shows the bubble.
test("the cross tucks the bubble into a tab at the edge instead of removing the widget", () => {
	const { start, end } = bodyOf("dismiss");
	const dismiss = source.slice(start, end);
	assert.equal(dismiss.includes("host.remove"), false);
	assert.match(dismiss, /tuck\(/);
	assert.match(source, /"\.tucked \.bubble,\.tucked \.hide\{display:none\}"/);
	assert.match(source, /\.right \.tab\{right:0;/);
	assert.match(source, /\.left \.tab\{left:0;/);
	assert.match(source, /labels\.show/);
});

test("a reload starts the widget tucked rather than not at all", () => {
	const { start, end } = bodyOf("start");
	const body = source.slice(start, end);
	assert.doesNotMatch(body, /remembered\("reelboost-hidden"\) === "1"\) return/);
	assert.match(body, /remembered\("reelboost-tucked"\) === "1"/);
});

test("the tab brings the bubble back and forgets the tucking", () => {
	const { start, end } = bodyOf("untuck");
	const body = source.slice(start, end);
	assert.match(body, /forget\("reelboost-tucked"\)/);
	assert.match(body, /bubble\.focus\(\)/);
});
