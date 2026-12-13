/** @jsxRuntime classic */
// The admin page outside EmDash: its routes answered in memory, the way the plugin answers them.
import React from "react";
import { createRoot } from "react-dom/client";

import { pages } from "../../src/admin.tsx";
import { emptyReel, DEFAULT_SETTINGS, type Reel } from "../../src/core/types.ts";
import { cleanReel, cleanSettings } from "../../src/core/validate.ts";

const params = new URLSearchParams(location.search);
document.documentElement.lang = params.get("lang") ?? "ru";
const site = { locales: ["ru", "en", "pt"], defaultLocale: "ru" };
const texts = { caption: "Как проходит разбор", headline: "Час — и гардероб, который вы носите", buttonText: "Записаться", buttonUrl: "https://wa.me/351000000000" };
let reels: Reel[] = params.get("empty") ? [] : [
	{ ...emptyReel("a"), name: "Знакомство", source: "stream", stream: { uid: "u1", state: "ready", reason: "", hls: "", mp4: "/full.mp4", duration: 8 }, poster: "/poster.jpg", posterSmall: "/poster-small.jpg", mini: "/mini.mp4", locales: ["ru", "en"], texts: { ru: texts, en: { caption: "", headline: "", buttonText: "", buttonUrl: "" } }, on: true },
	{ ...emptyReel("b"), name: "Услуги — разбор гардероба", source: "youtube", youtubeId: "jNQXAC9IVRw", orientation: "horizontal", poster: "/poster-wide.jpg", posterSmall: "/poster-wide.jpg", locales: ["ru"], texts: { ru: texts }, where: "places", places: ["/services"] },
	{ ...emptyReel("c"), name: "Новый ролик с телефона", source: "stream", stream: { uid: "u2", state: "processing", reason: "", hls: "", mp4: "", duration: 0 }, locales: ["pt"], texts: { pt: { caption: "", headline: "", buttonText: "", buttonUrl: "" } } },
];
let settings = { ...DEFAULT_SETTINGS, accent: "#c4552e" };
let ids = 0;

const refuse = (status: number, code: string, problems?: unknown) => new Response(JSON.stringify({ success: false, error: { code: code.toUpperCase(), message: code, details: { code, problems } } }), { status });
const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }));
const real = window.fetch.bind(window);
window.fetch = async (url, init) => {
	const address = String(url);
	if (!address.startsWith("/_emdash/api/plugins/reelboost/")) return real(url, init);
	await new Promise((resolve) => setTimeout(resolve, 150));
	const route = address.split("/").pop();
	const body = JSON.parse(String(init?.body ?? "{}"));
	(window as unknown as { __calls: unknown[] }).__calls.push({ route, body });
	switch (route) {
		case "state": return ok({ reels, settings, site, stream: { connected: params.get("stream") !== "off" }, canManage: params.get("role") !== "editor" });
		case "save": {
			const before = body.reel.id ? reels.find((reel) => reel.id === body.reel.id) ?? null : null;
			const result = cleanReel(body.reel, before, site);
			if ("problems" in result) return refuse(422, "invalid", result.problems);
			const reel = { ...result.reel, id: before?.id ?? `n${++ids}`, poster: result.reel.poster || (result.reel.source === "youtube" ? "/poster-wide.jpg" : ""), posterSmall: result.reel.posterSmall || (result.reel.source === "youtube" ? "/poster-wide.jpg" : "") };
			reels = before ? reels.map((item) => (item.id === reel.id ? reel : item)) : [reel, ...reels];
			return ok({ reel });
		}
		case "toggle": reels = reels.map((reel) => (reel.id === body.id ? { ...reel, on: body.on } : reel)); return ok({ reel: reels.find((reel) => reel.id === body.id) });
		case "order": reels = [...body.ids.map((id: string) => reels.find((reel) => reel.id === id)!), ...reels.filter((reel) => !body.ids.includes(reel.id))]; return ok({ reels });
		case "remove": reels = reels.filter((reel) => reel.id !== body.id); return ok({ removed: true });
		case "settings": settings = cleanSettings(body.settings); return ok({ settings });
		case "status": return ok({ reel: reels.find((reel) => reel.id === body.id) });
		default: return refuse(404, "failed");
	}
};
(window as unknown as { __calls: unknown[] }).__calls = [];
window.confirm = () => true;

const Page = pages["/"];
createRoot(document.getElementById("root")!).render(<Page />);
