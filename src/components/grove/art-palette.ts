"use client";

import { type RefObject, useEffect, useState } from "react";

export interface ArtPalette {
	ink: string;
	ember: string;
	sunCore: string;
	sunEdge: string;
	ring: number;
	serif: string;
}

function readPalette(el: HTMLElement): ArtPalette {
	const style = getComputedStyle(el);
	return {
		ink:
			style.getPropertyValue("--art-ink").trim() ||
			style.getPropertyValue("--ink").trim() ||
			"#193347",
		ember: style.getPropertyValue("--art-ember").trim() || "#b25a34",
		sunCore: style.getPropertyValue("--art-sun-core").trim() || "rgba(243,158,93,0.18)",
		sunEdge: style.getPropertyValue("--art-sun-edge").trim() || "rgba(201,88,52,0.06)",
		ring: Number(style.getPropertyValue("--art-ring")) || 0.2,
		serif: style.getPropertyValue("--font-serif").trim() || '"Noto Serif SC", serif',
	};
}

/** Watch the actual html class; both ink and accent come from the same computed theme. */
export function useArtPalette(ref: RefObject<HTMLElement | null>) {
	const [palette, setPalette] = useState<ArtPalette | null>(null);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const update = () => setPalette(readPalette(el));
		update();
		const observer = new MutationObserver(update);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class", "style", "data-theme"],
		});
		return () => observer.disconnect();
	}, [ref]);
	return palette;
}
