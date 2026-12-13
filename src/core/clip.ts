import type { Clipper } from "./pipeline.ts";

/** The part of the Workers media binding (Media Transformations) the clipper uses. */
export interface MediaPort {
	input(media: ReadableStream<Uint8Array>): {
		transform(options: { width: number; height: number; fit: "cover" }): {
			output(options: { mode: "video"; time: string; duration: string; audio: boolean }): {
				media(): Promise<ReadableStream<Uint8Array>>;
				contentType(): Promise<string>;
			};
		};
	};
}

/** The bubble is 84 px; twice that for sharp screens. */
const SIDE = 168;
/**
 * The binding takes at most 100 MB. Stream writes the MP4's index first, so the start of the file is a
 * playable piece: 16 MB holds the first 5 s of even a noisy 1080p rendition (spike: 8 MB of 154 MB was enough).
 */
const PREFIX = 16 * 1024 * 1024;

/** The silent 5-second loop the bubble plays, cut by Cloudflare from the video's MP4. */
export function mediaClipper(media: MediaPort, fetcher: (url: string, init?: RequestInit) => Promise<Response>): Clipper {
	async function cut(url: string, range: boolean): Promise<{ bytes: ArrayBuffer; mimeType: string } | null> {
		try {
			const source = await fetcher(url, range ? { headers: { Range: `bytes=0-${PREFIX - 1}` } } : {});
			if (!source.ok || !source.body) return null;
			const result = media.input(source.body).transform({ width: SIDE, height: SIDE, fit: "cover" }).output({ mode: "video", time: "0s", duration: "5s", audio: false });
			const bytes = await new Response(await result.media()).arrayBuffer();
			return bytes.byteLength > 0 ? { bytes, mimeType: (await result.contentType()) || "video/mp4" } : null;
		} catch (error) {
			console.warn(`reelboost: the bubble's loop could not be cut${range ? " from the start of the file" : ""}: ${error instanceof Error ? error.message : String(error)}`);
			return null;
		}
	}
	return {
		clip: async (url) => (await cut(url, true)) ?? (await cut(url, false)),
	};
}
