"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

interface GalleryItem {
	id: string;
	title: string;
	imageUrl: string;
	description: string | null;
	createdAt: string;
}

export function GalleryClient() {
	const [items, setItems] = useState<GalleryItem[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		fetch("/api/gallery/items")
			.then((r) => r.json())
			.then(setItems)
			.finally(() => setLoading(false));
	}, []);

	if (loading) {
		return <p className="mt-8 text-muted-foreground">加载中...</p>;
	}

	if (items.length === 0) {
		return <p className="mt-8 text-muted-foreground">还没有照片。</p>;
	}

	return (
		<div className="mt-8 columns-2 gap-4 sm:columns-3 lg:columns-4">
			{items.map((item) => (
				<div key={item.id} className="mb-4 break-inside-avoid">
					<Image
						src={item.imageUrl}
						alt={item.title}
						width={400}
						height={300}
						className="w-full rounded-lg"
					/>
					{item.title && (
						<p className="mt-1 text-xs text-muted-foreground">{item.title}</p>
					)}
				</div>
			))}
		</div>
	);
}
