"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ChromeBar() {
	const pathname = usePathname();
	const immersive =
			pathname === "/blog" ||
			pathname.startsWith("/blog/") ||
			pathname === "/gallery" ||
			pathname.startsWith("/gallery/");

	if (immersive) return null;

	return (
		<header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
			<nav className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3">
				<Link href="/" className="text-lg font-semibold">
					Tiny Room
				</Link>
				<div className="flex items-center gap-6 text-sm">
					<Link href="/blog" className="transition-colors hover:text-primary">
						博客
					</Link>
					<Link href="/foodmap" className="transition-colors hover:text-primary">
						食物地图
					</Link>
					<Link href="/gallery" className="transition-colors hover:text-primary">
						相册
					</Link>
				</div>
			</nav>
		</header>
	);
}
