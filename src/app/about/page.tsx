import { ArrowUpRight, MoveRight } from "lucide-react";
import Link from "next/link";
import { AboutGrove } from "@/components/grove/about-grove";
import { SignatureTitle } from "@/components/ui/signature-title";
import { SiteNav } from "@/components/ui/site-nav";

export const metadata = { title: "关于" };

export default function AboutPage() {
	return (
		<>
			<SiteNav active="about" />
			<main className="colophon">
				<div className="colophon-body">
					<SignatureTitle prefix="我是" />
					<p>Tiny Room 是我在网上搭的一间小屋。我在这里写代码、做交互，也放些照片和学习笔记。</p>
					<p>
						我一直想试试，文章目录能不能是一条河？于是有了<Link href="/blog">笔记河</Link>
						。一条船载着一篇笔记，沿着水面往前走，就能撞见不同年份的我。
					</p>
					<p>
						小屋也能拆开。揭起首页右下角，天空、河岸和船就会分开。你可以改一改风速，把白天调成黄昏，再把这片风景寄给朋友。
					</p>
					<nav aria-label="继续探索">
						<Link href="/#layers" className="forward">
							拆开小屋 <MoveRight size={17} />
						</Link>
						<a
							className="forward"
							href="https://github.com/Ariestar"
							rel="noreferrer"
							target="_blank"
						>
							GitHub <ArrowUpRight size={16} />
						</a>
					</nav>
				</div>
				<AboutGrove />
			</main>
		</>
	);
}
