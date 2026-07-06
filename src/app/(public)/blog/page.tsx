import Link from "next/link";
import { getPublishedPosts } from "@/lib/content";
import { formatDate } from "@/lib/utils/format";
import { ScrollReveal } from "@/components/animation";

export const metadata = { title: "博客" };

export default function BlogPage() {
	const posts = getPublishedPosts();

	return (
		<main className="mx-auto max-w-2xl px-6 py-16">
			<ScrollReveal>
				<h1 className="text-3xl font-bold tracking-tight">博客</h1>
				<p className="mt-2 text-muted-foreground">记录想法和技术笔记。</p>
			</ScrollReveal>
			<ul className="mt-10 space-y-8">
				{posts.map((post, i) => (
					<ScrollReveal key={post.slug} delay={i * 0.05}>
						<Link href={post.permalink} className="group block">
							<h2 className="text-lg font-medium group-hover:text-primary transition-colors">
								{post.title}
							</h2>
							<div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
								{post.created && <time>{formatDate(post.created)}</time>}
								{post.tags.length > 0 && (
									<span>{post.tags.join(", ")}</span>
								)}
							</div>
						</Link>
					</ScrollReveal>
				))}
			</ul>
		</main>
	);
}
