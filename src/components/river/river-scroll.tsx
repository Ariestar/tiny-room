"use client";

import { gsap } from "gsap";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { computeFit } from "@/lib/river/fit";
import {
	adaptTheme,
	FALLBACK,
	hexOf,
	lerp3,
	monthDay,
	type RGB,
	type Theme,
	YEAR_THEME,
	yearOf,
} from "@/lib/river/theme";
import { buildCenterline, type Centerline, pointAtArc } from "@/lib/river/world";
import { ArticleNode } from "./article-node";
import { createSamples, drawFrame, type FrameState, type Samples } from "./render";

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

interface Ignite {
	index: number;
	start: number;
}

interface YearMark {
	year: string;
	arc: number;
	index: number;
}

const FOCUS_DURATION = 950;

export function RiverScroll({ posts: rawPosts }: Props) {
	const { resolvedTheme } = useTheme();
	const dark = resolvedTheme !== "light";
	const darkRef = useRef(dark);
	darkRef.current = dark;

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
	const igniteRef = useRef<Ignite | null>(null);
	const fitZoomFloorRef = useRef(0.2);
	const camTweenRef = useRef<gsap.core.Tween | null>(null);
	const stepBurstRef = useRef({ dir: 0, count: 0, lastAt: 0 });
	const goToNoteRef = useRef<(i: number, opts?: { burst?: number }) => void>(() => {});
	const fitAllRef = useRef<() => void>(() => {});
	const fitYearRef = useRef<(year?: string) => void>(() => {});

	const camTarget = useRef(0);
	const camCur = useRef(0);
	const velocity = useRef(0);
	const zoomTargetRef = useRef(1);
	const zoomRef = useRef(1);
	const nearestIndexRef = useRef(posts.length - 1);

	const [entered, setEntered] = useState(false);
	const [igniting, setIgniting] = useState(false);
	const [labelsOn, setLabelsOn] = useState(true);
	const [nearestIndex, setNearestIndex] = useState(posts.length - 1);
	const [activeYear, setActiveYear] = useState(yearOf(posts[posts.length - 1]?.created));
	const [focusYear, setFocusYear] = useState<string | null>(null);
	const [zoomHud, setZoomHud] = useState("1.0×");
	const [progress, setProgress] = useState(0);
	const [lit, setLit] = useState<RGB>(adaptTheme(YEAR_THEME[activeYear] ?? FALLBACK, dark).lit);
	const [note, setNote] = useState({
		year: yearOf(posts[posts.length - 1]?.created),
		date: monthDay(posts[posts.length - 1]?.created),
		title: posts[posts.length - 1]?.title ?? "",
		tags: posts[posts.length - 1]?.tags ?? [],
	});

	const yearMarks = useMemo(() => {
		const marks: YearMark[] = [];
		let prev = "";
		posts.forEach((p, i) => {
			const y = yearOf(p.created);
			if (y !== prev) {
				marks.push({ year: y, arc: 0, index: i });
				prev = y;
			}
		});
		return marks;
	}, [posts]);

	const years = useMemo(() => {
		const s = new Set<string>();
		for (const p of posts) s.add(yearOf(p.created));
		return [...s];
	}, [posts]);

	const hotkeys = useHotkeysOptional();
	const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		const t = requestAnimationFrame(() => setEntered(true));
		return () => {
			cancelAnimationFrame(t);
			if (focusTimer.current) clearTimeout(focusTimer.current);
		};
	}, []);

	useEffect(() => {
		const onToggle = () => setLabelsOn((v) => !v);
		window.addEventListener("river:toggle-labels", onToggle as EventListener);
		return () => window.removeEventListener("river:toggle-labels", onToggle as EventListener);
	}, []);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d", { alpha: false });
		if (!ctx) return;

		const cl: Centerline = buildCenterline();
		const samples: Samples = createSamples();

		const arcs = posts.map((_, i) => {
			const pad = cl.total * 0.12;
			const span = cl.total - pad * 2;
			return pad + ((i + 0.5) / Math.max(posts.length, 1)) * span;
		});
		const yearPts = yearMarks.map((m) => ({ ...m, arc: arcs[m.index] ?? 0 }));
		const yearArcs = yearPts.map((y) => y.arc);

		const yearThemeAt = (arc: number): Theme => {
			if (yearPts.length === 0) return adaptTheme(FALLBACK, darkRef.current);
			let i = 0;
			while (i < yearPts.length - 1 && yearArcs[i + 1] <= arc) i++;
			return adaptTheme(YEAR_THEME[yearPts[i].year] ?? FALLBACK, darkRef.current);
		};

		const killCamTween = () => {
			camTweenRef.current?.kill();
			camTweenRef.current = null;
		};

		const applyFit = (fromIdx: number, toIdx: number, opts?: { setFloor?: boolean }) => {
			velocity.current = 0;
			killCamTween();
			const { z, arc } = computeFit(
				arcs,
				cl,
				fromIdx,
				toIdx,
				window.innerWidth,
				window.innerHeight,
				camTarget.current,
			);
			if (opts?.setFloor || (fromIdx === 0 && toIdx >= arcs.length - 1)) {
				fitZoomFloorRef.current = z;
			}
			camTweenRef.current = gsap.to([camTarget, camCur], {
				current: arc,
				duration: 0.55,
				ease: "power3.inOut",
				overwrite: true,
			});
			gsap.to([zoomTargetRef, zoomRef], {
				current: Math.max(z, fitZoomFloorRef.current),
				duration: 0.55,
				ease: "power3.inOut",
				overwrite: true,
			});
		};

		const goToNote = (index: number, opts?: { burst?: number }) => {
			if (!arcs.length) return;
			const i = Math.max(0, Math.min(arcs.length - 1, index));
			velocity.current = 0;
			killCamTween();
			const b = Math.min(8, opts?.burst ?? 0);
			const duration = Math.max(0.12, 0.34 - b * 0.028);
			camTweenRef.current = gsap.to([camTarget, camCur], {
				current: arcs[i],
				duration,
				ease: b > 2 ? "power4.out" : "power3.out",
				overwrite: true,
			});
		};
		goToNoteRef.current = goToNote;

		const fitAll = () => {
			if (!arcs.length) return;
			applyFit(0, arcs.length - 1, { setFloor: true });
		};
		fitAllRef.current = fitAll;

		const fitYear = (year?: string) => {
			if (!arcs.length || !posts.length) return;
			const y = year || yearOf(posts[nearestIndexRef.current]?.created);
			let lo = -1;
			let hi = -1;
			for (let i = 0; i < posts.length; i++) {
				if (yearOf(posts[i].created) === y) {
					if (lo < 0) lo = i;
					hi = i;
				}
			}
			if (lo < 0) {
				goToNote(nearestIndexRef.current, { burst: 0 });
				return;
			}
			applyFit(lo, hi);
			setActiveYear(y);
		};
		fitYearRef.current = fitYear;

		const startIdx = Math.max(0, arcs.length - 1);
		camTarget.current = arcs[startIdx] ?? cl.total * 0.55;
		camCur.current = camTarget.current;

		const particles = Array.from({ length: 28 }, () => ({
			arc: Math.random() * cl.total,
			lat: (Math.random() * 2 - 1) * 0.82,
			speed: 22 + Math.random() * 48,
			r: 0.6 + Math.random() * 1.6,
			a: 0.22 + Math.random() * 0.38,
			phase: Math.random() * Math.PI * 2,
		}));

		const bankMarks = Array.from({ length: 36 }, (_, i) => ({
			arc: ((i + 0.4) / 36) * cl.total,
			side: i % 2 === 0 ? 1 : -1,
			len: 8 + (i % 5) * 2.2,
			phase: i * 0.37,
		}));

		const refreshZoomFloor = () => {
			if (!arcs.length) return;
			const { z } = computeFit(
				arcs,
				cl,
				0,
				arcs.length - 1,
				window.innerWidth,
				window.innerHeight,
				camTarget.current,
			);
			fitZoomFloorRef.current = z;
			if (zoomTargetRef.current < z) zoomTargetRef.current = z;
			if (zoomRef.current < z) zoomRef.current = z;
		};

		const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
		let W = 0;
		let H = 0;
		let raf = 0;
		let time = 0;
		let last = performance.now();
		let lastDragDelta = 0;
		let hudTick = 0;
		let lastNearest = -1;
		let lastYear = "";

		const init = yearThemeAt(camCur.current);
		let blendLit = [...init.lit] as RGB;
		let blendVoid = [...init.void] as RGB;
		let blendGlow = [...init.glow] as RGB;
		let blendDeep = [...init.deep] as RGB;
		let blendMid = [...init.mid] as RGB;
		let blendFoam = [...init.foam] as RGB;
		let blendBank = [...init.bank] as RGB;

		const resize = () => {
			W = window.innerWidth;
			H = window.innerHeight;
			canvas.width = Math.floor(W * dpr);
			canvas.height = Math.floor(H * dpr);
			canvas.style.width = `${W}px`;
			canvas.style.height = `${H}px`;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			refreshZoomFloor();
		};
		resize();

		const toScreen = (wx: number, wy: number, camX: number, camY: number, z: number) => ({
			x: (wx - camX) * z + W / 2,
			y: (wy - camY) * z + H / 2,
		});

		const render = () => {
			const now = performance.now();
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			time += dt;

			camTarget.current += velocity.current;
			velocity.current *= 0.88;
			camTarget.current = Math.max(0, Math.min(cl.total, camTarget.current));
			const follow = camTweenRef.current?.isActive() ? 0.28 : 0.16;
			camCur.current += (camTarget.current - camCur.current) * follow;
			zoomRef.current += (zoomTargetRef.current - zoomRef.current) * Math.min(1, dt * 12);
			const z = zoomRef.current;

			const camPt = pointAtArc(camCur.current, cl);
			const target = yearThemeAt(camCur.current);
			const bk = Math.min(1, dt * 4.5);
			blendLit = lerp3(blendLit, target.lit, bk);
			blendVoid = lerp3(blendVoid, target.void, bk);
			blendGlow = lerp3(blendGlow, target.glow, bk);
			blendDeep = lerp3(blendDeep, target.deep, bk);
			blendMid = lerp3(blendMid, target.mid, bk);
			blendFoam = lerp3(blendFoam, target.foam, bk);
			blendBank = lerp3(blendBank, target.bank, bk);

			if (!document.hidden) {
				const blend: Theme = {
					deep: blendDeep,
					mid: blendMid,
					lit: blendLit,
					foam: blendFoam,
					bank: blendBank,
					glow: blendGlow,
					void: blendVoid,
				};
				const st: FrameState = {
					ctx,
					cl,
					W,
					H,
					dpr,
					time,
					dt,
					dark: darkRef.current,
					blend,
					camArc: camCur.current,
					camPt,
					z,
					cull: (Math.hypot(W, H) * 0.75) / Math.max(0.5, z),
					samples,
					arcs,
					yearPts,
					particles,
					bankMarks,
					ignite: igniteRef.current,
					yearThemeAt,
				};
				drawFrame(st);
			}

			// DOM hit targets always in screen pixels
			const nodes = nodeRefs.current;
			for (let i = 0; i < arcs.length; i++) {
				const el = nodes[i];
				if (!el) continue;
				const p = pointAtArc(arcs[i], cl);
				const s = toScreen(p.x, p.y, camPt.x, camPt.y, z);
				const on = s.x > -160 && s.x < W + 160 && s.y > -100 && s.y < H + 100;
				el.style.opacity = on ? "1" : "0";
				el.style.pointerEvents = on ? "auto" : "none";
				el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) translate(-50%, -50%)`;
			}

			hudTick += dt;
			if (hudTick > 0.12) {
				hudTick = 0;
				setZoomHud(`${z.toFixed(1)}×`);
				setLit([...blendLit]);
				setProgress(cl.total > 0 ? camCur.current / cl.total : 0);

				let best = 0;
				let bestD = Infinity;
				for (let i = 0; i < arcs.length; i++) {
					const d = Math.abs(arcs[i] - camCur.current);
					if (d < bestD) {
						bestD = d;
						best = i;
					}
				}

				if (best !== lastNearest) {
					lastNearest = best;
					setNearestIndex(best);
					const post = posts[best];
					if (post) {
						setNote({
							year: yearOf(post.created),
							date: monthDay(post.created),
							title: post.title,
							tags: post.tags,
						});
					}
				}

				const y = yearOf(posts[best]?.created);
				if (y !== lastYear) {
					lastYear = y;
					setActiveYear(y);
					setFocusYear(y);
					if (focusTimer.current) clearTimeout(focusTimer.current);
					focusTimer.current = setTimeout(() => setFocusYear(null), FOCUS_DURATION);
				}
			}

			raf = requestAnimationFrame(render);
		};
		render();

		// ---- input ----
		const Z_MAX = 2.2;
		const setZoom = (v: number) => {
			const floor = fitZoomFloorRef.current || 0.2;
			zoomTargetRef.current = Math.min(Z_MAX, Math.max(floor, v));
		};
		const zoomBy = (factor: number) => setZoom(zoomTargetRef.current * factor);

		const nearestNoteIndex = () => {
			if (!arcs.length) return 0;
			let best = 0;
			let bestD = Infinity;
			for (let i = 0; i < arcs.length; i++) {
				const d = Math.abs(arcs[i] - camCur.current);
				if (d < bestD) {
					bestD = d;
					best = i;
				}
			}
			return best;
		};

		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			e.stopPropagation();
			let dy = e.deltaY;
			if (e.deltaMode === 1) dy *= 16;
			else if (e.deltaMode === 2) dy *= H;

			if (e.ctrlKey || e.metaKey) {
				zoomBy(Math.exp(-dy * 0.0018));
				return;
			}
			camTweenRef.current?.kill();
			velocity.current += dy * 1.85;
			lastDragDelta = 0;
		};

		let downX = 0;
		let lastX = 0;
		let active = false;
		const onDown = (e: PointerEvent) => {
			const t = e.target as HTMLElement | null;
			if (t?.closest?.("[data-river-ui]")) return;
			active = true;
			downX = lastX = e.clientX;
			isDraggingRef.current = false;
			velocity.current = 0;
			camTweenRef.current?.kill();
		};
		const onMove = (e: PointerEvent) => {
			if (!active) return;
			const dx = e.clientX - lastX;
			lastX = e.clientX;
			if (Math.abs(e.clientX - downX) > 6) isDraggingRef.current = true;
			const world = (dx * 3) / Math.max(0.5, zoomTargetRef.current);
			camTarget.current -= world;
			lastDragDelta = -world;
		};
		const onUp = () => {
			if (active && isDraggingRef.current) velocity.current = lastDragDelta * 0.6;
			active = false;
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "ArrowUp" || e.key === "=" || e.key === "+") {
				e.preventDefault();
				zoomBy(1.1);
				return;
			}
			if (e.key === "ArrowDown" || e.key === "-" || e.key === "_") {
				e.preventDefault();
				zoomBy(1 / 1.1);
				return;
			}
			if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
				e.preventDefault();
				const dir = e.key === "ArrowRight" ? 1 : -1;
				const now = performance.now();
				const burst = stepBurstRef.current;
				if (burst.dir === dir && now - burst.lastAt < 320) {
					burst.count = Math.min(10, burst.count + 1);
				} else {
					burst.count = 0;
					burst.dir = dir;
				}
				burst.lastAt = now;
				const stride = 1 + (burst.count >= 3 ? Math.floor((burst.count - 2) / 2) : 0);
				const base = nearestNoteIndex();
				const next = Math.max(0, Math.min(arcs.length - 1, base + dir * stride));
				goToNoteRef.current(next, { burst: burst.count });
				return;
			}
			if (e.key === "Home") {
				e.preventDefault();
				stepBurstRef.current = { dir: 0, count: 0, lastAt: 0 };
				goToNoteRef.current(0, { burst: 0 });
				return;
			}
			if (e.key === "End") {
				e.preventDefault();
				stepBurstRef.current = { dir: 0, count: 0, lastAt: 0 };
				goToNoteRef.current(arcs.length - 1, { burst: 0 });
				return;
			}
			if (e.key === "0" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				gsap.to(zoomTargetRef, { current: 1, duration: 0.35, ease: "power2.out", overwrite: true });
				return;
			}
			if (e.key === "1" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				fitAllRef.current();
				return;
			}
			if (e.key === "2" && !e.ctrlKey && !e.metaKey) {
				e.preventDefault();
				fitYearRef.current();
				return;
			}
			if ((e.key === "l" || e.key === "L") && !e.ctrlKey && !e.metaKey && !e.altKey) {
				e.preventDefault();
				window.dispatchEvent(new Event("river:toggle-labels"));
				return;
			}
		};

		window.addEventListener("resize", resize);
		window.addEventListener("wheel", onWheel, { passive: false });
		window.addEventListener("pointerdown", onDown);
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("keydown", onKey);

		return () => {
			cancelAnimationFrame(raf);
			camTweenRef.current?.kill();
			window.removeEventListener("resize", resize);
			window.removeEventListener("wheel", onWheel);
			window.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("keydown", onKey);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [posts, yearMarks]);

	nearestIndexRef.current = nearestIndex;

	const handleIgnite = (index: number, permalink: string) => {
		if (igniting) return;
		setIgniting(true);
		igniteRef.current = { index, start: performance.now() };
		setTimeout(() => {
			window.location.href = permalink;
		}, 680);
	};

	const jumpTo = (index: number) => {
		stepBurstRef.current = { dir: 0, count: 0, lastAt: 0 };
		goToNoteRef.current(index, { burst: 0 });
	};

	const jumpToYear = (year: string) => {
		fitYearRef.current(year);
	};

	const nearestPost = posts[nearestIndex];
	const litHex = hexOf(lit);
	const stageBg = dark ? "#030308" : "#f2eee8";

	const yearBtnStyle = (
		y: string,
	): { color: string; barWidth: number; barBg: string; barShadow: string } => {
		const on = y === activeYear;
		const focused = focusYear !== null;
		const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, dark).lit);
		if (focused) {
			if (y === focusYear) {
				return { color: c, barWidth: 28, barBg: c, barShadow: `0 0 12px ${c}` };
			}
			return {
				color: dark ? "rgba(255,255,255,0.28)" : "rgba(28,25,23,0.35)",
				barWidth: 12,
				barBg: dark ? "rgba(255,255,255,0.2)" : "rgba(28,25,23,0.18)",
				barShadow: "none",
			};
		}
		return on
			? { color: c, barWidth: 28, barBg: c, barShadow: `0 0 12px ${c}` }
			: {
					color: dark ? "rgba(255,255,255,0.28)" : "rgba(28,25,23,0.35)",
					barWidth: 12,
					barBg: dark ? "rgba(255,255,255,0.2)" : "rgba(28,25,23,0.18)",
					barShadow: "none",
				};
	};

	return (
		<div
			className={`river-stage relative h-dvh w-screen overflow-hidden transition-opacity duration-700 ${
				entered ? "opacity-100" : "opacity-0"
			} ${igniting ? "river-igniting" : ""} ${dark ? "river-stage-dark" : "river-stage-light"}`}
			style={{ background: stageBg }}
		>
			<canvas ref={canvasRef} className="absolute inset-0" />

			<div className="river-vignette pointer-events-none absolute inset-0 z-[5]" />
			<div className="river-grain pointer-events-none absolute inset-0 z-[6] opacity-[0.08]" />

			{/* top */}
			<div
				data-river-ui
				className={`absolute inset-x-0 top-0 z-20 flex items-start justify-between px-6 pt-6 transition-all duration-700 ${
					entered ? "translate-y-0 opacity-100" : "-translate-y-3 opacity-0"
				}`}
			>
				<a
					href="/"
					className="group inline-flex items-center gap-2.5 text-[11px] tracking-[0.28em] transition-colors"
					style={{ color: dark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.45)" }}
				>
					<span className="relative flex h-2 w-2">
						<span
							className="absolute inset-0 animate-ping rounded-full opacity-50"
							style={{ background: litHex }}
						/>
						<span className="relative h-2 w-2 rounded-full" style={{ background: litHex }} />
					</span>
					<span className="font-mono uppercase">tiny.room</span>
				</a>
				<div className="text-right">
					<div
						className="font-mono text-[10px] tracking-[0.32em]"
						style={{ color: dark ? "rgba(255,255,255,0.3)" : "rgba(28,25,23,0.35)" }}
					>
						{String(posts.length).padStart(2, "0")}
					</div>
					<div
						className="mt-1 font-mono text-[10px] tracking-[0.2em]"
						style={{ color: dark ? "rgba(255,255,255,0.22)" : "rgba(28,25,23,0.28)" }}
					>
						<span>{zoomHud}</span>
						<span className="mx-1.5 opacity-40">·</span>
						<button
							type="button"
							data-river-ui
							onClick={() => setLabelsOn((v) => !v)}
							className={`transition-colors ${labelsOn ? "opacity-100" : "opacity-55 hover:opacity-100"}`}
							title="标题 L"
						>
							Aa
						</button>
						<span className="mx-1.5 opacity-40">·</span>
						<button
							type="button"
							data-river-ui
							onClick={() => fitAllRef.current()}
							className="opacity-55 transition-colors hover:opacity-100"
							title="全部 1"
						>
							全部
						</button>
						<span className="mx-1.5 opacity-40">·</span>
						<button
							type="button"
							data-river-ui
							onClick={() => fitYearRef.current()}
							className="opacity-55 transition-colors hover:opacity-100"
							title="年份 2"
						>
							年
						</button>
						<span className="mx-1.5 opacity-40">·</span>
						<button
							type="button"
							data-river-ui
							onClick={() => hotkeys?.toggle()}
							className="opacity-70 transition-colors hover:opacity-100"
							title="快捷键"
						>
							?
						</button>
					</div>
				</div>
			</div>

			{/* year rail */}
			<div
				data-river-ui
				className={`year-rail absolute right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end gap-4 md:flex transition-all duration-700 ${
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
							onClick={() => jumpToYear(y)}
							className={`year-rail-item group relative flex items-center gap-2 font-mono text-[12px] tracking-[0.28em] ${focusClass}`}
							style={{ color: s.color }}
						>
							<span
								data-bar
								className="inline-block h-px transition-all duration-300"
								style={{
									width: s.barWidth,
									background: s.barBg,
									boxShadow: s.barShadow,
								}}
							/>
							<span data-label>{y}</span>
						</button>
					);
				})}
			</div>

			{/* note card */}
			{nearestPost && (
				<div
					data-river-ui
					className={`pointer-events-none absolute bottom-24 left-6 z-20 max-w-[300px] transition-all duration-500 md:bottom-28 md:left-8 ${
						entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
					}`}
				>
					<div
						className="note-card border px-5 py-4 shadow-[0_24px_80px_rgba(0,0,0,0.18)] backdrop-blur-xl"
						style={{
							background: dark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.72)",
							borderColor: dark ? "rgba(255,255,255,0.08)" : "rgba(28,25,23,0.1)",
						}}
					>
						<div className="flex items-baseline gap-3 font-mono text-[10px] tracking-[0.28em]">
							<span style={{ color: `${litHex}bb` }}>{note.year}</span>
							<span className={dark ? "text-white/15" : "text-stone-300"}>/</span>
							<span style={{ color: dark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.4)" }}>
								{note.date}
							</span>
						</div>
						<div
							className="mt-2.5 font-serif text-[18px] leading-snug tracking-wide"
							style={{ color: dark ? "rgba(250,250,249,0.95)" : "rgba(28,25,23,0.92)" }}
						>
							{note.title}
						</div>
						<div className="mt-3 flex flex-wrap gap-1.5">
							{note.tags.slice(0, 3).map((tag) => (
								<span
									key={tag}
									className={
										dark
											? "border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] tracking-wide text-white/45"
											: "border border-stone-900/10 bg-stone-900/5 px-2 py-0.5 text-[10px] tracking-wide text-stone-600"
									}
								>
									{tag}
								</span>
							))}
						</div>
					</div>
				</div>
			)}

			{/* bottom timeline */}
			<div
				data-river-ui
				className={`absolute inset-x-0 bottom-0 z-20 px-6 pb-5 transition-all duration-700 ${
					entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
				}`}
			>
				<div className="relative mx-auto h-8 max-w-3xl">
					<div
						className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2"
						style={{ background: dark ? "rgba(255,255,255,0.1)" : "rgba(28,25,23,0.12)" }}
					/>
					<div
						className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full"
						style={{
							width: `${Math.max(1, progress * 100)}%`,
							background: `linear-gradient(90deg, transparent, ${litHex})`,
							boxShadow: `0 0 12px ${litHex}88`,
						}}
					/>
					{yearMarks.map((m) => {
						const left = ((m.index + 0.5) / Math.max(posts.length, 1)) * 100;
						const c = hexOf(adaptTheme(YEAR_THEME[m.year] ?? FALLBACK, dark).lit);
						const on = m.year === activeYear;
						return (
							<div
								key={m.year}
								className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
								style={{ left: `${left}%` }}
							>
								<div
									className="h-3 w-px"
									style={{
										background: on ? c : dark ? "rgba(255,255,255,0.25)" : "rgba(28,25,23,0.2)",
										boxShadow: on ? `0 0 8px ${c}` : "none",
									}}
								/>
							</div>
						);
					})}
					{posts.map((post, i) => {
						const left = ((i + 0.5) / Math.max(posts.length, 1)) * 100;
						const on = i === nearestIndex;
						const c = hexOf(adaptTheme(YEAR_THEME[yearOf(post.created)] ?? FALLBACK, dark).lit);
						return (
							<button
								key={post.slug}
								type="button"
								title={post.title}
								onClick={() => jumpTo(i)}
								className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-200"
								style={{
									left: `${left}%`,
									width: on ? 8 : 6,
									height: on ? 8 : 6,
									background: on ? c : dark ? "rgba(255,255,255,0.35)" : "rgba(28,25,23,0.3)",
									boxShadow: on ? `0 0 12px ${c}` : "none",
								}}
								aria-label={post.title}
							/>
						);
					})}
				</div>
			</div>

			<div
				className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-700 ${
					igniting ? "opacity-100" : "opacity-0"
				}`}
				style={{ background: dark ? litHex : "#f4ebe0" }}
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
