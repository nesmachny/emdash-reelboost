import type { Problem } from "../core/validate.ts";

const BASE = "/_emdash/api/plugins/reelboost/";

/** A refusal of a route. `key`: the admin sentence that explains it; `problems`: the fields at fault. */
export class CallError extends Error {
	readonly key: string;
	readonly problems: Problem[];
	constructor(key: string, message: string, problems: Problem[] = []) {
		super(message);
		this.key = key;
		this.problems = problems;
	}
}

/** Calls a route of this plugin. EmDash wraps the answer in { success, data } and a refusal in { error }. */
export async function call<T>(route: string, body: unknown): Promise<T> {
	let response: Response;
	try {
		response = await fetch(BASE + route, {
			method: "POST",
			credentials: "same-origin",
			headers: { "content-type": "application/json", "X-EmDash-Request": "1" },
			body: JSON.stringify(body),
		});
	} catch (error) {
		throw new CallError("failed", error instanceof Error ? error.message : String(error));
	}
	const json = (await response.json().catch(() => null)) as { success?: boolean; data?: T; error?: { message?: string; details?: { code?: string; problems?: Problem[] } } } | null;
	if (!response.ok || !json?.success) {
		const details = json?.error?.details;
		throw new CallError(details?.code ?? "failed", json?.error?.message ?? `request failed (${response.status})`, details?.problems ?? []);
	}
	return json.data as T;
}
