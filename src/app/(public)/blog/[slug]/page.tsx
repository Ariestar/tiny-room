import { notFound } from "next/navigation";
import { flattenToc } from "@/lib/blog/article";
import { decodeSlug, getPostBySlug, getPublishedPosts } from "@/lib/content";
import { PostView } from "./post-view";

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
		<PostView
			post={{
				title: post.title,
				content: post.content,
				toc: flattenToc(post.toc),
				readingTime: post.metadata?.readingTime,
				created: post.created,
				modified: post.modified,
				tags: post.tags,
				description: post.description,
			}}
		/>
	);
}
