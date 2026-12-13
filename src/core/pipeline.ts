import type { StreamApi } from "./stream.ts";
import type { Reel } from "./types.ts";

/** Makes the silent loop the bubble plays, from a video's MP4. null: it could not be made. */
export interface Clipper {
	clip(mp4Url: string): Promise<{ bytes: ArrayBuffer; mimeType: string } | null>;
}


/** What `advance` may use: Stream, the clipper, the network for Stream's pictures, and the site's media library. */
export interface PipelinePorts {
	stream: StreamApi | null;
	clipper: Clipper | null;
	fetch(url: string, init?: RequestInit): Promise<Response>;
	keepMedia(file: { bytes: ArrayBuffer; filename: string; mimeType: string }): Promise<{ id: string; url: string } | null>;
	dropMedia(id: string): Promise<void>;
}

/** A loop larger than this still plays, but is not what the spec promised a phone (300 KB target). */
const MINI_WARN_BYTES = 400_000;
/** The last step (pictures and loop) is tried this many times, one per call, before the reel fails. */
const FINISH_TRIES = 3;
/** While a reel is processing, `stream.reason` counts the failed tries of the last step: "retry:1", "retry:2". */
const RETRY = /^retry:(\d+)$/;

async function picture(ports: PipelinePorts, url: string): Promise<{ bytes: ArrayBuffer; mimeType: string } | null> {
	try {
		const response = await ports.fetch(url);
		if (!response.ok) return null;
		const bytes = await response.arrayBuffer();
		return bytes.byteLength > 0 ? { bytes, mimeType: (response.headers.get("content-type") ?? "image/jpeg").split(";")[0]!.trim() } : null;
	} catch {
		return null;
	}
}

/** The media library refusing, or throwing, is the same thing here: not kept. */
async function keep(ports: PipelinePorts, file: { bytes: ArrayBuffer; filename: string; mimeType: string }): Promise<{ id: string; url: string } | null> {
	try {
		return await ports.keepMedia(file);
	} catch (error) {
		console.warn(`reelboost: ${file.filename} could not be kept: ${error instanceof Error ? error.message : String(error)}`);
		return null;
	}
}

function failed(reel: Reel, reason: string): Reel {
	return { ...reel, stream: { ...reel.stream, state: "failed", reason } };
}

/** The reel itself when nothing changes, so that the caller writes nothing. */
function waiting(reel: Reel, state: "uploading" | "processing"): Reel {
	return reel.stream.state === state ? reel : { ...reel, stream: { ...reel.stream, state, reason: "" } };
}

/**
 * One step of an own file's way to "ready", safe to call again: ask Stream; once Stream is ready make sure
 * the MP4 exists; once it does, copy the two pictures and the bubble's loop into the site's media (a failure
 * there is tried again on the next calls before the reel fails). Only uploading and processing reels move;
 * any other reel comes back as it was, and nothing is asked. A call that finds nothing new returns `reel` itself.
 */
export async function advance(reel: Reel, ports: PipelinePorts): Promise<Reel> {
	if (reel.source !== "stream" || (reel.stream.state !== "uploading" && reel.stream.state !== "processing")) return reel;
	if (!ports.stream || reel.stream.uid === "") return reel;
	const video = await ports.stream.video(reel.stream.uid);
	if (!video) return failed(reel, "failed");
	if (video.state === "failed") return failed(reel, video.reason || "failed");
	if (video.state !== "ready") return waiting(reel, video.state);
	// Owner, 2026-12-11: vertical formats only.
	if (video.width > 0 && video.height > 0 && video.width >= video.height) return failed(reel, "notVertical");
	const mp4 = await ports.stream.mp4(reel.stream.uid);
	if (mp4.failed) return failed(reel, "failed");
	if (!mp4.ready) return waiting(reel, "processing");
	if (!ports.clipper) return failed(reel, "miniVideo");

	const [large, small, mini] = await Promise.all([
		picture(ports, `${video.thumbnail}?time=0s&height=640`),
		picture(ports, `${video.thumbnail}?time=0s&width=168&height=168&fit=crop`),
		ports.clipper.clip(mp4.url),
	]);
	const files = [
		large && { ...large, filename: `reelboost-${reel.id}-poster.jpg` },
		small && { ...small, filename: `reelboost-${reel.id}-poster-small.jpg` },
		mini && { ...mini, filename: `reelboost-${reel.id}-mini.mp4` },
	];
	const kept: { id: string; url: string }[] = [];
	for (const file of files) {
		const saved = file ? await keep(ports, file) : null;
		if (!saved) break;
		kept.push(saved);
	}
	if (kept.length < 3) {
		await Promise.all(kept.map((item) => ports.dropMedia(item.id).catch(() => undefined)));
		const tries = Number(RETRY.exec(reel.stream.reason)?.[1] ?? 0) + 1;
		if (tries < FINISH_TRIES) return { ...reel, stream: { ...reel.stream, state: "processing", reason: `retry:${tries}` } };
		return failed(reel, mini ? "failed" : "miniVideo");
	}
	if (mini!.bytes.byteLength > MINI_WARN_BYTES) console.warn(`reelboost: the bubble's loop of reel ${reel.id} is ${mini!.bytes.byteLength} bytes`);
	return {
		...reel,
		orientation: "vertical",
		poster: kept[0]!.url,
		posterSmall: kept[1]!.url,
		mini: kept[2]!.url,
		mediaIds: [...reel.mediaIds, ...kept.map((item) => item.id)],
		stream: { ...reel.stream, state: "ready", reason: "", hls: video.hls, mp4: mp4.url, duration: video.duration },
	};
}
