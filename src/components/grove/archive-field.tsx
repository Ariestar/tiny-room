"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useArtPalette } from "./art-palette";
import { TypeField } from "./pieces";

const BASE_CHARS = [..."索引作品笔记摄影交互地图实验字间生成页"];
interface EchoEvent {
	text: string;
	x?: number;
	y?: number;
}
interface Mote {
	char: string;
	x: number;
	y: number;
	vx: number;
	vy: number;
	rot: number;
	vr: number;
	life: number;
	max: number;
	size: number;
	ember: boolean;
	hand: boolean;
}

/** The archive's own search shapes the typographic field behind it. */
export function ArchiveField() {
	const params = useSearchParams();
	const query = params.get("q")?.trim() ?? "";
	const type = params.get("type") ?? "";
	const [echo, setEcho] = useState("");
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const pointer = useRef({ active: false, x: 0.5, y: 0.5 });
	const burstQueue = useRef<EchoEvent[]>([]);
	const palette = useArtPalette(rootRef);

	useEffect(() => {
		const onEcho = (event: Event) => {
			const detail = (event as CustomEvent<EchoEvent>).detail;
			if (!detail) return;
			setEcho(detail.text);
			if (detail.text) burstQueue.current.push(detail);
		};
		window.addEventListener("archive:echo", onEcho);
		return () => window.removeEventListener("archive:echo", onEcho);
	}, []);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || !palette) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const source = query.trim() || echo.trim();
		const queryChars = [...new Set(source.replace(/[\s·,，。|/]/g, ""))].slice(0, 16);
		const chars = queryChars.length ? queryChars : BASE_CHARS;
		let seed = 19;
		for (const char of `${query}|${type}|${echo}`)
			seed = (seed * 33 + (char.codePointAt(0) ?? 0)) >>> 0;
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const field = new TypeField(seed % 99999, palette.ink, palette.ember, reduced, palette.serif, {
			chars,
			strength: 0.24,
			gap: 1.55,
			lift: 3,
		});
		const motes: Mote[] = [];
		let width = 1;
		let height = 1;
		let dpr = 1;
		let raf = 0;
		let visible = true;
		let last = performance.now();
		const onMove = (event: PointerEvent) => {
			if (event.pointerType === "touch" && event.buttons === 0) return;
			pointer.current = {
				active: true,
				x: event.clientX / Math.max(1, window.innerWidth),
				y: event.clientY / Math.max(1, window.innerHeight),
			};
		};
		const onDown = (event: PointerEvent) => {
			pointer.current = {
				active: true,
				x: event.clientX / Math.max(1, window.innerWidth),
				y: event.clientY / Math.max(1, window.innerHeight),
			};
		};
		const onUp = () => {
			if (window.matchMedia("(hover: none)").matches) pointer.current.active = false;
		};
		const onLeave = () => {
			pointer.current.active = false;
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		window.addEventListener("pointerdown", onDown, { passive: true });
		window.addEventListener("pointerup", onUp, { passive: true });
		window.addEventListener("pointercancel", onUp, { passive: true });
		document.documentElement.addEventListener("mouseleave", onLeave);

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
		const drain = () => {
			const queued = burstQueue.current;
			if (!queued.length) return;
			for (const item of queued) {
				const letters = [...new Set(item.text.replace(/[\s·,，。|/]/g, ""))];
				const born = 10 + (letters.length % 5);
				const ox = (item.x ?? 0.5) * width;
				const oy = (item.y ?? 0.5) * height;
				for (let i = 0; i < born; i++) {
					const angle = Math.random() * Math.PI - Math.PI * 0.9;
					const speed = 34 + Math.random() * 78;
					motes.push({
						char: letters[Math.floor(Math.random() * letters.length)] ?? "字",
						x: ox + (Math.random() - 0.5) * 48,
						y: oy + (Math.random() - 0.5) * 16,
						vx: Math.cos(angle) * speed + 18,
						vy: Math.sin(angle) * speed - 14,
						rot: (Math.random() - 0.5) * 0.7,
						vr: (Math.random() - 0.5) * 2.4,
						life: 0,
						max: 1.5 + Math.random() * 1.3,
						size: 15 + Math.random() * 12,
						ember: Math.random() < 0.24,
						hand: Math.random() < 0.36,
					});
				}
			}
			queued.length = 0;
		};
		const paint = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			field.frame(ctx, now, true, pointer.current);
			drain();
			for (let i = motes.length - 1; i >= 0; i--) {
				const m = motes[i];
				m.life += dt;
				if (m.life > m.max) {
					motes.splice(i, 1);
					continue;
				}
				const p = pointer.current;
				if (p.active) {
					const dx = m.x - p.x * width;
					const dy = m.y - p.y * height;
					const d = Math.hypot(dx, dy);
					if (d < 130 && d > 1) {
						const push = (1 - d / 130) ** 2 * 90 * dt;
						m.vx += (dx / d) * push;
						m.vy += (dy / d) * push;
					}
				}
				m.vx *= 1 - dt * 1.5;
				m.vy = m.vy * (1 - dt * 1.2) + 14 * dt;
				m.x += m.vx * dt;
				m.y += m.vy * dt;
				m.rot += m.vr * dt;
				const fade = Math.min(1, m.life / 0.16) * Math.min(1, (m.max - m.life) / 0.6);
				ctx.save();
				ctx.translate(m.x, m.y);
				ctx.rotate(m.rot);
				ctx.globalAlpha = fade * 0.72;
				ctx.fillStyle = m.ember ? palette.ember : palette.ink;
				ctx.font = `${m.hand ? "400" : "600"} ${m.size}px ${
					m.hand ? '"LXGW WenKai", serif' : palette.serif
				}`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(m.char, 0, 0);
				ctx.restore();
			}
		};
		resize();
		const resizeObserver = new ResizeObserver(() => {
			resize();
			if (reduced) paint(performance.now());
		});
		resizeObserver.observe(document.documentElement);
		const removePointer = () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			document.documentElement.removeEventListener("mouseleave", onLeave);
		};
		if (reduced) {
			paint(performance.now());
			return () => {
				resizeObserver.disconnect();
				removePointer();
			};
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
			removePointer();
		};
	}, [query, type, echo, palette]);

	return (
		<div ref={rootRef} className="archive-field" aria-hidden="true">
			<canvas ref={canvasRef} />
		</div>
	);
}
