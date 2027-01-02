"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useArtPalette } from "@/components/grove/art-palette";

interface Particle {
	hx: number;
	hy: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	ember: boolean;
}

interface Props {
	prefix: string;
	suffix?: string;
	linked?: boolean;
}

/** The author's name sheds and gathers its own letters under the pointer. */
export function SignatureTitle({ prefix, suffix = "。", linked = false }: Props) {
	const wrapRef = useRef<HTMLSpanElement>(null);
	const nameRef = useRef<HTMLElement | null>(null);
	const setRef = (el: HTMLElement | null) => {
		nameRef.current = el;
	};
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const palette = useArtPalette(wrapRef);
	const paletteRef = useRef(palette);
	paletteRef.current = palette;

	useEffect(() => {
		const name = nameRef.current;
		const canvas = canvasRef.current;
		if (!name || !canvas) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		let particles: Particle[] = [];
		let raf = 0;
		let active = false;
		const cursor = { x: 0, y: 0 };
		let ink = "rgb(180, 130, 80)";
		let ember = "#b25a34";
		const pad = 6;
		let dpr = 1;
		const build = () => {
			const rect = name.getBoundingClientRect();
			const width = Math.max(1, Math.round(rect.width)) + pad * 2;
			const height = Math.max(1, Math.round(rect.height)) + pad * 2;
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			canvas.style.width = `${width}px`;
			canvas.style.height = `${height}px`;
			const style = getComputedStyle(name);
			ink = style.color;
			ember = paletteRef.current?.ember ?? "#b25a34";
			const off = document.createElement("canvas");
			off.width = canvas.width;
			off.height = canvas.height;
			const octx = off.getContext("2d", { willReadFrequently: true });
			if (!octx) return;
			octx.scale(dpr, dpr);
			octx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			octx.textBaseline = "middle";
			octx.fillStyle = "#fff";
			octx.fillText("Ariestar", pad, height / 2 + 1);
			const data = octx.getImageData(0, 0, off.width, off.height).data;
			const step = Math.max(2, Math.round(3 * dpr));
			const next: Particle[] = [];
			for (let y = 0; y < off.height; y += step) {
				for (let x = 0; x < off.width; x += step) {
					const alpha = data[(y * off.width + x) * 4 + 3];
					if (alpha < 110) continue;
					const hx = x / dpr;
					const hy = y / dpr;
					next.push({
						hx,
						hy,
						x: hx,
						y: hy,
						vx: 0,
						vy: 0,
						size: 1.2 + Math.random() * 0.9,
						ember: Math.random() < 0.16,
					});
				}
			}
			particles = next;
		};
		const frame = () => {
			raf = requestAnimationFrame(frame);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
			const radius = 42;
			for (const p of particles) {
				const dx = p.x - cursor.x;
				const dy = p.y - cursor.y;
				const dist = Math.hypot(dx, dy);
				if (active && dist < radius && dist > 0.5) {
					const force = (1 - dist / radius) ** 2 * 2.8;
					p.vx += (dx / dist) * force + (Math.random() - 0.5) * 0.5;
					p.vy += (dy / dist) * force - 0.3 + (Math.random() - 0.5) * 0.5;
				}
				p.vx += (p.hx - p.x) * 0.085;
				p.vy += (p.hy - p.y) * 0.085;
				p.vx *= 0.86;
				p.vy *= 0.86;
				p.x += p.vx;
				p.y += p.vy;
				ctx.globalAlpha = 0.9;
				ctx.fillStyle = p.ember ? ember : ink;
				ctx.fillRect(p.x, p.y, p.size, p.size);
			}
			ctx.globalAlpha = 1;
		};
		const onEnter = () => {
			active = true;
			build();
			name.classList.add("is-dissolving");
			if (!raf) raf = requestAnimationFrame(frame);
		};
		const onMove = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			cursor.x = event.clientX - rect.left;
			cursor.y = event.clientY - rect.top;
		};
		const onLeave = () => {
			active = false;
			cancelAnimationFrame(raf);
			raf = 0;
			name.classList.remove("is-dissolving");
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.clearRect(0, 0, canvas.width, canvas.height);
		};
		name.addEventListener("pointerenter", onEnter);
		name.addEventListener("pointermove", onMove);
		name.addEventListener("pointerleave", onLeave);
		name.addEventListener("blur", onLeave);
		return () => {
			cancelAnimationFrame(raf);
			name.classList.remove("is-dissolving");
			name.removeEventListener("pointerenter", onEnter);
			name.removeEventListener("pointermove", onMove);
			name.removeEventListener("pointerleave", onLeave);
			name.removeEventListener("blur", onLeave);
		};
	}, []);

	return (
		<h1>
			{prefix}{" "}
			<span ref={wrapRef} className="signature-name-wrap">
				{linked ? (
					<Link ref={setRef} href="/about" lang="en" className="signature-name">
						Ariestar
					</Link>
				) : (
					<span ref={setRef} lang="en" className="signature-name">
						Ariestar
					</span>
				)}
				<canvas ref={canvasRef} className="signature-particles" />
			</span>
			{suffix}
		</h1>
	);
}
