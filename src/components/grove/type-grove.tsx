"use client";

import { Dices, Link2, Maximize2, Wind } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import { supportsHtmlInCanvas } from "@/components/blog/canvas-stage";
import { type PointerState, TypeCurrent, TypeField } from "./pieces";
import { generateTree, growthProgress, normalizeSeed, swayPoint } from "./tree";

const PIECES = {
	grove: { cn: "字林", en: "Type Grove", verb: "微风" },
	current: { cn: "字流", en: "Type Current", verb: "流动" },
	field: { cn: "字阵", en: "Type Field", verb: "荡漾" },
} as const;
type PieceMode = keyof typeof PIECES;
const MODES = Object.keys(PIECES) as PieceMode[];

interface PaintContext extends CanvasRenderingContext2D {
	drawElementImage?(element: Element, x: number, y: number): void;
}

function clamp01(n: number) {
	return Math.max(0, Math.min(1, n));
}

function readColor(root: HTMLElement, token: string, fallback: string) {
	return getComputedStyle(root).getPropertyValue(token).trim() || fallback;
}

export function TypeGrove({ standalone = false }: { standalone?: boolean }) {
	const { resolvedTheme } = useTheme();
	const rootRef = useRef<HTMLElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const layerRef = useRef<HTMLDivElement>(null);
	const pointer = useRef<PointerState>({ active: false, x: 0.5, y: 0.5 });
	const breezeRef = useRef(true);
	const [seed, setSeed] = useState(416);
	const [mode, setMode] = useState<PieceMode>("grove");
	const [breeze, setBreeze] = useState(true);
	const [copied, setCopied] = useState<"idle" | "copied" | "manual">("idle");
	const [renderer, setRenderer] = useState<"html" | "2d" | null>(null);
	const [ready, setReady] = useState(false);

	useEffect(() => {
		const match = /(?:^|[#&])seed=(\d+)/.exec(location.hash);
		if (match) setSeed(normalizeSeed(Number(match[1])));
		const piece = /(?:^|[#&])piece=([a-z]+)/.exec(location.hash)?.[1];
		if (piece && MODES.includes(piece as PieceMode)) setMode(piece as PieceMode);
		setReady(true);
	}, []);

	useEffect(() => {
		breezeRef.current = breeze;
	}, [breeze]);

	useEffect(() => {
		if (!ready) return;
		if (standalone) {
			window.history.replaceState(
				null,
				"",
				`${location.pathname}${location.search}#seed=${seed}&piece=${mode}`,
			);
		}
		setCopied("idle");
	}, [seed, mode, standalone, ready]);

	const replant = useCallback(() => {
		setSeed((previous) => {
			let next = previous;
			while (next === previous) next = 1 + Math.floor(Math.random() * 99999);
			return next;
		});
	}, []);

	const copySeed = useCallback(async () => {
		const link = `${location.origin}/grove#seed=${seed}&piece=${mode}`;
		try {
			await navigator.clipboard.writeText(link);
			setCopied("copied");
		} catch {
			setCopied("manual");
		}
	}, [seed, mode]);

	useEffect(() => {
		if (copied !== "copied") return;
		const timer = window.setTimeout(() => setCopied("idle"), 2000);
		return () => window.clearTimeout(timer);
	}, [copied]);

	useEffect(() => {
		const canvas = canvasRef.current;
		const layer = layerRef.current;
		const root = rootRef.current;
		const theme = resolvedTheme;
		if (!canvas || !layer || !root || !ready || !theme) return;
		canvas.dataset.theme = theme;
		const tree = generateTree(seed);
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const native = supportsHtmlInCanvas();
		if (native) canvas.setAttribute("content", "drawable");
		const ctx = canvas.getContext("2d") as PaintContext | null;
		if (!ctx) return;
		const ink = readColor(root, "--ink", "#193347");
		const darkRoom = theme === "dark";
		const artEmber = darkRoom ? "#f1b36c" : "#b25a34";
		const useHtml = native && typeof ctx.drawElementImage === "function";
		canvas.dataset.renderer = useHtml ? "html" : "2d";
		setRenderer(useHtml ? "html" : "2d");

		if (mode !== "grove") {
			canvas.dataset.renderer = mode === "current" && useHtml ? "html" : "2d";
			setRenderer(mode === "current" && useHtml ? "html" : "2d");
			let width = 1;
			let height = 1;
			let dpr = 1;
			let raf = 0;
			let visible = true;
			const serifStack = readColor(root, "--font-serif", '"Noto Serif SC", serif');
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
			if (mode === "field") {
				layer.replaceChildren();
				const engine = new TypeField(seed, ink, artEmber, reduced, serifStack);
				const paint = (now: number) => {
					ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
					engine.frame(ctx, now, breezeRef.current, pointer.current);
				};
				resize();
				engine.resize(width, height);
				const resizeObserver = new ResizeObserver(() => {
					resize();
					engine.resize(width, height);
					if (reduced) paint(performance.now());
				});
				resizeObserver.observe(canvas);
				if (reduced) {
					paint(performance.now());
					return () => resizeObserver.disconnect();
				}
				const intersection = new IntersectionObserver(
					(entries) => {
						visible = entries.some((entry) => entry.isIntersecting);
					},
					{ rootMargin: "120px" },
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
			}

			const engine = new TypeCurrent(seed, ink, artEmber, reduced);
			const elements: HTMLSpanElement[] = [];
			const buildLeaves = () => {
				layer.replaceChildren();
				elements.length = 0;
				if (!useHtml) return;
				for (const glyph of engine.glyphs) {
					const el = document.createElement("span");
					el.className = "grove-leaf";
					el.textContent = glyph.char;
					el.setAttribute("drawable", "");
					el.style.color = glyph.tone === "ember" ? artEmber : ink;
					el.style.opacity = glyph.tone === "soft" ? "0.64" : "1";
					el.style.fontFamily = glyph.hand
						? 'var(--letter), "LXGW WenKai", serif'
						: 'var(--font-serif), "Noto Serif SC", serif';
					el.style.fontWeight = glyph.hand ? "400" : "600";
					el.style.lineHeight = "1";
					layer.appendChild(el);
					elements.push(el);
				}
			};
			const sizeLeaves = () => {
				for (let i = 0; i < elements.length; i++) {
					const box = engine.glyphs[i]?.box ?? 20;
					elements[i].style.width = `${box}px`;
					elements[i].style.height = `${box}px`;
					elements[i].style.fontSize = `${Math.round(box * 0.78)}px`;
				}
			};
			const paint = (now: number) => {
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				engine.frame(ctx, now, breezeRef.current, pointer.current);
				for (let i = 0; i < engine.glyphs.length; i++) {
					const glyph = engine.glyphs[i];
					const rotation = ((glyph.rotation % 50) * Math.PI) / 180;
					if (useHtml && elements[i]) {
						elements[i].style.transform =
							`rotate(${(((glyph.rotation + 540) % 60) - 30).toFixed(1)}deg)`;
						try {
							ctx.drawElementImage?.(elements[i], glyph.x - glyph.box / 2, glyph.y - glyph.box / 2);
						} catch (error) {
							if (!(error instanceof DOMException)) throw error;
						}
						continue;
					}
					ctx.save();
					ctx.translate(glyph.x, glyph.y);
					ctx.rotate(rotation);
					ctx.globalAlpha = glyph.tone === "soft" ? 0.64 : 1;
					ctx.fillStyle = glyph.tone === "ember" ? artEmber : ink;
					ctx.font = `${glyph.hand ? "400" : "600"} ${Math.round(glyph.box * 0.7)}px ${glyph.hand ? '"LXGW WenKai", serif' : serifStack}`;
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
			const resizeObserver = new ResizeObserver(() => {
				resize();
				engine.resize(width, height, dpr);
				sizeLeaves();
				if (reduced) paint(performance.now());
			});
			resizeObserver.observe(canvas);
			if (reduced) {
				paint(performance.now());
				return () => resizeObserver.disconnect();
			}
			const intersection = new IntersectionObserver(
				(entries) => {
					visible = entries.some((entry) => entry.isIntersecting);
				},
				{ rootMargin: "120px" },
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
				layer.replaceChildren();
			};
		}

		const leafEls: HTMLSpanElement[] = [];
		let width = 0;
		let height = 0;
		let dpr = 1;
		let unit = 1;
		let cx = 0;
		let cy = 0;

		if (useHtml) {
			layer.replaceChildren();
			for (const leaf of tree.leaves) {
				const el = document.createElement("span");
				el.className = "grove-leaf";
				el.textContent = leaf.char;
				el.setAttribute("drawable", "");
				el.style.color = leaf.tone === "ember" ? artEmber : ink;
				el.style.opacity = leaf.tone === "soft" ? "0.64" : "1";
				el.style.fontFamily = leaf.hand
					? 'var(--letter), "LXGW WenKai", serif'
					: 'var(--font-serif), "Noto Serif SC", serif';
				el.style.fontWeight = leaf.hand ? "400" : "600";
				el.style.transform = `rotate(${(((leaf.phase * 57.2958) % 38) - 19).toFixed(1)}deg)`;
				layer.appendChild(el);
				leafEls.push(el);
			}
		} else {
			layer.replaceChildren();
		}

		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			const nextWidth = Math.max(1, Math.round(rect.width));
			const nextHeight = Math.max(1, Math.round(rect.height));
			const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
			if (nextWidth === width && nextHeight === height && nextDpr === dpr) return;
			width = nextWidth;
			height = nextHeight;
			dpr = nextDpr;
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			unit = Math.min((width * 0.84) / 94, (height * 0.86) / (tree.height * 1.08));
			cx = width / 2;
			cy = height * 0.93;
			for (let i = 0; i < leafEls.length; i++) {
				const leaf = tree.leaves[i];
				const box = Math.max(12, Math.round(leaf.size * unit));
				leafEls[i].style.width = `${box}px`;
				leafEls[i].style.height = `${box}px`;
				leafEls[i].style.fontSize = `${Math.round(box * 0.82)}px`;
				leafEls[i].style.lineHeight = "1";
			}
		};

		const project = (point: { x: number; y: number }, time: number, force: number) => {
			const moved = swayPoint(point, time, force, seed * 0.011);
			return [cx + moved.x * unit, cy + moved.y * unit] as const;
		};

		const draw = (growth: number, time: number, force: number) => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, width, height);
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			ctx.strokeStyle = ink;
			ctx.fillStyle = ink;

			// A quiet risograph sun behind the crown anchors the upward-growing drawing.
			const sunX = cx + width * 0.075;
			const sunY = cy - tree.height * unit * 0.64;
			const sunRadius = Math.min(width, height) * 0.19;
			const glow = ctx.createRadialGradient(
				sunX - sunRadius * 0.22,
				sunY - sunRadius * 0.26,
				sunRadius * 0.06,
				sunX,
				sunY,
				sunRadius,
			);
			glow.addColorStop(0, `rgba(243, 158, 93, ${darkRoom ? 0.36 : 0.2})`);
			glow.addColorStop(1, `rgba(201, 88, 52, ${darkRoom ? 0.1 : 0.07})`);
			ctx.globalAlpha = 1;
			ctx.fillStyle = glow;
			ctx.beginPath();
			ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = darkRoom ? 0.3 : 0.22;
			ctx.strokeStyle = artEmber;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(sunX, sunY, sunRadius + 8, 0, Math.PI * 2);
			ctx.stroke();
			ctx.globalAlpha = 1;
			ctx.strokeStyle = ink;
			ctx.fillStyle = ink;

			// A small registration line under the root: enough to ground the drawing, not a pot.
			ctx.globalAlpha = 0.26;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(cx - 22, cy + 2);
			ctx.lineTo(cx + 22, cy + 2);
			ctx.stroke();

			for (const branch of tree.branches) {
				if (growth < branch.born) continue;
				const progress = growthProgress(branch, growth);
				if (progress <= 0) continue;
				const segments = branch.points.length - 1;
				const visible = progress * segments;
				ctx.beginPath();
				const first = project(branch.points[0], time, force);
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
					const p = project(partial, time, force);
					ctx.lineTo(p[0], p[1]);
				}
				const widthAt = branch.widthStart + (branch.widthEnd - branch.widthStart) * progress;
				ctx.lineWidth = Math.max(0.72, widthAt * unit * 0.66);
				ctx.globalAlpha = branch.depth >= 4 ? 0.92 : branch.depth >= 2 ? 0.78 : 0.58;
				ctx.stroke();
			}

			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			for (let i = 0; i < tree.leaves.length; i++) {
				const leaf = tree.leaves[i];
				if (growth < leaf.born) continue;
				const fade = clamp01((growth - leaf.born) / 0.07);
				if (fade <= 0) continue;
				const sway = swayPoint(
					{ x: leaf.x, y: leaf.y },
					time + leaf.phase * 0.12,
					force,
					seed * 0.011,
				);
				const x = cx + sway.x * unit;
				const y = cy + sway.y * unit;
				if (useHtml && leafEls[i]) {
					ctx.globalAlpha = fade;
					const leafBox = Math.max(12, Math.round(leaf.size * unit));
					ctx.drawElementImage?.(leafEls[i], x - leafBox / 2, y - leafBox / 2);
					continue;
				}
				const box = Math.max(12, Math.round(leaf.size * unit));
				ctx.globalAlpha = fade * (leaf.tone === "soft" ? 0.64 : 1);
				ctx.fillStyle = leaf.tone === "ember" ? artEmber : ink;
				ctx.font = leaf.hand
					? `400 ${Math.round(box * 0.82)}px "LXGW WenKai", "Noto Serif SC", serif`
					: `600 ${Math.round(box * 0.82)}px "Noto Serif SC", serif`;
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate((((leaf.phase * 57.2958) % 38) - 19) * (Math.PI / 180));
				ctx.fillText(leaf.char, 0, 0);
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

		let raf = 0;
		let startAt = performance.now();
		let lastFrame = startAt;
		let wind = 0;
		let visible = true;
		const intersection = new IntersectionObserver(
			(entries) => {
				visible = entries.some((entry) => entry.isIntersecting);
			},
			{ rootMargin: "120px" },
		);
		intersection.observe(canvas);

		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			if (!visible) return;
			const dt = Math.min(0.05, (now - lastFrame) / 1000);
			lastFrame = now;
			const time = now / 1000;
			const target = breezeRef.current
				? pointer.current.active
					? (pointer.current.x - 0.5) * 2.8 + 0.16
					: 0.32 + Math.sin(time * 0.37) * 0.14
				: 0;
			wind += (target - wind) * (1 - Math.exp(-dt * 4.5));
			const raw = clamp01((now - startAt) / 4600);
			const growth = 1 - (1 - raw) ** 1.7;
			draw(growth, time, wind);
		};

		document.fonts.ready.then(() => {
			if (reduced) {
				draw(1, 0, 0);
				return;
			}
			startAt = performance.now();
			lastFrame = startAt;
			raf = requestAnimationFrame(frame);
		});

		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
			intersection.disconnect();
			layer.replaceChildren();
		};
	}, [seed, mode, resolvedTheme, ready]);

	const updatePointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
		if (event.pointerType === "touch" && event.buttons === 0) return;
		const rect = event.currentTarget.getBoundingClientRect();
		pointer.current = {
			active: true,
			x: clamp01((event.clientX - rect.left) / Math.max(1, rect.width)),
			y: clamp01((event.clientY - rect.top) / Math.max(1, rect.height)),
		};
	};

	return (
		<section
			ref={rootRef}
			className={`type-grove${standalone ? " is-standalone" : ""}`}
			aria-labelledby="grove-title"
		>
			<header className="grove-copy">
				<div className="grove-modes" role="tablist" aria-label="生成实验">
					{MODES.map((item) => (
						<button
							key={item}
							type="button"
							role="tab"
							aria-selected={mode === item}
							onClick={() => setMode(item)}
						>
							{PIECES[item].cn}
						</button>
					))}
				</div>
				<h2 id="grove-title">
					<span>{PIECES[mode].cn}</span>
					<em>{PIECES[mode].en}</em>
				</h2>
				<div className="grove-controls">
					<button type="button" onClick={replant}>
						<Dices size={16} aria-hidden="true" />
						换种子
					</button>
					<button
						type="button"
						aria-pressed={breeze}
						className={breeze ? "is-on" : undefined}
						onClick={() => setBreeze((value) => !value)}
					>
						<Wind size={16} aria-hidden="true" />
						{breeze ? PIECES[mode].verb : "静止"}
					</button>
					<button type="button" onClick={copySeed}>
						<Link2 size={16} aria-hidden="true" />
						{copied === "copied" ? "已复制" : "复制种子"}
					</button>
					<span className="grove-id">No. {String(seed).padStart(4, "0")}</span>
				</div>
				{copied === "manual" && (
					<input
						className="grove-link"
						readOnly
						aria-label="复制这棵树的链接"
						value={`${location.origin}/grove#seed=${seed}&piece=${mode}`}
						onFocus={(event) => event.currentTarget.select()}
					/>
				)}
				{!standalone && (
					<Link className="forward grove-more" href={`/grove#seed=${seed}&piece=${mode}`}>
						全屏 <Maximize2 size={15} aria-hidden="true" />
					</Link>
				)}
			</header>
			<figure className="grove-stage">
				<div className="grove-paper">
					<canvas
						ref={canvasRef}
						className="grove-canvas"
						aria-label={`字林，种子 ${seed}`}
						onPointerMove={updatePointer}
						onPointerDown={updatePointer}
						onPointerLeave={() => {
							pointer.current.active = false;
						}}
						onPointerUp={(event) => {
							if (event.pointerType === "touch") pointer.current.active = false;
						}}
						onPointerCancel={() => {
							pointer.current.active = false;
						}}
					>
						<div ref={layerRef} className="grove-leaves" aria-hidden="true" />
					</canvas>
				</div>
				<figcaption>
					<i className="grove-render-dot" aria-hidden="true" />
					{renderer === "html" ? "HTML-in-Canvas" : "Canvas 2D"}
				</figcaption>
			</figure>
		</section>
	);
}
