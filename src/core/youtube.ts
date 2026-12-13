const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const SHORT_HOST = "youtu.be";
const ID = /^[A-Za-z0-9_-]{11}$/;

export interface YouTubeVideo {
	id: string;
	/** A Shorts link: the video is taller than wide. */
	vertical: boolean;
}

/** The video a YouTube link points at; null for anything that is not one. */
export function parseYouTube(link: string): YouTubeVideo | null {
	let url: URL;
	const text = link.trim();
	try {
		// "youtu.be/…" as people write it, without the scheme.
		url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
	} catch {
		return null;
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") return null;
	const host = url.hostname.toLowerCase();
	const parts = url.pathname.split("/").filter(Boolean);
	let id: string | undefined;
	let vertical = false;
	if (host === SHORT_HOST) {
		if (parts.length === 1) id = parts[0];
	} else if (HOSTS.has(host)) {
		if (parts.length === 2 && parts[0] === "shorts") {
			id = parts[1];
			vertical = true;
		} else if (parts.length === 2 && parts[0] === "embed") {
			id = parts[1];
		} else if (parts.length === 1 && parts[0] === "watch") {
			id = url.searchParams.get("v") ?? undefined;
		}
	}
	return id && ID.test(id) ? { id, vertical } : null;
}

const picture = (id: string, name: string): string => `https://i.ytimg.com/vi/${id}/${name}.jpg`;

/**
 * Where YouTube keeps a video's still picture, the best first. Only pictures in the video's own shape:
 * "oar2" is a vertical video uncropped; "maxresdefault" and "mqdefault" are 16:9 ("hqdefault" and
 * "sddefault" are 4:3 with black bars, which show in a round bubble).
 */
export function youtubePosterCandidates(id: string, vertical: boolean): string[] {
	return [...(vertical ? ["oar2"] : []), "maxresdefault", "mqdefault"].map((name) => picture(id, name));
}

/** The small 16:9 picture (320 px wide): what the bubble of a horizontal video shows. */
export function youtubeSmallPoster(id: string): string {
	return picture(id, "mqdefault");
}
