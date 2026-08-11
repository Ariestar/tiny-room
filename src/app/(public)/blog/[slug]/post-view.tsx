/* biome-ignore-all lint/security/noDangerouslySetInnerHtml: Velite generates post HTML at build time. */

"use client";

import { gsap } from "gsap";
import { ArrowLeft, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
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

function estimateReadingMinutes(html: string) {
	const text = html
		.replace(/<[^>]+>/g, " ")
		.replace(/&[a-z]+;/gi, " ")
		.replace(/\s+/g, " ")
		.trim();
	const chars = text.length;
	return Math.max(1, Math.round(chars / 420));
}

export function PostView({ post }: Props) {
	const shellRef = useRef<HTMLDivElement>(null);
	const paperRef = useRef<HTMLElement>(null);
	const progressRef = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const hotkeys = useHotkeysOptional();
	const [showTop, setShowTop] = useState(false);
	const minutes = useMemo(() => estimateReadingMinutes(post.content), [post.content]);

	useEffect(() => {
		const shell = shellRef.current;
		const paper = paperRef.current;
		if (!shell || !paper) return;

		const ctx = gsap.context(() => {
			gsap.set(shell, { opacity: 1 });
			gsap.fromTo(
				shell.querySelectorAll("[data-rise]"),
				{ opacity: 0, y: 28, filter: "blur(8px)" },
				{
					opacity: 1,
					y: 0,
					filter: "blur(0px)",
					duration: 0.85,
					stagger: 0.08,
					ease: "power3.out",
					delay: 0.05,
				},
			);
			gsap.fromTo(
				paper,
				{ opacity: 0, y: 48, scale: 0.985 },
				{ opacity: 1, y: 0, scale: 1, duration: 0.95, ease: "power3.out" },
			);
		}, shell);

		return () => ctx.revert();
	}, []);

	useEffect(() => {
		const onScroll = () => {
			const el = document.documentElement;
			const max = el.scrollHeight - el.clientHeight;
			const p = max > 0 ? el.scrollTop / max : 0;
			if (progressRef.current) {
				progressRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
			}
			setShowTop(el.scrollTop > 480);
		};
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	const handleBack = useCallback(() => {
		const shell = shellRef.current;
		if (!shell) {
			router.push("/blog");
			return;
		}
		gsap.to(shell, {
			opacity: 0,
			y: 16,
			filter: "blur(10px)",
			duration: 0.4,
			ease: "power2.in",
			onComplete: () => router.push("/blog"),
		});
	}, [router]);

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

	return (
		<div ref={shellRef} className="reading-room relative min-h-dvh">
			<div className="pointer-events-none fixed inset-0 -z-10">
				<div className="reading-wash absolute inset-0" />
				<div className="reading-glow absolute -left-24 top-20 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-400/8" />
				<div className="reading-glow absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl dark:bg-amber-400/8" />
				<div className="reading-glow absolute bottom-10 left-1/3 h-64 w-64 rounded-full bg-orange-500/8 blur-3xl dark:bg-fuchsia-500/6" />
				<div className="river-grain absolute inset-0 opacity-[0.07] dark:opacity-[0.1]" />
			</div>

			<div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent">
				<div
					ref={progressRef}
					className="h-full origin-left scale-x-0 bg-gradient-to-r from-sky-500 via-amber-500 to-orange-500 transition-none dark:from-sky-400 dark:via-amber-300 dark:to-fuchsia-400"
				/>
			</div>

			<header
				data-rise
				className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl"
			>
				<div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-3.5">
					<button
						type="button"
						onClick={handleBack}
						className="group inline-flex items-center gap-2 text-[12px] tracking-[0.14em] text-muted-foreground transition-colors hover:text-foreground"
					>
						<span className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background/60 transition-all group-hover:border-foreground/25 group-hover:bg-background">
							<ArrowLeft size={14} />
						</span>
						<span className="hidden sm:inline">回到河面</span>
					</button>

					<div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
						<span>{minutes} min read</span>
						<span className="h-1 w-1 rounded-full bg-border" />
						<span className="max-w-[140px] truncate sm:max-w-[220px]">{post.title}</span>
					</div>
				</div>
			</header>

			<main className="mx-auto max-w-3xl px-5 pb-28 pt-10 sm:px-6 sm:pt-14">
				<article
					ref={paperRef}
					className="reading-paper relative overflow-hidden rounded-[28px] px-6 py-10 sm:px-12 sm:py-14"
				>
					<div className="pointer-events-none absolute inset-0 reading-paper-noise opacity-[0.35] dark:opacity-[0.2]" />
					<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-700/15 to-transparent dark:via-white/10" />

					<header className="relative mb-12">
						<div
							data-rise
							className="mb-5 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.28em] text-amber-800/70 dark:text-amber-200/60"
						>
							{post.created && <time dateTime={post.created}>{formatDate(post.created)}</time>}
							{post.created && <span className="text-muted-foreground/50">·</span>}
							<span>{minutes} 分钟阅读</span>
						</div>

						<h1
							data-rise
							className="font-serif text-[2rem] font-semibold leading-[1.2] tracking-tight text-foreground sm:text-[2.65rem]"
						>
							{post.title}
						</h1>

						{post.description && (
							<p
								data-rise
								className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground"
							>
								{post.description}
							</p>
						)}

						{post.tags.length > 0 && (
							<div data-rise className="mt-7 flex flex-wrap gap-2">
								{post.tags.map((tag) => (
									<span
										key={tag}
										className="rounded-full border border-border bg-muted/50 px-3 py-1 text-[11px] tracking-wide text-muted-foreground"
									>
										{tag}
									</span>
								))}
							</div>
						)}

						<div data-rise className="mt-10 flex items-center gap-3">
							<div className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
							<div className="h-1.5 w-1.5 rotate-45 border border-amber-700/40 bg-amber-600/20 dark:border-amber-200/30 dark:bg-amber-200/10" />
							<div className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
						</div>
					</header>

					<div
						data-rise
						className="reading-prose prose prose-stone dark:prose-invert relative max-w-none"
						dangerouslySetInnerHTML={{ __html: post.content }}
					/>

					<footer className="relative mt-16 border-t border-border pt-8">
						<div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
							<div>
								<div className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
									end of note
								</div>
								<div className="mt-2 font-serif text-lg text-foreground/80">
									回到河面，继续漂流。
								</div>
								{post.modified && (
									<div className="mt-2 text-xs text-muted-foreground">
										最后修订 {formatDate(post.modified)}
									</div>
								)}
							</div>
							<button
								type="button"
								onClick={handleBack}
								className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-foreground px-5 py-2.5 text-[12px] tracking-[0.16em] text-background transition-all hover:opacity-90"
							>
								<ArrowLeft size={14} />
								河面
							</button>
						</div>
					</footer>
				</article>
			</main>

			<button
				type="button"
				onClick={scrollTop}
				aria-label="回到顶部"
				className={`fixed bottom-6 right-6 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background/80 text-foreground shadow-[0_10px_30px_rgba(0,0,0,0.12)] backdrop-blur-md transition-all duration-300 hover:bg-background ${
					showTop ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
				}`}
			>
				<ArrowUp size={16} />
			</button>
		</div>
	);
}
