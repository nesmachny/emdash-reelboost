/**
 * The Worker's side of ReelBoost: what a request's deps are made of on a live site. Loaded on first use
 * (tests have no Vite and no Worker); a test gives the same things its own way through `deps`.
 */
import { env } from "cloudflare:workers";
import { getI18nConfig } from "emdash";

import { mediaClipper, type MediaPort } from "./core/clip.ts";
import { newCache, reelStore } from "./core/store.ts";
import { streamApi } from "./core/stream.ts";
import type { ReelBoostDeps, RouteCtx } from "./routes.ts";

/** The names of the Worker's bindings ReelBoost uses, when they are not the default ones. */
export interface BindingNames {
	/** Media Transformations, which cuts the bubble's silent loop. Default "REELBOOST_CLIPS". */
	clips?: string;
}

/** What pages read, kept for the life of the isolate: public pages must not query the database on every view. */
const isolate = newCache();

function hostOf(request: Request | undefined): string {
	try {
		return request ? new URL(request.url).host : "";
	} catch {
		return "";
	}
}

/**
 * Stream and the media binding are reached with the Worker's own fetch: their addresses are ours, not an
 * editor's, and Stream's MP4 answers with a redirect to a host the plugin's allow-list does not name.
 */
function workerParts(names: BindingNames): Pick<ReelBoostDeps, "stream" | "clipper"> {
	const bindings = env as Record<string, unknown>;
	const accountId = typeof bindings.REELBOOST_CF_ACCOUNT_ID === "string" ? bindings.REELBOOST_CF_ACCOUNT_ID.trim() : "";
	const token = typeof bindings.REELBOOST_STREAM_TOKEN === "string" ? bindings.REELBOOST_STREAM_TOKEN.trim() : "";
	const clips = bindings[names.clips ?? "REELBOOST_CLIPS"] as MediaPort | undefined;
	const worker = (url: string, init?: RequestInit) => fetch(url, init);
	return {
		stream: accountId && token ? streamApi(fetch, { accountId, token }) : null,
		clipper: clips && typeof clips.input === "function" ? mediaClipper(clips, worker) : null,
	};
}

export function liveDeps(ctx: Pick<RouteCtx, "kv" | "media" | "http" | "request">, version: string, names: BindingNames = {}): ReelBoostDeps {
	const { kv, media, http } = ctx;
	if (!kv) throw new Error("reelboost: the plugin context has no key-value store");
	const i18n = getI18nConfig();
	return {
		store: reelStore(kv, isolate),
		// A site without languages configured keeps everything as "en" in EmDash: one language, that one.
		site: i18n && i18n.locales.length > 0 ? { locales: i18n.locales, defaultLocale: i18n.defaultLocale } : { locales: ["en"], defaultLocale: "en" },
		host: hostOf(ctx.request),
		version,
		now: () => Date.now(),
		newId: () => crypto.randomUUID(),
		fetch: (url, init) => (http ? http.fetch(url, init) : fetch(url, init)),
		keepMedia: async (file) => {
			if (!media?.upload) return null;
			const saved = await media.upload(file.filename, file.mimeType, file.bytes);
			return { id: saved.mediaId, url: saved.url };
		},
		dropMedia: async (id) => {
			await media?.delete?.(id);
		},
		...workerParts(names),
	};
}
