import { notFound } from "next/navigation";
import { getPostBySlug, getPublishedPosts } from "@/lib/content";
import { formatDate } from "@/lib/utils/format";

interface Props {
	params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
	const posts = getPublishedPosts();
	return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props) {
	const { slug } = await params;
	const post = getPostBySlug(decodeURIComponent(slug));
	if (!post) return {};
	return { title: post.title, description: post.description };
}

export default async function PostPage({ params }: Props) {
	const { slug } = await params;
	const post = getPostBySlug(decodeURIComponent(slug));
	if (!post) notFound();

	return (
		<article className="mx-auto max-w-2xl px-6 py-16">
			<header className="mb-10">
				<h1 className="text-3xl font-bold tracking-tight">{post.title}</h1>
				<div className="mt-3 flex items-center gap-3 text-sm text-muted-foreground">
					{post.created && <time>{formatDate(post.created)}</time>}
					{post.tags.length > 0 && <span>{post.tags.join(", ")}</span>}
				</div>
			</header>
			<div
				className="prose prose-neutral dark:prose-invert max-w-none"
				dangerouslySetInnerHTML={{ __html: post.content }}
			/>
		</article>
	);
}
