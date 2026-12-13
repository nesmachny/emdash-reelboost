/**
 * ReelBoost: the widget on a public page. A round bubble in a corner plays a short silent loop; a click
 * opens it into a player with sound, a headline and a button.
 *
 * The page gives it one reel in `window.__reelboost` (src/core/config.ts). Rules it keeps:
 * - it starts after the page has loaded, and draws in its own shadow root, over the page, so it moves nothing;
 * - before the visitor clicks it asks only the site itself for anything (the poster and the loop are the site's
 *   files); this file itself usually comes from navale.world;
 * - every text an editor typed goes in as text, never as HTML.
 */
(function () {
	"use strict";

	var config = window.__reelboost;
	if (!config || !config.reel || window.__reelboostOn) return;
	window.__reelboostOn = true;

	var reel = config.reel;
	var settings = config.settings || {};
	var labels = config.labels || {};
	var doc = document;
	var SVG = "http://www.w3.org/2000/svg";
	var ICONS = {
		play: { fill: ["M8.5 5.6v12.8a.7.7 0 0 0 1.07.6l10.1-6.4a.7.7 0 0 0 0-1.2L9.57 5a.7.7 0 0 0-1.07.6z"] },
		close: { stroke: ["M6.5 6.5l11 11M17.5 6.5l-11 11"] },
		sound: { fill: ["M4 9.6v4.8h3.4l4.6 4.1V5.5L7.4 9.6z"], stroke: ["M15.4 9.2a4 4 0 0 1 0 5.6M17.9 6.7a7.5 7.5 0 0 1 0 10.6"] },
		muted: { fill: ["M4 9.6v4.8h3.4l4.6 4.1V5.5L7.4 9.6z"], stroke: ["M15.8 9.6l4.8 4.8M20.6 9.6l-4.8 4.8"] },
		whatsapp: {
			fill: ["M9.1 7.9c.2-.4.5-.4.8-.4h.5c.2 0 .4.1.5.4l.7 1.7c.1.2 0 .5-.1.7l-.5.6c-.1.1-.1.3 0 .5.6 1.1 1.5 2 2.6 2.6.2.1.4.1.5 0l.6-.6c.2-.2.4-.2.7-.1l1.7.8c.2.1.4.3.4.5v.5c0 .3-.1.6-.4.8-.5.4-1.2.6-1.9.5-2.9-.5-5.3-2.9-5.8-5.8-.1-.7.1-1.4.5-1.9z"],
			stroke: ["M12 3.6a8.4 8.4 0 0 0-7.3 12.6L3.6 20.4l4.3-1.1A8.4 8.4 0 1 0 12 3.6z"],
		},
		again: { fill: ["M17.65 6.35A8 8 0 1 0 19.73 14h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z"] },
	};

	var CSS = [
		":host{all:initial}",
		"*{box-sizing:border-box}",
		".wrap{position:fixed;bottom:calc(var(--gy) + env(safe-area-inset-bottom,0px));font:500 14px/1.35 var(--font);color:#1d1d1f;-webkit-font-smoothing:antialiased}",
		".wrap.right{right:calc(var(--gx) + env(safe-area-inset-right,0px))}",
		".wrap.left{left:calc(var(--gx) + env(safe-area-inset-left,0px))}",
		"button{font:inherit;color:inherit;margin:0;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}",
		":focus-visible{outline:3px solid var(--ink);outline-offset:3px}",
		".bubble{display:flex;align-items:center;gap:10px;animation:rb-in .5s cubic-bezier(.2,.8,.2,1) both}",
		".left .bubble{flex-direction:row-reverse}",
		".open .bubble,.open .hide{display:none}",
		".circle{position:relative;flex:none;width:84px;height:84px;border-radius:50%;box-shadow:0 6px 22px rgba(0,0,0,.24);transition:transform .2s ease}",
		".bubble:focus-visible{outline:none}",
		".bubble:focus-visible .circle{outline:3px solid var(--ink);outline-offset:3px}",
		".bubble:hover .circle{transform:scale(1.05)}",
		".bubble:active .circle{transform:scale(.97)}",
		".ring{position:absolute;inset:0;border-radius:50%;background:var(--accent)}",
		".still .ring{background:conic-gradient(var(--accent) 0 58%,#fff 80%,var(--accent) 100%);animation:rb-spin 2.8s linear infinite}",
		".face{position:absolute;inset:3px;border-radius:50%;border:2px solid #fff;overflow:hidden;background:#1d1d1f}",
		".face img,.face video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}",
		".face video{opacity:0;transition:opacity .4s ease}",
		".face.moving video{opacity:1}",
		".badge{position:absolute;bottom:-2px;width:26px;height:26px;border-radius:50%;background:#fff;color:var(--ink);display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.22)}",
		".right .badge{left:-2px}.left .badge{right:-2px}",
		".caption{max-width:190px;padding:9px 13px;border-radius:16px;background:#fff;box-shadow:0 6px 22px rgba(0,0,0,.16);text-align:left;font-size:13.5px;overflow-wrap:anywhere}",
		".sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}",
		".hide{position:absolute;top:-6px;width:24px;height:24px;border-radius:50%;background:#fff;color:#555;box-shadow:0 2px 8px rgba(0,0,0,.25);display:grid;place-items:center;opacity:0;transition:opacity .15s ease}",
		".hide::before{content:'';position:absolute;inset:-8px}",
		".right .hide{right:-6px}.left .hide{left:-6px}",
		".wrap:hover .hide,.wrap:focus-within .hide{opacity:1}",
		"@media (hover:none){.hide{opacity:1}}",
		".tab{display:none;position:fixed;bottom:calc(var(--gy) + 14px + env(safe-area-inset-bottom,0px));width:30px;height:56px;background:var(--accent);color:var(--on-accent);box-shadow:0 4px 16px rgba(0,0,0,.28);place-items:center;transition:width .15s ease}",
		".tab::before{content:'';position:absolute;inset:-8px -8px -8px -8px}",
		".tab:hover{width:36px}",
		".right .tab{right:0;border-radius:14px 0 0 14px}",
		".left .tab{left:0;border-radius:0 14px 14px 0}",
		".tucked .tab{display:grid;animation:rb-in .4s cubic-bezier(.2,.8,.2,1) both}",
		".tucked .bubble,.tucked .hide{display:none}",
		".card{position:relative;display:flex;flex-direction:column;width:300px;max-width:calc(100vw - 2*var(--gx));max-height:calc(100vh - var(--gy) - 16px);max-height:calc(100dvh - var(--gy) - 16px);border-radius:var(--radius);overflow:hidden;background:#111;color:#fff;box-shadow:0 18px 50px rgba(0,0,0,.38);animation:rb-up .28s cubic-bezier(.2,.8,.2,1) both;transform-origin:bottom right}",
		".left .card{transform-origin:bottom left}",
		".scrim{display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);touch-action:none;overscroll-behavior:contain;animation:rb-fade .2s ease both}",
		".card{touch-action:none;overscroll-behavior:contain}",
		".card.wide{width:420px}",
		".stage{position:relative;flex:1 1 auto;min-height:0;aspect-ratio:9/16;background:#000}",
		".wide .stage{aspect-ratio:16/9}",
		".stage video,.stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;object-fit:cover;background:#000}",
		".bar{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;justify-content:space-between;padding:12px;pointer-events:none}",
		".bar.row{position:static;padding:6px 8px;background:#111}",
		".bar button{pointer-events:auto;width:36px;height:36px;border-radius:50%;background:#fff;color:#1d1d1f;box-shadow:0 2px 10px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.06);display:grid;place-items:center;transition:transform .15s ease}",
		".bar button:hover{transform:scale(1.06)}",
		".bar button:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #1d1d1f}",
		".again:focus-visible{outline-color:#fff}",
		".bar .close{margin-left:auto}",
		".progress{position:absolute;top:0;left:0;right:0;z-index:2;height:3px;background:rgba(255,255,255,.28)}",
		".progress i{display:block;height:100%;width:0;background:#fff}",
		".foot{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;flex-direction:column;gap:10px;padding:56px 16px 16px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.74));pointer-events:none}",
		".foot>*{pointer-events:auto}",
		".panel{flex:none;display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;background:#fff;color:#1d1d1f}",
		".headline{margin:0;font-size:15px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}",
		".cta{display:block;padding:11px 18px;border-radius:999px;background:var(--accent);color:var(--on-accent);font-weight:600;text-align:center;text-decoration:none;overflow-wrap:anywhere}",
		".cta:hover{filter:brightness(1.08)}",
		".cta.wa{display:flex;align-items:center;justify-content:center;gap:8px;background:#25d366;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.18)}",
		".cta.wa svg{flex:none}",
		".again{position:absolute;inset:0;z-index:3;margin:auto;width:58px;height:58px;border-radius:50%;background:rgba(0,0,0,.58);color:#fff;display:none;place-items:center}",
		".ended .again{display:grid}",
		"@media (max-width:640px){.circle{width:72px;height:72px}.card{width:min(86vw,320px)}.card.wide{width:min(92vw,420px)}.caption{max-width:150px}.wrap.open{left:calc(8px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px))}.open .card,.open .card.wide{width:100%;max-width:none;max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);margin:0 auto;transform-origin:bottom center}.open .scrim{display:block}}",
		"@keyframes rb-in{from{opacity:0;transform:translateY(10px) scale(.92)}}",
		"@keyframes rb-up{from{opacity:0;transform:translateY(12px) scale(.96)}}",
		"@keyframes rb-fade{from{opacity:0}to{opacity:1}}",
		"@keyframes rb-spin{to{transform:rotate(360deg)}}",
		"@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation:none!important;transition:none!important}}",
	].join("");

	function remembered(key) {
		try {
			return window.sessionStorage.getItem(key);
		} catch (error) {
			return null;
		}
	}

	function forget(key) {
		try {
			window.sessionStorage.removeItem(key);
		} catch (error) {
			// Nothing was kept.
		}
	}

	function remember(key) {
		try {
			window.sessionStorage.setItem(key, "1");
		} catch (error) {
			// A browser that keeps nothing: the bubble comes back on the next page.
		}
	}

	function wants(query) {
		return !!(window.matchMedia && window.matchMedia(query).matches);
	}

	/** Tells the site's analytics, and anything on the page that listens, what the visitor did. */
	function track(event, extra) {
		var data = { reel: reel.name, path: config.path };
		if (extra) for (var key in extra) data[key] = extra[key];
		var detail = { event: event };
		for (var name in data) detail[name] = data[name];
		try {
			window.dispatchEvent(new CustomEvent("reelboost", { detail: detail }));
			if (window.umami && typeof window.umami.track === "function") window.umami.track(event, data);
		} catch (error) {
			// Analytics must never break the widget.
		}
	}

	function el(tag, className, text) {
		var node = doc.createElement(tag);
		if (className) node.className = className;
		if (text) node.textContent = text;
		return node;
	}

	function icon(name, size) {
		var svg = doc.createElementNS(SVG, "svg");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", size);
		svg.setAttribute("height", size);
		svg.setAttribute("aria-hidden", "true");
		["fill", "stroke"].forEach(function (kind) {
			(ICONS[name][kind] || []).forEach(function (d) {
				var path = doc.createElementNS(SVG, "path");
				path.setAttribute("d", d);
				path.setAttribute("fill", kind === "fill" ? "currentColor" : "none");
				if (kind === "stroke") {
					path.setAttribute("stroke", "currentColor");
					path.setAttribute("stroke-width", "2");
					path.setAttribute("stroke-linecap", "round");
				}
				svg.appendChild(path);
			});
		});
		return svg;
	}

	function button(className, label, glyph, size) {
		var node = el("button", className);
		node.type = "button";
		name(node, label, glyph, size);
		return node;
	}

	function name(node, label, glyph, size) {
		node.setAttribute("aria-label", label || "");
		node.title = label || "";
		node.textContent = "";
		node.appendChild(icon(glyph, size));
	}

	/** How light a #rrggbb colour is, 0 to 1: decides whether text on it is white or dark. */
	function lightness(colour) {
		var match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour || "");
		if (!match) return 0;
		return (0.299 * parseInt(match[1], 16) + 0.587 * parseInt(match[2], 16) + 0.114 * parseInt(match[3], 16)) / 255;
	}

	/** A button's link, if it is one a page may open: a web address, a mail or phone link, a path on the site. */
	function safeLink(url) {
		return typeof url === "string" && (/^(https?:\/\/|mailto:|tel:)/i.test(url) || (url.charAt(0) === "/" && url.charAt(1) !== "/" && url.charAt(1) !== "\\")) ? url : "";
	}

	var host = null;
	var wrap = null;
	var bubble = null;
	var tab = null;
	var tucked = false;
	var mini = null;
	var card = null;
	var scrim = null;
	var player = null;

	function playMini() {
		if (!mini || card || doc.hidden || tucked) return;
		var started = mini.play();
		if (started && started.catch) started.catch(function () {});
	}

	/** The loop runs only while somebody can see it. */
	function sync() {
		if (!mini) return;
		if (doc.hidden || card || tucked) mini.pause();
		else playMini();
	}

	function buildBubble() {
		var calm = wants("(prefers-reduced-motion: reduce)");
		var saving = !!(navigator.connection && navigator.connection.saveData);
		bubble = el("button", "bubble");
		bubble.type = "button";
		if (reel.caption) bubble.appendChild(el("span", "caption", reel.caption));
		var circle = el("span", "circle");
		var face = el("span", "face");
		var picture = doc.createElement("img");
		picture.alt = "";
		picture.decoding = "async";
		picture.width = 84;
		picture.height = 84;
		picture.src = reel.posterSmall || reel.poster;
		face.appendChild(picture);
		circle.appendChild(el("span", "ring"));
		circle.appendChild(face);
		var badge = el("span", "badge");
		badge.appendChild(icon("play", 14));
		circle.appendChild(badge);
		bubble.appendChild(circle);
		bubble.appendChild(el("span", "sr", labels.open));
		bubble.addEventListener("click", open);
		wrap.appendChild(bubble);
		var hide = button("hide", labels.hide, "close", 12);
		hide.addEventListener("click", dismiss);
		wrap.appendChild(hide);
		tab = button("tab", labels.show, "play", 16);
		tab.addEventListener("click", untuck);
		wrap.appendChild(tab);

		if (reel.mini && !calm && !saving) {
			mini = doc.createElement("video");
			mini.muted = true;
			mini.defaultMuted = true;
			mini.loop = true;
			mini.playsInline = true;
			mini.preload = "none";
			mini.tabIndex = -1;
			mini.disablePictureInPicture = true;
			mini.disableRemotePlayback = true;
			mini.setAttribute("muted", "");
			mini.setAttribute("playsinline", "");
			mini.setAttribute("aria-hidden", "true");
			mini.addEventListener("playing", function () {
				face.classList.add("moving");
			});
			face.appendChild(mini);
			mini.src = reel.mini;
			playMini();
		} else if (!calm) {
			// Nothing moves inside (a YouTube reel, or a visitor saving data): the ring moves instead.
			circle.classList.add("still");
		}
	}

	/**
	 * The video itself. This is the only place that names another host or asks one for anything, and it
	 * runs from the visitor's click only. `plain`: YouTube on a touch device, with YouTube's own controls.
	 */
	function openPlayer(stage, plain, on) {
		if (reel.source === "youtube") {
			var origin = "https://www.youtube-nocookie.com";
			var length = 0;
			var frame = doc.createElement("iframe");
			var say = function (message) {
				try {
					frame.contentWindow.postMessage(JSON.stringify(message), origin);
				} catch (error) {
					// The frame is gone or not ready: nothing to tell.
				}
			};
			var command = function (func, args) {
				say({ event: "command", func: func, args: args || [] });
			};
			var heard = function (event) {
				if (event.origin !== origin || event.source !== frame.contentWindow) return;
				try {
					var data = JSON.parse(event.data);
					var info = data && data.info;
					if (!info) return;
					if (info.duration > 0) length = info.duration;
					if (typeof info.currentTime === "number" && length > 0) on.progress(info.currentTime / length);
					if (info.playerState === 0) on.ended();
				} catch (error) {
					// Not one of the player's messages.
				}
			};
			frame.title = reel.headline || labels.open || "";
			frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
			frame.referrerPolicy = "strict-origin-when-cross-origin";
			frame.setAttribute("allowfullscreen", "");
			frame.addEventListener("load", function () {
				say({ event: "listening", id: "reelboost" });
			});
			window.addEventListener("message", heard);
			frame.src = origin + "/embed/" + encodeURIComponent(reel.youtubeId) + "?autoplay=1&playsinline=1&rel=0&enablejsapi=1&mute=" + (plain ? 1 : 0) + "&controls=" + (plain ? 1 : 0) + "&origin=" + encodeURIComponent(window.location.origin);
			stage.appendChild(frame);
			return {
				mute: function (muted) {
					command(muted ? "mute" : "unMute");
				},
				replay: function () {
					command("seekTo", [0, true]);
					command("playVideo");
				},
				close: function () {
					window.removeEventListener("message", heard);
					frame.remove();
				},
			};
		}

		var video = doc.createElement("video");
		var start = function () {
			var started = video.play();
			if (started && started.catch) {
				started.catch(function () {
					// The browser refused sound: play silently and show that it is muted.
					if (video.muted) return;
					video.muted = true;
					on.muted(true);
					start();
				});
			}
		};
		var streamed = reel.hls && video.canPlayType("application/vnd.apple.mpegurl") ? reel.hls : "";
		video.playsInline = true;
		video.setAttribute("playsinline", "");
		video.preload = "auto";
		if (reel.poster) video.poster = reel.poster;
		video.addEventListener("timeupdate", function () {
			if (video.duration > 0) on.progress(video.currentTime / video.duration);
		});
		video.addEventListener("ended", on.ended);
		video.addEventListener("click", function () {
			if (video.paused) start();
			else video.pause();
		});
		video.addEventListener("error", function () {
			// The stream did not play here: the plain file does everywhere.
			if (!streamed || !reel.mp4) return;
			streamed = "";
			video.src = reel.mp4;
			start();
		});
		video.src = streamed || reel.mp4 || reel.hls;
		stage.appendChild(video);
		start();
		return {
			mute: function (muted) {
				video.muted = muted;
			},
			replay: function () {
				video.currentTime = 0;
				start();
			},
			close: function () {
				video.pause();
				video.removeAttribute("src");
				video.load();
				video.remove();
			},
		};
	}

	function open() {
		if (card) return;
		track("reelboost-open");
		var wide = reel.orientation === "horizontal";
		var plain = reel.source !== "stream" && wants("(hover: none)");
		var under = wide || plain;
		var link = reel.cta ? safeLink(reel.cta.url) : "";
		var muted = false;
		// Each sent once per opening, a replay included: half the length reached, and the end.
		var half = false;
		var whole = false;

		card = el("div", "card" + (wide ? " wide" : ""));
		card.setAttribute("role", "dialog");
		card.setAttribute("aria-label", reel.headline || labels.open || "");
		var stage = el("div", "stage");
		var bar = el("div", plain ? "bar row" : "bar");
		var line = el("i");
		var again = button("again", labels.replay, "again", 26);
		var shut = button("close", labels.close, "close", 18);
		shut.addEventListener("click", function () {
			close("button");
		});

		player = openPlayer(stage, plain, {
			progress: function (done) {
				line.style.width = Math.min(100, done * 100) + "%";
				if (done >= 0.5 && !half) {
					half = true;
					track("reelboost-half");
				}
			},
			ended: function () {
				if (!whole) {
					whole = true;
					track("reelboost-complete");
				}
				if (card && !plain) card.classList.add("ended");
			},
			muted: function (now) {
				muted = now;
				name(sound, muted ? labels.unmute : labels.mute, muted ? "muted" : "sound", 18);
			},
		});

		var sound = button("sound", labels.mute, "sound", 18);
		sound.addEventListener("click", function () {
			muted = !muted;
			player.mute(muted);
			name(sound, muted ? labels.unmute : labels.mute, muted ? "muted" : "sound", 18);
		});
		again.addEventListener("click", function () {
			card.classList.remove("ended");
			player.replay();
		});

		if (!plain) bar.appendChild(sound);
		bar.appendChild(shut);
		if (!plain) {
			stage.appendChild(again);
			if (reel.source === "stream") {
				var progress = el("div", "progress");
				progress.appendChild(line);
				stage.appendChild(progress);
			}
		}

		var texts = null;
		if (reel.headline || link) {
			texts = el("div", under ? "panel" : "foot");
			if (reel.headline) texts.appendChild(el("p", "headline", reel.headline));
			if (link) {
				var cta = el("a", reel.cta.whatsapp ? "cta wa" : "cta", reel.cta.text);
				if (reel.cta.whatsapp) cta.insertBefore(icon("whatsapp", 20), cta.firstChild);
				cta.href = link;
				if (/^https?:/i.test(link)) {
					cta.target = "_blank";
					cta.rel = "noopener";
				}
				cta.addEventListener("click", function () {
					track("reelboost-cta");
				});
				texts.appendChild(cta);
			}
		}

		if (plain) card.appendChild(bar);
		else stage.appendChild(bar);
		card.appendChild(stage);
		if (texts) (under ? card : stage).appendChild(texts);
		// On a phone the open player covers the page: a scrim under it closes it on a tap, and neither lets the
		// page scroll underneath (a scrolling page moved the browser bars and made the player jump).
		scrim = el("div", "scrim");
		scrim.addEventListener("click", function () {
			close("scrim");
		});
		scrim.addEventListener("touchmove", stay, { passive: false });
		card.addEventListener("touchmove", stay, { passive: false });
		wrap.classList.add("open");
		wrap.appendChild(scrim);
		wrap.appendChild(card);
		sync();
		shut.focus();
	}

	function stay(event) {
		if (event.cancelable) event.preventDefault();
	}

	/** `by` names what closed the player (button, scrim, escape) for the reelboost-close event; none = no event. */
	function close(by) {
		if (!card) return;
		if (typeof by === "string") track("reelboost-close", { by: by });
		player.close();
		card.remove();
		card = null;
		if (scrim) scrim.remove();
		scrim = null;
		player = null;
		wrap.classList.remove("open");
		sync();
		bubble.focus();
	}

	function onKey(event) {
		if (event.key === "Escape" && card) close("escape");
	}

	/**
	 * The cross on the bubble (owner, 2026-12-11): the bubble may have covered something, but the video must
	 * not go away for good. It folds into a small tab at the screen's edge, kept so on the next pages of this
	 * visit; the tab brings it back.
	 */
	function dismiss() {
		remember("reelboost-tucked");
		tuck();
		tab.focus();
	}

	function tuck() {
		tucked = true;
		wrap.classList.add("tucked");
		sync();
	}

	function untuck() {
		forget("reelboost-tucked");
		forget("reelboost-hidden");
		tucked = false;
		wrap.classList.remove("tucked");
		sync();
		bubble.focus();
	}

	function start() {
		if (!doc.body) return;
		var accent = /^#[0-9a-f]{6}$/i.test(settings.accent || "") ? settings.accent : "#2d2d2d";
		var light = lightness(accent) > 0.62;
		host = doc.createElement("reelboost-widget");
		var set = function (property, value) {
			host.style.setProperty(property, value, "important");
		};
		set("position", "fixed");
		set("z-index", "2147483000");
		set("bottom", "0");
		set(settings.side === "left" ? "left" : "right", "0");
		set("width", "0");
		set("height", "0");
		set("display", "block");
		host.style.setProperty("--gx", (Number(settings.gapX) || 20) + "px");
		host.style.setProperty("--gy", (Number(settings.gapY) || 20) + "px");
		host.style.setProperty("--radius", (settings.radius >= 0 ? Number(settings.radius) : 28) + "px");
		host.style.setProperty("--accent", accent);
		host.style.setProperty("--on-accent", light ? "#1d1d1f" : "#fff");
		host.style.setProperty("--ink", light ? "#1d1d1f" : accent);
		host.style.setProperty("--font", window.getComputedStyle(doc.body).fontFamily || "system-ui, sans-serif");

		var root = host.attachShadow({ mode: "closed" });
		try {
			// A stylesheet made in script is allowed by a strict style policy, where a <style> element is not.
			var sheet = new CSSStyleSheet();
			sheet.replaceSync(CSS);
			root.adoptedStyleSheets = [sheet];
		} catch (error) {
			root.appendChild(el("style", "", CSS));
		}
		wrap = el("div", "wrap " + (settings.side === "left" ? "left" : "right"));
		buildBubble();
		if (remembered("reelboost-tucked") === "1" || remembered("reelboost-hidden") === "1") tuck();
		root.appendChild(wrap);
		doc.body.appendChild(host);

		doc.addEventListener("visibilitychange", sync);
		doc.addEventListener("keydown", onKey);
		if (remembered("reelboost-seen:" + reel.id) !== "1") {
			remember("reelboost-seen:" + reel.id);
			track("reelboost-view");
		}
	}

	function whenIdle() {
		if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 2500 });
		else window.setTimeout(start, 1200);
	}

	if (doc.readyState === "complete") whenIdle();
	else window.addEventListener("load", whenIdle, { once: true });
})();
