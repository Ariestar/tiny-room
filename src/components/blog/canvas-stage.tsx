"use client";

import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

export interface CanvasStageProps {
	children?: ReactNode;
	title?: string;
	caption?: string;
	height?: number;
}

interface DrawableContext extends CanvasRenderingContext2D {
	drawElementImage?(element: Element, x: number, y: number): void;
}

export function supportsHtmlInCanvas() {
	if (typeof document === "undefined") return false;
	const canvas = document.createElement("canvas");
	if (!("content" in canvas)) return false;
	canvas.setAttribute("content", "drawable");
	return (canvas as HTMLCanvasElement & { content?: string }).content === "drawable";
}

/**
 * Progressive enhancement for the HTML-in-Canvas API (Chrome 157+):
 * interactive DOM children are drawn through ctx.drawElementImage() while
 * remaining selectable and exposed to the accessibility tree. Everywhere
 * else they render as a regular, fully interactive DOM block.
 */
export function CanvasStage({
	children,
	title = "HTML-in-Canvas",
	caption,
	height = 280,
}: CanvasStageProps) {
	const [renderer, setRenderer] = useState<"dom" | "canvas">("dom");
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const childRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (supportsHtmlInCanvas()) setRenderer("canvas");
	}, []);

	useLayoutEffect(() => {
		if (renderer !== "canvas") return;
		const canvas = canvasRef.current;
		const child = childRef.current;
		if (!canvas || !child) return;
		canvas.setAttribute("content", "drawable");
		child.setAttribute("drawable", "");
		const ctx = canvas.getContext("2d") as DrawableContext | null;
		if (!ctx || typeof ctx.drawElementImage !== "function") {
			setRenderer("dom");
			return;
		}
		let width = 0;
		let dpr = 1;
		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			const nextWidth = Math.max(1, Math.round(rect.width));
			const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
			if (nextWidth === width && nextDpr === dpr && canvas.width) return;
			width = nextWidth;
			dpr = nextDpr;
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			child.style.width = `${width}px`;
			child.style.height = `${height}px`;
		};
		let visible = true;
		const observer = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "120px" },
		);
		observer.observe(canvas);
		let raf = 0;
		const draw = () => {
			raf = requestAnimationFrame(draw);
			if (!visible) return;
			resize();
			if (typeof ctx.drawElementImage !== "function") return;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
			try {
				ctx.drawElementImage(child, 0, 0);
			} catch {
				cancelAnimationFrame(raf);
				setRenderer("dom");
			}
		};
		raf = requestAnimationFrame(draw);
		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
		};
	}, [renderer, height]);

	const style = { "--canvas-stage-height": `${height}px` } as CSSProperties;

	return (
		<figure
			className="reading-figure reading-canvas-stage"
			data-reading-figure="html-in-canvas"
			style={style}
		>
			<div className="reading-figure-bar">
				<span className="reading-figure-kind">HTML-in-Canvas</span>
				<span className="reading-figure-title">{title}</span>
				<span className="reading-figure-renderer">
					{renderer === "canvas" ? "canvas" : "DOM fallback"}
				</span>
			</div>
			{renderer === "canvas" ? (
				<canvas ref={canvasRef} className="reading-canvas-stage-canvas">
					<div ref={childRef} className="reading-canvas-stage-content">
						{children}
					</div>
				</canvas>
			) : (
				<div className="reading-canvas-stage-content reading-canvas-stage-dom">{children}</div>
			)}
			{caption && <figcaption>{caption}</figcaption>}
		</figure>
	);
}
