/** @jsxRuntime classic */
import React from "react";

const paths = {
	play: "M8.5 5.6v12.8a.7.7 0 0 0 1.07.6l10.1-6.4a.7.7 0 0 0 0-1.2L9.57 5a.7.7 0 0 0-1.07.6z",
	grip: "M9 6.5a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0zm8.6 0a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0zM9 12a1.3 1.3 0 1 1-2.6 0A1.3 1.3 0 0 1 9 12zm8.6 0a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0zM9 17.5a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0zm8.6 0a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0z",
	up: "M7 14l5-5 5 5z",
	down: "M7 10l5 5 5-5z",
	film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
	plus: "M12 5v14M5 12h14",
	upload: "M12 16V4M7 9l5-5 5 5M5 20h14",
	trash: "M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3",
} as const;

const stroked = new Set(["film", "plus", "upload", "trash"]);

export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
	const line = stroked.has(name);
	return (
		<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={line ? "none" : "currentColor"} stroke={line ? "currentColor" : "none"} strokeWidth={line ? 2 : undefined} strokeLinecap="round" strokeLinejoin="round">
			<path d={paths[name]} />
		</svg>
	);
}
