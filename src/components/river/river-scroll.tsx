"use client";

import { useTheme } from "next-themes";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import { adaptTheme, FALLBACK, hexOf, monthDay, YEAR_THEME, yearOf } from "@/lib/river/theme";
import { ArticleNode } from "./article-node";
import {
	type BoatAssets,
	type Camera,
	getSceneCanvas,
	getViewRect,
	loadBoatImages,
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

const CENTER_DEPTH = 0.64;
const DEPTH_STEP = 0.3;
const MAX_DEPTH = 0.9;
const BOAT_BASE_HEADING = Math.atan2(-0.31, -1);

interface BoatCommand {
	t: number;
	u: number;
	v: number;
	accent: string;
	selected: boolean;
	skiff: boolean;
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

/** Three depth slots at most: foreground, middle distance and the upstream approach. */
function depthForDelta(d: number) {
	return CENTER_DEPTH - DEPTH_STEP * d;
}

function laneAtDelta(d: number) {
	return 0.38 * Math.cos(Math.PI * (d - 1));
}

function boatUV(t: number, lane: number) {
	const p = riverPoint(t);
	const width = 0.022 + t * 0.095;
	return { u: p.u + p.nu * width * lane, v: p.v + p.nv * width * lane };
}

function laneUV(t: number, lat: number) {
	const p = riverPoint(t);
	const width = 0.022 + t * 0.095;
	return { u: p.u + p.nu * width * lat, v: p.v + p.nv * width * lat };
}

const boatSpriteCache = new Map<string, HTMLCanvasElement>();

/** Width follows the perspective slope measured from the two original boats in the photo. */
function perspectiveBoatWidth(
	view: ReturnType<typeof getViewRect>,
	W: number,
	H: number,
	y: number,
) {
	const v = view.v0 + (y / H) * view.vh;
	const surfaceWidth = W / view.vw;
	return Math.round(Math.max(72, 0.467 * (v - 0.396) * surfaceWidth) / 2) * 2;
}

function boatTurn(t: number, view: ReturnType<typeof getViewRect>, W: number, H: number) {
	const p0 = riverPoint(Math.max(0, t - 0.008));
	const p1 = riverPoint(Math.min(1, t + 0.008));
	const a = projectPoint(p0.u, p0.v, view, W, H);
	const b = projectPoint(p1.u, p1.v, view, W, H);
	let turn = Math.atan2(b.y - a.y, b.x - a.x) - BOAT_BASE_HEADING;
	while (turn > Math.PI) turn -= Math.PI * 2;
	while (turn < -Math.PI) turn += Math.PI * 2;
	return Math.round(turn * 25) / 25;
}

function getBoatSprite(assets: BoatAssets, skiff: boolean, width: number, turn: number) {
	const key = `${skiff ? "skiff" : "launch"}-${width}-${Math.round(turn * 25)}`;
	const cached = boatSpriteCache.get(key);
	if (cached) return cached;
	const source = skiff ? assets.skiff : assets.launch;
	const ratio = source.height / source.width;
	const cos = Math.cos(Math.abs(turn));
	const sin = Math.sin(Math.abs(turn));
	const boxW = cos + ratio * sin;
	const boxH = sin + ratio * cos;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = Math.max(8, Math.round((width * boxH) / boxW));
	const g = canvas.getContext("2d");
	if (g) {
		g.imageSmoothingEnabled = true;
		g.imageSmoothingQuality = "high";
		const drawW = width / boxW;
		const drawH = drawW * ratio;
		g.translate(canvas.width / 2, canvas.height / 2);
		g.rotate(turn);
		g.scale(-1, 1);
		g.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
	}
	boatSpriteCache.set(key, canvas);
	return canvas;
}

function drawBoat(
	ctx: CanvasRenderingContext2D,
	cmd: BoatCommand,
	x: number,
	y: number,
	time: number,
	stageDark: boolean,
	view: ReturnType<typeof getViewRect>,
	W: number,
	H: number,
	boats: BoatAssets,
) {
	const width = perspectiveBoatWidth(view, W, H, y);
	const turn = boatTurn(cmd.t, view, W, H);
	const sprite = getBoatSprite(boats, cmd.skiff, width, turn);
	const unit = Math.max(1, Math.round(width / 72));
	const bob = Math.round(
		Math.sin(time * 1.9 + cmd.phase) * (width > 170 ? 2.4 : width > 110 ? 1.6 : 0.8),
	);
	const px = Math.round(x);
	const py = Math.round(y + bob);
	const w = sprite.width;
	const h = sprite.height;

	const ahead = riverPoint(Math.min(1, cmd.t + 0.008));
	const sp = projectPoint(ahead.u, ahead.v, view, W, H);
	const dx = sp.x - x;
	const dy = sp.y - y;
	const len = Math.hypot(dx, dy) || 1;
	const ux = -dx / len;
	const uy = -dy / len;
	for (let k = 0; k < 3; k++) {
		const dist = w * 0.34 + unit * (8 + k * 8);
		const wx = Math.round(px + ux * dist + (k % 2 === 0 ? -unit * 2 : unit * 2));
		const wy = Math.round(py + uy * dist + unit * (3 + k));
		ctx.globalAlpha = 0.55 - k * 0.15;
		ctx.fillStyle = stageDark ? "#c7e6db" : "#fff9df";
		ctx.fillRect(wx, wy, unit * Math.max(2, 5 - k * 2), Math.max(1, Math.round(unit * 0.75)));
	}
	ctx.globalAlpha = 1;

	const waterline = py + Math.round(h * 0.26);
	ctx.globalAlpha = stageDark ? 0.4 : 0.24;
	ctx.fillStyle = stageDark ? "#02080f" : "#26343b";
	ctx.fillRect(Math.round(px - w * 0.28), waterline, Math.round(w * 0.56), Math.max(1, unit));
	ctx.globalAlpha = 0.2 + 0.16 * Math.sin(time * 2.6 + cmd.phase);
	ctx.fillStyle = cmd.accent;
	for (let k = 0; k < 4; k++) {
		const rw = unit * (5 - k);
		ctx.fillRect(
			Math.round(px - rw / 2 + Math.sin(time * 2 + k + cmd.phase) * unit),
			waterline + unit * (1.5 + k * 1.2),
			Math.max(2, rw),
			Math.max(1, Math.round(unit * 0.75)),
		);
	}
	ctx.globalAlpha = 1;

	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(sprite, px - Math.round(w / 2), py - Math.round(h / 2));

	if (cmd.selected) {
		const pulse = 0.55 + 0.45 * Math.sin(time * 2.6 + cmd.phase);
		ctx.fillStyle = cmd.accent;
		for (let d = 0; d < 14; d++) {
			const angle = (d / 14) * Math.PI * 2;
			const rx = w * (0.56 + (d % 2) * 0.06);
			const ry = h * (0.56 + (d % 2) * 0.06);
			ctx.globalAlpha = 0.3 + pulse * 0.42;
			ctx.fillRect(
				Math.round(px + Math.cos(angle) * rx),
				Math.round(py + Math.sin(angle) * ry),
				Math.max(2, unit),
				Math.max(2, unit),
			);
		}
		ctx.globalAlpha = 1;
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
	const drag = useRef({ active: false, x: 0, y: 0 });
	const cursorTarget = useRef(posts.length - 1);
	const cursorCur = useRef(posts.length - 1);
	const selectedRef = useRef(posts.length - 1);
	const camTarget = useRef<Camera>({ ...DEFAULT_CAMERA });
	const camCur = useRef<Camera>({ ...DEFAULT_CAMERA });
	const sceneRef = useRef<{ image: HTMLImageElement | null }>({ image: null });
	const modeTouched = useRef(false);
	const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const [image, setImage] = useState<HTMLImageElement | null>(null);
	const [boats, setBoats] = useState<BoatAssets | null>(null);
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
				const p = boatUV(CENTER_DEPTH, laneAtDelta(0));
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
			const p = boatUV(CENTER_DEPTH, laneAtDelta(0));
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

		const scene = getSceneCanvas(img, stageDark, mode);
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
			glyph: "~-=.".charAt(i % 4),
		}));
		const commands: BoatCommand[] = [];

		let W = 0;
		let H = 0;
		let dpr = 1;
		let raf = 0;
		let last = performance.now();
		let time = 0;
		let hud = "";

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
				const p = laneUV(t, m.lat);
				const s = projectPoint(p.u, p.v, view, W, H);
				if (!s.visible) continue;
				const twinkle = 0.5 + 0.5 * Math.sin(time * 1.9 + m.phase);
				if (mode === "ascii") {
					ctx.font = `11px "JetBrains Mono", ui-monospace, monospace`;
					ctx.textAlign = "center";
					ctx.textBaseline = "middle";
					ctx.fillStyle = stageDark
						? `rgba(160,222,207,${(0.2 + twinkle * 0.42).toFixed(2)})`
						: `rgba(34,105,103,${(0.24 + twinkle * 0.44).toFixed(2)})`;
					ctx.fillText(m.glyph, s.x, s.y);
				} else {
					ctx.fillStyle = stageDark
						? `rgba(255,230,170,${(0.25 + twinkle * 0.55).toFixed(2)})`
						: `rgba(255,255,255,${(0.35 + twinkle * 0.5).toFixed(2)})`;
					ctx.fillRect(Math.round(s.x), Math.round(s.y), twinkle > 0.55 ? 3 : 2, 2);
				}
			}

			commands.length = 0;
			for (let i = 0; i < N; i++) {
				const d = cyclicDelta(i, cursorCur.current, N);
				const t = depthForDelta(d);
				if (t <= 0.005 || t > MAX_DEPTH) continue;
				const uv = boatUV(t, laneAtDelta(d));
				commands.push({
					t,
					u: uv.u,
					v: uv.v,
					accent: noteAccents[i],
					selected: i === selectedRef.current,
					skiff: i % 3 === 1,
					phase: i * 0.83,
					index: i,
				});
			}
			commands.sort((a, b) => a.t - b.t);
			for (const cmd of commands) {
				const s = projectPoint(cmd.u, cmd.v, view, W, H);
				if (!s.visible) continue;
				drawBoat(ctx, cmd, s.x, s.y, time, stageDark, view, W, H, boats);
			}

			const nodes = nodeRefs.current;
			for (let i = 0; i < N; i++) {
				const el = nodes[i];
				if (!el) continue;
				const d = cyclicDelta(i, cursorCur.current, N);
				const t = depthForDelta(d);
				if (t <= 0.005 || t > MAX_DEPTH) {
					el.style.opacity = "0";
					el.style.pointerEvents = "none";
					continue;
				}
				const uv = boatUV(t, laneAtDelta(d));
				const s = projectPoint(uv.u, uv.v, view, W, H);
				const display = perspectiveBoatWidth(view, W, H, s.y);
				const size = clamp(Math.round(display * 0.68), 44, 240);
				el.style.width = `${size}px`;
				el.style.height = `${size}px`;
				el.style.zIndex = i === selectedRef.current ? "12" : "10";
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
		boats,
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
