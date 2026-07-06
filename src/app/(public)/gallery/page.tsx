import { GalleryClient } from "./client";

export const metadata = { title: "相册" };

export default function GalleryPage() {
	return (
		<main className="mx-auto max-w-6xl px-6 py-16">
			<h1 className="text-3xl font-bold tracking-tight">相册</h1>
			<GalleryClient />
		</main>
	);
}
