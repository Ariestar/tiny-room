import { RiverScroll } from "@/components/river/river-scroll";
import { getPublishedPosts } from "@/lib/content";

export const metadata = { title: "Notes" };

export default function BlogPage() {
	const posts = getPublishedPosts().map((p) => ({
		slug: p.slug,
		title: p.title,
		permalink: p.permalink,
		created: p.created,
		tags: p.tags,
	}));

	return <RiverScroll posts={posts} />;
}
