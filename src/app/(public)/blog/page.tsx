import { Noto_Serif_SC } from "next/font/google";
import { getPublishedPosts } from "@/lib/content";
import { RiverScroll } from "@/components/river/river-scroll";

const serif = Noto_Serif_SC({
	weight: ["400", "600", "700"],
	subsets: ["latin"],
	variable: "--font-serif",
	display: "swap",
});

export const metadata = { title: "Notes" };

export default function BlogPage() {
	const posts = getPublishedPosts().map((p) => ({
		slug: p.slug,
		title: p.title,
		permalink: p.permalink,
		created: p.created,
		tags: p.tags,
	}));

	return (
		<div className={serif.variable}>
			<RiverScroll posts={posts} />
		</div>
	);
}
