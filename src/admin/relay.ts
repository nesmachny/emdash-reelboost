/**
 * A `fetch` for tusUpload that goes through the site instead of to Stream: EmDash's admin pages carry a CSP
 * with connect-src 'self', so the browser may not talk to upload.cloudflarestream.com (seen in
 * production on EmDash 1.7.1: every upload stayed "Uploading"). A PATCH becomes a POST of the raw piece to the `chunk` route,
 * a HEAD a call to `uploaded`; their answer is turned back into the Response Stream would have given.
 */
const BASE = "/_emdash/api/plugins/reelboost/";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export function siteRelay(reelId: string, send: Fetch = (url, init) => fetch(url, init)): Fetch {
	return async (_url, init = {}) => {
		const common = { method: "POST", credentials: "same-origin" as const, signal: init.signal };
		const answer =
			init.method === "HEAD"
				? await send(BASE + "uploaded", { ...common, headers: { "content-type": "application/json", "X-EmDash-Request": "1" }, body: JSON.stringify({ id: reelId }) })
				: await send(`${BASE}chunk?id=${encodeURIComponent(reelId)}&offset=${encodeURIComponent(new Headers(init.headers).get("Upload-Offset") ?? "")}`, {
						...common,
						headers: { "content-type": "application/octet-stream", "X-EmDash-Request": "1" },
						body: init.body,
					});
		const json = (await answer.json().catch(() => null)) as { success?: boolean; data?: { status?: number; offset?: number | null } } | null;
		const status = json?.data?.status;
		// The site itself failed or refused. A passing trouble (5xx, 429) is waited out by the tus loop; a refusal
		// (no such reel, no longer waiting for a file) becomes 422 so the loop stops instead of retrying, and never
		// 409, which the loop would read as "ask where the upload stopped".
		if (!answer.ok || !json?.success || typeof status !== "number" || status < 200 || status > 599) {
			const passing = !answer.ok && (answer.status >= 500 || answer.status === 429);
			return new Response(null, { status: passing ? answer.status : answer.ok ? 502 : 422 });
		}
		const offset = json.data?.offset;
		return new Response(null, { status, headers: typeof offset === "number" ? { "Upload-Offset": String(offset) } : {} });
	};
}
