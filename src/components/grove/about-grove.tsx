"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { generateTree, growthProgress, swayPoint } from "./tree";

const LEAF_CHARS = [..."字林河流暗房光纸书山风雨夜梦花月屋影味觉路径写读"];

/** The about page grows its own typographic tree, seeded from the room's name. */
export function AboutGrove() {
	const { resolvedTheme } = useTheme();
	const rootRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const root = rootRef.current;
		const canvas = canvasRef.current;
		if (!root || !canvas || !resolvedTheme) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const style = getComputedStyle(root);
		const ink = style.getPropertyValue("--ink").trim() || "#193347";
		const serif = style.getPropertyValue("--font-serif").trim() || '"Noto Serif SC", serif';
		const darkRoam = resolvedTheme === "dark";
		const artEmber = darkRoam ? "#f1b36c" : "#b25a34";
		const tree = generateTree(416);
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const pointer = { active: false, x: 0.5 };
		let width = 1;
		let height = 1;
		let dpr = 1;
		let unit = 1;
		let cx = 0;
		let cy = 0;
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
			unit = Math.min((width * 0.86) / 98, (height * 0.86) / (tree.height * 1.08));
			cx = width / 2;
			cy = height * 0.94;
		};
		const locate = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			if (event.clientY < rect.top - 80 || event.clientY > rect.bottom + 80) {
				pointer.active = false;
				return;
			}
			pointer.active = true;
			pointer.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
		};
		const draw = (growth: number, time: number, force: number) => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, width, height);
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			const sunX = cx + width * 0.08;
			const sunY = cy - tree.height * unit * 0.64;
			const sunRadius = Math.min(width, height) * 0.185;
			const glow = ctx.createRadialGradient(
				sunX - sunRadius * 0.22,
				sunY - sunRadius * 0.24,
				sunRadius * 0.05,
				sunX,
				sunY,
				sunRadius,
			);
			glow.addColorStop(0, `rgba(243, 158, 93, ${darkRoam ? 0.34 : 0.18})`);
			glow.addColorStop(1, `rgba(201, 88, 52, ${darkRoam ? 0.09 : 0.06})`);
			ctx.fillStyle = glow;
			ctx.beginPath();
			ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = darkRoam ? 0.28 : 0.2;
			ctx.strokeStyle = artEmber;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(sunX, sunY, sunRadius + 8, 0, Math.PI * 2);
			ctx.stroke();
			ctx.globalAlpha = 0.24;
			ctx.strokeStyle = ink;
			ctx.beginPath();
			ctx.moveTo(cx - 21, cy + 2);
			ctx.lineTo(cx + 21, cy + 2);
			ctx.stroke();
			const project = (point: { x: number; y: number }) => {
				const moved = swayPoint(point, time, force, 4.6);
				return [cx + moved.x * unit, cy + moved.y * unit] as const;
			};
			for (const branch of tree.branches) {
				if (growth < branch.born) continue;
				const progress = growthProgress(branch, growth);
				if (progress <= 0) continue;
				const segments = branch.points.length - 1;
				const visible = progress * segments;
				ctx.beginPath();
				const first = project(branch.points[0]);
				ctx.moveTo(first[0], first[1]);
				for (let i = 0; i < segments; i++) {
					const fraction = Math.min(1, visible - i);
					if (fraction <= 0) break;
					const from = branch.points[i];
					const to = branch.points[i + 1];
					const partial = {
						x: from.x + (to.x - from.x) * fraction,
						y: from.y + (to.y - from.y) * fraction,
					};
					const p = project(partial);
					ctx.lineTo(p[0], p[1]);
				}
				const w = branch.widthStart + (branch.widthEnd - branch.widthStart) * progress;
				ctx.lineWidth = Math.max(0.7, w * unit * 0.64);
				ctx.globalAlpha = branch.depth >= 4 ? 0.86 : branch.depth >= 2 ? 0.68 : 0.46;
				ctx.strokeStyle = ink;
				ctx.stroke();
			}
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			for (let i = 0; i < tree.leaves.length; i++) {
				const leaf = tree.leaves[i];
				if (growth < leaf.born) continue;
				const fade = Math.max(0, Math.min(1, (growth - leaf.born) / 0.07));
				if (fade <= 0) continue;
				const moved = swayPoint({ x: leaf.x, y: leaf.y }, time + leaf.phase * 0.12, force, 4.6);
				const x = cx + moved.x * unit;
				const y = cy + moved.y * unit;
				const box = Math.max(12, Math.round(leaf.size * unit));
				const rotate = ((((leaf.phase * 57.2958) % 38) - 19) * Math.PI) / 180;
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate(rotate);
				ctx.globalAlpha = fade * (leaf.tone === "soft" ? 0.5 : 0.86);
				ctx.fillStyle = leaf.tone === "ember" ? artEmber : ink;
				ctx.font = `${leaf.hand ? "400" : "600"} ${Math.round(box * 0.8)}px ${
					leaf.hand ? '"LXGW WenKai", serif' : serif
				}`;
				ctx.fillText(LEAF_CHARS[(i * 7 + leaf.char.charCodeAt(0)) % LEAF_CHARS.length], 0, 0);
				ctx.restore();
			}
			ctx.globalAlpha = 1;
		};
		resize();
		const observer = new ResizeObserver(() => {
			resize();
			if (reduced) draw(1, 0, 0);
		});
		observer.observe(canvas);
		window.addEventListener("pointermove", locate, { passive: true });
		if (reduced) {
			draw(1, 0, 0);
			return () => {
				observer.disconnect();
				window.removeEventListener("pointermove", locate);
			};
		}
		let raf = 0;
		let visible = true;
		let wind = 0;
		let last = performance.now();
		let startAt = last;
		const intersection = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "80px" },
		);
		intersection.observe(canvas);
		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			if (!visible) return;
			const dt = Math.min(0.05, (now - last) / 1000);
			const time = now / 1000;
			const target = pointer.active ? (pointer.x - 0.5) * 3.2 : 0.3 + Math.sin(time * 0.4) * 0.14;
			wind += (target - wind) * (1 - Math.exp(-dt * 4.2));
			const raw = Math.max(0, Math.min(1, (now - startAt) / 4200));
			draw(1 - (1 - raw) ** 1.7, time, wind);
			if (raw >= 1) last = now;
		};
		document.fonts.ready.then(() => {
			startAt = performance.now();
			last = startAt;
			raf = requestAnimationFrame(frame);
		});
		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
			intersection.disconnect();
			window.removeEventListener("pointermove", locate);
		};
	}, [resolvedTheme]);

	return (
		<div ref={rootRef} className="colophon-tree" aria-hidden="true">
			<canvas ref={canvasRef} />
		</div>
	);
}
