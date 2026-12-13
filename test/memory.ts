import { PluginRouteError } from "emdash";

import { newCache, reelStore, type KvPort } from "../src/core/store.ts";
import type { ReelBoostDeps, RouteCtx } from "../src/routes.ts";

/** A key-value store in memory, with revisions as EmDash's plugin KV has them. */
export interface MemoryKv extends KvPort {
	/** Runs once, just before the next write is compared: another writer getting in first. */
	beforeWrite: (() => Promise<void>) | null;
	reads: number;
	writes: number;
}

export function memoryKv(): MemoryKv {
	const rows = new Map<string, { value: unknown; revision: string }>();
	let revision = 0;
	const kv: MemoryKv = {
		beforeWrite: null,
		reads: 0,
		writes: 0,
		async getVersioned<T>(key: string) {
			kv.reads++;
			const row = rows.get(key);
			return row ? (structuredClone(row) as { value: T; revision: string }) : null;
		},
		async compareAndSet(key, expected, value) {
			const hook = kv.beforeWrite;
			kv.beforeWrite = null;
			if (hook) await hook();
			if ((rows.get(key)?.revision ?? null) !== expected) return { applied: false };
			rows.set(key, { value: structuredClone(value), revision: String(++revision) });
			kv.writes++;
			return { applied: true };
		},
	};
	return kv;
}

export interface Answer {
	status?: number;
	bytes?: number;
	type?: string;
}

/** A network that answers only the addresses it was given, and remembers what was asked. */
export function fakeFetch(answers: Record<string, Answer>): { fetcher: ReelBoostDeps["fetch"]; calls: string[] } {
	const calls: string[] = [];
	return {
		calls,
		fetcher: async (url) => {
			calls.push(url);
			const answer = answers[url];
			if (!answer) return new Response("not found", { status: 404 });
			return new Response(new Uint8Array(answer.bytes ?? 6000), { status: answer.status ?? 200, headers: { "content-type": answer.type ?? "image/jpeg" } });
		},
	};
}

export function memoryDeps(overrides: Partial<ReelBoostDeps> = {}) {
	const kv = memoryKv();
	const kept: { id: string; filename: string; mimeType: string; size: number }[] = [];
	const dropped: string[] = [];
	let ids = 0;
	const deps: ReelBoostDeps = {
		store: reelStore(kv, newCache()),
		site: { locales: ["en", "de"], defaultLocale: "en" },
		host: "example.com",
		version: "0.1.0",
		now: () => 0,
		newId: () => `r${++ids}`,
		fetch: fakeFetch({}).fetcher,
		keepMedia: async (file) => {
			const id = `m${kept.length + 1}`;
			kept.push({ id, filename: file.filename, mimeType: file.mimeType, size: file.bytes.byteLength });
			return { id, url: `/media/${id}/${file.filename}` };
		},
		dropMedia: async (id) => {
			dropped.push(id);
		},
		stream: null,
		clipper: null,
		...overrides,
	};
	return { deps, kv, kept, dropped };
}

/** A route's context: what was sent, and who sent it (40 = editor, 50 = administrator). */
export function as(input: unknown, role = 40): RouteCtx {
	return { input, user: { id: "u1", role } };
}

/** Matches a refusal by the key of the sentence the admin shows for it. */
export function refused(key: string, status?: number) {
	return (error: unknown): boolean => error instanceof PluginRouteError && (error.details as { code?: string } | undefined)?.code === key && (status === undefined || error.status === status);
}
