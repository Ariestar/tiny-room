"use client";

import { useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { TypeField } from "./pieces";

const BASE_CHARS = [..."索引作品笔记摄影交互地图实验字间生成页"];

/** The archive's own search shapes the typographic field behind it. */
export function ArchiveField() {
	const { resolvedTheme } = useTheme();
	const params = useSearchParams();
	const query = params.get("q")?.trim() ?? "";
	const type = params.get("type") ?? "";
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const root = rootRef.current;
		if (!canvas || !root || !resolvedTheme) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const style = getComputedStyle(root);
		const ink = style.getPropertyValue("--ink").trim() || "#193347";
		const ember = resolvedTheme === "dark" ? "#f1b36c" : "#b25a34";
		const serif = style.getPropertyValue("--font-serif").trim() || '"Noto Serif SC", serif';
		const queryChars = [...new Set(query.replace(/[\s·,，。]/g, ""))].slice(0, 16);
		const chars = queryChars.length ? queryChars : BASE_CHARS;
		let seed = 19;
		for (const char of `${query}|${type}`) seed = (seed * 33 + (char.codePointAt(0) ?? 0)) >>> 0;
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const field = new TypeField(seed % 99999, ink, ember, reduced, serif, {
			chars,
			strength: 0.24,
			gap: 1.55,
		});
		let width = 1;
		let height = 1;
		let dpr = 1;
		let raf = 0;
		let visible = true;
		const idle = { active: false, x: 0.5, y: 0.5 };

		const resize = () => {
			const w = Math.max(1, document.documentElement.clientWidth);
			const h = Math.max(1, window.innerHeight);
			const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
			if (w === width && h === height && nextDpr === dpr && canvas.width) return;
			width = w;
			height = h;
			dpr = nextDpr;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			field.resize(width, height);
		};
		const paint = (now: number) => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			field.frame(ctx, now, true, idle);
		};
		resize();
		const resizeObserver = new ResizeObserver(() => {
			resize();
			if (reduced) paint(performance.now());
		});
		resizeObserver.observe(document.documentElement);
		if (reduced) {
			paint(performance.now());
			return () => resizeObserver.disconnect();
		}
		const intersection = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "80px" },
		);
		intersection.observe(canvas);
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			if (visible) paint(now);
		};
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			resizeObserver.disconnect();
			intersection.disconnect();
		};
	}, [query, type, resolvedTheme]);

	return (
		<div ref={rootRef} className="archive-field" aria-hidden="true">
			<canvas ref={canvasRef} />
		</div>
	);
}
