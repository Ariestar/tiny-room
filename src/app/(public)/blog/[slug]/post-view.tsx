"use client";

import { ArrowLeft, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { ArticleCurrent } from "@/components/blog/article-current";
import { MdxContent } from "@/components/blog/mdx-content";
import { TypeProof } from "@/components/blog/type-proof";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import type { TocItem } from "@/lib/blog/article";
import { formatDate } from "@/lib/utils/format";

interface Props {
	post: {
		title: string;
		content: string;
		toc: TocItem[];
		readingTime?: number;
		created?: string;
		modified?: string;
		tags: string[];
		description?: string;
	};
}

export function PostView({ post }: Props) {
	const progressRef = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const hotkeys = useHotkeysOptional();
	const [showTop, setShowTop] = useState(false);
	const [pct, setPct] = useState(0);
	const [activeId, setActiveId] = useState("");
	const pctRef = useRef(-1);
	const minutes = Math.max(1, post.readingTime ?? 1);
	const texture =
		/计算机|网络|git|linux|vim|obsidian|scoop|终端|网盘|算法|二叉树|行列式|线性代数|数学|部署|插件|npm|openlist|tmux|机器学习|computer|服务器|穿透|快捷键|ruleset|软件|ai/i.test(
			`${post.title} ${post.tags.join(" ")}`,
		)
			? "grid"
			: "flow";
	const { toc } = post;
	const hasToc = toc.length >= 2;

	useEffect(() => {
		const onScroll = () => {
			const el = document.documentElement;
			const max = el.scrollHeight - el.clientHeight;
			const p = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
			if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
			const nextPct = Math.round(p * 100);
			if (nextPct !== pctRef.current) {
				pctRef.current = nextPct;
				setPct(nextPct);
			}
			setShowTop(el.scrollTop > 480);
			if (toc.length) {
				let current = toc[0].id;
				for (const item of toc) {
					const heading = document.getElementById(item.id);
					if (heading && heading.getBoundingClientRect().top <= 132) current = item.id;
				}
				setActiveId((prev) => (prev === current ? prev : current));
			}
		};
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, [toc]);

	const handleBack = useCallback(() => {
		router.push("/blog");
	}, [router]);

	const onBackClick = useCallback(
		(event: MouseEvent<HTMLAnchorElement>) => {
			event.preventDefault();
			handleBack();
		},
		[handleBack],
	);

	const scrollTop = useCallback(() => {
		window.scrollTo({ top: 0, behavior: "smooth" });
	}, []);

	useEffect(() => {
		if (!hotkeys) return;
		const offs = [
			hotkeys.register("post.back", () => {
				handleBack();
			}),
			hotkeys.register("post.top", () => {
				scrollTop();
			}),
		];
		return () => {
			for (const off of offs) off();
		};
	}, [handleBack, hotkeys, scrollTop]);

	const jumpToHeading = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
		event.preventDefault();
		const el = document.getElementById(id);
		if (!el) return;
		window.scrollTo({
			top: el.getBoundingClientRect().top + window.scrollY - 108,
			behavior: "smooth",
		});
	};

	return (
		<div className="reading-room post-room relative min-h-dvh">
			<div className="post-progress" aria-hidden="true">
				<div ref={progressRef} className="post-progress-fill" />
			</div>

			<SiteNav active="reading" back={{ href: "/blog", label: "笔记河", onClick: onBackClick }} />

			<main className={hasToc ? "post-shell has-toc" : "post-shell"}>
				{hasToc && (
					<aside className="post-toc" aria-label="目录">
						<div className="post-toc-k">目录</div>
						<nav>
							{toc.map((item) => (
								<a
									key={item.id}
									href={`#${item.id}`}
									onClick={(e) => jumpToHeading(e, item.id)}
									className={`post-toc-link ${item.level === 3 ? "is-sub" : ""} ${
										activeId === item.id ? "is-on" : ""
									}`}
								>
									{item.text}
								</a>
							))}
						</nav>
						<div className="post-toc-foot">
							<span>{pct}%</span>
							<span>已读</span>
						</div>
					</aside>
				)}

				<article className="post-paper">
					<header className="post-header">
						<ArticleCurrent title={post.title} tags={post.tags} />
						<div className="post-meta">
							{post.created && <time dateTime={post.created}>{formatDate(post.created)}</time>}
							<span>{minutes} 分钟阅读</span>
						</div>
						<h1 className={`post-title texture-${texture}`}>{post.title}</h1>
						{post.description && <p className="post-desc">{post.description}</p>}
						{post.tags.length > 0 && (
							<div className="post-tags">
								{post.tags.map((tag) => (
									<span key={tag}>#{tag}</span>
								))}
							</div>
						)}
					</header>

					<TypeProof>
						<div className="reading-prose prose relative max-w-none">
							<MdxContent code={post.content} />
						</div>
					</TypeProof>

					<footer className="post-footer">
						{post.modified && (
							<span className="post-revised">最后修订 {formatDate(post.modified)}</span>
						)}
						<Link href="/blog" onClick={onBackClick} className="post-back">
							<ArrowLeft size={15} aria-hidden="true" />
							返回笔记河
						</Link>
					</footer>
				</article>
			</main>

			<button
				type="button"
				onClick={scrollTop}
				aria-label="回到顶部"
				className={`post-top-btn ${showTop ? "is-shown" : ""}`}
			>
				<ArrowUp size={16} aria-hidden="true" />
			</button>
		</div>
	);
}
