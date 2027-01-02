"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, ChevronsLeftRight } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import { adaptTheme, FALLBACK, hexOf, monthDay, YEAR_THEME, yearOf } from "@/lib/river/theme";
import { ArticleNode } from "./article-node";
import {
	BOAT_KINDS,
	type BoatAssets,
	type BoatKind,
	type Camera,
	getSceneIndices,
	getViewRect,
	INK_INDEX,
	LIGHT_INDEX,
	loadBoatImages,
	loadRiverImage,
	paletteRgb,
	pixelateImage,
	projectPoint,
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

const WINDOW_START = -0.8;
const WINDOW_END = 1.2;
const FAR_T = 0.04;
const NEAR_T = 0.96;
const WINDOW_FADE = 0.16;
/** Per-boat lanes across the canal; combined with a per-boat drift each boat keeps its own wake. */
const BOAT_LANES = [-0.42, 0.16, 0.4, -0.18, 0.3, -0.32, 0.02];
const LANE_DRIFT = 0.07;

interface BoatCommand {
	t: number;
	u: number;
	v: number;
	accent: string;
	selected: boolean;
	kind: BoatKind;
	alpha: number;
	phase: number;
	index: number;
}

function mod(n: number, m: number) {
	return ((n % m) + m) % m;
}

function cyclicDelta(index: number, cursor: number, count: number) {
	let d = mod(index - cursor, count);
	if (d > count / 2) d -= count;
	return d;
}

/** Positive delta = boat has passed the cursor; increasing cursor moves boats from far end to foreground. */
function passageDelta(index: number, cursor: number, count: number) {
	return cyclicDelta(cursor, index, count);
}

function depthForDelta(d: number) {
	const k = (d - WINDOW_START) / (WINDOW_END - WINDOW_START);
	return FAR_T + (NEAR_T - FAR_T) * k;
}

function fadeForDelta(d: number) {
	return Math.max(0, Math.min(1, (d - WINDOW_START) / WINDOW_FADE, (WINDOW_END - d) / WINDOW_FADE));
}

function laneForBoat(index: number, t: number) {
	const base = BOAT_LANES[((index % BOAT_LANES.length) + BOAT_LANES.length) % BOAT_LANES.length];
	return base + LANE_DRIFT * Math.sin(t * 6.4 + (index % 5) * 1.39);
}

function laneUV(t: number, lat: number) {
	const p = riverPoint(t);
	const width = 0.022 + t * 0.095;
	return { u: p.u + p.nu * width * lat, v: p.v + p.nv * width * lat };
}

function boatPose(index: number, d: number) {
	const t = depthForDelta(d);
	const uv = laneUV(t, laneForBoat(index, t));
	return { t, u: uv.u, v: uv.v };
}

const boatSpriteCache = new Map<string, HTMLCanvasElement>();

/** Perspective width of a boat in CSS pixels, used for DOM hit targets and labels. */
function perspectiveBoatWidth(
	view: ReturnType<typeof getViewRect>,
	W: number,
	H: number,
	y: number,
) {
	const v = view.v0 + (y / H) * view.vh;
	const surfaceWidth = W / view.vw;
	return Math.round(Math.max(78, 0.5 * (v - 0.396) * surfaceWidth) / 2) * 2;
}

/** Same perspective width in low-resolution canvas cells. */
function perspectiveBoatWidthCells(
	view: ReturnType<typeof getViewRect>,
	cols: number,
	rows: number,
	y: number,
) {
	const v = view.v0 + (y / rows) * view.vh;
	const surfaceWidth = cols / view.vw;
	return Math.max(10, Math.round(0.5 * (v - 0.396) * surfaceWidth));
}

function getBoatSprite(assets: BoatAssets, kind: BoatKind, widthCells: number, dark: boolean) {
	const lowWidth = Math.max(8, Math.min(112, widthCells));
	const key = `${kind}-${lowWidth}-${dark ? "night" : "day"}`;
	const cached = boatSpriteCache.get(key);
	if (cached) return cached;
	const sprite = pixelateImage(assets.boats[kind], lowWidth, dark);
	boatSpriteCache.set(key, sprite);
	return sprite;
}

function drawBoat(
	ctx: CanvasRenderingContext2D,
	cmd: BoatCommand,
	x: number,
	y: number,
	time: number,
	stageDark: boolean,
	view: ReturnType<typeof getViewRect>,
	cols: number,
	rows: number,
	boats: BoatAssets,
) {
	const w = perspectiveBoatWidthCells(view, cols, rows, y);
	const sprite = getBoatSprite(boats, cmd.kind, w, stageDark);
	const palette = paletteRgb(stageDark);
	const bob = Math.round(Math.sin(time * 1.9 + cmd.phase) * (w > 28 ? 1 : w > 16 ? 0.7 : 0.35));
	const px = Math.round(x);
	const py = Math.round(y + bob);
	const h = Math.max(4, Math.round((w * sprite.height) / sprite.width));

	// Bows face left, so the wake trails behind the stern toward the upper right.
	const trailing = riverPoint(Math.max(0, cmd.t - 0.008));
	const sp = projectPoint(trailing.u, trailing.v, view, cols, rows);
	const dx = sp.x - x;
	const dy = sp.y - y;
	const len = Math.hypot(dx, dy) || 1;
	const ux = dx / len;
	const uy = dy / len;
	const wake = palette[LIGHT_INDEX];
	for (let k = 0; k < 3; k++) {
		const dist = w * 0.34 + 2 + k * 2;
		const wx = Math.round(px + ux * dist + (k % 2 === 0 ? -1 : 1));
		const wy = Math.round(py + uy * dist + Math.round(k * 0.5));
		ctx.globalAlpha = Math.min(1, cmd.alpha * (0.55 - k * 0.15));
		ctx.fillStyle = `rgb(${wake[0]},${wake[1]},${wake[2]})`;
		ctx.fillRect(wx, wy, Math.max(1, 3 - k), 1);
	}
	ctx.globalAlpha = 1;

	const waterline = py + Math.round(h * 0.26);
	const shadow = palette[INK_INDEX];
	ctx.globalAlpha = cmd.alpha * (stageDark ? 0.5 : 0.32);
	ctx.fillStyle = `rgb(${shadow[0]},${shadow[1]},${shadow[2]})`;
	ctx.fillRect(Math.round(px - w * 0.28), waterline, Math.max(2, Math.round(w * 0.56)), 1);
	ctx.globalAlpha = cmd.alpha * (0.2 + 0.16 * Math.sin(time * 2.6 + cmd.phase));
	ctx.fillStyle = cmd.accent;
	for (let k = 0; k < 4; k++) {
		const rw = Math.max(1, 4 - k);
		ctx.fillRect(
			Math.round(px - rw / 2 + Math.sin(time * 2 + k + cmd.phase)),
			waterline + 1 + k,
			rw,
			1,
		);
	}
	ctx.globalAlpha = 1;

	ctx.globalAlpha = cmd.alpha;
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(sprite, px - Math.round(w / 2), py - Math.round(h / 2), w, h);

	if (cmd.selected) {
		const pulse = 0.55 + 0.45 * Math.sin(time * 2.6 + cmd.phase);
		ctx.fillStyle = cmd.accent;
		for (let d = 0; d < 10; d++) {
			const angle = (d / 10) * Math.PI * 2;
			const rx = w * (0.58 + (d % 2) * 0.06);
			const ry = h * (0.58 + (d % 2) * 0.06);
			ctx.globalAlpha = cmd.alpha * (0.3 + pulse * 0.42);
			ctx.fillRect(
				Math.round(px + Math.cos(angle) * rx),
				Math.round(py + Math.sin(angle) * ry),
				1,
				1,
			);
		}
		ctx.globalAlpha = 1;
	}
	ctx.globalAlpha = 1;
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
	const originalRef = useRef<HTMLDivElement>(null);
	const [comparing, setComparing] = useState(false);
	const [split, setSplit] = useState(48);
	const nodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
	const isDraggingRef = useRef(false);
	const drag = useRef({ active: false, x: 0, y: 0 });
	const cursorTarget = useRef(posts.length - 1);
	const cursorCur = useRef(posts.length - 1);
	const selectedRef = useRef(posts.length - 1);
	const camTarget = useRef<Camera>({ ...DEFAULT_CAMERA });
	const camCur = useRef<Camera>({ ...DEFAULT_CAMERA });
	const sceneRef = useRef<{ image: HTMLImageElement | null }>({ image: null });
	const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const [image, setImage] = useState<HTMLImageElement | null>(null);
	const [boats, setBoats] = useState<BoatAssets | null>(null);
	const [loadError, setLoadError] = useState(false);
	const [entered, setEntered] = useState(false);
	const [igniting, setIgniting] = useState(false);
	const [labelsOn, setLabelsOn] = useState(false);
	const [nearestIndex, setNearestIndex] = useState(posts.length - 1);
	const [focusYear, setFocusYear] = useState<string | null>(null);
	const [zoomHud, setZoomHud] = useState("1.0×");

	const stageDark = dark;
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
		loadBoatImages()
			.then((assets) => {
				if (alive) setBoats(assets);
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

	const cursorToIndex = useCallback(
		(index: number) => {
			const n = posts.length;
			if (!n) return;
			const cur = cursorTarget.current;
			cursorTarget.current = cur + cyclicDelta(index, cur, n);
		},
		[posts.length],
	);

	const selectIndex = useCallback(
		(index: number, options?: { focus?: boolean }) => {
			if (!posts.length) return;
			const i = clamp(index, 0, posts.length - 1);
			cursorToIndex(i);
			const post = posts[i];
			const y = yearOf(post?.created);
			if (options?.focus !== false) {
				setFocusYear(y);
				if (focusTimer.current) clearTimeout(focusTimer.current);
				focusTimer.current = setTimeout(() => setFocusYear(null), FOCUS_DURATION);
			}
			if (camTarget.current.zoom > 1.05) {
				const p = boatPose(index, 0);
				camTarget.current = { ...camTarget.current, x: p.u, y: p.v };
			}
		},
		[cursorToIndex, posts],
	);

	const stepNote = useCallback((dir: number) => {
		cursorTarget.current = Math.round(cursorTarget.current) + dir;
	}, []);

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
			let hi = -1;
			for (let i = 0; i < posts.length; i++) {
				if (yearOf(posts[i].created) === y) hi = i;
			}
			if (hi < 0) return;
			const p = boatPose(hi, 0);
			camTarget.current = { x: p.u, y: p.v, zoom: 1.45 };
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
		if (!canvas || !img || !boats) return;
		const ctx = canvas.getContext("2d", { alpha: false });
		if (!ctx) return;

		const scene = getSceneIndices(img);
		const palette = paletteRgb(stageDark);
		const imgAspect = img.width / img.height;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
		const N = posts.length;
		const noteAccents = posts.map((post) =>
			hexOf(adaptTheme(YEAR_THEME[yearOf(post.created)] ?? FALLBACK, stageDark).lit),
		);
		const motes = Array.from({ length: 28 }, (_, i) => ({
			t: (i * 0.618 + 0.11) % 1,
			lat: (((i * 37) % 19) / 19 - 0.5) * 1.45,
			speed: 0.008 + ((i * 13) % 9) * 0.0016,
			phase: i * 1.73,
		}));
		const commands: BoatCommand[] = [];

		let W = 0;
		let H = 0;
		let cols = 1;
		let rows = 1;
		let frame: ImageData | null = null;
		let raf = 0;
		let last = performance.now();
		let time = 0;
		let hud = "";

		const resize = () => {
			W = window.innerWidth;
			H = window.innerHeight;
			// Fixed 192-cell width matches the scene index plate one-to-one; CSS upsamples with pixelated.
			cols = scene.w;
			rows = Math.max(1, Math.round((cols * H) / W));
			canvas.width = cols;
			canvas.height = rows;
			canvas.style.width = `${W}px`;
			canvas.style.height = `${H}px`;
			frame = ctx.createImageData(cols, rows);
		};
		resize();

		const draw = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (!reduced) time += dt;
			const follow = 1 - Math.exp(-dt * 9);
			if (reduced) {
				camCur.current = { ...camTarget.current };
				cursorCur.current = cursorTarget.current;
			} else {
				camCur.current.x += (camTarget.current.x - camCur.current.x) * follow;
				camCur.current.y += (camTarget.current.y - camCur.current.y) * follow;
				camCur.current.zoom += (camTarget.current.zoom - camCur.current.zoom) * follow;
				cursorCur.current += (cursorTarget.current - cursorCur.current) * (1 - Math.exp(-dt * 7.5));
			}
			if (N > 0) {
				const nowIndex = mod(Math.round(cursorCur.current), N);
				if (nowIndex !== selectedRef.current) {
					selectedRef.current = nowIndex;
					setNearestIndex(nowIndex);
				}
			}
			const zoom = camCur.current.zoom;
			const nextHud = `${zoom.toFixed(1)}×`;
			if (nextHud !== hud) {
				hud = nextHud;
				setZoomHud(nextHud);
			}
			const view = getViewRect(cols / rows, imgAspect, camCur.current);
			// Reveal the source at the exact same crop, even during pan and zoom.
			const photo = originalRef.current;
			if (photo) {
				photo.style.backgroundSize = `${100 / view.vw}% ${100 / view.vh}%`;
				photo.style.backgroundPosition = `${(-view.u0 * W) / view.vw}px ${(-view.v0 * H) / view.vh}px`;
			}

			// Sample the index plate directly onto the canvas grid: no scaled blits, no distortion.
			if (frame) {
				const data = frame.data;
				const colSrc = new Uint16Array(cols);
				for (let x = 0; x < cols; x++) {
					const ix = Math.floor((view.u0 + ((x + 0.5) / cols) * view.vw) * scene.w);
					colSrc[x] = Math.max(0, Math.min(scene.w - 1, ix));
				}
				let p = 0;
				for (let y = 0; y < rows; y++) {
					const iy = Math.max(
						0,
						Math.min(scene.h - 1, Math.floor((view.v0 + ((y + 0.5) / rows) * view.vh) * scene.h)),
					);
					const rowBase = iy * scene.w;
					for (let x = 0; x < cols; x++) {
						const c = palette[scene.indices[rowBase + colSrc[x]]];
						data[p++] = c[0];
						data[p++] = c[1];
						data[p++] = c[2];
						data[p++] = 255;
					}
				}
				ctx.putImageData(frame, 0, 0);
			}
			ctx.imageSmoothingEnabled = false;

			// Drifting pixel glints on the canal, locked to the scene pixel grid.
			const glint = palette[LIGHT_INDEX];
			for (let i = 0; i < motes.length; i++) {
				const m = motes[i];
				const t = (m.t + time * m.speed * 6) % 1;
				const p = laneUV(t, m.lat);
				const s = projectPoint(p.u, p.v, view, cols, rows);
				if (!s.visible) continue;
				const twinkle = 0.5 + 0.5 * Math.sin(time * 1.9 + m.phase);
				const alpha = (stageDark ? 0.18 + twinkle * 0.32 : 0.16 + twinkle * 0.3).toFixed(2);
				ctx.fillStyle = `rgba(${glint[0]},${glint[1]},${glint[2]},${alpha})`;
				ctx.fillRect(Math.round(s.x), Math.round(s.y), twinkle > 0.62 ? 2 : 1, 1);
			}

			commands.length = 0;
			for (let i = 0; i < N; i++) {
				const d = passageDelta(i, cursorCur.current, N);
				if (d < WINDOW_START || d >= WINDOW_END) continue;
				const pose = boatPose(i, d);
				commands.push({
					t: pose.t,
					u: pose.u,
					v: pose.v,
					accent: noteAccents[i],
					selected: i === selectedRef.current,
					kind: BOAT_KINDS[i % BOAT_KINDS.length],
					alpha: fadeForDelta(d),
					phase: i * 0.83,
					index: i,
				});
			}
			commands.sort((a, b) => a.t - b.t);
			for (const cmd of commands) {
				const s = projectPoint(cmd.u, cmd.v, view, cols, rows);
				if (!s.visible) continue;
				drawBoat(ctx, cmd, s.x, s.y, time, stageDark, view, cols, rows, boats);
			}

			const nodes = nodeRefs.current;
			for (let i = 0; i < N; i++) {
				const el = nodes[i];
				if (!el) continue;
				const d = passageDelta(i, cursorCur.current, N);
				if (d < WINDOW_START || d >= WINDOW_END) {
					el.hidden = true;
					el.style.opacity = "0";
					el.style.pointerEvents = "none";
					continue;
				}
				const fade = fadeForDelta(d);
				const uv = boatPose(i, d);
				const s = projectPoint(uv.u, uv.v, view, W, H);
				const display = perspectiveBoatWidth(view, W, H, s.y);
				const size = clamp(Math.round(display * 0.68), 44, 240);
				el.style.width = `${size}px`;
				el.style.height = `${size}px`;
				el.style.zIndex = i === selectedRef.current ? "12" : "10";
				el.hidden = !s.visible || fade <= 0.2 || Boolean(originalRef.current);
				el.style.opacity = s.visible ? fade.toFixed(2) : "0";
				el.style.pointerEvents = s.visible && fade > 0.2 ? "auto" : "none";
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
			cursorTarget.current += clamp(dy, -140, 140) * 0.009;
		};

		const onDown = (e: PointerEvent) => {
			const target = e.target as HTMLElement | null;
			if (target?.closest?.("[data-river-ui], .site-chrome")) return;
			if (e.button !== 0) return;
			drag.current = { active: true, x: e.clientX, y: e.clientY };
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
				cursorTarget.current -= (dx / W) * Math.max(8, posts.length * 0.35);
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
			if (e.key === "Escape" && originalRef.current) {
				setComparing(false);
				return;
			}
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
		boats,
		hotkeys?.open,
		image,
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
			} ${igniting ? "river-igniting" : ""} ${stageDark ? "river-stage-dark" : "river-stage-light"}`}
			data-comparing={comparing}
			data-tone={stageDark ? "dark" : "auto"}
			style={{ background: stageDark ? "#06121d" : "#f4efe3" }}
		>
			<canvas ref={canvasRef} className="absolute inset-0" />
			{comparing && image && (
				<div
					className="river-print"
					data-river-ui
					style={{ "--divider": `${split}%` } as CSSProperties}
				>
					<div ref={originalRef} style={{ backgroundImage: `url(${image.src})` }} />
					<span className="print-divider">
						<ChevronsLeftRight size={22} />
					</span>
					<input
						type="range"
						aria-label="摄影底图与像素画对照"
						aria-valuetext={`底图 ${split}%`}
						min={0}
						max={100}
						value={split}
						onChange={(e) => setSplit(e.target.valueAsNumber)}
					/>
					<p>
						摄影底图 <span>/</span> 192 × 120 · 16 色
					</p>
				</div>
			)}
			<div className="river-grain pointer-events-none absolute inset-0 z-[6] opacity-[0.08]" />

			<div className={`transition-opacity duration-700 ${entered ? "opacity-100" : "opacity-0"}`}>
				<SiteNav
					active="river"
					actions={
						<span className="site-nav-tools" data-river-ui>
							<button
								type="button"
								aria-pressed={comparing}
								disabled={!image || !boats || loadError}
								onClick={() => setComparing((value) => !value)}
							>
								{comparing ? "结束对照" : "对照原图"}
							</button>
							<i aria-hidden="true" />
							<span className="site-nav-tools-readout">{zoomHud}</span>
							<i aria-hidden="true" />
							<button
								type="button"
								data-river-ui
								onClick={() => setLabelsOn((v) => !v)}
								className={labelsOn ? "is-on" : undefined}
								aria-pressed={labelsOn}
								title="显示标题 L"
							>
								标题
							</button>
							<i aria-hidden="true" />
							<button type="button" data-river-ui onClick={() => fitAll()} title="全景 1">
								全景
							</button>
							<i aria-hidden="true" />
							<button type="button" data-river-ui onClick={() => fitYear()} title="年份 2">
								年份
							</button>
						</span>
					}
				/>
			</div>

			{loadError && (
				<div className="river-error" role="alert">
					<p>河面素材未能加载。</p>
					<Link href="/index?type=笔记">直接浏览全部笔记</Link>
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

			{nearestPost && !comparing && (
				<div data-river-ui className="reading-slip">
					<button type="button" aria-label="上一篇" onClick={() => stepNote(-1)}>
						<ChevronLeft size={18} />
					</button>
					<Link
						href={nearestPost.permalink}
						className="river-note-card"
						aria-label={`阅读：${note.title}`}
					>
						<span className="river-note-meta">
							{note.year}.{note.date} <ArrowUpRight size={14} />
						</span>
						<span className="river-note-title">{note.title}</span>
					</Link>
					<button type="button" aria-label="下一篇" onClick={() => stepNote(1)}>
						<ChevronRight size={18} />
					</button>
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
								tabIndex={i === nearestIndex ? 0 : -1}
								aria-pressed={i === nearestIndex}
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
