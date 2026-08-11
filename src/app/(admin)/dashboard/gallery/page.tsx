"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

interface GalleryItem {
	id: string;
	title: string;
	imageUrl: string;
	createdAt: string;
}

export default function GalleryAdminPage() {
	const [items, setItems] = useState<GalleryItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [uploading, setUploading] = useState(false);
	const fileRef = useRef<HTMLInputElement>(null);

	const loadData = () => {
		fetch("/api/gallery/items")
			.then((r) => r.json())
			.then(setItems)
			.finally(() => setLoading(false));
	};

	useEffect(loadData, []);

	const handleUpload = async () => {
		const file = fileRef.current?.files?.[0];
		if (!file) return;

		setUploading(true);
		try {
			const res = await fetch("/api/gallery/upload", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ filename: file.name, contentType: file.type }),
			});
			const { uploadUrl, publicUrl } = await res.json();

			await fetch(uploadUrl, {
				method: "PUT",
				headers: { "Content-Type": file.type },
				body: file,
			});

			await fetch("/api/gallery/items", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: file.name.replace(/\.[^.]+$/, ""),
					imageUrl: publicUrl,
					format: file.type,
					size: file.size,
				}),
			});

			loadData();
			if (fileRef.current) fileRef.current.value = "";
		} finally {
			setUploading(false);
		}
	};

	if (loading) return <p className="text-muted-foreground">加载中...</p>;

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between">
				<h2 className="text-xl font-bold">相册管理</h2>
				<div className="flex items-center gap-2">
					<input ref={fileRef} type="file" accept="image/*" className="text-sm" />
					<button
						type="button"
						onClick={handleUpload}
						disabled={uploading}
						className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50"
					>
						{uploading ? "上传中..." : "上传"}
					</button>
				</div>
			</div>

			<div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
				{items.map((item) => (
					<div key={item.id} className="overflow-hidden rounded-lg border border-border">
						<Image
							src={item.imageUrl}
							alt={item.title}
							width={300}
							height={200}
							className="aspect-[3/2] w-full object-cover"
						/>
						<div className="p-2">
							<p className="truncate text-xs">{item.title}</p>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
