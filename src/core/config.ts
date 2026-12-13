import { widgetLabels, type WidgetLabels } from "./text.ts";
import { EMPTY_TEXTS, type Locale, type Reel, type Settings } from "./types.ts";

/** Everything the widget on a page knows: one reel in the page's language, and where and how to draw it. */
export interface WidgetConfig {
	/** The plugin version. */
	v: string;
	/** The page's path, for the analytics events. */
	path: string;
	reel: {
		id: string;
		name: string;
		source: "youtube" | "stream";
		youtubeId: string;
		hls: string;
		mp4: string;
		orientation: "vertical" | "horizontal";
		poster: string;
		posterSmall: string;
		mini: string;
		caption: string;
		headline: string;
		cta: { text: string; url: string; whatsapp: boolean } | null;
	};
	settings: Settings;
	labels: WidgetLabels;
}

/** A link that opens WhatsApp: its button is drawn in WhatsApp's own green (owner, 2026-12-11). */
export function opensWhatsApp(url: string): boolean {
	return /^(?:https?:\/\/(?:wa\.me|(?:[a-z0-9-]+\.)?whatsapp\.com)(?:[/?#:]|$)|whatsapp:)/i.test(url);
}

export function widgetConfig(reel: Reel, settings: Settings, locale: Locale, path: string, version: string): WidgetConfig {
	const texts = reel.texts[locale.toLowerCase()] ?? EMPTY_TEXTS;
	return {
		v: version,
		path,
		reel: {
			id: reel.id,
			name: reel.name,
			source: reel.source,
			youtubeId: reel.youtubeId,
			hls: reel.stream.hls,
			mp4: reel.stream.mp4,
			orientation: reel.orientation,
			poster: reel.poster,
			posterSmall: reel.posterSmall || reel.poster,
			mini: reel.mini,
			caption: texts.caption,
			headline: texts.headline,
			cta: texts.buttonText !== "" && texts.buttonUrl !== "" ? { text: texts.buttonText, url: texts.buttonUrl, whatsapp: opensWhatsApp(texts.buttonUrl) } : null,
		},
		settings: { ...settings },
		labels: widgetLabels(locale),
	};
}

const UNSAFE_IN_SCRIPT = /[<>&\u2028\u2029]/g;

/**
 * The configuration as the text of an inline script. Editors' texts are inside it, so every character
 * that could end the script element or the statement is written as a \u escape.
 */
export function configScript(config: WidgetConfig): string {
	const json = JSON.stringify(config).replace(UNSAFE_IN_SCRIPT, (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
	return "window.__reelboost=" + json + ";";
}
