import { PluginRouteError } from "emdash";
import type { PluginContext } from "emdash";

import { isPlayable, type SiteLocales } from "./core/match.ts";
import { advance, type Clipper } from "./core/pipeline.ts";
import { StoreBusy, type ReelStore } from "./core/store.ts";
import { StreamError, type StreamApi } from "./core/stream.ts";
import type { Reel } from "./core/types.ts";
import { canEnable, cleanReel, cleanSettings } from "./core/validate.ts";
import { youtubePosterCandidates, youtubeSmallPoster } from "./core/youtube.ts";

/** Everything a route needs, given by the Worker (env.ts) or by a test. */
export interface ReelBoostDeps {
	store: ReelStore;
	site: SiteLocales;
	/** The site's host: uploads to a shared Stream account are tagged with it. */
	host: string;
	/** The plugin's version, given to the widget with its configuration. */
	version: string;
	now(): number;
	newId(): string;
	fetch(url: string, init?: RequestInit): Promise<Response>;
	/** Puts a file into the site's media library; null when the library did not take it. */
	keepMedia(file: { bytes: ArrayBuffer; filename: string; mimeType: string }): Promise<{ id: string; url: string } | null>;
	dropMedia(id: string): Promise<void>;
	/** Cloudflare Stream; null when the site has no access to it (YouTube reels still work). */
	stream: StreamApi | null;
	clipper: Clipper | null;
}

/** The part of a route's context ReelBoost uses. */
export interface RouteCtx {
	input: unknown;
	user?: { id: string; role?: number };
	request?: Request;
	kv?: PluginContext["kv"];
	media?: PluginContext["media"];
	http?: PluginContext["http"];
}

export interface ReelBoostRoute {
	permission?: typeof EDIT | typeof MANAGE;
	public?: boolean;
	cacheControl?: string;
	methods?: "GET"[];
	response?: "raw";
	request?: { body: "json" | "bytes"; maxBytes: number };
	handler(ctx: RouteCtx): Promise<unknown>;
}

/** The reels: whoever may edit any content (editors and above). */
const EDIT = "content:edit_any" as const;
/** Where and how the bubble is drawn on the whole site: administrators. */
const MANAGE = "plugins:manage" as const;
const ADMIN_ROLE = 50;
const JSON_BODY = { body: "json", maxBytes: 64 * 1024 } as const;
/** EmDash's ceiling for a plugin route's body; the admin page sends pieces of 5 MiB. */
const PIECE_BODY = { body: "bytes", maxBytes: 8 * 1024 * 1024 } as const;
const TUS = { "Tus-Resumable": "1.0.0" };
/** YouTube answers a missing picture with a grey placeholder of about a kilobyte. */
const MIN_PICTURE_BYTES = 5000;

/** A refusal the admin page can say in the editor's language: `key` is a key of the admin texts. */
function refuse(key: string, status: number, message: string, more: Record<string, unknown> = {}): PluginRouteError {
	return new PluginRouteError(key.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase(), message, status, { code: key, ...more });
}

const gone = (): PluginRouteError => refuse("gone", 404, "no such reel");

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

async function grab(deps: ReelBoostDeps, url: string): Promise<{ bytes: ArrayBuffer; mimeType: string } | null> {
	try {
		const response = await deps.fetch(url);
		if (!response.ok) return null;
		const bytes = await response.arrayBuffer();
		if (bytes.byteLength <= MIN_PICTURE_BYTES) return null;
		return { bytes, mimeType: (response.headers.get("content-type") ?? "image/jpeg").split(";")[0]!.trim() };
	} catch {
		return null;
	}
}

interface Pictures {
	youtubeId: string;
	orientation: Reel["orientation"];
	poster: string;
	posterSmall: string;
	mediaIds: string[];
}

