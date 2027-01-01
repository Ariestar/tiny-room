"use client";

import { useTheme } from "next-themes";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import { adaptTheme, FALLBACK, hexOf, monthDay, YEAR_THEME, yearOf } from "@/lib/river/theme";
import { ArticleNode } from "./article-node";
import {
	type Camera,
	getSceneCanvas,
	getViewRect,
	loadRiverImage,
	projectPoint,
	type RenderMode,
	riverPoint,
} from "./photo-scene";

interface Post {
	slug: string;
	title: string;
	permalink: string;
	created?: string;
	tags: string[];
}

interface Props {
	posts: Post[];
}

const DEFAULT_CAMERA: Camera = { x: 0.55, y: 0.52, zoom: 1 };
const Z_MAX = 2.8;
const FOCUS_DURATION = 950;

function clamp(v: number, lo: number, hi: number) {
	return Math.max(lo, Math.min(hi, v));
}

function notePoint(index: number, count: number) {
	const t = count <= 1 ? 0.5 : index / (count - 1);
	const p = riverPoint(t);
	const width = 0.022 + t * 0.095;
	const lat = [-0.62, 0.28, -0.08, 0.62, -0.34, 0.12][index % 6];
	return { u: p.u + p.nu * width * lat, v: p.v + p.nv * width * lat };
}

function drawMarker(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	core: string,
	foam: string,
	dark: boolean,
	near: boolean,
	pulse: boolean,
) {
	if (near) {
		ctx.fillStyle = core;
		for (let d = 0; d < 12; d++) {
			const a = (d / 12) * Math.PI * 2;
			const r = 12 + (d % 2) * 2;
			ctx.globalAlpha = pulse ? 0.75 : 0.38;
			ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2);
		}
		ctx.globalAlpha = 1;
	}
	const half = near ? 4 : 2;
	ctx.fillStyle = dark ? "#06121d" : "#17303c";
	ctx.fillRect(
		Math.round(x - half - 1),
		Math.round(y - half - 1),
		Math.round(half * 2 + 2),
		Math.round(half * 2 + 2),
	);
	ctx.fillStyle = pulse || !near ? foam : core;
	ctx.fillRect(
		Math.round(x - half),
		Math.round(y - half),
		Math.round(half * 2),
		Math.round(half * 2),
	);
	if (near) {
		ctx.fillStyle = core;
		ctx.fillRect(Math.round(x - half), Math.round(y - half), Math.max(1, Math.round(half)), 1);
		ctx.fillRect(Math.round(x - half), Math.round(y - half), 1, Math.max(1, Math.round(half)));
	}
}

