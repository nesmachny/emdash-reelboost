import { isPlayable, stripLocale, type SiteLocales } from "./match.ts";
import { DEFAULT_SETTINGS, emptyReel, type Locale, type Reel, type ReelTexts, type Settings } from "./types.ts";
import { parseYouTube } from "./youtube.ts";

/** Why a reel was refused. `code` is a key of the admin texts; `locale` says which language's field it is. */
export interface Problem {
	field: string;
	code: string;
	locale?: Locale;
}

const MAX = { name: 120, caption: 80, headline: 120, buttonText: 40, buttonUrl: 2000, place: 200, places: 50 };
const LINK = /^(https?:\/\/|mailto:|tel:)\S/i;
const CONTROL = /[\u0000-\u001f\u007f]/;
const COLOUR = /^#[0-9a-f]{6}$/i;

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Trimmed text, cut by characters (never through the middle of an emoji). */
function cut(value: unknown, max: number): string {
	if (typeof value !== "string") return "";
	const trimmed = value.trim();
	return trimmed.length <= max ? trimmed : Array.from(trimmed).slice(0, max).join("").trim();
}

/** A button may lead to a web address, a mail or phone link, or a path on the site. Nothing that runs script. */
function linkOk(url: string): boolean {
	if (CONTROL.test(url)) return false;
	if (url.startsWith("/")) return !url.startsWith("//") && !url.startsWith("/\\");
	return LINK.test(url);
}

/** What an editor typed or pasted as a place, as a path without the language prefix. */
function placePath(text: string, site: SiteLocales): string {
	let path = text;
	try {
		const url = new URL(text);
		if (url.protocol === "http:" || url.protocol === "https:") path = url.pathname;
	} catch {
		// not a full address: it is a path already
	}
	return stripLocale(path.split(/[?#]/)[0] ?? "", site);
}

function clearPictures(reel: Reel): void {
	reel.poster = "";
	reel.posterSmall = "";
	reel.mini = "";
	reel.mediaIds = [];
}

/**
 * A reel as it may be stored, made from what the admin sent and from the reel as it is stored now.
 * The video, the pictures, the media and the on/off switch are the server's: they come from the stored
 * reel and are only ever cleared here (another video, another source), never taken from the input.
 */
export function cleanReel(input: unknown, before: Reel | null, site: SiteLocales): { reel: Reel } | { problems: Problem[] } {
	const raw = record(input);
	const problems: Problem[] = [];
	const reel = structuredClone(before ?? emptyReel(""));

	reel.name = cut(raw.name, MAX.name);
	if (reel.name === "") problems.push({ field: "name", code: "nameRequired" });

	const source = raw.source === "youtube" || raw.source === "stream" ? raw.source : reel.source;
	if (source !== reel.source) {
		reel.source = source;
		reel.youtubeId = "";
		reel.stream = emptyReel("").stream;
		clearPictures(reel);
	}

	if (reel.source === "youtube") {
		const video = parseYouTube(typeof raw.youtubeUrl === "string" ? raw.youtubeUrl : "");
		if (!video) {
			problems.push({ field: "youtube", code: "youtubeLink" });
		} else if (video.id !== reel.youtubeId) {
			reel.youtubeId = video.id;
			clearPictures(reel);
		}
	}
	// Owner, 2026-12-11: vertical formats only. A reel stored horizontal before that turns vertical on its next
	// save; YouTube keeps a different picture for each shape, so its old one goes and a vertical one is fetched.
	if (reel.orientation !== "vertical") {
		reel.orientation = "vertical";
		clearPictures(reel);
	}

	const siteLocales = site.locales.map((locale) => locale.toLowerCase());
	reel.locales = [];
	for (const item of Array.isArray(raw.locales) ? raw.locales : []) {
		const locale = typeof item === "string" ? item.trim().toLowerCase() : "";
		if (siteLocales.includes(locale) && !reel.locales.includes(locale)) reel.locales.push(locale);
	}
	if (reel.locales.length === 0) problems.push({ field: "locales", code: "localeRequired" });

	const given = record(raw.texts);
	reel.texts = {};
	for (const locale of reel.locales) {
		const fields = record(given[locale]);
		const texts: ReelTexts = {
			caption: cut(fields.caption, MAX.caption),
			headline: cut(fields.headline, MAX.headline),
			buttonText: cut(fields.buttonText, MAX.buttonText),
			buttonUrl: cut(fields.buttonUrl, MAX.buttonUrl),
		};
		if (texts.buttonUrl !== "" && !linkOk(texts.buttonUrl)) problems.push({ field: "buttonUrl", code: "buttonUrl", locale });
		else if ((texts.buttonText === "") !== (texts.buttonUrl === "")) problems.push({ field: "button", code: "buttonHalf", locale });
		reel.texts[locale] = texts;
	}

	reel.where = raw.where === "places" ? "places" : "all";
	reel.places = [];
	for (const item of Array.isArray(raw.places) ? raw.places : []) {
		if (typeof item !== "string" || item.trim() === "") continue;
		const place = placePath(item.trim().slice(0, MAX.place), site);
		if (!reel.places.includes(place) && reel.places.length < MAX.places) reel.places.push(place);
	}
	if (reel.where === "places" && reel.places.length === 0) problems.push({ field: "places", code: "placeRequired" });

	reel.on = reel.on && isPlayable(reel);
	return problems.length > 0 ? { problems } : { reel };
}

function whole(value: unknown, min: number, max: number, fallback: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	const rounded = Math.round(value);
	return rounded >= min && rounded <= max ? rounded : fallback;
}

/** Settings as they may be stored. Never refuses: a value that is missing or out of range becomes the default. */
export function cleanSettings(input: unknown): Settings {
	const raw = record(input);
	const accent = typeof raw.accent === "string" ? raw.accent.trim() : "";
	return {
		side: raw.side === "left" || raw.side === "right" ? raw.side : DEFAULT_SETTINGS.side,
		gapX: whole(raw.gapX, 8, 80, DEFAULT_SETTINGS.gapX),
		gapY: whole(raw.gapY, 8, 140, DEFAULT_SETTINGS.gapY),
		accent: COLOUR.test(accent) ? accent.toLowerCase() : DEFAULT_SETTINGS.accent,
		radius: whole(raw.radius, 0, 40, DEFAULT_SETTINGS.radius),
	};
}

/** Why a reel cannot be switched on; null when it can. */
export function canEnable(reel: Reel): Problem | null {
	if (isPlayable(reel)) return null;
	return { field: "video", code: reel.source === "youtube" && reel.youtubeId !== "" && reel.poster === "" ? "noPicture" : "notReady" };
}