/** A YouTube video's still picture, copied into the site's media: pages must not ask YouTube for anything. */
async function youtubePictures(deps: ReelBoostDeps, reelId: string, reel: Reel): Promise<Pictures | null> {
	let from = "";
	let found: Awaited<ReturnType<typeof grab>> = null;
	for (const url of youtubePosterCandidates(reel.youtubeId, reel.orientation === "vertical")) {
		found = await grab(deps, url);
		if (found) {
			from = url;
			break;
		}
	}
	const large = found ? await deps.keepMedia({ ...found, filename: `reelboost-${reelId}-poster.jpg` }) : null;
	if (!large) return null;
	const pictures: Pictures = { youtubeId: reel.youtubeId, orientation: reel.orientation, poster: large.url, posterSmall: large.url, mediaIds: [large.id] };
	// A vertical video's picture is small already. A horizontal one's may be 1280 px wide: too heavy for an 84 px bubble.
	const smallUrl = youtubeSmallPoster(reel.youtubeId);
	if (reel.orientation === "horizontal" && from !== smallUrl) {
		const small = await grab(deps, smallUrl);
		const kept = small ? await deps.keepMedia({ ...small, filename: `reelboost-${reelId}-poster-small.jpg` }) : null;
		if (kept) {
			pictures.posterSmall = kept.url;
			pictures.mediaIds.push(kept.id);
		}
	}
	return pictures;
}

/** The longest own video a reel takes: Stream refuses a longer one while it is being processed. */
const MAX_SECONDS = 300;

/**
 * Removes a video this plugin put into Stream; a failure only leaves it there. A video uploaded for another
 * host is never removed: a copy of this site's database (a staging site, a restored backup) using the same
 * Stream account must not delete the live site's videos.
 */
