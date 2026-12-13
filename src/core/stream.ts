/** The site's access to a Cloudflare Stream account. */
export interface StreamCreds {
	accountId: string;
	token: string;
}

/** A video as Stream reports it. */
export interface StreamVideo {
	state: "uploading" | "processing" | "ready" | "failed";
	/** Why it failed: one of our text keys, or Stream's own words. */
	reason: string;
	/** The site it was uploaded for (Stream's `creator`); "" when Stream has none. */
	creator: string;
	/** Seconds. */
	duration: number;
	width: number;
	height: number;
	hls: string;
	thumbnail: string;
}

export interface StreamApi {
	/** A one-time address the browser uploads the file to (tus), and the id the video will have. `creator` tags it with the site. */
	createUpload(input: { size: number; name: string; maxDurationSeconds: number; creator: string }): Promise<{ uid: string; uploadUrl: string }>;
	/** null: Stream has no such video. */
	video(uid: string): Promise<StreamVideo | null>;
	/** The MP4 rendition; asks Stream to make it when there is none yet. `failed`: Stream could not make it. */
	mp4(uid: string): Promise<{ ready: boolean; failed: boolean; url: string }>;
	/** A video that is already gone counts as removed. */
	remove(uid: string): Promise<void>;
}

/** A failure talking to Stream. `code` is a key of the admin texts. */
export class StreamError extends Error {
	readonly code: "streamAuth" | "storageFull" | "failed";
	constructor(code: "streamAuth" | "storageFull" | "failed", message: string) {
		super(message);
		this.code = code;
	}
}

/** Stream's own codes we say in our words; any other failure is told in Stream's words. */
const OUR_REASONS: Record<string, string> = { ERR_DURATION_EXCEED_CONSTRAINT: "tooLong", ERR_NON_VIDEO: "notVideo" };

/** How Stream says the account has no room left (its codes are not documented; its words are). */
const STORAGE = /storage|capacity|quota|exceed/i;

function base64(text: string): string {
	return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

function stateOf(state: string): StreamVideo["state"] {
	if (state === "ready") return "ready";
	if (state === "error") return "failed";
	if (state === "pendingupload") return "uploading";
	return "processing";
}

/** Cloudflare Stream's REST API, as the spike recorded it (spike/mini-video/RESULT.md). */
export function streamApi(fetcher: typeof fetch, creds: StreamCreds): StreamApi {
	const base = `https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/stream`;
	const auth = { Authorization: `Bearer ${creds.token}` };

	async function ask(path: string, init: RequestInit = {}): Promise<Response> {
		let response: Response;
		try {
			response = await fetcher(base + path, { ...init, headers: { ...auth, ...(init.headers as Record<string, string> | undefined) } });
		} catch (error) {
			throw new StreamError("failed", `Stream could not be reached: ${error instanceof Error ? error.message : String(error)}`);
		}
		if (response.status === 401 || response.status === 403) {
			const said = JSON.stringify(record(await response.json().catch(() => null)).errors ?? "");
			// The account's storage is used up: the editor can do nothing but tell the owner.
			if (STORAGE.test(said)) throw new StreamError("storageFull", `Stream refused: ${said}`);
			throw new StreamError("streamAuth", `Stream refused the key (${response.status})`);
		}
		return response;
	}

	async function result(response: Response): Promise<Record<string, unknown>> {
		if (!response.ok) throw new StreamError("failed", `Stream answered ${response.status}`);
		const body = record(await response.json().catch(() => null));
		if (typeof body.result !== "object" || body.result === null) throw new StreamError("failed", "Stream answered without a result");
		return record(body.result);
	}

	return {
		async createUpload({ size, name, maxDurationSeconds, creator }) {
			const response = await ask("?direct_user=true", {
				method: "POST",
				headers: {
					"Tus-Resumable": "1.0.0",
					"Upload-Length": String(size),
					"Upload-Metadata": `maxDurationSeconds ${base64(String(maxDurationSeconds))},name ${base64(name)}`,
					"Upload-Creator": creator,
				},
			});
			const uploadUrl = response.headers.get("location");
			const uid = response.headers.get("stream-media-id");
			if (response.status !== 201 || !uploadUrl || !uid) {
				const said = JSON.stringify(record(await response.json().catch(() => null)).errors ?? "");
				if (STORAGE.test(said)) throw new StreamError("storageFull", `Stream refused the upload: ${said}`);
				throw new StreamError("failed", `Stream gave no upload address (${response.status}) ${said}`);
			}
			return { uid, uploadUrl };
		},

		async video(uid) {
			const response = await ask(`/${uid}`);
			if (response.status === 404) return null;
			const video = await result(response);
			const status = record(video.status);
			const state = stateOf(text(status.state));
			const code = text(status.errorReasonCode);
			return {
				state,
				reason: state === "failed" ? (OUR_REASONS[code] ?? (text(status.errorReasonText) || code || "failed")) : "",
				creator: text(video.creator),
				duration: number(video.duration),
				width: number(record(video.input).width),
				height: number(record(video.input).height),
				hls: text(record(video.playback).hls),
				thumbnail: text(video.thumbnail),
			};
		},

		async mp4(uid) {
			const answer = (made: Record<string, unknown>) => ({ ready: made.status === "ready", failed: made.status === "error", url: text(made.url) });
			const made = record((await result(await ask(`/${uid}/downloads`))).default);
			if (text(made.url) !== "") return answer(made);
			return answer(record((await result(await ask(`/${uid}/downloads`, { method: "POST" }))).default));
		},

		async remove(uid) {
			const response = await ask(`/${uid}`, { method: "DELETE" });
			if (response.status === 404) return;
			if (!response.ok) throw new StreamError("failed", `Stream answered ${response.status}`);
		},
	};
}
