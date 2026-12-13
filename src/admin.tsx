/** @jsxRuntime classic */
// The classic runtime (React.createElement) on purpose, as in emdash-assistant: `astro dev` started without
// NODE_ENV pre-bundles the production build of React, whose jsx-dev-runtime has no jsxDEV.
import React, { useEffect, useRef, useState } from "react";

import type { Reel, Settings } from "./core/types.ts";
import { call, CallError } from "./admin/api.ts";
import { Icon } from "./admin/icons.tsx";
import { adminLanguage, fill, say, type PageState } from "./admin/model.ts";
import { ReelsTab } from "./admin/reels.tsx";
import { SettingsTab } from "./admin/settings.tsx";
import { ADMIN_CSS } from "./admin/styles.ts";

function ReelBoostPage() {
	const language = adminLanguage(typeof document === "undefined" ? "" : document.documentElement.lang);
	const t = (key: string) => say(language, key);
	const [state, setState] = useState<PageState | null>(null);
	const [error, setError] = useState("");
	const [tab, setTab] = useState<"reels" | "settings">("reels");
	const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
	const timer = useRef<number | undefined>(undefined);

	useEffect(() => {
		call<PageState>("state", {}).then(setState, (failure: unknown) => setError(failure instanceof CallError && failure.key !== "failed" ? t(failure.key) : failure instanceof Error ? failure.message : String(failure)));
	}, []);

	function tell(text: string, bad = false) {
		window.clearTimeout(timer.current);
		setToast({ text, bad });
		timer.current = window.setTimeout(() => setToast(null), bad ? 6000 : 3000);
	}

	const setReels = (update: Reel[] | ((reels: Reel[]) => Reel[])) => setState((current) => (current ? { ...current, reels: typeof update === "function" ? update(current.reels) : update } : current));

	return (
		<div className="rb-page">
			<style>{ADMIN_CSS}</style>
			<header className="rb-head">
				<span className="rb-logo">
					<Icon name="play" size={18} />
				</span>
				<h1 className="rb-title">ReelBoost</h1>
			</header>
			<p className="rb-intro">{t("intro")}</p>
			<p className="rb-note rb-note-warn" style={{ marginBottom: 18, maxWidth: 760 }}>
				{t("oneWidget")}
			</p>
			{error ? (
				<p className="rb-note rb-note-bad">{fill(t("loadFailed"), { reason: error })}</p>
			) : !state ? (
				<p className="rb-status">{t("loading")}</p>
			) : (
				<>
					{state.canManage && (
						<div className="rb-tabs" role="tablist">
							{(["reels", "settings"] as const).map((name) => (
								<button key={name} type="button" role="tab" className="rb-tab" aria-selected={tab === name} onClick={() => setTab(name)}>
									{t(name === "reels" ? "tabReels" : "tabSettings")}
								</button>
							))}
						</div>
					)}
					{/* Both tabs stay mounted, the other one hidden: switching tabs must not throw away unsaved work. */}
					<div hidden={tab !== "reels"}>
						<ReelsTab state={state} language={language} setReels={setReels} toast={tell} />
					</div>
					{state.canManage && (
						<div hidden={tab !== "settings"}>
							<SettingsTab settings={state.settings} streamConnected={state.stream.connected} language={language} onSaved={(settings: Settings) => setState({ ...state, settings })} toast={tell} />
						</div>
					)}
				</>
			)}
			{toast && (
				<div className={toast.bad ? "rb-toast rb-toast-bad" : "rb-toast"} role="status">
					{toast.text}
				</div>
			)}
		</div>
	);
}

export const pages = { "/": ReelBoostPage };
