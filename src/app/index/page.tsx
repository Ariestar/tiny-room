import { Suspense } from "react";
import { ArchiveField } from "@/components/grove/archive-field";
import { SiteNav } from "@/components/ui/site-nav";
import { getPublishedPosts } from "@/lib/content";
import { getExhibits } from "@/lib/exhibition";
import { Collection } from "./collection";

export const metadata = { title: "索引" };

export default function IndexPage() {
	const items = getExhibits(getPublishedPosts());
	return (
		<>
			<SiteNav active="index" />
			<Suspense fallback={null}>
				<ArchiveField />
			</Suspense>
			<main className="listing">
				<h1>
					索引 <em lang="en">Index</em>
				</h1>
				<Suspense fallback={<p>整理作品与笔记…</p>}>
					<Collection items={items} />
				</Suspense>
			</main>
		</>
	);
}
