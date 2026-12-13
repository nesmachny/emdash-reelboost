import type { Locale, Reel } from "./types.ts";

/** The languages a site serves. */
export interface SiteLocales {
	locales: Locale[];
	defaultLocale: Locale;
}

/** A path's parts, decoded: EmDash gives the page's path percent-encoded, editors type places in plain letters. */
function segments(path: string): string[] {
	return path
		.split("/")
		.filter(Boolean)
		.map((part) => {
			try {
				return decodeURIComponent(part);
			} catch {
				return part;
			}
		});
}

function known(site: SiteLocales, word: string | null | undefined): Locale | null {
	if (!word) return null;
	const lower = word.toLowerCase();
	return site.locales.find((locale) => locale.toLowerCase() === lower)?.toLowerCase() ?? null;
}

/**
 * The language of a page. EmDash's own answer when it is one of the site's languages; otherwise the
 * path's first segment (the host layout may not have told EmDash); otherwise the default language.
 */
export function resolveLocale(pageLocale: string | null, path: string, site: SiteLocales): Locale {
	return known(site, pageLocale) ?? known(site, segments(path)[0]) ?? site.defaultLocale.toLowerCase();
}

/** The path as editors write places: no language prefix, no trailing slash, "/" for the home page. */
export function stripLocale(path: string, site: SiteLocales): string {
	const parts = segments(path);
	if (known(site, parts[0])) parts.shift();
	return "/" + parts.join("/");
}

/** Whether a place an editor wrote covers a page: the page itself and everything under it; "/" is the home page only. */
export function placeMatches(place: string, strippedPath: string): boolean {
	if (place.trim() === "") return false;
	const wanted = ("/" + segments(place.trim()).join("/")).toLowerCase();
	const page = ("/" + segments(strippedPath).join("/")).toLowerCase();
	if (wanted === "/") return page === "/";
	return page === wanted || page.startsWith(wanted + "/");
}

/** Whether there is something to show and to play. */
export function isPlayable(reel: Reel): boolean {
	if (reel.poster === "") return false;
	if (reel.source === "youtube") return reel.youtubeId !== "";
	return reel.stream.state === "ready" && reel.mini !== "" && (reel.stream.hls !== "" || reel.stream.mp4 !== "");
}

/** The reel a page gets: the first in the editor's order that is on, playable, in the page's language and meant for this place. */
export function pickReel(reels: Reel[], locale: Locale, strippedPath: string): Reel | null {
	const wanted = locale.toLowerCase();
	for (const reel of reels) {
		if (!reel.on || !isPlayable(reel)) continue;
		if (!reel.locales.some((candidate) => candidate.toLowerCase() === wanted)) continue;
		if (reel.where === "all" || reel.places.some((place) => placeMatches(place, strippedPath))) return reel;
	}
	return null;
}
