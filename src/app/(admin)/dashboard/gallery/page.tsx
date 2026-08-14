"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

interface GalleryItem {
	id: string;
	title: string;
	imageUrl: string;
	storageKey: string | null;
	format: string | null;
	size: number | null;
	albumId: string | null;
	albumName: string | null;
	createdAt: string;
}

interface Album {
	id: string;
	name: string;
}

export default function GalleryAdminPage() {
	const [items, setItems] = useState<GalleryItem[]>([]);
	const [albums, setAlbums] = useState<Album[]>([]);
	const [loading, setLoading] = useState(true);
	const [uploading, setUploading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [albumId, setAlbumId] = useState<string>("");
	const [newAlbum, setNewAlbum] = useState("");
	const fileRef = useRef<HTMLInputElement>(null);

	const loadData = useCallback(async () => {
		setError(null);
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 8000);
		try {
			const [itemsRes, albumsRes] = await Promise.all([
				fetch("/api/gallery/items/admin", { signal: controller.signal }),
				fetch("/api/gallery/albums", { signal: controller.signal }),
			]);
			if (!itemsRes.ok || !albumsRes.ok) throw new Error("加载失败");
			setItems(await itemsRes.json());
			setAlbums(await albumsRes.json());
		} catch {
			setError("加载失败，请检查网络或登录状态");
		} finally {
			clearTimeout(timer);
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadData();
	}, [loadData]);

	const handleUpload = async () => {
		const file = fileRef.current?.files?.[0];
		if (!file) return;

		setUploading(true);
		setError(null);
		try {
			const res = await fetch("/api/gallery/upload", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					filename: file.name,
					contentType: file.type,
					size: file.size,
				}),
			});
			if (!res.ok) throw new Error("获取上传地址失败");
			const { uploadUrl, publicUrl, key } = await res.json();

			const put = await fetch(uploadUrl, {
				method: "PUT",
				headers: { "Content-Type": file.type },
				body: file,
			});
			if (!put.ok) throw new Error("上传失败");

			const create = await fetch("/api/gallery/items", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: file.name.replace(/\.[^.]+$/, ""),
					imageUrl: publicUrl,
					storageKey: key,
					format: file.type,
					size: file.size,
					albumId: albumId || undefined,
				}),
			});
			if (!create.ok) throw new Error("保存失败");

			await loadData();
			if (fileRef.current) fileRef.current.value = "";
		} catch (e) {
			setError(e instanceof Error ? e.message : "上传失败");
		} finally {
			setUploading(false);
		}
	};

	const handleCreateAlbum = async () => {
		const name = newAlbum.trim();
		if (!name) return;
		setError(null);
		try {
			const res = await fetch("/api/gallery/albums", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ name }),
			});
			if (!res.ok) throw new Error("创建失败");
			const album = await res.json();
			setAlbums((prev) => [...prev, album]);
			setAlbumId(album.id);
			setNewAlbum("");
		} catch (e) {
			setError(e instanceof Error ? e.message : "创建失败");
		}
	};

	const handleDelete = async (item: GalleryItem) => {
		if (!window.confirm(`删除「${item.title}」？`)) return;
		setError(null);
		try {
			const res = await fetch(`/api/gallery/items/${item.id}`, { method: "DELETE" });
			if (!res.ok) throw new Error("删除失败");
			setItems((prev) => prev.filter((i) => i.id !== item.id));
		} catch (e) {
			setError(e instanceof Error ? e.message : "删除失败");
		}
	};

	if (loading) return <p className="text-muted-foreground">加载中...</p>;

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between">
				<h2 className="text-xl font-bold">相册管理</h2>
				<div className="flex items-center gap-2">
					<select
						value={albumId}
						onChange={(e) => setAlbumId(e.target.value)}
						className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
					>
						<option value="">散片</option>
						{albums.map((a) => (
							<option key={a.id} value={a.id}>
								{a.name}
							</option>
						))}
					</select>
					<input
						value={newAlbum}
						onChange={(e) => setNewAlbum(e.target.value)}
						placeholder="新专辑名"
						className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
					/>
					<button
						type="button"
						onClick={handleCreateAlbum}
						className="rounded-md border border-border px-2 py-1.5 text-sm"
					>
						建卷
					</button>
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

			{error && <p className="text-sm text-red-500">{error}</p>}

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
						<div className="flex items-center justify-between gap-2 p-2">
							<p className="truncate text-xs">{item.title}</p>
							<button
								type="button"
								onClick={() => handleDelete(item)}
								className="shrink-0 text-xs text-muted-foreground hover:text-red-500"
							>
								删除
							</button>
						</div>
						{item.albumName && (
							<p className="px-2 pb-2 text-[10px] text-muted-foreground">{item.albumName}</p>
						)}
					</div>
				))}
			</div>
		</div>
	);
}