async function forget(deps: ReelBoostDeps, uid: string): Promise<void> {
	const stream = deps.stream;
	if (!uid || !stream) return;
	try {
		const video = await stream.video(uid);
		if (!video) return;
		if (video.creator !== "" && video.creator !== deps.host) {
			console.warn(`reelboost: Stream video ${uid} belongs to ${video.creator}, not ${deps.host}: left in place`);
			return;
		}
		await stream.remove(uid);
	} catch (error) {
		console.warn(`reelboost: Stream video ${uid} could not be removed: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** What the video pipeline owns on a reel; everything else is the editor's. */
function withVideo(reel: Reel, from: Reel): Reel {
	return { ...reel, stream: from.stream, orientation: from.orientation, poster: from.poster, posterSmall: from.posterSmall, mini: from.mini, mediaIds: from.mediaIds };
}

async function dropAll(deps: ReelBoostDeps, ids: string[]): Promise<void> {
	await Promise.all(
		ids.map((id) =>
			deps.dropMedia(id).catch((error: unknown) => {
				console.warn(`reelboost: media ${id} could not be deleted: ${error instanceof Error ? error.message : String(error)}`);
			}),
		),
	);
}

/** The upload address of a reel that waits for its file. */
async function waitingFile(deps: ReelBoostDeps, id: unknown): Promise<string> {
	const reel = (await deps.store.reels()).find((item) => item.id === id);
	if (!reel) throw gone();
	if (reel.source !== "stream" || reel.stream.state !== "uploading" || !reel.stream.upload) throw refuse("gone", 409, "the reel does not wait for a file");
	return reel.stream.upload;
}

function relayed(answer: Response): { status: number; offset: number | null } {
	const header = answer.headers.get("Upload-Offset");
	const offset = header === null || header.trim() === "" ? Number.NaN : Number(header);
	return { status: answer.status, offset: Number.isFinite(offset) ? offset : null };
}

export function reelboostRoutes(depsOf: (ctx: RouteCtx) => Promise<ReelBoostDeps>): Record<string, ReelBoostRoute> {
	const editing = (handler: (ctx: RouteCtx, deps: ReelBoostDeps) => Promise<unknown>, permission: typeof EDIT | typeof MANAGE = EDIT, request: ReelBoostRoute["request"] = JSON_BODY): ReelBoostRoute => ({
		permission,
		request,
		handler: async (ctx) => {
			try {
				return await handler(ctx, await depsOf(ctx));
			} catch (error) {
				if (error instanceof StoreBusy) throw refuse("busy", 409, error.message);
				if (error instanceof StreamError) throw refuse(error.code, 502, error.message);
				throw error;
			}
		},
	});

	return {
		state: editing(async (ctx, deps) => {
			const [reels, settings] = await Promise.all([deps.store.reels(), deps.store.settings()]);
			return { reels, settings, site: deps.site, stream: { connected: deps.stream !== null }, canManage: (ctx.user?.role ?? 0) >= ADMIN_ROLE };
		}),

		save: editing(async (ctx, deps) => {
			const input = record(record(ctx.input).reel);
			const id = typeof input.id === "string" && input.id !== "" ? input.id : null;
			const before = id ? ((await deps.store.reels()).find((reel) => reel.id === id) ?? null) : null;
			if (id && !before) throw gone();
			const cleaned = cleanReel(input, before, deps.site);
			if ("problems" in cleaned) throw refuse("invalid", 422, "the reel has problems", { problems: cleaned.problems });
			const reelId = before?.id ?? deps.newId();
			// The slow part, before the write: the list is not held while YouTube is asked.
			const pictures = cleaned.reel.source === "youtube" && cleaned.reel.poster === "" ? await youtubePictures(deps, reelId, cleaned.reel) : null;
			const reels = await deps.store.updateReels((stored) => {
				// The reel as it is stored at this moment, not as it was read above: what happened to it meanwhile stays.
				const current = id ? (stored.find((reel) => reel.id === id) ?? null) : null;
				if (id && !current) throw gone();
				const again = cleanReel(input, current, deps.site);
				if ("problems" in again) throw refuse("invalid", 422, "the reel has problems", { problems: again.problems });
				const reel: Reel = { ...again.reel, id: reelId };
				if (pictures && reel.source === "youtube" && reel.poster === "" && reel.youtubeId === pictures.youtubeId && reel.orientation === pictures.orientation) {
					reel.poster = pictures.poster;
					reel.posterSmall = pictures.posterSmall;
					reel.mediaIds = [...pictures.mediaIds];
					// A live reel whose video was replaced stays live once the new picture is there.
					if (current?.on && isPlayable(reel)) reel.on = true;
				}
				return current ? stored.map((item) => (item.id === id ? reel : item)) : [reel, ...stored];
			});
			const saved = reels.find((reel) => reel.id === reelId)!;
			await dropAll(deps, [...(before?.mediaIds ?? []), ...(pictures?.mediaIds ?? [])].filter((mediaId) => !saved.mediaIds.includes(mediaId)));
			// Another source chosen: the own file it had goes from Stream too.
			if (before && before.stream.uid !== "" && saved.stream.uid !== before.stream.uid) await forget(deps, before.stream.uid);
			// YouTube gave no picture (it failed, or the media library refused it): saved, but say so; saving again retries.
			return saved.source === "youtube" && saved.poster === "" ? { reel: saved, warning: "noPicture" } : { reel: saved };
		}),

		toggle: editing(async (ctx, deps) => {
			const { id, on } = record(ctx.input);
			const reels = await deps.store.updateReels((stored) => {
				const reel = stored.find((item) => item.id === id);
				if (!reel) throw gone();
				const why = on === true ? canEnable(reel) : null;
				if (why) throw refuse(why.code, 409, "the reel has no playable video yet");
				return stored.map((item) => (item.id === id ? { ...item, on: on === true } : item));
			});
			return { reel: reels.find((reel) => reel.id === id) };
		}),

		order: editing(async (ctx, deps) => {
			const wanted = record(ctx.input).ids;
			const ids = Array.isArray(wanted) ? wanted.filter((id): id is string => typeof id === "string") : [];
			const reels = await deps.store.updateReels((stored) => {
				const first: Reel[] = [];
				for (const id of ids) {
					const reel = stored.find((item) => item.id === id);
					if (reel && !first.includes(reel)) first.push(reel);
				}
				return [...first, ...stored.filter((reel) => !first.includes(reel))];
			});
			return { reels };
		}),

		remove: editing(async (ctx, deps) => {
			const { id } = record(ctx.input);
			const found: { reel: Reel | null } = { reel: null };
			await deps.store.updateReels((stored) => {
				found.reel = stored.find((reel) => reel.id === id) ?? null;
				return stored.filter((reel) => reel.id !== id);
			});
			if (!found.reel) return { removed: false };
			await dropAll(deps, found.reel.mediaIds);
			await forget(deps, found.reel.stream.uid);
			return { removed: true };
		}),

		upload: editing(async (ctx, deps) => {
			const { id, size, filename } = record(ctx.input);
			const stream = deps.stream;
			if (!stream) throw refuse("streamMissing", 409, "Cloudflare Stream is not connected on this site");
			if (!(await deps.store.reels()).some((reel) => reel.id === id)) throw gone();
			if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) throw refuse("invalid", 422, "the file has no size");
			const name = (typeof filename === "string" ? filename : "").slice(0, 200) || "video";
			const { uid, uploadUrl } = await stream.createUpload({ size, name, maxDurationSeconds: MAX_SECONDS, creator: deps.host });
			const before: { reel: Reel | null } = { reel: null };
			const reels = await deps.store.updateReels((stored) => {
				const current = stored.find((reel) => reel.id === id);
				if (!current) throw gone();
				before.reel = current;
				const reel: Reel = {
					...current,
					source: "stream",
					youtubeId: "",
					stream: { uid, state: "uploading", reason: "", hls: "", mp4: "", duration: 0, upload: uploadUrl },
					poster: "",
					posterSmall: "",
					mini: "",
					mediaIds: [],
					on: false,
				};
				return stored.map((item) => (item.id === id ? reel : item));
			}).catch(async (error: unknown) => {
				await forget(deps, uid);
				throw error;
			});
			// The video and pictures of before are replaced: they go.
			await dropAll(deps, before.reel?.mediaIds ?? []);
			if (before.reel && before.reel.stream.uid !== uid) await forget(deps, before.reel.stream.uid);
			return { reel: reels.find((reel) => reel.id === id) };
		}),

		// A piece of the file, sent on to Stream. Query: id, offset. The answer carries Stream's own status, so the
		// page's tus loop decides as if it talked to Stream: 204 goes on, 409 asks where it stopped, 5xx waits.
		chunk: editing(
			async (ctx, deps) => {
				const query = new URL(ctx.request?.url ?? "http://site/").searchParams;
				const target = await waitingFile(deps, query.get("id"));
				const offset = Number(query.get("offset"));
				if (query.get("offset") === null || !Number.isSafeInteger(offset) || offset < 0) throw refuse("invalid", 422, "the piece has no offset");
				const body = (ctx.input instanceof Uint8Array ? ctx.input : new Uint8Array(0)) as Uint8Array<ArrayBuffer>;
				const answer = await deps.fetch(target, { method: "PATCH", headers: { ...TUS, "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" }, body });
				return relayed(answer);
			},
			EDIT,
			PIECE_BODY,
		),

		// Where the upload stopped, after a broken piece.
		uploaded: editing(async (ctx, deps) => {
			const target = await waitingFile(deps, record(ctx.input).id);
			return relayed(await deps.fetch(target, { method: "HEAD", headers: TUS }));
		}),

		status: editing(async (ctx, deps) => {
			const { id } = record(ctx.input);
			const reel = (await deps.store.reels()).find((item) => item.id === id);
			if (!reel) throw gone();
			const next = await advance(reel, deps);
			if (next === reel) return { reel };
			const made = next.mediaIds.filter((mediaId) => !reel.mediaIds.includes(mediaId));
			let stored = false;
			let reels: Reel[];
			try {
				reels = await deps.store.updateReels((items) => {
					stored = false;
					const current = items.find((item) => item.id === id);
					// Another file was uploaded meanwhile, or another request got here first: this result is stale.
					if (!current || current.stream.uid !== reel.stream.uid || current.stream.state !== reel.stream.state || current.stream.reason !== reel.stream.reason) return items;
					stored = true;
					// Only the video's part: what the editor saved meanwhile stays.
					return items.map((item) => (item.id === id ? withVideo(current, next) : item));
				});
			} finally {
				if (!stored) await dropAll(deps, made);
			}
			const now = reels.find((item) => item.id === id);
			if (!now) throw gone();
			return { reel: now };
		}),

		settings: editing(async (ctx, deps) => {
			const settings = cleanSettings(record(ctx.input).settings);
			await deps.store.saveSettings(settings);
			return { settings };
		}, MANAGE),
	};
}
