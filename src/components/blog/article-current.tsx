"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { supportsHtmlInCanvas } from "@/components/blog/canvas-stage";
import { TypeCurrent } from "@/components/grove/pieces";

function hashText(text: string) {
	let hash = 19;
	for (const char of text) hash = (hash * 33 + (char.codePointAt(0) ?? 0)) >>> 0;
	return hash % 99999 || 416;
}

/** Each note opens inside its own ink current; the title's characters drift through it. */
export function ArticleCurrent({ title, tags }: { title: string; tags: string[] }) {
	const { resolvedTheme } = useTheme();
	const rootRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const layerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const root = rootRef.current;
		const canvas = canvasRef.current;
		const layer = layerRef.current;
		if (!root || !canvas || !layer || !resolvedTheme) return;
		const native = supportsHtmlInCanvas();
		if (native) canvas.setAttribute("content", "drawable");
		const ctx = canvas.getContext("2d") as
			| (CanvasRenderingContext2D & {
					drawElementImage?: (element: Element, x: number, y: number) => void;
			  })
			| null;
		if (!ctx) return;
		const useHtml = native && typeof ctx.drawElementImage === "function";
		const style = getComputedStyle(root);
		const ink = style.getPropertyValue("--ink").trim() || "#193347";
		const ember = resolvedTheme === "dark" ? "#f1b36c" : "#b25a34";
		const serif = style.getPropertyValue("--font-serif").trim() || '"Noto Serif SC", serif';
		const opening = [
			...new Set(
				(title + tags.join("")).replace(/[\s#·,，。!?！？:：/\\()[\]（）《》“”"'`-]/g, ""),
			),
		];
		const chars = opening.length ? opening.slice(0, 12) : ["河", "字", "光", "书", "风", "影"];
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const engine = new TypeCurrent(hashText(title), ink, ember, reduced, {
			chars,
			strength: 0.72,
			density: 0.72,
		});
		const elements: HTMLSpanElement[] = [];
		const buildLeaves = () => {
			layer.replaceChildren();
			elements.length = 0;
			if (!useHtml) return;
			for (const glyph of engine.glyphs) {
				const el = document.createElement("span");
				el.className = "article-leaf";
				el.textContent = glyph.char;
				el.setAttribute("drawable", "");
				el.style.color = glyph.tone === "ember" ? ember : ink;
				el.style.opacity = glyph.tone === "soft" ? "0.5" : "1";
				el.style.fontFamily = glyph.hand
					? 'var(--letter), "LXGW WenKai", serif'
					: 'var(--font-serif), "Noto Serif SC", serif';
				el.style.fontWeight = glyph.hand ? "400" : "600";
				layer.appendChild(el);
				elements.push(el);
			}
		};
		const sizeLeaves = () => {
			for (let i = 0; i < elements.length; i++) {
				const box = Math.round((engine.glyphs[i]?.box ?? 20) * 0.82);
				elements[i].style.width = `${box}px`;
				elements[i].style.height = `${box}px`;
				elements[i].style.fontSize = `${Math.round(box * 0.78)}px`;
				elements[i].style.lineHeight = "1";
			}
		};
		let width = 1;
		let height = 1;
		let dpr = 1;
		let raf = 0;
		let visible = true;
		const pointer = { active: false, x: 0.5, y: 0.5 };
		const locate = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			const x = (event.clientX - rect.left) / Math.max(1, rect.width);
			const y = (event.clientY - rect.top) / Math.max(1, rect.height);
			if (x < -0.08 || x > 1.08 || y < -0.12 || y > 1.12) {
				pointer.active = false;
				return;
			}
			pointer.active = true;
			pointer.x = Math.max(0, Math.min(1, x));
			pointer.y = Math.max(0, Math.min(1, y));
		};
		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			const w = Math.max(1, Math.round(rect.width));
			const h = Math.max(1, Math.round(rect.height));
			const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
			if (w === width && h === height && nextDpr === dpr && canvas.width) return;
			width = w;
			height = h;
			dpr = nextDpr;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
		};
		const paint = (now: number) => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			engine.frame(ctx, now, true, pointer);
			for (let i = 0; i < engine.glyphs.length; i++) {
				const glyph = engine.glyphs[i];
				if (useHtml && elements[i]) {
					const box = Math.round(glyph.box * 0.82);
					elements[i].style.transform =
						`rotate(${(((glyph.rotation + 540) % 40) - 20).toFixed(1)}deg)`;
					try {
						ctx.drawElementImage?.(elements[i], glyph.x - box / 2, glyph.y - box / 2);
					} catch (error) {
						if (!(error instanceof DOMException)) throw error;
					}
					continue;
				}
				ctx.save();
				ctx.translate(glyph.x, glyph.y);
				ctx.rotate((glyph.rotation * Math.PI) / 180);
				ctx.globalAlpha = glyph.tone === "soft" ? 0.32 : 0.42;
				ctx.fillStyle = glyph.tone === "ember" ? ember : ink;
				ctx.font = `${glyph.hand ? "400" : "600"} ${Math.round(glyph.box * 0.62)}px ${
					glyph.hand ? '"LXGW WenKai", serif' : serif
				}`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(glyph.char, 0, 0);
				ctx.restore();
			}
		};
		resize();
		engine.resize(width, height, dpr);
		buildLeaves();
		sizeLeaves();
		window.addEventListener("pointermove", locate, { passive: true });
		const resizeObserver = new ResizeObserver(() => {
			resize();
			engine.resize(width, height, dpr);
			sizeLeaves();
			if (reduced) paint(performance.now());
		});
		resizeObserver.observe(canvas);
		const intersection = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "120px" },
		);
		intersection.observe(canvas);
		const stop = () => {
			cancelAnimationFrame(raf);
			resizeObserver.disconnect();
			intersection.disconnect();
			window.removeEventListener("pointermove", locate);
			layer.replaceChildren();
		};
		if (reduced) {
			paint(performance.now());
			return () => {
				resizeObserver.disconnect();
				window.removeEventListener("pointermove", locate);
			};
		}
		document.fonts.ready.then(() => {
			const loop = (now: number) => {
				raf = requestAnimationFrame(loop);
				if (visible) paint(now);
			};
			raf = requestAnimationFrame(loop);
		});
		return stop;
	}, [title, tags, resolvedTheme]);

	return (
		<div ref={rootRef} className="article-current" aria-hidden="true">
			<canvas ref={canvasRef}>
				<div ref={layerRef} className="article-leaf-layer" />
			</canvas>
		</div>
	);
}
