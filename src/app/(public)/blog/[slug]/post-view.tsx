/* biome-ignore-all lint/security/noDangerouslySetInnerHtml: Velite generates post HTML at build time. */

"use client";

import { ArrowLeft, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import { formatDate } from "@/lib/utils/format";

interface Props {
	post: {
		title: string;
		content: string;
		created?: string;
		modified?: string;
		tags: string[];
		description?: string;
	};
}

interface TocItem {
	id: string;
	text: string;
	level: 2 | 3;
}

function estimateReadingMinutes(html: string) {
	const text = html
		.replace(/<[^>]+>/g, " ")
		.replace(/&[a-z]+;/gi, " ")
		.replace(/\s+/g, " ")
		.trim();
	const chars = text.length;
	return Math.max(1, Math.round(chars / 420));
}

function buildToc(html: string): { html: string; toc: TocItem[] } {
	const toc: TocItem[] = [];
	const out = html.replace(
		/<(h[23])([^>]*)>([\s\S]*?)<\/\1>/gi,
		(match: string, tag: string, attrs: string, inner: string) => {
			const text = inner
				.replace(/<[^>]+>/g, "")
				.replace(/&amp;/g, "&")
				.trim();
			if (!text) return match;
			const existing = attrs.match(/\sid=["']([^"']+)["']/i)?.[1];
			const id = existing ?? `sec-${toc.length + 1}`;
			toc.push({ id, text, level: tag.toLowerCase() === "h2" ? 2 : 3 });
			return existing ? match : `<${tag}${attrs} id="${id}">${inner}</${tag}>`;
		},
	);
	return { html: out, toc };
}

export function PostView({ post }: Props) {
	const progressRef = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const hotkeys = useHotkeysOptional();
	const [showTop, setShowTop] = useState(false);
	const [pct, setPct] = useState(0);
	const [activeId, setActiveId] = useState("");
	const pctRef = useRef(-1);
	const minutes = useMemo(() => estimateReadingMinutes(post.content), [post.content]);
	const { html, toc } = useMemo(() => buildToc(post.content), [post.content]);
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
					if (heading && heading.getBoundingClientRect().top <= 150) current = item.id;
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

	// Register page-scoped hotkeys with the global system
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
			offs.forEach((off) => {
				off();
			});
		};
	}, [handleBack, hotkeys, scrollTop]);

	const jumpToHeading = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
		event.preventDefault();
		const el = document.getElementById(id);
		if (!el) return;
		window.scrollTo({
			top: el.getBoundingClientRect().top + window.scrollY - 110,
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
						</div>
					</aside>
				)}

				<article className="post-paper relative px-1 sm:px-12">
					<header className="relative mb-12">
						<div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
							{post.created && <time dateTime={post.created}>{formatDate(post.created)}</time>}
							{post.created && <span className="text-muted-foreground/50">·</span>}
							<span>{minutes} 分钟阅读</span>
						</div>

						<h1 className="text-[2rem] font-semibold leading-tight tracking-tight">{post.title}</h1>

						{post.description && (
							<p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
								{post.description}
							</p>
						)}

						{post.tags.length > 0 && (
							<div className="mt-7 flex flex-wrap gap-2">
								{post.tags.map((tag) => (
									<span key={tag} className="text-sm text-muted-foreground">
										{tag}
									</span>
								))}
							</div>
						)}
					</header>

					<div
						className="reading-prose prose  relative max-w-none"
						dangerouslySetInnerHTML={{ __html: html }}
					/>

					<footer className="relative mt-16 border-t border-border pt-8">
						<div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
							<div>
								{post.modified && (
									<div className="mt-2 text-xs text-muted-foreground">
										最后修订 {formatDate(post.modified)}
									</div>
								)}
							</div>
							<button
								type="button"
								onClick={handleBack}
								className="inline-flex items-center gap-2 text-primary py-3"
							>
								<ArrowLeft size={14} />
								笔记河
							</button>
						</div>
					</footer>
				</article>
			</main>

			<button
				type="button"
				onClick={scrollTop}
				aria-label="回到顶部"
				className={`post-top-btn ${showTop ? "is-shown" : ""}`}
			>
				<ArrowUp size={16} />
			</button>
		</div>
	);
}
