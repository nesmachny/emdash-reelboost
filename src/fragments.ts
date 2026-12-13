import type { PageFragmentContribution, PageFragmentEvent } from "emdash";

import { configScript, widgetConfig } from "./core/config.ts";
import { pickReel, resolveLocale, stripLocale } from "./core/match.ts";
import type { ReelBoostDeps } from "./routes.ts";
import { WIDGET_FILE, WIDGET_INTEGRITY, WIDGET_SOURCE } from "./widget/source.ts";

export type FragmentDeps = Pick<ReelBoostDeps, "store" | "site" | "now" | "version">;

function pathOf(page: PageFragmentEvent["page"]): string {
	if (page.path) return page.path;
	try {
		return new URL(page.url).pathname;
	} catch {
		return "/";
	}
}

/**
 * What a public page gets: the one reel meant for it, written into the head as a small script, and then the
 * widget. EmDash 1.6 does not let a plugin route answer with a script, so the widget is either a file published
 * elsewhere (`widgetBase`: its name carries a hash of its content, and `integrity` makes the browser refuse any
 * other file) or, without one, inline (about 7 KB gzipped). Either way it waits for the page's load event. A page no reel is meant for gets nothing at all. Whatever goes wrong
 * here, the page is rendered without the widget: a video bubble is never worth a broken page.
 */
export interface FragmentOptions {
	/** Where the widget's file is published (https, no file name), e.g. https://navale.world/reelboost. Without it the widget goes into the page inline. */
	widgetBase?: string;
}

export function pageFragments(depsOf: (ctx: unknown) => Promise<FragmentDeps>, options: FragmentOptions = {}) {
	const base = options.widgetBase?.replace(/\/+$/, "");
	const widget: PageFragmentContribution = base
		? { kind: "external-script", placement: "head", key: "reelboost-widget", src: `${base}/${WIDGET_FILE}`, defer: true, attributes: { integrity: WIDGET_INTEGRITY, crossorigin: "anonymous" } }
		: { kind: "inline-script", placement: "head", key: "reelboost-widget", code: WIDGET_SOURCE };
	return async (event: PageFragmentEvent, ctx: unknown): Promise<PageFragmentContribution[] | null> => {
		try {
			const path = pathOf(event.page);
			if (path === "/_emdash" || path.startsWith("/_emdash/")) return null;
			const deps = await depsOf(ctx);
			const { reels, settings } = await deps.store.cached(deps.now());
			if (reels.length === 0) return null;
			const locale = resolveLocale(event.page.locale, path, deps.site);
			const reel = pickReel(reels, locale, stripLocale(path, deps.site));
			if (!reel) return null;
			return [
				{ kind: "inline-script", placement: "head", key: "reelboost-config", code: configScript(widgetConfig(reel, settings, locale, path, deps.version)) },
				widget,
			];
		} catch (error) {
			console.warn(`reelboost: the page is shown without the video bubble: ${error instanceof Error ? error.message : String(error)}`);
			return null;
		}
	};
}
