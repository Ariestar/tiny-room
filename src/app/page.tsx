import Link from "next/link";
import { Riverbank } from "@/components/home/riverbank";
import { SiteNav } from "@/components/ui/site-nav";
import { getPublishedPosts } from "@/lib/content";

export default function HomePage() {
	const posts = getPublishedPosts();
	return (
		<>
			<SiteNav active="home" />
			<main className="shore">
				<h1 className="sr-only">Tiny Room</h1>
				<Riverbank />
				<section className="journal">
					<header>
						<h2>最近的笔记</h2>
						<Link href="/blog">全部 {posts.length} 篇</Link>
					</header>
					{posts.slice(0, 7).map((post) => (
						<Link key={post.slug} href={`/blog/${post.slug}`} className="entry">
							<span>{post.title}</span>
							<time dateTime={post.created?.slice(0, 10)}>
								{post.created?.slice(0, 10).replaceAll("-", ".")}
							</time>
						</Link>
					))}
				</section>
			</main>
		</>
	);
}
