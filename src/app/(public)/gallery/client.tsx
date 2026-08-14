"use client";

import { useEffect, useState } from "react";
import { Darkroom } from "@/components/gallery/darkroom";
import type { GalleryPhoto, GalleryRoll } from "@/lib/gallery/rolls";
import { groupPhotosIntoRolls } from "@/lib/gallery/rolls";

export function GalleryClient() {
	const [rolls, setRolls] = useState<GalleryRoll[] | null>(null);

	useEffect(() => {
		let cancelled = false;
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 8000);
		fetch("/api/gallery/items", { signal: controller.signal })
			.then((r) => r.json())
			.then((data: GalleryPhoto[]) => {
				if (cancelled) return;
				const photos = Array.isArray(data) ? data : [];
				setRolls(groupPhotosIntoRolls(photos));
			})
			.catch(() => {
				if (!cancelled) setRolls([]);
			})
			.finally(() => clearTimeout(timer));
		return () => {
			cancelled = true;
			controller.abort();
		};
	}, []);

	if (rolls === null) {
		return (
			<div className="darkroom darkroom-dark darkroom-loading">
				<div className="darkroom-vignette" aria-hidden />
				<div className="darkroom-grain" aria-hidden />
				<div className="darkroom-loading-mark">·</div>
			</div>
		);
	}

	return <Darkroom rolls={rolls} />;
}
