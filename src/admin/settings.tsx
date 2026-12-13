/** @jsxRuntime classic */
import React, { useState } from "react";

import type { Settings } from "../core/types.ts";
import { cleanSettings } from "../core/validate.ts";
import { call, CallError } from "./api.ts";
import { say, type AdminLanguage } from "./model.ts";

interface Props {
	settings: Settings;
	streamConnected: boolean;
	language: AdminLanguage;
	onSaved(settings: Settings): void;
	toast(text: string, bad?: boolean): void;
}

/** Colours to pick from in one click; any other is typed in. Neutral ones and the ReelBoost brand: no site's own. */
const SWATCHES = ["#2d2d2d", "#7b2cbf", "#ff6d00", "#4a90e2", "#1f8a5b", "#c62828"];
const HEX = /^#[0-9a-f]{6}$/i;

function lightness(colour: string): number {
	const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
	return match ? (0.299 * parseInt(match[1]!, 16) + 0.587 * parseInt(match[2]!, 16) + 0.114 * parseInt(match[3]!, 16)) / 255 : 0;
}

/** Where and how the bubble is drawn on every page of the site: one setting for the site, by an administrator. */
export function SettingsTab({ settings, streamConnected, language, onSaved, toast }: Props) {
	const t = (key: string) => say(language, key);
	const [value, setValue] = useState<Settings>(settings);
	const [hex, setHex] = useState(settings.accent);
	const [view, setView] = useState<"bubble" | "player">("bubble");
	const [busy, setBusy] = useState(false);
	const dirty = JSON.stringify(value) !== JSON.stringify(settings);
	const change = (part: Partial<Settings>) => setValue((current) => ({ ...current, ...part }));

	async function save() {
		setBusy(true);
		try {
			const answer = await call<{ settings: Settings }>("settings", { settings: cleanSettings(value) });
			onSaved(answer.settings);
			setValue(answer.settings);
			setHex(answer.settings.accent);
			toast(t("settingsSaved"));
		} catch (error) {
			toast(t(error instanceof CallError ? error.key : "failed"), true);
		} finally {
			setBusy(false);
		}
	}

	const range = (key: "gapX" | "gapY" | "radius", min: number, max: number, label: string, hint?: string) => (
		<label className="rb-field">
			<span className="rb-label">{t(label)}</span>
			<span className="rb-range">
				<input type="range" min={min} max={max} value={value[key]} onChange={(event) => change({ [key]: Number(event.currentTarget.value) })} />
				<output>{value[key]} px</output>
			</span>
			{hint && <span className="rb-hint">{t(hint)}</span>}
		</label>
	);

	const stage = {
		"--gx": `${value.gapX}px`,
		"--gy": `${value.gapY}px`,
		"--radius": `${value.radius}px`,
		"--accent": value.accent,
		"--on-accent": lightness(value.accent) > 0.62 ? "#1d1d1f" : "#fff",
	} as React.CSSProperties;

	return (
		<div className="rb-settings">
			<section className="rb-panel rb-form">
				<div className="rb-field">
					<span className="rb-label">{t("corner")}</span>
					<div className="rb-corners">
						{(["left", "right"] as const).map((side) => (
							<button key={side} type="button" className="rb-corner" aria-pressed={value.side === side} onClick={() => change({ side })}>
								<span>{t(side === "right" ? "cornerRight" : "cornerLeft")}</span>
								<i style={side === "right" ? { right: 10 } : { left: 10 }} />
							</button>
						))}
					</div>
				</div>
				{range("gapX", 8, 80, "gapX")}
				{range("gapY", 8, 140, "gapY", "gapHint")}
				<div className="rb-field">
					<span className="rb-label">{t("accent")}</span>
					<div className="rb-swatches">
						{SWATCHES.map((colour) => (
							<button
								key={colour}
								type="button"
								className="rb-swatch"
								style={{ background: colour }}
								aria-label={colour}
								aria-pressed={value.accent === colour}
								onClick={() => {
									change({ accent: colour });
									setHex(colour);
								}}
							/>
						))}
						<input
							className="rb-input rb-hex"
							value={hex}
							maxLength={7}
							aria-label={t("accent")}
							aria-invalid={!HEX.test(hex)}
							onChange={(event) => {
								const typed = event.currentTarget.value.trim();
								setHex(typed);
								if (HEX.test(typed)) change({ accent: typed.toLowerCase() });
							}}
						/>
					</div>
					<span className="rb-hint">{t("accentHint")}</span>
				</div>
				{range("radius", 0, 40, "radius")}
				<div className="rb-field">
					<span className="rb-label">{t("stream")}</span>
					<span className={streamConnected ? "rb-pill rb-pill-on" : "rb-pill rb-pill-off"}>{t(streamConnected ? "streamOn" : "streamOff")}</span>
				</div>
				<div className="rb-actions">
					<button type="button" className="rb-btn rb-primary" disabled={busy || !dirty} onClick={() => void save()}>
						{busy ? t("saving") : t("save")}
					</button>
					{dirty && <span className="rb-status">{t("unsaved")}</span>}
				</div>
			</section>

			<section className="rb-panel">
				<div className="rb-panel-head">
					<h2 className="rb-h">{t("preview")}</h2>
					<div className="rb-seg">
						{(["bubble", "player"] as const).map((mode) => (
							<button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}>
								{t(mode === "bubble" ? "previewBubble" : "previewPlayer")}
							</button>
						))}
					</div>
				</div>
				<div className="rb-stage" style={stage} aria-hidden="true">
					<div className="rb-stage-lines">
						<i />
						<i />
						<i />
						<i />
					</div>
					<div className={value.side === "left" ? "rb-mock rb-mock-left" : "rb-mock rb-mock-right"}>
						{view === "bubble" ? (
							<div className="rb-mock-bubble">
								<span />
							</div>
						) : (
							<div className="rb-mock-card">
								<div className="rb-mock-foot">
									<span>{t("previewHeadline")}</span>
									<span className="rb-mock-cta">{t("previewButton")}</span>
								</div>
							</div>
						)}
					</div>
				</div>
			</section>
		</div>
	);
}
