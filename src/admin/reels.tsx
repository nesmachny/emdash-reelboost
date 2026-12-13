/** @jsxRuntime classic */
import React, { useState } from "react";

import { canEnable, type Problem } from "../core/validate.ts";
import type { Reel, ReelTexts } from "../core/types.ts";
import { call, CallError } from "./api.ts";
import { Icon } from "./icons.tsx";
import { canSave, draftOf, fill, inputOf, languageName, moved, problemAt, say, siteAddress, STATUS_TEXT, statusOf, type AdminLanguage, type PageState, type ReelDraft, type ReelStatus } from "./model.ts";
import { Uploader } from "./uploader.tsx";

interface Props {
	state: PageState;
	language: AdminLanguage;
	setReels(update: Reel[] | ((reels: Reel[]) => Reel[])): void;
	toast(text: string, bad?: boolean): void;
}

const STATUS_CLASS: Record<ReelStatus, string> = {
	live: "rb-chip rb-chip-live",
	off: "rb-chip",
	noPicture: "rb-chip rb-chip-bad",
	noVideo: "rb-chip rb-chip-busy",
	uploading: "rb-chip rb-chip-busy",
	processing: "rb-chip rb-chip-busy",
	failed: "rb-chip rb-chip-bad",
};

export function ReelsTab({ state, language, setReels, toast }: Props) {
	const t = (key: string) => say(language, key);
	const { reels, site } = state;
	/** The reel open in the form: its id, "" for a new one, null for none. */
	const [open, setOpen] = useState<string | null>(reels[0]?.id ?? null);
	const [draft, setDraft] = useState<ReelDraft | null>(reels[0] ? draftOf(reels[0], site) : null);
	const [saved, setSaved] = useState(() => (draft ? JSON.stringify(inputOf(draft)) : ""));
	const [problems, setProblems] = useState<Problem[]>([]);
	const [busy, setBusy] = useState(false);
	const [dragging, setDragging] = useState<string | null>(null);
	const [target, setTarget] = useState<string | null>(null);
	const stored = open ? (reels.find((reel) => reel.id === open) ?? null) : null;
	const dirty = draft !== null && JSON.stringify(inputOf(draft)) !== saved;

	function show(reel: Reel | null) {
		const next = draftOf(reel, site);
		setOpen(reel ? reel.id : "");
		setDraft(next);
		setSaved(reel ? JSON.stringify(inputOf(next)) : "");
		setProblems([]);
	}

	function choose(reel: Reel | null) {
		if (dirty && !window.confirm(t("leaveUnsaved"))) return;
		show(reel);
	}

	function replace(reel: Reel) {
		// Functional: the uploader calls this from a timer, with the list of an earlier render in its hands.
		setReels((current) => (current.some((item) => item.id === reel.id) ? current.map((item) => (item.id === reel.id ? reel : item)) : [reel, ...current]));
	}

	function failed(error: unknown) {
		toast(t(error instanceof CallError ? error.key : "failed"), true);
	}

	async function save() {
		if (!draft) return;
		setBusy(true);
		try {
			const { reel, warning } = await call<{ reel: Reel; warning?: string }>("save", { reel: inputOf(draft) });
			replace(reel);
			show(reel);
			if (warning) toast(t(warning), true);
			else toast(t("saved"));
		} catch (error) {
			if (error instanceof CallError && error.problems.length > 0) {
				setProblems(error.problems);
				toast(t("invalid"), true);
			} else failed(error);
		} finally {
			setBusy(false);
		}
	}

	async function toggle(reel: Reel, on: boolean) {
		try {
			replace((await call<{ reel: Reel }>("toggle", { id: reel.id, on })).reel);
		} catch (error) {
			failed(error);
		}
	}

	async function reorder(ids: string[]) {
		const before = reels;
		setReels(ids.map((id) => reels.find((reel) => reel.id === id)!).filter(Boolean));
		try {
			setReels((await call<{ reels: Reel[] }>("order", { ids })).reels);
		} catch (error) {
			setReels(before);
			failed(error);
		}
	}

	/** Deletes a reel from the list or from its form. The form stays on another reel that is open. */
	async function remove(target: Reel | null = stored) {
		if (!target) return;
		const question = target.source === "stream" && target.stream.uid ? "confirmDeleteStream" : "confirmDelete";
		if (!window.confirm(fill(t(question), { name: target.name }))) return;
		setBusy(true);
		try {
			await call("remove", { id: target.id });
			const rest = reels.filter((reel) => reel.id !== target.id);
			setReels(rest);
			if (open === target.id) {
				show(rest[0] ?? null);
				if (!rest[0]) setOpen(null);
			}
		} catch (error) {
			failed(error);
		} finally {
			setBusy(false);
		}
	}

	const ids = reels.map((reel) => reel.id);
	const edit = (change: Partial<ReelDraft>) => setDraft((current) => (current ? { ...current, ...change } : current));
	const editText = (locale: string, field: keyof ReelTexts, value: string) =>
		setDraft((current) => (current ? { ...current, texts: { ...current.texts, [locale]: { caption: "", headline: "", buttonText: "", buttonUrl: "", ...current.texts[locale], [field]: value } } } : current));
	const problem = (field: string, locale?: string) => {
		const code = problemAt(problems, field, locale);
		return code ? <p className="rb-problem">{t(code)}</p> : null;
	};

	return (
		<div className="rb-grid">
			<section className="rb-panel" aria-label={t("tabReels")}>
				<div className="rb-panel-head">
					<h2 className="rb-h">{t("tabReels")}</h2>
					<button type="button" className="rb-btn rb-primary" onClick={() => choose(null)}>
						<Icon name="plus" /> {t("addReel")}
					</button>
				</div>
				{reels.length === 0 ? (
					<p className="rb-empty">{t("empty")}</p>
				) : (
					<>
						<ul className="rb-list">
							{reels.map((reel, index) => {
								const status = statusOf(reel);
								const refusal = canEnable(reel);
								const classes = ["rb-item", dragging === reel.id ? "rb-dragging" : "", target === reel.id && dragging !== reel.id ? "rb-drop" : ""].filter(Boolean).join(" ");
								return (
									<li
										key={reel.id}
										className={classes}
										aria-current={open === reel.id}
										draggable
										onClick={() => open !== reel.id && choose(reel)}
										onDragStart={(event) => {
											event.dataTransfer.effectAllowed = "move";
											setDragging(reel.id);
										}}
										onDragOver={(event) => {
											event.preventDefault();
											setTarget(reel.id);
										}}
										onDragEnd={() => {
											setDragging(null);
											setTarget(null);
										}}
										onDrop={(event) => {
											event.preventDefault();
											if (dragging && dragging !== reel.id) void reorder(moved(ids, dragging, reel.id));
											setDragging(null);
											setTarget(null);
										}}
									>
										<span className="rb-grip" title={t("dragHint")}>
											<Icon name="grip" />
										</span>
										<span className="rb-thumb">{reel.posterSmall || reel.poster ? <img src={reel.posterSmall || reel.poster} alt="" /> : <span><Icon name="film" /></span>}</span>
										<span className="rb-item-main">
											<span className="rb-item-name">{reel.name}</span>
											<span className="rb-chips">
												<span className={STATUS_CLASS[status]}>{t(STATUS_TEXT[status])}</span>
												<span className={reel.source === "youtube" ? "rb-chip rb-chip-yt" : "rb-chip rb-chip-own"}>{t(reel.source === "youtube" ? "sourceYoutube" : "sourceStream")}</span>
												{reel.locales.map((locale) => (
													<span key={locale} className="rb-chip">
														{locale.toUpperCase()}
													</span>
												))}
												<span className="rb-chip">{reel.where === "all" ? t("wholeSite") : fill(t("placesCount"), { count: reel.places.length })}</span>
											</span>
										</span>
										<span className="rb-item-side" onClick={(event) => event.stopPropagation()}>
											<button type="button" role="switch" className="rb-switch" aria-checked={reel.on} aria-label={t("showOnSite")} title={refusal && !reel.on ? t(refusal.code) : t("showOnSite")} disabled={!reel.on && refusal !== null} onClick={() => void toggle(reel, !reel.on)} />
											<span className="rb-arrows">
												<button type="button" className="rb-arrow" aria-label={t("moveUp")} title={t("moveUp")} disabled={index === 0} onClick={() => void reorder(moved(ids, reel.id, -1))}>
													<Icon name="up" />
												</button>
												<button type="button" className="rb-arrow" aria-label={t("moveDown")} title={t("moveDown")} disabled={index === reels.length - 1} onClick={() => void reorder(moved(ids, reel.id, 1))}>
													<Icon name="down" />
												</button>
												<button type="button" className="rb-arrow rb-del" aria-label={fill(t("deleteReel"), { name: reel.name })} title={t("delete")} disabled={busy} onClick={() => void remove(reel)}>
													<Icon name="trash" />
												</button>
											</span>
										</span>
									</li>
								);
							})}
						</ul>
						<p className="rb-hint">{t("dragHint")}</p>
					</>
				)}
			</section>

			<section className="rb-panel">
				{!draft ? (
					<p className="rb-empty">{t("pickOne")}</p>
				) : (
					<form
						className="rb-form"
						onSubmit={(event) => {
							event.preventDefault();
							void save();
						}}
					>
						<h2 className="rb-h">{draft.id ? draft.name || t("newReel") : t("newReel")}</h2>

						<label className="rb-field">
							<span className="rb-label">{t("name")}</span>
							<input className="rb-input" value={draft.name} maxLength={120} aria-invalid={!!problemAt(problems, "name")} onChange={(event) => edit({ name: event.currentTarget.value })} />
							<span className="rb-hint">{t("nameHint")}</span>
							{problem("name")}
						</label>

						<div className="rb-field">
							<span className="rb-label">{t("video")}</span>
							<div className="rb-seg">
								{(["youtube", "stream"] as const).map((source) => (
									<button key={source} type="button" aria-pressed={draft.source === source} onClick={() => edit({ source })}>
										{t(source === "youtube" ? "sourceYoutube" : "sourceStream")}
									</button>
								))}
							</div>
						</div>

						{draft.source === "youtube" ? (
							<label className="rb-field">
								<span className="rb-label">{t("youtubeLinkLabel")}</span>
								<input className="rb-input" value={draft.youtubeUrl} placeholder="https://www.youtube.com/shorts/…" aria-invalid={!!problemAt(problems, "youtube")} onChange={(event) => edit({ youtubeUrl: event.currentTarget.value })} />
								{problem("youtube")}
								<p className="rb-note">{t("youtubeNote")}</p>
							</label>
						) : (
							<Uploader reel={stored && stored.source === "stream" ? stored : null} connected={state.stream.connected} language={language} onReel={replace} />
						)}

						<div className="rb-field">
							<span className="rb-label">{t("languages")}</span>
							<div className="rb-checks">
								{site.locales.map((locale) => (
									<label key={locale} className="rb-check">
										<input
											type="checkbox"
											checked={draft.locales.includes(locale)}
											onChange={(event) => {
												const on = event.currentTarget.checked;
												edit({ locales: on ? site.locales.filter((item) => item === locale || draft.locales.includes(item)) : draft.locales.filter((item) => item !== locale) });
											}}
										/>
										{languageName(locale, language)}
									</label>
								))}
							</div>
							<span className="rb-hint">{t("languagesHint")}</span>
							{problem("locales")}
						</div>

						{draft.locales.map((locale) => {
							const texts = draft.texts[locale] ?? { caption: "", headline: "", buttonText: "", buttonUrl: "" };
							return (
								<fieldset key={locale} className="rb-texts">
									<h3 className="rb-h">{fill(t("textsFor"), { language: languageName(locale, language) })}</h3>
									<label className="rb-field rb-wide">
										<span className="rb-label">{t("caption")}</span>
										<input className="rb-input" value={texts.caption} maxLength={80} onChange={(event) => editText(locale, "caption", event.currentTarget.value)} />
									</label>
									<label className="rb-field rb-wide">
										<span className="rb-label">{t("headline")}</span>
										<input className="rb-input" value={texts.headline} maxLength={120} onChange={(event) => editText(locale, "headline", event.currentTarget.value)} />
									</label>
									<label className="rb-field">
										<span className="rb-label">{t("buttonText")}</span>
										<input className="rb-input" value={texts.buttonText} maxLength={40} aria-invalid={!!problemAt(problems, "button", locale)} onChange={(event) => editText(locale, "buttonText", event.currentTarget.value)} />
									</label>
									<label className="rb-field">
										<span className="rb-label">{t("buttonUrlLabel")}</span>
										<input className="rb-input" value={texts.buttonUrl} placeholder="https://…" aria-invalid={!!problemAt(problems, "buttonUrl", locale) || !!problemAt(problems, "button", locale)} onChange={(event) => editText(locale, "buttonUrl", event.currentTarget.value)} />
									</label>
									<div className="rb-wide">
										{problem("button", locale)}
										{problem("buttonUrl", locale)}
										<p className="rb-hint">{t("textsHint")}</p>
									</div>
								</fieldset>
							);
						})}

						<div className="rb-field">
							<span className="rb-label">{t("where")}</span>
							<div className="rb-seg">
								{(["all", "places"] as const).map((where) => (
									<button key={where} type="button" aria-pressed={draft.where === where} onClick={() => edit({ where })}>
										{t(where === "all" ? "whereAll" : "wherePlaces")}
									</button>
								))}
							</div>
							{draft.where === "places" && (
								<>
									<textarea className="rb-textarea" value={draft.placesText} placeholder={"/services\n/blog"} aria-invalid={!!problemAt(problems, "places")} onChange={(event) => edit({ placesText: event.currentTarget.value })} />
									<span className="rb-hint">{t("placesHint")}</span>
									{problem("places")}
								</>
							)}
						</div>

						<div className="rb-actions">
							<button type="submit" className="rb-btn rb-primary" disabled={busy || !canSave({ dirty, stored })}>
								{busy ? t("saving") : t("save")}
							</button>
							{dirty && <span className="rb-status">{t("unsaved")}</span>}
							<span className="rb-actions-end">
								{stored && (
									<a className="rb-btn" href={siteAddress(stored, site)} target="_blank" rel="noopener">
										{t("viewOnSite")}
									</a>
								)}
								{stored && (
									<button type="button" className="rb-btn rb-danger" disabled={busy} onClick={() => void remove(stored)}>
										{t("delete")}
									</button>
								)}
							</span>
						</div>
					</form>
				)}
			</section>
		</div>
	);
}
