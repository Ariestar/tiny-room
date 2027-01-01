"use client";

import { ArrowLeft, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import type { MouseEvent, ReactNode } from "react";
import { useEffect } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";

export type RoomKey = "home" | "river" | "darkroom" | "foodmap" | "reading";

const ROOMS: { key: RoomKey; label: string; href: string }[] = [
	{ key: "river", label: "笔记河", href: "/blog" },
	{ key: "darkroom", label: "暗房", href: "/gallery" },
	{ key: "foodmap", label: "味觉图", href: "/foodmap" },
];

interface Props {
	active?: RoomKey;

	tone?: "auto" | "dark";
	back?: {
		href: string;
		label: string;
		onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
	};
	actions?: ReactNode;
	hideTheme?: boolean;
	hideLinks?: boolean;
}

export function SiteNav({
	active,
	tone = "auto",
	back,
	actions,
	hideTheme = false,
	hideLinks = false,
}: Props) {
	const { resolvedTheme, setTheme } = useTheme();
	const hotkeys = useHotkeysOptional();
	const router = useRouter();
	useEffect(() => {
		if (!hotkeys || active !== "home") return;
		const offs = ROOMS.map((room, i) =>
			hotkeys.register(`key:${i + 1}`, () => {
				router.push(room.href);
				return true;
			}),
		);
		return () => {
			for (const off of offs) off();
		};
	}, [active, hotkeys, router]);
	const dark = resolvedTheme !== "light";

	return (
		<header className="site-chrome" data-tone={tone} data-room={active}>
			<div className="site-chrome-inner">
				<Link href="/" className="site-chrome-brand" aria-label="Tiny Room 首页">
					<span className="site-chrome-mark" aria-hidden="true" />
					<span>Tiny Room</span>
				</Link>
				{back && (
					<Link href={back.href} className="site-chrome-back" onClick={back.onClick}>
						<ArrowLeft size={13} strokeWidth={1.6} aria-hidden="true" />
						<span>{back.label}</span>
					</Link>
				)}
				{!hideLinks && (
					<nav className="site-chrome-links" aria-label="房间">
						{ROOMS.filter((room) => !back || room.href !== back.href).map((room) => (
							<Link
								key={room.key}
								href={room.href}
								className={active === room.key ? "is-on" : undefined}
								aria-current={active === room.key ? "page" : undefined}
							>
								<span>{room.label}</span>
							</Link>
						))}
					</nav>
				)}
				<div className="site-chrome-actions">
					{actions}
					{!hideTheme && (
						<button
							type="button"
							className="site-chrome-btn"
							onClick={() => setTheme(dark ? "light" : "dark")}
							aria-label="切换深浅色"
							title="主题 T"
						>
							<Moon size={17} strokeWidth={1.6} className="home-ic-moon" />
							<Sun size={17} strokeWidth={1.6} className="home-ic-sun" />
						</button>
					)}
					<button
						type="button"
						className="site-chrome-btn"
						onClick={() => hotkeys?.toggle()}
						aria-label="快捷键面板"
						title="快捷键 ?"
					>
						<span className="text-base">?</span>
					</button>
				</div>
			</div>
		</header>
	);
}
