"use client";

import { useEffect, useRef, useState } from "react";

interface Restaurant {
	id: string;
	name: string;
	address: string;
	lat: number;
	lng: number;
	rating: number | null;
	tags: string[] | null;
	visitStatus: string;
}

interface AMapInstance {
	add(marker: AMapMarker): void;
	destroy(): void;
}

interface AMapMarker {
	on(event: "click", handler: () => void): void;
}

interface AMapApi {
	Map: new (
		container: HTMLDivElement,
		options: { zoom: number; center: [number, number] },
	) => AMapInstance;
	Marker: new (options: { position: [number, number]; title: string }) => AMapMarker;
}

export function FoodMapClient() {
	const mapRef = useRef<HTMLDivElement>(null);
	const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
	const [selected, setSelected] = useState<Restaurant | null>(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		fetch("/api/restaurants")
			.then((r) => r.json())
			.then(setRestaurants)
			.finally(() => setLoading(false));
	}, []);

	useEffect(() => {
		const container = mapRef.current;
		const key = process.env.NEXT_PUBLIC_AMAP_KEY;
		if (loading || !container || !key) return;

		let map: AMapInstance | undefined;
		import("@amap/amap-jsapi-loader").then((AMapLoader) =>
			AMapLoader.default
				.load({
					key,
					version: "2.0",
				})
				.then((AMap: AMapApi) => {
					map = new AMap.Map(container, {
						zoom: 13,
						center:
							restaurants.length > 0 ? [restaurants[0].lng, restaurants[0].lat] : [116.397, 39.908],
					});

					for (const r of restaurants) {
						const marker = new AMap.Marker({
							position: [r.lng, r.lat],
							title: r.name,
						});
						marker.on("click", () => setSelected(r));
						map.add(marker);
					}
				}),
		);

		return () => map?.destroy();
	}, [loading, restaurants]);

	return (
		<div className="flex flex-1 gap-0">
			<div ref={mapRef} className="flex-1" />
			{selected && (
				<div className="w-80 border-l border-border bg-background p-6 overflow-y-auto">
					<h2 className="text-lg font-semibold">{selected.name}</h2>
					<p className="mt-2 text-sm text-muted-foreground">{selected.address}</p>
					{selected.rating && <p className="mt-2 text-sm">评分：{selected.rating}/5</p>}
					{selected.tags && selected.tags.length > 0 && (
						<div className="mt-3 flex flex-wrap gap-1">
							{selected.tags.map((tag) => (
								<span key={tag} className="rounded bg-accent px-2 py-0.5 text-xs">
									{tag}
								</span>
							))}
						</div>
					)}
					<p className="mt-3 text-sm">
						状态：<span className="font-medium">{selected.visitStatus}</span>
					</p>
					<button
						type="button"
						onClick={() => setSelected(null)}
						className="mt-4 text-xs text-muted-foreground hover:text-foreground"
					>
						关闭
					</button>
				</div>
			)}
		</div>
	);
}
