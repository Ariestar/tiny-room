import Link from "next/link";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
	return (
		<>
			<header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
				<nav className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3">
					<Link href="/" className="text-lg font-semibold">
						Tiny Room
					</Link>
					<div className="flex items-center gap-6 text-sm">
						<Link href="/blog" className="hover:text-primary transition-colors">
							博客
						</Link>
						<Link href="/foodmap" className="hover:text-primary transition-colors">
							食物地图
						</Link>
						<Link href="/gallery" className="hover:text-primary transition-colors">
							相册
						</Link>
					</div>
				</nav>
			</header>
			{children}
		</>
	);
}
