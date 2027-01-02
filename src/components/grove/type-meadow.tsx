"use client";

import { useEffect, useRef } from "react";
import { useArtPalette } from "./art-palette";

const DEFAULT_WORDS = "字林河光书山风雨夜梦花月屋影味觉路径写读春夏秋冬";
interface Blade {
	x: number;
	factor: number;
	lean: number;
	phase: number;
	chars: string[];
	ember: boolean;
	hand: boolean;
	size: number;
}

function seeded(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A typographic meadow that grows from the bottom edge of a page. */
export function TypeMeadow({
	words = DEFAULT_WORDS,
	className,
}: {
	words?: string;
	className?: string;
}) {
	const rootRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const palette = useArtPalette(rootRef);

	useEffect(() => {
		const root = rootRef.current;
		const canvas = canvasRef.current;
		if (!root || !canvas || !palette) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const vocab = [...new Set(words.trim() || DEFAULT_WORDS)];
		const random = seeded(words.length * 131 + 29);
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const pointer = { active: false, x: 0, y: 0 };
		let gust = 0;
		let lastScroll = window.scrollY;
		let width = 1;
		let height = 1;
		let dpr = 1;
		let blades: Blade[] = [];
		const build = () => {
			const rng = seeded(words.length * 131 + 29);
			const clumps = Array.from({ length: 7 }, (_, i) => 0.06 + ((i + rng() * 0.6) / 7) * 0.88);
			const count = Math.max(76, Math.min(220, Math.round(width / 6.4)));
			blades = Array.from({ length: count }, () => {
				const chars: string[] = [];
				const len = 1 + Math.floor(rng() * 2);
				for (let i = 0; i < len; i++) chars.push(vocab[Math.floor(rng() * vocab.length)]);
				const center = clumps[Math.floor(rng() * clumps.length)];
				return {
					x: Math.max(0, Math.min(1, center + (rng() + rng() - 1) * 0.13)),
					factor: 0.26 + rng() * 0.74,
					lean: (rng() - 0.5) * 0.55,
					phase: rng() * Math.PI * 2,
					chars,
					ember: rng() < 0.09,
					hand: rng() < 0.45,
					size: 8.4 + rng() * 4.4,
				};
			});
			blades.sort((a, b) => a.factor - b.factor);
			void random;
		};
		const resize = () => {
			const rect = root.getBoundingClientRect();
			const w = Math.max(1, Math.round(rect.width));
			const h = Math.max(1, Math.round(rect.height));
			const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
			if (w === width && h === height && nextDpr === dpr && canvas.width) return;
			width = w;
			height = h;
			dpr = nextDpr;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			build();
		};
		const onMove = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			if (event.clientY < rect.top - 60 || event.clientY > rect.bottom + 80) {
				pointer.active = false;
				return;
			}
			pointer.active = true;
			pointer.x = event.clientX - rect.left;
			pointer.y = event.clientY - rect.top;
		};
		const onLeave = () => {
			pointer.active = false;
		};
		const onScroll = () => {
			const y = window.scrollY;
			gust = Math.min(1, gust + Math.abs(y - lastScroll) / 260);
			lastScroll = y;
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		document.documentElement.addEventListener("mouseleave", onLeave);
		window.addEventListener("scroll", onScroll, { passive: true });
		const draw = (now: number, dt: number) => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, width, height);
			const time = reduced ? 0.8 : now / 1000;
			gust *= Math.exp(-dt * 1.9);
			ctx.lineCap = "round";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			for (const blade of blades) {
				const baseX = blade.x * width;
				const bladeH = height * (0.3 + blade.factor * 0.66);
				const sway =
					Math.sin(time * 1.1 + blade.phase + blade.x * 7) * 0.16 +
					Math.sin(time * 2.2 + blade.phase * 1.7) * 0.05;
				let push = 0;
				let lift = 0;
				if (pointer.active) {
					const dx = baseX - pointer.x;
					const reach = 180;
					if (Math.abs(dx) < reach) {
						const horiz = 1 - Math.abs(dx) / reach;
						const vert = Math.max(0, 1 - Math.abs(height - pointer.y) / height);
						const f = horiz * horiz * (0.4 + vert * 0.6);
						push = Math.sign(dx || 1) * f * 1.15;
						lift = f * 0.12;
					}
				}
				const bend = (blade.lean + sway + gust * 0.42 + push) * bladeH * 0.42;
				const tipX = baseX + bend;
				const tipY = height - bladeH * (1 - lift);
				const ctrlX = baseX + bend * 0.32;
				const ctrlY = height - bladeH * 0.58;
				ctx.strokeStyle = palette.ink;
				ctx.globalAlpha = 0.1 + blade.factor * 0.18;
				ctx.lineWidth = 0.55 + blade.factor * 0.55;
				ctx.beginPath();
				ctx.moveTo(baseX, height + 2);
				ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
				ctx.stroke();
				const count = blade.chars.length;
				for (let i = 0; i < count; i++) {
					const t = count === 1 ? 0.92 : 0.48 + (i / (count - 1)) * 0.48;
					const inv = 1 - t;
					const x = inv * inv * baseX + 2 * inv * t * ctrlX + t * t * tipX;
					const y = inv * inv * (height + 2) + 2 * inv * t * ctrlY + t * t * tipY;
					const dx = 2 * inv * (ctrlX - baseX) + 2 * t * (tipX - ctrlX);
					const dy = 2 * inv * (ctrlY - height) + 2 * t * (tipY - ctrlY);
					const angle = Math.atan2(dy, dx);
					ctx.save();
					ctx.translate(x, y);
					ctx.rotate(angle + Math.PI / 2);
					ctx.globalAlpha = blade.factor < 0.45 ? 0.26 : blade.ember ? 0.62 : 0.46;
					ctx.fillStyle = blade.ember ? palette.ember : palette.ink;
					ctx.font = `${blade.hand ? "400" : "600"} ${Math.round(blade.size * (0.72 + t * 0.38))}px ${
						blade.hand ? '"LXGW WenKai", serif' : palette.serif
					}`;
					ctx.fillText(blade.chars[i], 0, 0);
					ctx.restore();
				}
			}
			ctx.globalAlpha = 1;
		};
		resize();
		const removeListeners = () => {
			window.removeEventListener("pointermove", onMove);
			document.documentElement.removeEventListener("mouseleave", onLeave);
			window.removeEventListener("scroll", onScroll);
		};
		if (reduced) {
			draw(0, 0);
			const observer = new ResizeObserver(() => {
				resize();
				draw(0, 0);
			});
			observer.observe(root);
			return () => {
				observer.disconnect();
				removeListeners();
			};
		}
		let raf = 0;
		let visible = true;
		let last = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			if (!visible) return;
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			draw(now, dt);
		};
		raf = requestAnimationFrame(loop);
		const intersection = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "80px" },
		);
		intersection.observe(root);
		const resizeObserver = new ResizeObserver(resize);
		resizeObserver.observe(root);
		return () => {
			cancelAnimationFrame(raf);
			intersection.disconnect();
			resizeObserver.disconnect();
			removeListeners();
		};
	}, [words, palette]);

	return (
		<div
			ref={rootRef}
			className={`type-meadow${className ? ` ${className}` : ""}`}
			aria-hidden="true"
		>
			<canvas ref={canvasRef} />
		</div>
	);
}
