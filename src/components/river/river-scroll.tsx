"use client";

import { gsap } from "gsap";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { buildCenterline, type Centerline, pointAtArc } from "@/lib/river/world";
import { ArticleNode } from "./article-node";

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

type Theme = {
	deep: [number, number, number];
	mid: [number, number, number];
	lit: [number, number, number];
	foam: [number, number, number];
	bank: [number, number, number];
	glow: [number, number, number];
	void: [number, number, number];
};

/** Chromatic identity per year (tuned for dark; light mode remaps via adaptTheme) */
const YEAR_THEME: Record<string, Theme> = {
	"2023": {
		deep: [18, 42, 78],
		mid: [36, 88, 148],
		lit: [80, 150, 230],
		foam: [190, 220, 255],
		bank: [22, 32, 48],
		glow: [80, 150, 255],
		void: [6, 10, 20],
	},
	"2024": {
		deep: [12, 58, 62],
		mid: [20, 120, 118],
		lit: [20, 160, 150],
		foam: [180, 255, 240],
		bank: [16, 36, 34],
		glow: [40, 200, 180],
		void: [5, 14, 14],
	},
	"2025": {
		deep: [72, 36, 18],
		mid: [170, 90, 36],
		lit: [200, 120, 40],
		foam: [255, 230, 180],
		bank: [42, 26, 16],
		glow: [255, 160, 60],
		void: [14, 8, 5],
	},
	"2026": {
		deep: [68, 22, 48],
		mid: [168, 48, 96],
		lit: [200, 70, 120],
		foam: [255, 210, 230],
		bank: [40, 16, 28],
		glow: [255, 100, 160],
		void: [12, 5, 10],
	},
};

const FALLBACK = YEAR_THEME["2025"];

function yearOf(created?: string) {
	if (!created) return "—";
	const y = created.slice(0, 4);
	return /^\d{4}$/.test(y) ? y : "—";
}

