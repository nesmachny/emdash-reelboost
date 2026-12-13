/** A site language as EmDash names it ("en", "pt"). Always lower case here. */
export type Locale = string;

/** What a reel says in one language. Every field may be empty. */
export interface ReelTexts {
	/** The speech bubble next to the round bubble. */
	caption: string;
	/** The line in the open player. */
	headline: string;
	buttonText: string;
	buttonUrl: string;
}

/** Where an own file is on its way from the editor's disk to a playable video. */
export type VideoState = "none" | "uploading" | "processing" | "ready" | "failed";

export interface StreamVideoRef {
	/** The video's id in Cloudflare Stream; "" when nothing was uploaded. */
	uid: string;
	state: VideoState;
	/** Why it failed: Stream's own words, or one of our codes ("miniVideo"). */
	reason: string;
	hls: string;
	mp4: string;
	/** Seconds. */
	duration: number;
	/**
	 * Stream's one-time tus address while the file is on its way. Kept on the site: the admin page sends the file
	 * through the plugin's `chunk` route, because EmDash's admin CSP (connect-src 'self') lets it talk to its own host only.
	 */
	upload?: string;
}

export interface Reel {
	id: string;
	/** What the admin list calls it; visitors never see it. */
	name: string;
	source: "youtube" | "stream";
	/** "" for an own file. */
	youtubeId: string;
	stream: StreamVideoRef;
	orientation: "vertical" | "horizontal";
	/** Site-served pictures and the silent loop for the bubble; "" when absent. */
	poster: string;
	posterSmall: string;
	mini: string;
	/** The media library items this reel owns: they are deleted with it. */
	mediaIds: string[];
	locales: Locale[];
	texts: Record<Locale, ReelTexts>;
	where: "all" | "places";
	/** Paths without the language prefix; a place covers the page and everything under it, "/" the home page only. */
	places: string[];
	on: boolean;
}

export interface Settings {
	side: "left" | "right";
	/** Pixels from the side edge and from the bottom edge. */
	gapX: number;
	gapY: number;
	/** #RRGGBB: the bubble's ring and the button. */
	accent: string;
	/** Corner rounding of the player card, pixels. */
	radius: number;
}

export const DEFAULT_SETTINGS: Settings = Object.freeze({ side: "right", gapX: 20, gapY: 20, accent: "#2d2d2d", radius: 28 });

export const EMPTY_TEXTS: ReelTexts = Object.freeze({ caption: "", headline: "", buttonText: "", buttonUrl: "" });

export function emptyReel(id: string): Reel {
	return {
		id,
		name: "",
		source: "youtube",
		youtubeId: "",
		stream: { uid: "", state: "none", reason: "", hls: "", mp4: "", duration: 0 },
		orientation: "vertical",
		poster: "",
		posterSmall: "",
		mini: "",
		mediaIds: [],
		locales: [],
		texts: {},
		where: "all",
		places: [],
		on: false,
	};
}
