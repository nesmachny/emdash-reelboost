/** @jsxRuntime classic */
import React, { type DragEvent, useEffect, useRef, useState } from "react";

import type { Reel } from "../core/types.ts";
import { call, CallError } from "./api.ts";
import { siteRelay } from "./relay.ts";
import { tusUpload } from "./tus.ts";
import { Icon } from "./icons.tsx";
import { canPick, fill, say, shouldPoll, type AdminLanguage } from "./model.ts";

/** Stream takes a file in pieces of this size; a broken connection costs at most one piece. */
/** 20 × 256 KiB: Stream's smallest allowed piece, under EmDash's 8 MB ceiling for a plugin route's body. */
const CHUNK = 5 * 1024 * 1024;
const POLL_MS = 3000;

interface Props {
	/** The reel as it is stored; null while it has never been saved. */
	reel: Reel | null;
	connected: boolean;
	language: AdminLanguage;
	onReel(reel: Reel): void;
}

/**
 * An own video: the file goes from the editor's computer to Cloudflare Stream through the site (tus, resumable, see relay.ts);
 * the site keeps Stream's one-time address, sends each piece on, and then follows Stream's processing.
 */
export function Uploader({ reel, connected, language, onReel }: Props) {
	const t = (key: string) => say(language, key);
	const [percent, setPercent] = useState<number | null>(null);
	const [problem, setProblem] = useState("");
	const [over, setOver] = useState(false);
	const picker = useRef<HTMLInputElement>(null);
	const upload = useRef<AbortController | null>(null);
	const state = reel?.stream.state ?? "none";
	const sending = percent !== null;
	const waiting = shouldPoll(state, sending);

	// While the file is going up, leaving the page would lose it.
	useEffect(() => {
		if (percent === null) return;
		const hold = (event: BeforeUnloadEvent) => {
			event.preventDefault();
			event.returnValue = t("leaveUpload");
		};
		window.addEventListener("beforeunload", hold);
		return () => window.removeEventListener("beforeunload", hold);
	}, [percent === null]);

	// Stream's processing: asked again every few seconds until the video is ready or failed.
	useEffect(() => {
		if (!reel || !waiting) return;
		let stopped = false;
		// One question at a time: the last step (pictures and the loop) takes several seconds, longer than POLL_MS.
		let asking = false;
		const timer = window.setInterval(async () => {
			if (asking) return;
			asking = true;
			try {
				const answer = await call<{ reel: Reel }>("status", { id: reel.id });
				if (!stopped) onReel(answer.reel);
			} catch (error) {
				if (!stopped && error instanceof CallError && error.key !== "failed") setProblem(t(error.key));
			} finally {
				asking = false;
			}
		}, POLL_MS);
		return () => {
			stopped = true;
			window.clearInterval(timer);
		};
	}, [reel?.id, waiting]);

	useEffect(() => () => upload.current?.abort(), []);

	if (!connected) return <p className="rb-note rb-note-warn">{t("streamMissing")}</p>;
	if (!reel) return <p className="rb-note">{t("saveFirst")}</p>;

	async function send(file: File | undefined) {
		if (!file || !reel) return;
		setProblem("");
		if (!file.type.startsWith("video/")) {
			setProblem(t("notVideo"));
			return;
		}
		let address: { reel?: Reel };
		try {
			address = await call<{ reel?: Reel }>("upload", { id: reel.id, size: file.size, filename: file.name });
		} catch (error) {
			setProblem(t(error instanceof CallError ? error.key : "failed"));
			return;
		}
		if (address.reel) onReel(address.reel);
		setPercent(0);
		const job = new AbortController();
		upload.current = job;
		try {
			await tusUpload({ url: reel.id, file, chunkSize: CHUNK, fetch: siteRelay(reel.id), signal: job.signal, onProgress: (sent, total) => setPercent(total > 0 ? Math.floor((sent / total) * 100) : 0) });
		} catch (error) {
			upload.current = null;
			setPercent(null);
			if (!job.signal.aborted) setProblem(fill(t("uploadFailed"), { reason: (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "" }));
			return;
		}
		upload.current = null;
		setPercent(null);
		try {
			onReel((await call<{ reel: Reel }>("status", { id: reel.id })).reel);
		} catch {
			// The next poll asks again.
		}
	}

	function dropped(event: DragEvent<HTMLDivElement>) {
		event.preventDefault();
		setOver(false);
		void send(event.dataTransfer.files[0]);
	}

	const zone = (label: string) => (
		<div
			className={over ? "rb-drop-zone rb-over" : "rb-drop-zone"}
			onDragOver={(event) => {
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={() => setOver(false)}
			onDrop={dropped}
		>
			<input ref={picker} type="file" accept="video/*" onChange={(event) => void send(event.currentTarget.files?.[0])} />
			<button type="button" className="rb-btn rb-primary" onClick={() => picker.current?.click()}>
				<Icon name="upload" /> {label}
			</button>
			<span className="rb-status">{t("uploadDrop")}</span>
			<span className="rb-hint">{t("uploadAny")}</span>
		</div>
	);

	return (
		<div className="rb-field">
			{percent !== null ? (
				<div className="rb-field" role="status">
					<span className="rb-label">{fill(t("uploading"), { percent })}</span>
					<div className="rb-bar">
						<i style={{ width: `${percent}%` }} />
					</div>
				</div>
			) : !canPick(state, sending) ? (
				<p className="rb-note" role="status">
					{t("processing")}
				</p>
			) : state === "ready" ? (
				<div className="rb-video">
					{reel.mini ? <video src={reel.mini} poster={reel.posterSmall} muted loop autoPlay playsInline /> : <img src={reel.posterSmall || reel.poster} alt="" />}
					<span className="rb-note rb-note-ok">{t("ready")}</span>
					<button type="button" className="rb-btn" onClick={() => picker.current?.click()}>
						{t("replace")}
					</button>
					<input ref={picker} type="file" accept="video/*" hidden onChange={(event) => void send(event.currentTarget.files?.[0])} />
				</div>
			) : (
				<>
					{state === "failed" && <p className="rb-note rb-note-bad">{say(language, reel.stream.reason || "failed")}</p>}
					{state === "uploading" && (
						<p className="rb-note" role="status">
							{t("statusUploading")}
						</p>
					)}
					{zone(t("uploadPick"))}
				</>
			)}
			{problem && <p className="rb-problem">{problem}</p>}
		</div>
	);
}
