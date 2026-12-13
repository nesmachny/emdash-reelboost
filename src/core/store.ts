import { DEFAULT_SETTINGS, type Reel, type Settings } from "./types.ts";
import { cleanSettings } from "./validate.ts";

/** The part of EmDash's plugin key-value store used here. */
export interface KvPort {
	getVersioned<T>(key: string): Promise<{ value: T; revision: string } | null>;
	compareAndSet(key: string, expected: string | null, value: unknown): Promise<{ applied: boolean }>;
}

/** What pages read: the reels and the settings as they were at `at`. One per isolate (env.ts). */
export interface StoreCache {
	kept: { at: number; reels: Reel[]; settings: Settings } | null;
}

export function newCache(): StoreCache {
	return { kept: null };
}

/** The list changed under the writer on every try. */
export class StoreBusy extends Error {
	constructor() {
		super("the reels changed while they were being written, three times in a row");
		this.name = "StoreBusy";
	}
}

export interface ReelStore {
	/** The list as it is stored now, in the editor's order. */
	reels(): Promise<Reel[]>;
	settings(): Promise<Settings>;
	/** What public pages read: at most 30 seconds old. Treat it as read-only. */
	cached(now: number): Promise<{ reels: Reel[]; settings: Settings }>;
	/**
	 * Changes the list. `change` may run up to three times (again when somebody else wrote in between),
	 * so it must do nothing but compute the new list from the one it is given.
	 */
	updateReels(change: (reels: Reel[]) => Reel[]): Promise<Reel[]>;
	saveSettings(settings: Settings): Promise<void>;
}

const REELS = "state:reels";
const SETTINGS = "state:settings";
const FRESH_MS = 30_000;
const TRIES = 3;

/**
 * The reels and the settings: two JSON documents in the plugin's key-value store. A site has a handful of
 * reels, every page needs all of them to pick one, so a list in one document is read in one go.
 */
export function reelStore(kv: KvPort, cache: StoreCache): ReelStore {
	async function write<T>(key: string, fallback: () => T, change: (value: T) => T): Promise<T> {
		for (let attempt = 0; attempt < TRIES; attempt++) {
			const stored = await kv.getVersioned<T>(key);
			const next = change(stored ? stored.value : fallback());
			if ((await kv.compareAndSet(key, stored ? stored.revision : null, next)).applied) return next;
		}
		throw new StoreBusy();
	}

	const store: ReelStore = {
		async reels() {
			return (await kv.getVersioned<Reel[]>(REELS))?.value ?? [];
		},
		async settings() {
			return cleanSettings((await kv.getVersioned<Settings>(SETTINGS))?.value ?? DEFAULT_SETTINGS);
		},
		async cached(now) {
			const kept = cache.kept;
			if (kept && now >= kept.at && now - kept.at < FRESH_MS) return { reels: kept.reels, settings: kept.settings };
			const [reels, settings] = await Promise.all([store.reels(), store.settings()]);
			cache.kept = { at: now, reels, settings };
			return { reels, settings };
		},
		async updateReels(change) {
			const reels = await write<Reel[]>(REELS, () => [], change);
			if (cache.kept) cache.kept = { ...cache.kept, reels };
			return reels;
		},
		async saveSettings(settings) {
			await write<Settings>(SETTINGS, () => settings, () => settings);
			if (cache.kept) cache.kept = { ...cache.kept, settings };
		},
	};
	return store;
}
