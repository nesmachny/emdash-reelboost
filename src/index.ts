import { definePlugin } from "emdash";

import type { BindingNames } from "./env.ts";
import { pageFragments } from "./fragments.ts";
import { reelboostRoutes, type ReelBoostDeps, type RouteCtx } from "./routes.ts";

export const REELBOOST_PLUGIN_ID = "reelboost";
export const REELBOOST_VERSION = "0.1.5";
/** Where Navale publishes the widget's file for every site that runs ReelBoost. */
export const WIDGET_BASE = "https://navale.world/reelboost";

export type { BindingNames } from "./env.ts";
export type { Reel, ReelTexts, Settings } from "./core/types.ts";
export type { ReelBoostDeps } from "./routes.ts";

export interface ReelBoostOptions {
	/** The Worker's binding names, when they are not the default ones. */
	bindings?: BindingNames;
	/** Everything a request needs, given another way than by a Cloudflare Worker (tests, another runtime). */
	deps?: (ctx: RouteCtx) => Promise<ReelBoostDeps>;
	/**
	 * Where the widget's file is published, https and without the file name. Default: Navale's shared copy,
	 * WIDGET_BASE; every new widget.<hash>.js from `pnpm widget` is uploaded there before a release. `null`:
	 * the widget is written into each page inline instead (a site that must not depend on navale.world).
	 */
	widgetBase?: string | null;
}

/**
 * ReelBoost: a small round video in a corner of the site's pages that opens into a player with a button.
 * Editors manage the videos on the plugin's admin page. A site adds it in one line (docs/INSTALL.md):
 *
 *   export default () => createReelBoost();
 */
export function createReelBoost(options: ReelBoostOptions = {}) {
	const widgetBase = options.widgetBase === undefined ? WIDGET_BASE : options.widgetBase;
	if (widgetBase !== null && !/^https:\/\/[^/]/.test(widgetBase)) {
		throw new Error(`ReelBoost: widgetBase must be an https address, got "${widgetBase}".`);
	}
	const depsOf = options.deps ?? (async (ctx: RouteCtx) => (await import("./env.ts")).liveDeps(ctx, REELBOOST_VERSION, options.bindings));
	return definePlugin({
		id: REELBOOST_PLUGIN_ID,
		displayName: "ReelBoost",
		description: "A video bubble in a corner of the site's pages: a short silent loop that opens into a player with a button.",
		version: REELBOOST_VERSION,
		// hooks.page-fragments: the widget is written into public pages. media: posters and the bubble's loop are
		// kept in the site's own media, so before the visitor clicks a page asks only its own host and the widget's (navale.world).
		// network: YouTube's pictures and the Cloudflare Stream API, on these hosts only.
		capabilities: ["hooks.page-fragments:register", "media:read", "media:write", "network:request"],
		allowedHosts: ["i.ytimg.com", "api.cloudflare.com", "*.cloudflarestream.com"],
		hooks: {
			// The hook answers "nothing" when anything goes wrong; "continue" is the same promise made to EmDash.
			"page:fragments": { errorPolicy: "continue", timeout: 2000, handler: pageFragments((ctx) => depsOf(ctx as RouteCtx), { widgetBase: widgetBase ?? undefined }) },
		},
		routes: reelboostRoutes(depsOf),
		admin: { pages: [{ path: "/", label: "ReelBoost", icon: "play-circle" }] },
	});
}