export function RiverScroll({ posts: rawPosts }: Props) {
	const { resolvedTheme } = useTheme();
	const hotkeys = useHotkeysOptional();
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const dark = mounted ? resolvedTheme !== "light" : true;

	const posts = useMemo(
		() =>
			[...rawPosts].sort((a, b) => {
				const da = a.created ? new Date(a.created).getTime() : 0;
				const db = b.created ? new Date(b.created).getTime() : 0;
				return da - db;
			}),
		[rawPosts],
	);

	const canvasRef = useRef<HTMLCanvasElement>(null);
	const nodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
	const isDraggingRef = useRef(false);
	const drag = useRef({ active: false, x: 0, y: 0, scrub: 0 });
	const wheelAccum = useRef(0);
	const selectedRef = useRef(posts.length - 1);
	const camTarget = useRef<Camera>({ ...DEFAULT_CAMERA });
	const camCur = useRef<Camera>({ ...DEFAULT_CAMERA });
	const sceneRef = useRef<{ image: HTMLImageElement | null }>({ image: null });
	const modeTouched = useRef(false);
	const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const [image, setImage] = useState<HTMLImageElement | null>(null);
	const [loadError, setLoadError] = useState(false);
	const [mode, setMode] = useState<RenderMode>("ascii");
	const [entered, setEntered] = useState(false);
	const [igniting, setIgniting] = useState(false);
	const [labelsOn, setLabelsOn] = useState(false);
	const [nearestIndex, setNearestIndex] = useState(posts.length - 1);
	const [focusYear, setFocusYear] = useState<string | null>(null);
	const [zoomHud, setZoomHud] = useState("1.0×");

	useEffect(() => {
		if (!mounted || modeTouched.current) return;
		setMode(dark ? "ascii" : "pixel");
	}, [dark, mounted]);

	const toggleMode = useCallback(() => {
		modeTouched.current = true;
		setMode((v) => (v === "ascii" ? "pixel" : "ascii"));
	}, []);

	const stageDark = dark || mode === "ascii";
	const nearestPost = posts[nearestIndex];
	const note = {
		year: yearOf(nearestPost?.created),
		date: monthDay(nearestPost?.created),
		title: nearestPost?.title ?? "",
		tags: nearestPost?.tags ?? [],
	};
	const activeYear = note.year;
	const yearMarks = useMemo(() => {
		const marks: { year: string; index: number }[] = [];
		let prev = "";
		posts.forEach((p, i) => {
			const y = yearOf(p.created);
			if (y !== prev) {
				marks.push({ year: y, index: i });
				prev = y;
			}
		});
		return marks;
	}, [posts]);
	const years = useMemo(() => [...new Set(posts.map((p) => yearOf(p.created)))], [posts]);
	const progress = posts.length ? (nearestIndex + 1) / posts.length : 0;
	const selectedTheme = adaptTheme(YEAR_THEME[activeYear] ?? FALLBACK, stageDark);
	const litHex = hexOf(selectedTheme.lit);

	selectedRef.current = nearestIndex;
	sceneRef.current.image = image;

	useEffect(() => {
		const raf = requestAnimationFrame(() => setEntered(true));
		return () => {
			cancelAnimationFrame(raf);
			if (focusTimer.current) clearTimeout(focusTimer.current);
		};
	}, []);

	useEffect(() => {
		let alive = true;
		loadRiverImage()
			.then((img) => {
				if (alive) setImage(img);
			})
			.catch(() => {
				if (alive) setLoadError(true);
			});
		return () => {
			alive = false;
		};
	}, []);

	useEffect(() => {
		const onToggle = () => setLabelsOn((v) => !v);
		window.addEventListener("river:toggle-labels", onToggle as EventListener);
		return () => window.removeEventListener("river:toggle-labels", onToggle as EventListener);
	}, []);

	const selectIndex = useCallback(
		(index: number, options?: { focus?: boolean }) => {
			if (!posts.length) return;
			const i = clamp(index, 0, posts.length - 1);
			selectedRef.current = i;
			setNearestIndex(i);
			const post = posts[i];
			const y = yearOf(post?.created);
			if (options?.focus !== false) {
				setFocusYear(y);
				if (focusTimer.current) clearTimeout(focusTimer.current);
				focusTimer.current = setTimeout(() => setFocusYear(null), FOCUS_DURATION);
			}
			if (camTarget.current.zoom > 1.05) {
				const p = notePoint(i, posts.length);
				camTarget.current = { ...camTarget.current, x: p.u, y: p.v };
			}
		},
		[posts],
	);

	const stepNote = useCallback(
		(dir: number) => {
			selectIndex(selectedRef.current + dir);
		},
		[selectIndex],
	);

	const fitAll = useCallback(() => {
		camTarget.current = { ...DEFAULT_CAMERA };
	}, []);

	const zoomBy = useCallback((factor: number) => {
		camTarget.current = {
			...camTarget.current,
			zoom: clamp(camTarget.current.zoom * factor, 1, Z_MAX),
		};
	}, []);

	const fitYear = useCallback(
		(year?: string) => {
			if (!posts.length) return;
			const y = year || yearOf(posts[selectedRef.current]?.created);
			let lo = -1;
			let hi = -1;
			for (let i = 0; i < posts.length; i++) {
				if (yearOf(posts[i].created) === y) {
					if (lo < 0) lo = i;
					hi = i;
				}
			}
			if (lo < 0) return;
			const pts = [] as { u: number; v: number }[];
			for (let i = lo; i <= hi; i++) pts.push(notePoint(i, posts.length));
			const minU = Math.min(...pts.map((p) => p.u));
			const maxU = Math.max(...pts.map((p) => p.u));
			const minV = Math.min(...pts.map((p) => p.v));
			const maxV = Math.max(...pts.map((p) => p.v));
			const img = sceneRef.current.image;
			const aspect = window.innerWidth / window.innerHeight;
			const imgAspect = img ? img.width / img.height : 1.6;
			const base = getViewRect(aspect, imgAspect, { x: 0.5, y: 0.5, zoom: 1 });
			const need = Math.min(
				base.vw / Math.max(0.12, maxU - minU + 0.16),
				base.vh / Math.max(0.1, maxV - minV + 0.12),
			);
			camTarget.current = {
				x: (minU + maxU) / 2,
				y: (minV + maxV) / 2,
				zoom: clamp(need, 1, 1.75),
			};
			selectIndex(hi);
		},
		[posts, selectIndex],
	);

	const handleIgnite = useCallback(
		(index: number, permalink: string) => {
			if (igniting) return;
			setIgniting(true);
			selectIndex(index, { focus: false });
			setTimeout(() => {
				window.location.href = permalink;
			}, 620);
		},
		[igniting, selectIndex],
	);

	useEffect(() => {
		const canvas = canvasRef.current;
		const img = image;
		if (!canvas || !img) return;
		const ctx = canvas.getContext("2d", { alpha: false });
		if (!ctx) return;

		const scene = getSceneCanvas(img, stageDark, mode);
		const imgAspect = img.width / img.height;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
		const noteUV = posts.map((_, i) => notePoint(i, posts.length));
		const motes = Array.from({ length: 42 }, (_, i) => ({
			t: (i * 0.618 + 0.11) % 1,
			lat: (((i * 37) % 19) / 19 - 0.5) * 1.55,
			speed: 0.008 + ((i * 13) % 9) * 0.0016,
			phase: i * 1.73,
			glyph: "~-=.".charAt(i % 4),
		}));

		let W = 0;
		let H = 0;
		let dpr = 1;
		let raf = 0;
		let last = performance.now();
		let time = 0;
		let hud = "";
		let dragScrub = 0;

		const resize = () => {
			W = window.innerWidth;
			H = window.innerHeight;
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.floor(W * dpr);
			canvas.height = Math.floor(H * dpr);
			canvas.style.width = `${W}px`;
			canvas.style.height = `${H}px`;
		};
		resize();

		const draw = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (!reduced) time += dt;
			const follow = 1 - Math.exp(-dt * 9);
			if (reduced) {
				camCur.current = { ...camTarget.current };
			} else {
				camCur.current.x += (camTarget.current.x - camCur.current.x) * follow;
				camCur.current.y += (camTarget.current.y - camCur.current.y) * follow;
				camCur.current.zoom += (camTarget.current.zoom - camCur.current.zoom) * follow;
			}
			const zoom = camCur.current.zoom;
			const nextHud = `${zoom.toFixed(1)}×`;
			if (nextHud !== hud) {
				hud = nextHud;
				setZoomHud(nextHud);
			}
			const view = getViewRect(W / H, imgAspect, camCur.current);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.imageSmoothingEnabled = false;
			ctx.fillStyle = stageDark ? "#06121d" : "#f4efe3";
			ctx.fillRect(0, 0, W, H);
			ctx.drawImage(
				scene,
				view.u0 * scene.width,
				view.v0 * scene.height,
				view.vw * scene.width,
				view.vh * scene.height,
				0,
				0,
				W,
				H,
			);

			// Drifting light on the canal: glyphs in ASCII mode, pixel glints in pixel mode.
			for (let i = 0; i < motes.length; i++) {
				const m = motes[i];
				const t = (m.t + time * m.speed * 6) % 1;
				const p = riverPoint(t);
				const width = 0.024 + t * 0.11;
				const u = p.u + p.nu * width * m.lat;
				const v = p.v + p.nv * width * m.lat;
				const s = projectPoint(u, v, view, W, H);
				if (!s.visible) continue;
				const twinkle = 0.5 + 0.5 * Math.sin(time * 1.9 + m.phase);
				if (mode === "ascii") {
					ctx.font = `11px "JetBrains Mono", ui-monospace, monospace`;
					ctx.textAlign = "center";
					ctx.textBaseline = "middle";
					ctx.fillStyle = stageDark
						? `rgba(160,222,207,${(0.22 + twinkle * 0.48).toFixed(2)})`
						: `rgba(34,105,103,${(0.24 + twinkle * 0.44).toFixed(2)})`;
					ctx.fillText(m.glyph, s.x, s.y);
				} else {
					ctx.fillStyle = stageDark
						? `rgba(255,230,170,${(0.25 + twinkle * 0.55).toFixed(2)})`
						: `rgba(255,255,255,${(0.35 + twinkle * 0.5).toFixed(2)})`;
					ctx.fillRect(Math.round(s.x), Math.round(s.y), twinkle > 0.55 ? 3 : 2, 2);
				}
			}

			const pulseFrame = Math.sin(time * 2.2) > 0.15;
			for (let i = 0; i < posts.length; i++) {
				const uv = noteUV[i];
				const s = projectPoint(uv.u, uv.v, view, W, H);
				if (!s.visible) continue;
				const th = adaptTheme(YEAR_THEME[yearOf(posts[i].created)] ?? FALLBACK, stageDark);
				drawMarker(
					ctx,
					s.x,
					s.y,
					hexOf(th.lit),
					hexOf(th.foam),
					stageDark,
					i === selectedRef.current,
					Math.sin(time * 2.1 + i * 0.7) > 0.15 || pulseFrame,
				);
			}

			const nodes = nodeRefs.current;
			for (let i = 0; i < noteUV.length; i++) {
				const el = nodes[i];
				if (!el) continue;
				const s = projectPoint(noteUV[i].u, noteUV[i].v, view, W, H);
				el.style.opacity = s.visible ? "1" : "0";
				el.style.pointerEvents = s.visible ? "auto" : "none";
				el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) translate(-50%, -50%)`;
			}
			raf = requestAnimationFrame(draw);
		};
		raf = requestAnimationFrame(draw);

		const onWheel = (e: WheelEvent) => {
			if (hotkeys?.open) return;
			e.preventDefault();
			e.stopPropagation();
			let dy = e.deltaY;
			if (e.deltaMode === 1) dy *= 16;
			else if (e.deltaMode === 2) dy *= H;
			if (e.ctrlKey || e.metaKey) {
				zoomBy(Math.exp(-dy * 0.0018));
				return;
			}
			wheelAccum.current += dy;
			if (Math.abs(wheelAccum.current) > 42) {
				const dir = wheelAccum.current > 0 ? 1 : -1;
				wheelAccum.current = 0;
				stepNote(dir);
			}
		};

		const onDown = (e: PointerEvent) => {
			const target = e.target as HTMLElement | null;
			if (target?.closest?.("[data-river-ui], .site-chrome")) return;
			if (e.button !== 0) return;
			drag.current = { active: true, x: e.clientX, y: e.clientY, scrub: 0 };
			dragScrub = 0;
			isDraggingRef.current = false;
		};

		const onMove = (e: PointerEvent) => {
			if (!drag.current.active) return;
			const dx = e.clientX - drag.current.x;
			const dy = e.clientY - drag.current.y;
			drag.current.x = e.clientX;
			drag.current.y = e.clientY;
			if (!drag.current.active) return;
			if (Math.abs(dx) + Math.abs(dy) > 2) isDraggingRef.current = true;
			const view = getViewRect(W / H, imgAspect, camCur.current);
			const canPan = view.vw < 0.999 || view.vh < 0.999;
			if (canPan) {
				const nx = camTarget.current.x - (dx / W) * view.vw;
				const ny = camTarget.current.y - (dy / H) * view.vh;
				camTarget.current = {
					...camTarget.current,
					x: clamp(nx, view.vw / 2, 1 - view.vw / 2),
					y: clamp(ny, view.vh / 2, 1 - view.vh / 2),
				};
			} else {
				dragScrub += dx;
				if (Math.abs(dragScrub) > 48) {
					stepNote(dragScrub > 0 ? -1 : 1);
					dragScrub = 0;
				}
			}
		};

		const onUp = () => {
			drag.current.active = false;
			requestAnimationFrame(() => {
				isDraggingRef.current = false;
			});
		};

		const onKey = (e: KeyboardEvent) => {
			if (hotkeys?.open) return;
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
			if (e.key === "ArrowUp" || e.key === "=" || e.key === "+") {
				e.preventDefault();
				zoomBy(1.12);
			} else if (e.key === "ArrowDown" || e.key === "-" || e.key === "_") {
				e.preventDefault();
				zoomBy(1 / 1.12);
			} else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
				e.preventDefault();
				stepNote(e.key === "ArrowRight" ? 1 : -1);
			} else if (e.key === "Home") {
				e.preventDefault();
				selectIndex(0);
			} else if (e.key === "End") {
				e.preventDefault();
				selectIndex(posts.length - 1);
			} else if (e.key === "0" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				camTarget.current = { ...DEFAULT_CAMERA };
			} else if (e.key === "1" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				fitAll();
			} else if (e.key === "2" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				fitYear();
			} else if ((e.key === "l" || e.key === "L") && !e.ctrlKey && !e.metaKey && !e.altKey) {
				e.preventDefault();
				setLabelsOn((v) => !v);
			} else if ((e.key === "m" || e.key === "M") && !e.ctrlKey && !e.metaKey && !e.altKey) {
				e.preventDefault();
				setMode((v) => {
					modeTouched.current = true;
					return v === "ascii" ? "pixel" : "ascii";
				});
			}
		};

		window.addEventListener("resize", resize);
		window.addEventListener("wheel", onWheel, { passive: false });
		window.addEventListener("pointerdown", onDown);
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
		window.addEventListener("keydown", onKey);

		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", resize);
			window.removeEventListener("wheel", onWheel);
			window.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			window.removeEventListener("keydown", onKey);
		};
	}, [
		stageDark,
		fitAll,
		fitYear,
		hotkeys?.open,
		image,
		mode,
		posts,
		selectIndex,
		stepNote,
		zoomBy,
	]);

	const yearBtnStyle = (y: string) => {
		const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, stageDark).lit);
		const on = focusYear !== null ? y === focusYear : y === activeYear;
		return on
			? { color: c, barWidth: 20, barBg: c }
			: {
					color: stageDark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.48)",
					barWidth: 10,
					barBg: stageDark ? "rgba(255,255,255,0.22)" : "rgba(28,25,23,0.2)",
				};
	};

	return (
		<div
			className={`river-stage river-flow relative h-dvh w-screen overflow-hidden transition-opacity duration-700 ${
				entered ? "opacity-100" : "opacity-0"
			} ${igniting ? "river-igniting" : ""} ${stageDark ? "river-stage-dark" : "river-stage-light"} ${
				mode === "ascii" ? "river-mode-ascii" : "river-mode-pixel"
			}`}
			data-tone={stageDark ? "dark" : "auto"}
			style={{ background: stageDark ? "#06121d" : "#f4efe3" }}
		>
			<canvas ref={canvasRef} className="absolute inset-0" />
			<div className="river-vignette pointer-events-none absolute inset-0 z-[5]" />
			<div className="river-grain pointer-events-none absolute inset-0 z-[6] opacity-[0.08]" />

			<div className={`transition-opacity duration-700 ${entered ? "opacity-100" : "opacity-0"}`}>
				<SiteNav
					active="river"
					actions={
						<span className="site-nav-tools" data-river-ui>
							<span className="site-nav-tools-readout">{zoomHud}</span>
							<i aria-hidden="true" />
							<button type="button" data-river-ui onClick={toggleMode} title="切换渲染 M">
								{mode === "ascii" ? "字符" : "像素"}
							</button>
							<i aria-hidden="true" />
							<button
								type="button"
								data-river-ui
								onClick={() => setLabelsOn((v) => !v)}
								className={labelsOn ? "is-on" : undefined}
								title="标题 L"
							>
								Aa
							</button>
							<i aria-hidden="true" />
							<button type="button" data-river-ui onClick={() => fitAll()} title="全部 1">
								全部
							</button>
							<i aria-hidden="true" />
							<button type="button" data-river-ui onClick={() => fitYear()} title="年份 2">
								年
							</button>
						</span>
					}
				/>
			</div>

			{loadError && (
				<div className="river-error" role="alert">
					<p>河面底图没有加载出来。</p>
					<button type="button" onClick={() => window.location.reload()}>
						重新加载
					</button>
				</div>
			)}

			<div
				data-river-ui
				className={`year-rail absolute right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end gap-4 transition-all duration-700 md:flex ${
					entered ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"
				}`}
			>
				{years.map((y) => {
					const s = yearBtnStyle(y);
					const focusClass =
						focusYear !== null ? (y === focusYear ? "year-rail-focus" : "year-rail-dim") : "";
					return (
						<button
							key={y}
							type="button"
							onClick={() => fitYear(y)}
							className={`year-rail-item group relative flex items-center gap-2 font-mono text-[12px] tracking-[0.22em] ${focusClass}`}
							style={{ color: s.color }}
						>
							<span
								data-bar
								className="inline-block h-px transition-all duration-300"
								style={{ width: s.barWidth, background: s.barBg }}
							/>
							<span data-label>{y}</span>
						</button>
					);
				})}
			</div>

			{nearestPost && (
				<div
					data-river-ui
					className={`pointer-events-none absolute bottom-24 left-6 z-20 max-w-[300px] transition-all duration-500 md:bottom-28 md:left-8 ${
						entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
					}`}
				>
					<div
						className="note-card river-note-card"
						style={{ "--note-accent": litHex } as CSSProperties}
					>
						<div className="river-note-meta">
							<span className="river-note-year">{note.year}</span>
							<span className="river-note-slash">/</span>
							<span>{note.date}</span>
						</div>
						<div className="river-note-title">{note.title}</div>
						<div className="river-note-tags">
							{note.tags.slice(0, 3).map((tag) => (
								<span key={tag}>{tag}</span>
							))}
						</div>
					</div>
				</div>
			)}

			<div
				data-river-ui
				className={`river-timeline absolute inset-x-0 bottom-0 z-20 px-6 pb-5 transition-all duration-700 ${
					entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
				}`}
			>
				<div className="river-timeline-inner">
					<div className="river-timeline-track" aria-hidden="true" />
					<div
						className="river-timeline-fill"
						style={{ width: `${Math.max(1, progress * 100)}%`, background: litHex }}
					/>
					{yearMarks.map((m) => {
						const left = ((m.index + 0.5) / Math.max(posts.length, 1)) * 100;
						const c = hexOf(adaptTheme(YEAR_THEME[m.year] ?? FALLBACK, stageDark).lit);
						return (
							<div
								key={m.year}
								data-on={m.year === activeYear}
								className="river-year-tick"
								style={{ left: `${left}%`, "--tick": c } as CSSProperties}
							/>
						);
					})}
					{posts.map((post, i) => {
						const left = ((i + 0.5) / Math.max(posts.length, 1)) * 100;
						const c = hexOf(
							adaptTheme(YEAR_THEME[yearOf(post.created)] ?? FALLBACK, stageDark).lit,
						);
						return (
							<button
								key={post.slug}
								type="button"
								title={post.title}
								onClick={() => selectIndex(i)}
								data-on={i === nearestIndex}
								className="river-timeline-dot"
								style={{ left: `${left}%`, "--dot": c } as CSSProperties}
								aria-label={post.title}
							/>
						);
					})}
				</div>
			</div>

			<div
				className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-500 ${
					igniting ? "opacity-100" : "opacity-0"
				}`}
				style={{ background: stageDark ? litHex : "#f4ebe0" }}
			/>

			{posts.map((post, i) => (
				<ArticleNode
					key={post.slug}
					post={post}
					index={i}
					isDraggingRef={isDraggingRef}
					onIgnite={handleIgnite}
					labelsOn={labelsOn}
					ref={(el: HTMLButtonElement | null) => {
						nodeRefs.current[i] = el;
					}}
				/>
			))}
		</div>
	);
}