function monthDay(created?: string) {
	if (!created) return "";
	const d = new Date(created);
	if (Number.isNaN(d.getTime())) return "";
	return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function halfWidthAt(arc: number) {
	// Gentle breathing only — never pinches into a ugly strait.
	// Base ~150, swing ~±36 so the channel always reads as a river.
	const breathe =
		28 * Math.sin(arc * 0.00135) +
		12 * Math.sin(arc * 0.0029 + 1.1) +
		6 * Math.sin(arc * 0.006 + 2.2);
	return 150 + breathe;
}

function lerp(a: number, b: number, t: number) {
	return a + (b - a) * t;
}

function lerp3(
	a: [number, number, number],
	b: [number, number, number],
	t: number,
): [number, number, number] {
	return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function rgba(c: [number, number, number], a: number) {
	return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

function hexOf(c: [number, number, number]) {
	const h = (n: number) =>
		Math.max(0, Math.min(255, n | 0))
			.toString(16)
			.padStart(2, "0");
	return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}

/** Remap a year theme into light or dark stage lighting */
function adaptTheme(base: Theme, dark: boolean): Theme {
	if (dark) return base;
	// light stage: pale paper void, soft banks, still-vivid water accents
	return {
		deep: lerp3(base.deep, [120, 150, 180], 0.35),
		mid: lerp3(base.mid, [100, 150, 190], 0.25),
		lit: base.lit,
		foam: lerp3(base.foam, [255, 255, 255], 0.15),
		bank: lerp3(base.bank, [228, 222, 214], 0.82),
		glow: base.glow,
		void: lerp3(base.void, [242, 238, 232], 0.94),
	};
}

export function RiverScroll({ posts: rawPosts }: Props) {
	const { resolvedTheme } = useTheme();
	const dark = resolvedTheme !== "light";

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
	const fieldTotalRef = useRef(1);
	const activeYearRef = useRef(yearOf(posts[posts.length - 1]?.created));
	const darkRef = useRef(dark);
	darkRef.current = dark;

	// camera zoom (1 = default). Smooth toward target each frame.
	const zoomRef = useRef(1);
	const zoomTargetRef = useRef(1);
	const zoomHudRef = useRef<HTMLSpanElement>(null);
	const arcsRef = useRef<number[]>([]);
	const noteIndexRef = useRef(0);
	const goToNoteRef = useRef<(i: number, opts?: { burst?: number }) => void>(() => {});
	const fitAllRef = useRef<() => void>(() => {});
	const fitYearRef = useRef<(year?: string) => void>(() => {});
	const fitZoomFloorRef = useRef(0.2);
	const camTweenRef = useRef<gsap.core.Tween | null>(null);
	const stepBurstRef = useRef({ dir: 0, count: 0, lastAt: 0 });
	const hotkeys = useHotkeysOptional();

	const camTarget = useRef(0);
	const camCur = useRef(0);
	const velocity = useRef(0);

	const progressFillRef = useRef<HTMLDivElement>(null);
	const accentDotRef = useRef<HTMLSpanElement>(null);
	const noteYearRef = useRef<HTMLSpanElement>(null);
	const noteDateRef = useRef<HTMLSpanElement>(null);
	const noteTitleRef = useRef<HTMLDivElement>(null);
	const noteTagsRef = useRef<HTMLDivElement>(null);
	const noteCardRef = useRef<HTMLDivElement>(null);
	const yearRailRefs = useRef<Record<string, HTMLButtonElement | null>>({});
	const tickRefs = useRef<(HTMLButtonElement | null)[]>([]);
	const yearTickRefs = useRef<Record<string, HTMLDivElement | null>>({});
	const brandRef = useRef<HTMLAnchorElement>(null);
	const countRef = useRef<HTMLDivElement>(null);

	const [entered, setEntered] = useState(false);
	const [igniting, setIgniting] = useState(false);
	const [labelsOn, setLabelsOn] = useState(true);
	const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

	/** Focus animation ON the rail itself: active year scales up, others vanish, then restore */
	const playYearFocus = useCallback(
		(year: string) => {
			if (focusTimer.current) clearTimeout(focusTimer.current);

			for (const y of years) {
				const el = yearRailRefs.current[y];
				if (!el) continue;
				el.classList.remove("year-rail-focus", "year-rail-dim");
				// force reflow so re-triggering works
				void el.offsetWidth;
				if (y === year) el.classList.add("year-rail-focus");
				else el.classList.add("year-rail-dim");
			}

			focusTimer.current = setTimeout(() => {
				for (const y of years) {
					const el = yearRailRefs.current[y];
					if (!el) continue;
					el.classList.remove("year-rail-focus", "year-rail-dim");
				}
				// re-apply static active styles after animation
				const active = activeYearRef.current;
				for (const y of years) {
					const el = yearRailRefs.current[y];
					if (!el) continue;
					const on = y === active;
					const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, darkRef.current).lit);
					el.style.color = on
						? c
						: darkRef.current
							? "rgba(255,255,255,0.28)"
							: "rgba(28,25,23,0.35)";
					const bar = el.querySelector("[data-bar]") as HTMLElement | null;
					if (bar) {
						bar.style.width = on ? "28px" : "12px";
						bar.style.background = on
							? c
							: darkRef.current
								? "rgba(255,255,255,0.2)"
								: "rgba(28,25,23,0.18)";
						bar.style.boxShadow = on ? `0 0 12px ${c}` : "none";
					}
				}
			}, 950);
		},
		[years],
	);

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
		fieldTotalRef.current = cl.total;

		const arcs = posts.map((_, i) => {
			// Keep notes in the middle ~76% of the path so both ends are pure
			// overscan — the ribbon always leaves the frame before it runs out.
			const pad = cl.total * 0.12;
			const span = cl.total - pad * 2;
			return pad + ((i + 0.5) / Math.max(posts.length, 1)) * span;
		});
		const yearPts = yearMarks.map((m) => ({ ...m, arc: arcs[m.index] ?? 0 }));
		const yearArcs = yearPts.map((y) => y.arc);

		const solidThemeAt = (arc: number): Theme => {
			if (yearPts.length === 0) return adaptTheme(FALLBACK, darkRef.current);
			let i = 0;
			while (i < yearPts.length - 1 && yearArcs[i + 1] <= arc) i++;
			return adaptTheme(YEAR_THEME[yearPts[i].year] ?? FALLBACK, darkRef.current);
		};

		arcsRef.current = arcs;

		const killCamTween = () => {
			camTweenRef.current?.kill();
			camTweenRef.current = null;
		};

		/**
		 * True fit under path-constrained camera for a contiguous note range.
		 * screen = (world - cam(arc)) * z + center
		 * For each candidate cam arc, z = min over points of halfView/|offset|.
		 * Pick the candidate that maximizes z (best framing). No arc-length guesses.
		 */
		const computeFit = (fromIdx = 0, toIdx = arcs.length - 1) => {
			const vw = W || window.innerWidth;
			const vh = H || window.innerHeight;
			const lo = Math.max(0, Math.min(fromIdx, toIdx));
			const hi = Math.min(arcs.length - 1, Math.max(fromIdx, toIdx));
			if (!arcs.length || lo > hi || vw < 2 || vh < 2) {
				return { z: 1, arc: camTarget.current };
			}

			const range = arcs.slice(lo, hi + 1);
			const aFirst = range[0];
			const aLast = range[range.length - 1];
			const span = Math.max(1, aLast - aFirst);

			const pts: { x: number; y: number }[] = [];
			const pushBank = (a: number, bankPad: number, edgePad: number) => {
				const p = pointAtArc(a, cl);
				const hw = halfWidthAt(a);
				const nx = -p.dy;
				const ny = p.dx;
				pts.push({ x: p.x, y: p.y });
				pts.push({ x: p.x + nx * (hw + bankPad), y: p.y + ny * (hw + bankPad) });
				pts.push({ x: p.x - nx * (hw + bankPad), y: p.y - ny * (hw + bankPad) });
				pts.push({ x: p.x + nx * (hw + edgePad), y: p.y + ny * (hw + edgePad) });
				pts.push({ x: p.x - nx * (hw + edgePad), y: p.y - ny * (hw + edgePad) });
			};

			for (const a of range) pushBank(a, 8, 56);
			const dens = Math.max(24, range.length * 8);
			for (let i = 0; i <= dens; i++) {
				pushBank(aFirst + (span * i) / dens, 0, 48);
			}

			const halfW = vw * 0.42;
			const halfH = vh * 0.38;

			const scoreArc = (camArc: number) => {
				const cam = pointAtArc(camArc, cl);
				let maxDx = 1;
				let maxDy = 1;
				for (const p of pts) {
					maxDx = Math.max(maxDx, Math.abs(p.x - cam.x));
					maxDy = Math.max(maxDy, Math.abs(p.y - cam.y));
				}
				return Math.min(halfW / maxDx, halfH / maxDy);
			};

			let bestArc = (aFirst + aLast) / 2;
			let bestZ = scoreArc(bestArc);
			const cand = range.length <= 2 ? 8 : 25;
			for (let i = 0; i <= cand; i++) {
				const a = aFirst + (span * i) / cand;
				const z = scoreArc(a);
				if (z > bestZ) {
					bestZ = z;
					bestArc = a;
				}
			}
			for (const d of [-span * 0.04, -span * 0.02, span * 0.02, span * 0.04]) {
				const a = Math.min(aLast, Math.max(aFirst, bestArc + d));
				const z = scoreArc(a);
				if (z > bestZ) {
					bestZ = z;
					bestArc = a;
				}
			}

			return {
				z: Math.min(1.8, Math.max(0.05, bestZ * 0.98)),
				arc: bestArc,
			};
		};

		const applyFit = (fromIdx: number, toIdx: number, opts?: { setFloor?: boolean }) => {
			velocity.current = 0;
			killCamTween();
			const { z, arc } = computeFit(fromIdx, toIdx);
			// Global fit defines the minimum allowed zoom — never smaller than "1 / 全部"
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
			noteIndexRef.current = i;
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
			const y = year || activeYearRef.current || yearOf(posts[noteIndexRef.current]?.created);
			let lo = -1;
			let hi = -1;
			for (let i = 0; i < posts.length; i++) {
				if (yearOf(posts[i].created) === y) {
					if (lo < 0) lo = i;
					hi = i;
				}
			}
			if (lo < 0) {
				goToNote(noteIndexRef.current, { burst: 0 });
				return;
			}
			applyFit(lo, hi);
			activeYearRef.current = y;
		};
		fitYearRef.current = fitYear;

		const startIdx = Math.max(0, arcs.length - 1);
		noteIndexRef.current = startIdx;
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

		// Soft bank marks — rhythm ticks, not clutter
		const bankMarks = Array.from({ length: 36 }, (_, i) => ({
			arc: ((i + 0.4) / 36) * cl.total,
			side: i % 2 === 0 ? 1 : -1,
			len: 8 + (i % 5) * 2.2,
			phase: i * 0.37,
		}));

		// Seed global zoom floor from full-note fit once viewport is known
		const refreshZoomFloor = () => {
			if (!arcs.length) return;
			const { z } = computeFit(0, arcs.length - 1);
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
		let lastYear = activeYearRef.current;

		const init = solidThemeAt(camCur.current);
		let blendLit = [...init.lit] as [number, number, number];
		let blendVoid = [...init.void] as [number, number, number];
		let blendGlow = [...init.glow] as [number, number, number];
		let blendDeep = [...init.deep] as [number, number, number];
		let blendMid = [...init.mid] as [number, number, number];
		let blendFoam = [...init.foam] as [number, number, number];
		let blendBank = [...init.bank] as [number, number, number];

		const MAX_SAMPLES = 360;
		const sx = new Float32Array(MAX_SAMPLES);
		const sy = new Float32Array(MAX_SAMPLES);
		const sdx = new Float32Array(MAX_SAMPLES);
		const sdy = new Float32Array(MAX_SAMPLES);
		const shw = new Float32Array(MAX_SAMPLES);
		const sarc = new Float32Array(MAX_SAMPLES);

		// Endpoint frames for off-path extrapolation (river continues past true ends).
		const head = pointAtArc(0, cl);
		const tail = pointAtArc(cl.total, cl);

		const sampleAtArc = (a: number) => {
			if (a >= 0 && a <= cl.total) return pointAtArc(a, cl);
			// Linear extrapolation using endpoint tangent — keeps the ribbon
			// flying off-screen instead of stopping mid-frame.
			if (a < 0) {
				return {
					x: head.x + head.dx * a,
					y: head.y + head.dy * a,
					dx: head.dx,
					dy: head.dy,
				};
			}
			const over = a - cl.total;
			return {
				x: tail.x + tail.dx * over,
				y: tail.y + tail.dy * over,
				dx: tail.dx,
				dy: tail.dy,
			};
		};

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

		// Single camera: screen = (world - cam) * zoom + center
		const toScreen = (wx: number, wy: number, camX: number, camY: number, z: number) => ({
			x: (wx - camX) * z + W / 2,
			y: (wy - camY) * z + H / 2,
		});

		// Sample in WORLD units. Drawing uses one canvas transform for zoom.
		const sampleRiver = (camArc: number, z: number) => {
			// Cover viewport diagonal in world units. Use real z so zoomed-out never hard-clips.
			const zz = Math.max(0.04, z);
			const view = (Math.hypot(W, H) * 1.05) / zz;
			const start = camArc - view;
			const end = camArc + view;
			const span = end - start;
			// coarser when zoomed out — fewer segments, still covers edges
			const budget = z < 0.35 ? Math.min(MAX_SAMPLES, 220) : MAX_SAMPLES;
			const step = Math.max(12, span / (budget - 2));
			let n = 0;
			for (let a = start; a <= end && n < MAX_SAMPLES; a += step) {
				const p = sampleAtArc(a);
				sx[n] = p.x;
				sy[n] = p.y;
				sdx[n] = p.dx;
				sdy[n] = p.dy;
				shw[n] = halfWidthAt(Math.max(0, Math.min(cl.total, a)));
				sarc[n] = a;
				n++;
			}
			return n;
		};

		const setCameraTransform = (camX: number, camY: number, z: number) => {
			ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - camX * z), dpr * (H / 2 - camY * z));
		};

		const setScreenTransform = () => {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};

		// Ribbon filled along centerline. pad>0 expands outward; pad<0 shrinks inward.
		const fillRibbon = (n: number, pad: number, color: string) => {
			if (n < 2) return;
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const x = sx[i] + nx * (shw[i] + pad);
				const y = sy[i] + ny * (shw[i] + pad);
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			for (let i = n - 1; i >= 0; i--) {
				const nx = -sdy[i];
				const ny = sdx[i];
				ctx.lineTo(sx[i] - nx * (shw[i] + pad), sy[i] - ny * (shw[i] + pad));
			}
			ctx.closePath();
			ctx.fillStyle = color;
			ctx.fill();
		};

		// Soft side stroke — wide + low alpha, never a hard silhouette.
		const strokeSideSoft = (n: number, sign: number, pad: number, color: string, width: number) => {
			if (n < 2) return;
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const x = sx[i] + nx * (shw[i] + pad) * sign;
				const y = sy[i] + ny * (shw[i] + pad) * sign;
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.strokeStyle = color;
			ctx.lineWidth = width;
			ctx.lineJoin = "round";
			ctx.lineCap = "round";
			ctx.stroke();
		};

		const drawRiver = (n: number) => {
			if (n < 2) return;
			const isDark = darkRef.current;

			// Ink-wash aura: few soft shells, no hard bank mass
			const halo = isDark
				? [
						[110, 0.035],
						[58, 0.07],
						[22, 0.12],
					]
				: [
						[100, 0.04],
						[52, 0.08],
						[20, 0.12],
					];
			for (const [pad, a] of halo) {
				fillRibbon(n, pad as number, rgba(blendGlow, a as number));
			}

			// Glass water — outer sheen then dense core
			fillRibbon(n, 8, rgba(blendMid, isDark ? 0.28 : 0.22));
			fillRibbon(n, 0, rgba(blendMid, isDark ? 0.78 : 0.7));

			// Deep channel
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const w = shw[i] * 0.62;
				const x = sx[i] + nx * w;
				const y = sy[i] + ny * w;
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			for (let i = n - 1; i >= 0; i--) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const w = shw[i] * 0.62;
				ctx.lineTo(sx[i] - nx * w, sy[i] - ny * w);
			}
			ctx.closePath();
			ctx.fillStyle = rgba(blendDeep, isDark ? 0.78 : 0.62);
			ctx.fill();

			// Moving specular — thin, bright, slightly off-center
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const wobble = Math.sin(sarc[i] * 0.016 - time * 1.7) * shw[i] * 0.1;
				const bias = shw[i] * 0.08;
				const x = sx[i] + nx * (wobble + bias);
				const y = sy[i] + ny * (wobble + bias);
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.strokeStyle = rgba(blendFoam, isDark ? 0.38 : 0.42);
			ctx.lineWidth = 2.2;
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			ctx.stroke();

			// Soft bank lips
			strokeSideSoft(n, 1, 1, rgba(blendLit, isDark ? 0.1 : 0.12), 10);
			strokeSideSoft(n, -1, 1, rgba(blendLit, isDark ? 0.1 : 0.12), 10);

			// Secondary flow ribbon — denser current reading
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const nx = -sdy[i];
				const ny = sdx[i];
				const lat = -0.22 + 0.06 * Math.sin(sarc[i] * 0.01 - time * 1.2);
				const x = sx[i] + nx * shw[i] * lat;
				const y = sy[i] + ny * shw[i] * lat;
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.strokeStyle = rgba(blendFoam, isDark ? 0.1 : 0.12);
			ctx.lineWidth = 1.2;
			ctx.setLineDash([4, 10]);
			ctx.lineDashOffset = time * 18;
			ctx.stroke();
			ctx.setLineDash([]);

			// Quiet dashed center filament
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				if (i === 0) ctx.moveTo(sx[i], sy[i]);
				else ctx.lineTo(sx[i], sy[i]);
			}
			ctx.strokeStyle = rgba(blendFoam, isDark ? 0.16 : 0.2);
			ctx.lineWidth = 1;
			ctx.setLineDash([10, 14]);
			ctx.lineDashOffset = -time * 28;
			ctx.stroke();
			ctx.setLineDash([]);
		};

		const applyChromeTheme = (lit: [number, number, number]) => {
			const isDark = darkRef.current;
			const c = hexOf(lit);
			if (brandRef.current) {
				brandRef.current.style.color = isDark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.45)";
			}
			if (countRef.current) {
				countRef.current.style.color = isDark ? "rgba(255,255,255,0.3)" : "rgba(28,25,23,0.35)";
			}
			if (noteCardRef.current) {
				noteCardRef.current.style.background = isDark
					? "rgba(0,0,0,0.45)"
					: "rgba(255,255,255,0.72)";
				noteCardRef.current.style.borderColor = isDark
					? "rgba(255,255,255,0.08)"
					: "rgba(28,25,23,0.1)";
			}
			if (noteTitleRef.current) {
				noteTitleRef.current.style.color = isDark
					? "rgba(250,250,249,0.95)"
					: "rgba(28,25,23,0.92)";
			}
			if (noteDateRef.current) {
				noteDateRef.current.style.color = isDark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.4)";
			}
			if (noteYearRef.current) {
				noteYearRef.current.style.color = `${c}bb`;
			}
			if (accentDotRef.current) {
				accentDotRef.current.style.background = c;
				const ping = accentDotRef.current.previousElementSibling as HTMLElement | null;
				if (ping) ping.style.background = c;
			}
		};

		const render = () => {
			const now = performance.now();
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			time += dt;

			// integrate camera — higher follow rate so note-steps feel immediate
			camTarget.current += velocity.current;
			velocity.current *= 0.88;
			camTarget.current = Math.max(0, Math.min(cl.total, camTarget.current));
			// when a GSAP tween is driving camTarget, track harder
			const follow = camTweenRef.current?.isActive() ? 0.28 : 0.16;
			camCur.current += (camTarget.current - camCur.current) * follow;
			zoomRef.current += (zoomTargetRef.current - zoomRef.current) * Math.min(1, dt * 12);
			const z = zoomRef.current;

			const camPt = pointAtArc(camCur.current, cl);
			const target = solidThemeAt(camCur.current);
			const bk = Math.min(1, dt * 4.5);
			blendLit = lerp3(blendLit, target.lit, bk);
			blendVoid = lerp3(blendVoid, target.void, bk);
			blendGlow = lerp3(blendGlow, target.glow, bk);
			blendDeep = lerp3(blendDeep, target.deep, bk);
			blendMid = lerp3(blendMid, target.mid, bk);
			blendFoam = lerp3(blendFoam, target.foam, bk);
			blendBank = lerp3(blendBank, target.bank, bk);

			// 1) background — pure screen space
			setScreenTransform();
			ctx.fillStyle = rgba(blendVoid, 1);
			ctx.fillRect(0, 0, W, H);
			const wash = ctx.createRadialGradient(
				W * 0.5,
				H * 0.52,
				30,
				W * 0.5,
				H * 0.5,
				Math.max(W, H) * 0.62,
			);
			wash.addColorStop(0, rgba(blendGlow, darkRef.current ? 0.14 : 0.1));
			wash.addColorStop(0.55, rgba(blendDeep, darkRef.current ? 0.05 : 0.03));
			wash.addColorStop(1, "rgba(0,0,0,0)");
			ctx.fillStyle = wash;
			ctx.fillRect(0, 0, W, H);
			const rim = ctx.createRadialGradient(
				W * 0.5,
				H * 0.5,
				Math.min(W, H) * 0.2,
				W * 0.5,
				H * 0.5,
				Math.max(W, H) * 0.72,
			);
			rim.addColorStop(0, "rgba(0,0,0,0)");
			rim.addColorStop(1, darkRef.current ? "rgba(0,0,0,0.28)" : "rgba(40,24,12,0.08)");
			ctx.fillStyle = rim;
			ctx.fillRect(0, 0, W, H);

			// 2) world layer under ONE camera transform
			setCameraTransform(camPt.x, camPt.y, z);
			const n = sampleRiver(camCur.current, z);
			drawRiver(n);

			const cull = (Math.hypot(W, H) * 0.75) / Math.max(0.5, z);

			if (z > 0.35) {
				for (const mk of bankMarks) {
					const p = pointAtArc(mk.arc, cl);
					const hw = halfWidthAt(mk.arc);
					const nx = -p.dy;
					const ny = p.dx;
					const edge = hw + 6 + Math.sin(time * 0.6 + mk.phase) * 2;
					const x0 = p.x + nx * edge * mk.side;
					const y0 = p.y + ny * edge * mk.side;
					if (Math.abs(x0 - camPt.x) > cull || Math.abs(y0 - camPt.y) > cull) continue;
					const x1 = p.x + nx * (edge + mk.len) * mk.side;
					const y1 = p.y + ny * (edge + mk.len) * mk.side;
					ctx.beginPath();
					ctx.moveTo(x0, y0);
					ctx.lineTo(x1, y1);
					ctx.strokeStyle = rgba(blendFoam, darkRef.current ? 0.14 : 0.16);
					ctx.lineWidth = 1;
					ctx.stroke();
				}
			}

			for (const ym of yearPts) {
				const p = pointAtArc(ym.arc, cl);
				if (Math.abs(p.x - camPt.x) > cull || Math.abs(p.y - camPt.y) > cull) continue;
				const hw = halfWidthAt(ym.arc);
				const nx = -p.dy;
				const ny = p.dx;
				const th = adaptTheme(YEAR_THEME[ym.year] ?? FALLBACK, darkRef.current);
				const x1 = p.x + nx * (hw + 18);
				const y1 = p.y + ny * (hw + 18);
				const x2 = p.x - nx * (hw + 18);
				const y2 = p.y - ny * (hw + 18);

				const gate = ctx.createLinearGradient(x1, y1, x2, y2);
				gate.addColorStop(0, "rgba(0,0,0,0)");
				gate.addColorStop(0.2, rgba(th.lit, 0.25));
				gate.addColorStop(0.5, rgba(th.foam, 0.7));
				gate.addColorStop(0.8, rgba(th.lit, 0.25));
				gate.addColorStop(1, "rgba(0,0,0,0)");
				ctx.beginPath();
				ctx.moveTo(x1, y1);
				ctx.lineTo(x2, y2);
				ctx.strokeStyle = gate;
				ctx.lineWidth = 1.5;
				ctx.stroke();

				for (const [cx, cy] of [
					[x1, y1],
					[x2, y2],
				] as const) {
					ctx.save();
					ctx.translate(cx, cy);
					ctx.rotate(Math.PI / 4);
					ctx.fillStyle = rgba(th.foam, 0.75);
					ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
					ctx.restore();
				}

				ctx.save();
				ctx.translate(p.x + nx * (hw + 58), p.y + ny * (hw + 58));
				ctx.rotate(Math.atan2(p.dy, p.dx));
				const ts = 1 / z;
				ctx.scale(ts, ts);
				ctx.font = "600 15px ui-monospace, SFMono-Regular, Menlo, monospace";
				ctx.fillStyle = rgba(th.lit, darkRef.current ? 0.78 : 0.82);
				ctx.textAlign = "center";
				ctx.fillText(ym.year, 0, 0);
				ctx.restore();
			}

			// skip micro-detail when far out
			if (z > 0.4) {
				for (const pr of particles) {
					pr.arc = (pr.arc + pr.speed * dt) % cl.total;
					const p = pointAtArc(pr.arc, cl);
					const hw = halfWidthAt(pr.arc);
					const lat = Math.sin(time * 0.8 + pr.phase) * 0.1 + pr.lat * 0.7;
					const wx = p.x + -p.dy * hw * lat;
					const wy = p.y + p.dx * hw * lat;
					if (Math.abs(wx - camPt.x) > cull || Math.abs(wy - camPt.y) > cull) continue;
					ctx.beginPath();
					ctx.arc(wx, wy, pr.r, 0, Math.PI * 2);
					ctx.fillStyle = rgba(blendLit, pr.a * (darkRef.current ? 1 : 0.75));
					ctx.fill();
				}
			}

			for (let i = 0; i < arcs.length; i++) {
				const p = pointAtArc(arcs[i], cl);
				if (Math.abs(p.x - camPt.x) > cull || Math.abs(p.y - camPt.y) > cull) continue;
				const near = Math.abs(arcs[i] - camCur.current) < cl.total * 0.045;
				const th = solidThemeAt(arcs[i]);
				const pulse = 0.6 + 0.4 * Math.sin(time * 2.0 + i * 0.65);

				if (z > 0.4) {
					const rad = near ? 26 : 14;
					const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
					g.addColorStop(0, rgba(th.foam, (near ? 0.32 : 0.16) * pulse));
					g.addColorStop(1, "rgba(0,0,0,0)");
					ctx.fillStyle = g;
					ctx.beginPath();
					ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
					ctx.fill();
				}

				// diamond core
				const s = near ? 3.4 : 2.3;
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(Math.PI / 4);
				ctx.fillStyle = rgba(th.foam, 0.98);
				ctx.fillRect(-s, -s, s * 2, s * 2);
				ctx.strokeStyle = rgba(th.lit, near ? 0.75 : 0.4);
				ctx.lineWidth = 1;
				ctx.strokeRect(-s * 1.7, -s * 1.7, s * 3.4, s * 3.4);
				ctx.restore();
			}

			const ig = igniteRef.current;
			if (ig && arcs[ig.index] != null) {
				const k2 = (now - ig.start) / 700;
				if (k2 < 1) {
					const p = pointAtArc(arcs[ig.index], cl);
					const th = solidThemeAt(arcs[ig.index]);
					const rad = 10 + k2 * 160;
					const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
					g.addColorStop(0, rgba(th.foam, 0.8 * (1 - k2)));
					g.addColorStop(0.4, rgba(th.lit, 0.3 * (1 - k2)));
					g.addColorStop(1, "rgba(0,0,0,0)");
					ctx.fillStyle = g;
					ctx.beginPath();
					ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
					ctx.fill();
				}
			}

			// 3) DOM hit targets always in screen pixels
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
				if (zoomHudRef.current) {
					zoomHudRef.current.textContent = `${z.toFixed(1)}×`;
				}
				const p = cl.total > 0 ? camCur.current / cl.total : 0;
				if (progressFillRef.current) {
					progressFillRef.current.style.width = `${Math.max(1, p * 100)}%`;
					progressFillRef.current.style.background = `linear-gradient(90deg, transparent, ${hexOf(blendLit)})`;
					progressFillRef.current.style.boxShadow = `0 0 12px ${hexOf(blendLit)}88`;
				}
				applyChromeTheme(blendLit);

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
					const idleTick = darkRef.current ? "rgba(255,255,255,0.35)" : "rgba(28,25,23,0.3)";
					if (tickRefs.current[lastNearest]) {
						const prev = tickRefs.current[lastNearest];
						if (!prev) return;
						prev.style.width = "6px";
						prev.style.height = "6px";
						prev.style.background = idleTick;
						prev.style.boxShadow = "none";
					}
					const cur = tickRefs.current[best];
					if (cur) {
						const c = hexOf(
							adaptTheme(YEAR_THEME[yearOf(posts[best]?.created)] ?? FALLBACK, darkRef.current).lit,
						);
						cur.style.width = "8px";
						cur.style.height = "8px";
						cur.style.background = c;
						cur.style.boxShadow = `0 0 12px ${c}`;
					}
					lastNearest = best;

					const post = posts[best];
					if (post) {
						if (noteYearRef.current) noteYearRef.current.textContent = yearOf(post.created);
						if (noteDateRef.current) noteDateRef.current.textContent = monthDay(post.created);
						if (noteTitleRef.current) noteTitleRef.current.textContent = post.title;
						if (noteTagsRef.current) {
							const tagCls = darkRef.current
								? "border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] tracking-wide text-white/45"
								: "border border-stone-900/10 bg-stone-900/5 px-2 py-0.5 text-[10px] tracking-wide text-stone-600";
							noteTagsRef.current.innerHTML = post.tags
								.slice(0, 3)
								.map((tag) => `<span class="${tagCls}">${tag}</span>`)
								.join("");
						}
					}
				}

				const y = yearOf(posts[best]?.created);
				if (y !== lastYear) {
					const isDark = darkRef.current;
					const mute = isDark ? "rgba(255,255,255,0.28)" : "rgba(28,25,23,0.35)";
					const muteBar = isDark ? "rgba(255,255,255,0.2)" : "rgba(28,25,23,0.18)";

					const prevBtn = yearRailRefs.current[lastYear];
					if (
						prevBtn &&
						!prevBtn.classList.contains("year-rail-focus") &&
						!prevBtn.classList.contains("year-rail-dim")
					) {
						prevBtn.style.color = mute;
						const bar = prevBtn.querySelector("[data-bar]") as HTMLElement | null;
						if (bar) {
							bar.style.width = "12px";
							bar.style.background = muteBar;
							bar.style.boxShadow = "none";
						}
					}
					const nextBtn = yearRailRefs.current[y];
					if (nextBtn && !nextBtn.classList.contains("year-rail-dim")) {
						const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, isDark).lit);
						nextBtn.style.color = c;
						const bar = nextBtn.querySelector("[data-bar]") as HTMLElement | null;
						if (bar) {
							bar.style.width = "28px";
							bar.style.background = c;
							bar.style.boxShadow = `0 0 12px ${c}`;
						}
					}

					const prevTick = yearTickRefs.current[lastYear];
					if (prevTick) {
						prevTick.style.background = isDark ? "rgba(255,255,255,0.25)" : "rgba(28,25,23,0.2)";
						prevTick.style.boxShadow = "none";
					}
					const nextTick = yearTickRefs.current[y];
					if (nextTick) {
						const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, isDark).lit);
						nextTick.style.background = c;
						nextTick.style.boxShadow = `0 0 8px ${c}`;
					}

					activeYearRef.current = y;
					lastYear = y;
					playYearFocus(y);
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
			const list = arcsRef.current;
			if (!list.length) return 0;
			let best = 0;
			let bestD = Infinity;
			for (let i = 0; i < list.length; i++) {
				const d = Math.abs(list[i] - camCur.current);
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
				// accelerate successive steps within 320ms; reset after a pause
				if (burst.dir === dir && now - burst.lastAt < 320) {
					burst.count = Math.min(10, burst.count + 1);
				} else {
					burst.count = 0;
					burst.dir = dir;
				}
				burst.lastAt = now;
				// larger stride when bursting (hold / key-repeat feels like acceleration)
				const stride = 1 + (burst.count >= 3 ? Math.floor((burst.count - 2) / 2) : 0);
				const base = nearestNoteIndex();
				const next = Math.max(0, Math.min(arcsRef.current.length - 1, base + dir * stride));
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
				goToNoteRef.current(arcsRef.current.length - 1, { burst: 0 });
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
	}, [playYearFocus, posts, yearMarks]);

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
		// Frame the whole year span, not just the first note of that year
		fitYearRef.current(year);
	};

	const nearestPost = posts[posts.length - 1];
	const initialAccent = hexOf(
		adaptTheme(YEAR_THEME[yearOf(nearestPost?.created)] ?? FALLBACK, dark).lit,
	);
	const stageBg = dark ? "#030308" : "#f2eee8";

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
					ref={brandRef}
					href="/"
					className="group inline-flex items-center gap-2.5 text-[11px] tracking-[0.28em] transition-colors"
					style={{ color: dark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.45)" }}
				>
					<span className="relative flex h-2 w-2">
						<span
							className="absolute inset-0 animate-ping rounded-full opacity-50"
							style={{ background: initialAccent }}
						/>
						<span
							ref={accentDotRef}
							className="relative h-2 w-2 rounded-full"
							style={{ background: initialAccent }}
						/>
					</span>
					<span className="font-mono uppercase">tiny.room</span>
				</a>
				<div className="text-right">
					<div
						ref={countRef}
						className="font-mono text-[10px] tracking-[0.32em]"
						style={{ color: dark ? "rgba(255,255,255,0.3)" : "rgba(28,25,23,0.35)" }}
					>
						{String(posts.length).padStart(2, "0")}
					</div>
					<div
						className="mt-1 font-mono text-[10px] tracking-[0.2em]"
						style={{ color: dark ? "rgba(255,255,255,0.22)" : "rgba(28,25,23,0.28)" }}
					>
						<span ref={zoomHudRef}>1.0×</span>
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

			{/* year rail — focus animation happens on these nodes */}
			<div
				data-river-ui
				className={`year-rail absolute right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end gap-4 md:flex transition-all duration-700 ${
					entered ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"
				}`}
			>
				{years.map((y) => {
					const on = y === yearOf(nearestPost?.created);
					const c = hexOf(adaptTheme(YEAR_THEME[y] ?? FALLBACK, dark).lit);
					return (
						<button
							key={y}
							type="button"
							ref={(el) => {
								yearRailRefs.current[y] = el;
							}}
							onClick={() => jumpToYear(y)}
							className="year-rail-item group relative flex items-center gap-2 font-mono text-[12px] tracking-[0.28em]"
							style={{ color: on ? c : dark ? "rgba(255,255,255,0.28)" : "rgba(28,25,23,0.35)" }}
						>
							<span
								data-bar
								className="inline-block h-px transition-all duration-300"
								style={{
									width: on ? 28 : 12,
									background: on ? c : dark ? "rgba(255,255,255,0.2)" : "rgba(28,25,23,0.18)",
									boxShadow: on ? `0 0 12px ${c}` : "none",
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
						ref={noteCardRef}
						className="note-card border px-5 py-4 shadow-[0_24px_80px_rgba(0,0,0,0.18)] backdrop-blur-xl"
						style={{
							background: dark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.72)",
							borderColor: dark ? "rgba(255,255,255,0.08)" : "rgba(28,25,23,0.1)",
						}}
					>
						<div className="flex items-baseline gap-3 font-mono text-[10px] tracking-[0.28em]">
							<span ref={noteYearRef} style={{ color: `${initialAccent}bb` }}>
								{yearOf(nearestPost.created)}
							</span>
							<span className={dark ? "text-white/15" : "text-stone-300"}>/</span>
							<span
								ref={noteDateRef}
								style={{ color: dark ? "rgba(255,255,255,0.4)" : "rgba(28,25,23,0.4)" }}
							>
								{monthDay(nearestPost.created)}
							</span>
						</div>
						<div
							ref={noteTitleRef}
							className="mt-2.5 font-serif text-[18px] leading-snug tracking-wide"
							style={{ color: dark ? "rgba(250,250,249,0.95)" : "rgba(28,25,23,0.92)" }}
						>
							{nearestPost.title}
						</div>
						<div ref={noteTagsRef} className="mt-3 flex flex-wrap gap-1.5">
							{nearestPost.tags.slice(0, 3).map((tag) => (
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
						ref={progressFillRef}
						className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full"
						style={{
							width: "1%",
							background: `linear-gradient(90deg, transparent, ${initialAccent})`,
						}}
					/>
					{yearMarks.map((m) => {
						const left = ((m.index + 0.5) / Math.max(posts.length, 1)) * 100;
						const c = hexOf(adaptTheme(YEAR_THEME[m.year] ?? FALLBACK, dark).lit);
						const on = m.year === yearOf(nearestPost?.created);
						return (
							<div
								key={m.year}
								className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
								style={{ left: `${left}%` }}
							>
								<div
									ref={(el) => {
										yearTickRefs.current[m.year] = el;
									}}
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
						return (
							<button
								key={post.slug}
								type="button"
								title={post.title}
								onClick={() => jumpTo(i)}
								ref={(el) => {
									tickRefs.current[i] = el;
								}}
								className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-200"
								style={{
									left: `${left}%`,
									width: 6,
									height: 6,
									background: dark ? "rgba(255,255,255,0.35)" : "rgba(28,25,23,0.3)",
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
				style={{ background: dark ? initialAccent : "#f4ebe0" }}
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
