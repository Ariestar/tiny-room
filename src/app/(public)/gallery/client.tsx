"use client";

import { useEffect, useState } from "react";
import { Darkroom } from "@/components/gallery/darkroom";
import { SiteNav } from "@/components/ui/site-nav";
import type { GalleryPhoto, GalleryRoll } from "@/lib/gallery/rolls";
import { groupPhotosIntoRolls } from "@/lib/gallery/rolls";

export function GalleryClient() {
	const [failed, setFailed] = useState(false);
	const [rolls, setRolls] = useState<GalleryRoll[] | null>(null);

	useEffect(() => {
		let cancelled = false;
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 8000);
		fetch("/api/gallery/items", { signal: controller.signal })
			.then((r) => {
				if (!r.ok) throw new Error(r.statusText);
				return r.json();
			})
			.then((data: GalleryPhoto[]) => {
				if (cancelled) return;
				if (!Array.isArray(data)) throw new Error("Invalid gallery response");
				const photos = data;
				setRolls(groupPhotosIntoRolls(photos));
			})
			.catch(() => {
				if (!cancelled) setFailed(true);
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
				<SiteNav active="darkroom" tone="dark" hideTheme />
				{failed ? (
					<button
						type="button"
						className="relative z-10 text-white"
						onClick={() => window.location.reload()}
					>
						照片加载失败，点击重试
					</button>
				) : (
					<div className="darkroom-loading-mark">·</div>
				)}
			</div>
		);
	}

	return <Darkroom rolls={rolls} />;
}
