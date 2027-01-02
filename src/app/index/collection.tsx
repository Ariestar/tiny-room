"use client";

import { ArrowUpRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Exhibit } from "@/lib/exhibition";

export function Collection({ items }: { items: Exhibit[] }) {
	const params = useSearchParams();
	const types = ["全部", ...new Set(items.map((item) => item.type))];
	const current = params.get("type") ?? "";
	const type = types.includes(current) ? current : "全部";
	const [query, setQuery] = useState(params.get("q") ?? "");
	const results = items.filter(
		(item) =>
			(type === "全部" || type === item.type) &&
			`${item.title} ${item.action} ${item.type} ${item.date ?? ""}`
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
	);

	function echo(element: HTMLElement | null, text = "") {
		let x = 0.5;
		let y = 0.4;
		if (element) {
			const rect = element.getBoundingClientRect();
			x = (rect.left + rect.width * 0.42) / Math.max(1, window.innerWidth);
			y = (rect.top + rect.height / 2) / Math.max(1, window.innerHeight);
		}
		window.dispatchEvent(new CustomEvent("archive:echo", { detail: { text, x, y } }));
	}

	function filter(nextType: string, text: string) {
		setQuery(text);
		const url = new URL(location.href);
		if (nextType === "全部") url.searchParams.delete("type");
		else url.searchParams.set("type", nextType);
		if (text) url.searchParams.set("q", text);
		else url.searchParams.delete("q");
		window.history.replaceState(null, "", url);
	}

	return (
		<>
			<div className="directory">
				<div className="media-types">
					{types.map((name) => (
						<button
							type="button"
							key={name}
							aria-pressed={type === name}
							onClick={() => filter(name, query)}
						>
							{name}
						</button>
					))}
				</div>
				<div className="finder">
					<Search size={16} aria-hidden="true" />
					<input
						type="search"
						aria-label="搜索作品与笔记"
						placeholder="标题、标签或年份"
						value={query}
						onChange={(event) => filter(type, event.currentTarget.value)}
					/>
					{query && (
						<button type="button" aria-label="清空搜索" onClick={() => filter(type, "")}>
							<X size={16} />
						</button>
					)}
				</div>
			</div>
			<p className="sr-only" role="status">
				{results.length} 项结果
			</p>
			{results.length === 0 ? (
				<div className="empty-drawer">
					没有找到匹配的内容。
					<button className="forward" type="button" onClick={() => filter("全部", "")}>
						查看全部
					</button>
				</div>
			) : (
				<ul className="records">
					{results.map(({ href, title, action, type: kind, date, art }) => (
						<li key={href}>
							<Link
								href={href}
								prefetch={false}
								className="record"
								onPointerEnter={(event) => echo(event.currentTarget, title + action)}
								onPointerLeave={(event) => echo(event.currentTarget, "")}
								onFocus={(event) => echo(event.currentTarget, title + action)}
								onBlur={(event) => echo(event.currentTarget, "")}
							>
								<span className="record-meta">
									{art ? (
										<span className={`print print-${art}`} />
									) : (
										<time dateTime={date}>{date?.replaceAll("-", ".")}</time>
									)}
								</span>
								<span className="record-subject">
									<strong>{title}</strong>
									{action && <span>{action}</span>}
								</span>
								<span className="record-medium">{kind}</span>
								<ArrowUpRight size={17} aria-hidden="true" />
							</Link>
						</li>
					))}
				</ul>
			)}
		</>
	);
}
