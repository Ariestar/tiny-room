import { MoveRight } from "lucide-react";
import Link from "next/link";
import { TypeMeadow } from "@/components/grove/type-meadow";
import { Exhibition } from "@/components/home/exhibition";
import { Riverbank } from "@/components/home/riverbank";
import { SiteNav } from "@/components/ui/site-nav";
import { getPublishedPosts } from "@/lib/content";

export default function HomePage() {
	const posts = getPublishedPosts();
	const meadowWords = [
		...new Set(
			posts
				.slice(0, 7)
				.flatMap((post) => [...post.title, ...post.tags.join("")])
				.join("")
				.replace(/\s/g, ""),
		),
	]
		.slice(0, 64)
		.join("");
	const picks = ["字体推荐", "二叉树问题", "终端美化", "计算机网络"]
		.map((slug) => posts.find((post) => post.slug === slug))
		.filter((post) => post !== undefined);
	return (
		<>
			<SiteNav active="home" />
			<main>
				<Riverbank />
				<div className="folio">
					<Exhibition />
					{posts.length > 0 && (
						<section className="shelf">
							<header>
								<h2>
									挑几篇读 <em lang="en">Field notes</em>
								</h2>
								<Link href="/index?type=笔记" className="forward">
									全部 {posts.length} 篇 <MoveRight size={16} />
								</Link>
							</header>
							{(picks.length ? picks : posts.slice(0, 4)).map((post) => (
								<Link key={post.slug} className="folio-line" href={post.permalink}>
									<span>{post.title}</span>
									<small>{Math.max(1, post.metadata?.readingTime ?? 1)} 分钟</small>
									{post.created && (
										<time dateTime={post.created.slice(0, 10)}>
											{post.created.slice(0, 10).replaceAll("-", ".")}
										</time>
									)}
								</Link>
							))}
						</section>
					)}
					<footer className="folio-end">
						<span lang="en">Tiny Room</span>
						<Link href="/index" className="forward">
							全部作品与笔记 <MoveRight size={17} />
						</Link>
					</footer>
				</div>
				<TypeMeadow words={meadowWords} className="meadow-home" />
			</main>
		</>
	);
}
