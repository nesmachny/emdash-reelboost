/** What the admin page decides without a browser: its language, the reel form, the order, the list's words. */
import { isPlayable, type SiteLocales } from "../core/match.ts";
import { ADMIN_TEXT } from "../core/text.ts";
import { EMPTY_TEXTS, type Reel, type ReelTexts } from "../core/types.ts";
import type { Problem } from "../core/validate.ts";

export type AdminLanguage = "en" | "ru";

/** The admin's own language, as it marks its page: Russian or English. */
export function adminLanguage(lang: string | null | undefined): AdminLanguage {
	return (lang ?? "").toLowerCase().split("-")[0] === "ru" ? "ru" : "en";
}

/** A sentence of the page by its key; the key itself when there is none (a reason in Stream's own words). */
export function say(language: AdminLanguage, key: string): string {
	return ADMIN_TEXT[language][key] ?? ADMIN_TEXT.en[key] ?? key;
}

export function fill(text: string, values: Record<string, string | number>): string {
	return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

/** The reel form as the editor fills it in. */
export interface ReelDraft {
	/** "" for a reel not saved yet. */
	id: string;
	name: string;
	source: Reel["source"];
	youtubeUrl: string;
	orientation: Reel["orientation"];
	locales: string[];
	texts: Record<string, ReelTexts>;
	where: Reel["where"];
	/** The places, one per line. */
	placesText: string;
}

export function draftOf(reel: Reel | null, site: SiteLocales): ReelDraft {
	if (!reel) {
		return { id: "", name: "", source: "youtube", youtubeUrl: "", orientation: "vertical", locales: [site.defaultLocale], texts: { [site.defaultLocale]: { ...EMPTY_TEXTS } }, where: "all", placesText: "" };
	}
	const texts: Record<string, ReelTexts> = {};
	for (const locale of reel.locales) texts[locale] = { ...EMPTY_TEXTS, ...reel.texts[locale] };
	const youtubeUrl = reel.youtubeId === "" ? "" : reel.orientation === "vertical" ? `https://www.youtube.com/shorts/${reel.youtubeId}` : `https://youtu.be/${reel.youtubeId}`;
	return { id: reel.id, name: reel.name, source: reel.source, youtubeUrl, orientation: reel.orientation, locales: [...reel.locales], texts, where: reel.where, placesText: reel.places.join("\n") };
}

/** What the `save` route is sent. */
export function inputOf(draft: ReelDraft): Record<string, unknown> {
	const texts: Record<string, ReelTexts> = {};
	for (const locale of draft.locales) texts[locale] = { ...EMPTY_TEXTS, ...draft.texts[locale] };
	return {
		...(draft.id ? { id: draft.id } : {}),
		name: draft.name,
		source: draft.source,
		youtubeUrl: draft.youtubeUrl,
		orientation: draft.orientation,
		locales: draft.locales,
		texts,
		where: draft.where,
		places: draft.placesText.split("\n").map((line) => line.trim()).filter((line) => line !== ""),
	};
}

/** The order after moving one reel a step up (-1) or down (1), or dropping it before another reel. */
export function moved(ids: string[], id: string, to: -1 | 1 | string): string[] {
	const from = ids.indexOf(id);
	if (from === -1 || to === id) return [...ids];
	if (typeof to === "number") {
		const target = from + to;
		if (target < 0 || target >= ids.length) return [...ids];
		const next = [...ids];
		[next[from], next[target]] = [next[target]!, next[from]!];
		return next;
	}
	const rest = ids.filter((item) => item !== id);
	const before = rest.indexOf(to);
	if (before === -1) return [...ids];
	rest.splice(before, 0, id);
	return rest;
}

/** The problem the server found in one field (in one language's texts, for a button). */
export function problemAt(problems: readonly Problem[], field: string, locale?: string): string | null {
	return problems.find((problem) => problem.field === field && (problem.locale ?? undefined) === locale)?.code ?? null;
}

export type ReelStatus = "live" | "off" | "noPicture" | "noVideo" | "uploading" | "processing" | "failed";

export function statusOf(reel: Reel): ReelStatus {
	if (reel.source === "stream") {
		if (reel.stream.state === "none") return "noVideo";
		if (reel.stream.state !== "ready") return reel.stream.state;
	}
	if (!isPlayable(reel)) return reel.source === "youtube" ? "noPicture" : "failed";
	return reel.on ? "live" : "off";
}

export const STATUS_TEXT: Record<ReelStatus, string> = {
	live: "statusLive",
	off: "statusOff",
	noPicture: "statusNoPicture",
	noVideo: "statusNoVideo",
	uploading: "statusUploading",
	processing: "statusProcessing",
	failed: "statusFailed",
};

/** What the `state` route answers: everything the page starts from. */
export interface PageState {
	reels: Reel[];
	settings: import("../core/types.ts").Settings;
	site: SiteLocales;
	stream: { connected: boolean };
	canManage: boolean;
}

/** A language's name in the admin's own language ("Deutsch" → "German"); the code when the browser does not know it. */
export function languageName(locale: string, language: AdminLanguage): string {
	try {
		const name = new Intl.DisplayNames([language], { type: "language" }).of(locale);
		return name ? name.charAt(0).toUpperCase() + name.slice(1) : locale;
	} catch {
		return locale;
	}
}

/** Where a reel can be looked at on the site: its first place (or the home page), in its first language. */
export function siteAddress(reel: Reel, site: SiteLocales): string {
	const place = reel.where === "places" && reel.places[0] ? reel.places[0] : "/";
	const locale = reel.locales[0] ?? site.defaultLocale;
	if (site.locales.length < 2) return place;
	return `/${locale}${place === "/" ? "/" : place}`;
}

/** Whether the form's Save button works: a new reel, changes, or a YouTube reel still without its picture (saving retries). */
export function canSave(form: { dirty: boolean; stored: Reel | null }): boolean {
	if (form.stored === null || form.dirty) return true;
	return form.stored.source === "youtube" && form.stored.poster === "";
}

/**
 * Whether the editor may pick a file now. `sending`: this tab is sending one. A reel left "uploading" by a
 * closed tab or a broken connection must not be a dead end, so only this tab's own upload and Stream's
 * processing hold the picker back.
 */
export function canPick(state: Reel["stream"]["state"], sending: boolean): boolean {
	return !sending && state !== "processing";
}

/** Whether to keep asking the server how the video is doing: after the file went up, until Stream is done. */
export function shouldPoll(state: Reel["stream"]["state"], sending: boolean): boolean {
	return state === "processing" || (state === "uploading" && !sending);
}
