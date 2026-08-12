import { Noto_Serif_SC } from "next/font/google";
import { notFound } from "next/navigation";
import { decodeSlug, getPostBySlug, getPublishedPosts } from "@/lib/content";
import { PostView } from "./post-view";

const serif = Noto_Serif_SC({
	weight: ["400", "600", "700"],
	subsets: ["latin"],
	variable: "--font-serif",
	display: "swap",
});

interface Props {
	params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
	return getPublishedPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props) {
	const { slug } = await params;
	const post = getPostBySlug(decodeSlug(slug));
	if (!post) return {};
	return { title: post.title, description: post.description };
}

export default async function PostPage({ params }: Props) {
	const { slug } = await params;
	const post = getPostBySlug(decodeSlug(slug));
	if (!post) notFound();

	return (
		<div className={serif.variable}>
			<PostView
				post={{
					title: post.title,
					content: post.content,
					created: post.created,
					modified: post.modified,
					tags: post.tags,
					description: post.description,
				}}
			/>
		</div>
	);
}
