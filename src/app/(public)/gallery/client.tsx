"use client";

import { useEffect, useState } from "react";
import { Darkroom } from "@/components/gallery/darkroom";
import type { GalleryPhoto, GalleryRoll } from "@/lib/gallery/rolls";
import { groupPhotosIntoRolls } from "@/lib/gallery/rolls";

export function GalleryClient() {
	const [rolls, setRolls] = useState<GalleryRoll[] | null>(null);

	useEffect(() => {
		let cancelled = false;
		fetch("/api/gallery/items")
			.then((r) => r.json())
			.then((data: GalleryPhoto[]) => {
				if (cancelled) return;
				const photos = Array.isArray(data) ? data : [];
				setRolls(groupPhotosIntoRolls(photos));
			})
			.catch(() => {
				if (!cancelled) setRolls([]);
			});
		return () => {
			cancelled = true;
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
