"use client";

import { useEffect, useState } from "react";
import { Darkroom, type GalleryPhoto } from "@/components/gallery/darkroom";

export function GalleryClient() {
	const [items, setItems] = useState<GalleryPhoto[] | null>(null);

	useEffect(() => {
		let cancelled = false;
		fetch("/api/gallery/items")
			.then((r) => r.json())
			.then((data: GalleryPhoto[]) => {
				if (!cancelled) setItems(Array.isArray(data) ? data : []);
			})
			.catch(() => {
				if (!cancelled) setItems([]);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	if (items === null) {
		return (
			<div className="darkroom darkroom-dark darkroom-loading">
				<div className="darkroom-vignette" aria-hidden />
				<div className="darkroom-grain" aria-hidden />
				<div className="darkroom-loading-mark">·</div>
			</div>
		);
	}

	return <Darkroom photos={items} />;
}
