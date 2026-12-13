/**
 * Sends a file to an upload address that speaks tus 1.0 (Cloudflare Stream's direct creator upload): PATCHes
 * of `chunkSize` bytes, each at the offset the server has; after a broken connection, HEAD asks where it
 * stopped and the upload goes on from there. Our own few lines instead of tus-js-client: that package pulls in
 * CommonJS modules a host site's Vite does not prepare for a plugin installed from source, and the whole admin
 * stopped loading on a production site.
 */
export interface TusOptions {
	url: string;
	file: Blob;
	/** Stream wants chunks of at least 5 MB, in multiples of 256 KiB, except the last one. */
	chunkSize: number;
	fetch?: (url: string, init?: RequestInit) => Promise<Response>;
	onProgress?(sent: number, total: number): void;
	signal?: AbortSignal;
	/** How many times in a row a broken connection is tried again before giving up. */
	retries?: number;
	wait?(ms: number): Promise<void>;
}

const VERSION = { "Tus-Resumable": "1.0.0" };
const DELAYS = [0, 3000, 5000, 10000, 20000];

class Refused extends Error {}

/** A passing trouble on the server's side: waited out and resumed, like a broken connection. */
class Passing extends Error {}

const PASSING = (status: number): boolean => status >= 500 || status === 423 || status === 429;

function aborted(): Error {
	return new DOMException("The upload was stopped.", "AbortError");
}

export async function tusUpload(options: TusOptions): Promise<void> {
	const send = options.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
	const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
	const retries = options.retries ?? DELAYS.length;
	const total = options.file.size;
	let offset = 0;
	let failures = 0;

	const offsetFrom = (answer: Response): number => {
		const header = answer.headers.get("Upload-Offset");
		const value = header === null || header.trim() === "" ? Number.NaN : Number(header);
		if (!Number.isFinite(value) || value < 0 || value > total) throw new Refused(`The upload server gave no usable offset (${answer.status}).`);
		return value;
	};

	while (offset < total) {
		if (options.signal?.aborted) throw aborted();
		try {
			if (failures > 0) {
				const head = await send(options.url, { method: "HEAD", headers: VERSION, signal: options.signal });
				if (PASSING(head.status)) throw new Passing(`The upload server answered ${head.status}.`);
				if (!head.ok) throw new Refused(`The upload server answered ${head.status}.`);
				offset = offsetFrom(head);
				if (offset >= total) break;
			}
			const chunk = options.file.slice(offset, Math.min(offset + options.chunkSize, total));
			const answer = await send(options.url, {
				method: "PATCH",
				headers: { ...VERSION, "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" },
				body: chunk,
				signal: options.signal,
			});
			if (answer.status === 409) {
				// The server has a different offset: ask it, as after a break, but not forever.
				if (failures >= retries) throw new Refused("The upload server keeps disagreeing about the offset.");
				failures++;
				continue;
			}
			if (PASSING(answer.status)) throw new Passing(`The upload server answered ${answer.status}.`);
			if (!answer.ok) throw new Refused(`The upload server answered ${answer.status}.`);
			offset = offsetFrom(answer);
			failures = 0;
			options.onProgress?.(offset, total);
		} catch (error) {
			if (options.signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw aborted();
			if (error instanceof Refused) throw error;
			if (failures >= retries) throw error;
			await wait(DELAYS[Math.min(failures, DELAYS.length - 1)]!);
			failures++;
		}
	}
}
