"use client";

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type CSSProperties,
	type PointerEvent as ReactPointerEvent,
	type WheelEvent as ReactWheelEvent,
} from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { gsap } from "gsap";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { cn } from "@/lib/utils/cn";

export interface GalleryPhoto {
	id: string;
	title: string;
	imageUrl: string;
	description: string | null;
	createdAt: string;
	albumId?: string | null;
	albumName?: string | null;
}

export interface GalleryRoll {
	id: string;
	name: string;
	photos: GalleryPhoto[];
}

const LOOSE_ROLL_ID = "__loose__";
const LOOSE_ROLL_NAME = "散片";

const DEMO_ROLLS: GalleryRoll[] = [
	{
		id: "demo-roll-window",
		name: "室内光",
		photos: [
			{
				id: "demo-1",
				title: "窗边",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-window/1600/1066",
				createdAt: "2025-11-02T10:00:00.000Z",
			},
			{
				id: "demo-3",
				title: "空椅",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-chair/1600/1066",
				createdAt: "2025-06-07T08:40:00.000Z",
			},
			{
				id: "demo-6",
				title: "逆光",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-backlight/1600/1066",
				createdAt: "2024-08-30T17:45:00.000Z",
			},
		],
	},
	{
		id: "demo-roll-night",
		name: "夜色",
		photos: [
			{
				id: "demo-2",
				title: "河岸",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-river/1600/1066",
				createdAt: "2025-09-18T16:20:00.000Z",
			},
			{
				id: "demo-4",
				title: "夜路",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-night/1600/1066",
				createdAt: "2025-03-22T21:10:00.000Z",
			},
			{
				id: "demo-5",
				title: "雨停",
				description: null,
				imageUrl: "https://picsum.photos/seed/tinyroom-rain/1600/1066",
				createdAt: "2024-12-14T14:05:00.000Z",
			},
		],
	},
];

/** Group flat photos into rolls by album. Loose shots form a trailing "散片" roll. */
export function groupPhotosIntoRolls(photos: GalleryPhoto[]): GalleryRoll[] {
	if (!photos.length) return [];

	const byAlbum = new Map<string, GalleryRoll>();
	const loose: GalleryPhoto[] = [];

	for (const photo of photos) {
		const albumId = photo.albumId ?? null;
		if (!albumId) {
			loose.push(photo);
			continue;
		}
		const existing = byAlbum.get(albumId);
		if (existing) {
			existing.photos.push(photo);
		} else {
			byAlbum.set(albumId, {
				id: albumId,
				name: photo.albumName?.trim() || "未命名卷",
				photos: [photo],
			});
		}
	}

	const rolls = Array.from(byAlbum.values()).map((roll) => ({
		...roll,
		photos: [...roll.photos].sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
		),
	}));

	rolls.sort((a, b) => {
		const aTime = new Date(a.photos[0]?.createdAt ?? 0).getTime();
		const bTime = new Date(b.photos[0]?.createdAt ?? 0).getTime();
		return bTime - aTime;
	});

	if (loose.length) {
		rolls.push({
			id: LOOSE_ROLL_ID,
			name: LOOSE_ROLL_NAME,
			photos: [...loose].sort(
				(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
			),
		});
	}

	return rolls;
}

type RGB = [number, number, number];

function shortDate(iso: string) {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}.${m}.${day}`;
}

function sampleAverageColor(url: string): Promise<RGB> {
	return new Promise((resolve) => {
		const img = new window.Image();
		img.crossOrigin = "anonymous";
		img.decoding = "async";
		img.onload = () => {
			try {
				const size = 24;
				const canvas = document.createElement("canvas");
				canvas.width = size;
				canvas.height = size;
				const ctx = canvas.getContext("2d", { willReadFrequently: true });
				if (!ctx) {
					resolve([180, 120, 80]);
					return;
				}
				ctx.drawImage(img, 0, 0, size, size);
				const { data } = ctx.getImageData(0, 0, size, size);
				let r = 0;
				let g = 0;
				let b = 0;
				let n = 0;
				for (let i = 0; i < data.length; i += 4) {
					if (data[i + 3] < 16) continue;
					r += data[i];
					g += data[i + 1];
					b += data[i + 2];
					n++;
				}
				if (!n) {
					resolve([180, 120, 80]);
					return;
				}
				const lift = (v: number) => Math.min(255, Math.round((v / n) * 0.72 + 48));
				resolve([lift(r), lift(g), lift(b)]);
			} catch {
				resolve([180, 120, 80]);
			}
		};
		img.onerror = () => resolve([180, 120, 80]);
		img.src = url;
	});
}

export function Darkroom({
	rolls: rollsProp,
	photos,
}: {
	rolls?: GalleryRoll[];
	/** @deprecated prefer rolls; flat list is grouped into one roll */
	photos?: GalleryPhoto[];
}) {
	const rolls = useMemo(() => {
		if (rollsProp && rollsProp.length > 0) return rollsProp;
		if (photos && photos.length > 0) {
			const grouped = groupPhotosIntoRolls(photos);
			return grouped.length > 0 ? grouped : DEMO_ROLLS;
		}
		return DEMO_ROLLS;
	}, [rollsProp, photos]);

	const { resolvedTheme } = useTheme();
	const dark = resolvedTheme !== "light";
	const hotkeys = useHotkeysOptional();

	const [rollIndex, setRollIndex] = useState(0);
	const [index, setIndex] = useState(0);
	const [developed, setDeveloped] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [hoverId, setHoverId] = useState<string | null>(null);
	const [glow, setGlow] = useState<RGB>([196, 92, 42]);
	const [ready, setReady] = useState<Record<string, boolean>>({});
	const [rolling, setRolling] = useState(false);

	const stageRef = useRef<HTMLDivElement>(null);
	const trackRef = useRef<HTMLDivElement>(null);
	const stripRef = useRef<HTMLDivElement>(null);
	const xTo = useRef<((v: number) => gsap.core.Tween) | null>(null);
	const xPos = useRef(0);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		origin: number;
		moved: boolean;
		lastX: number;
	} | null>(null);
	const developTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const centerRaf = useRef(0);
	const reduceMotion = useRef(false);
	const skipClick = useRef(false);
	const colorCache = useRef(new Map<string, RGB>());
	const firstFrame = useRef(true);
	const wheelLock = useRef(false);
	const indexRef = useRef(0);
	const rollIndexRef = useRef(0);
	const rollBusy = useRef(false);
	const pendingDir = useRef(0);
	const mountedRoll = useRef<string | null>(null);

	const safeRollIndex = Math.min(rollIndex, Math.max(0, rolls.length - 1));
	const roll = rolls[safeRollIndex] ?? rolls[0];
	const source = roll?.photos ?? [];
	const current = source[index] ?? source[0];
	const multiRoll = rolls.length > 1;
	const frameNo = useMemo(() => String(index + 1).padStart(2, "0"), [index]);
	const rollNo = useMemo(
		() => String(safeRollIndex + 1).padStart(2, "0"),
		[safeRollIndex],
	);
	indexRef.current = index;
	rollIndexRef.current = safeRollIndex;

	// Keep roll/index in range if rolls change.
	useEffect(() => {
		if (rollIndex !== safeRollIndex) setRollIndex(safeRollIndex);
		if (index >= source.length) setIndex(Math.max(0, source.length - 1));
	}, [index, rollIndex, safeRollIndex, source.length]);

	const markReady = useCallback((id: string) => {
		setReady((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
	}, []);

	const readMetrics = useCallback(() => {
		// CSS vars are calc() expressions — parseFloat cannot resolve them.
		// Measure --film-h via .film-base (height: var(--film-h)), then apply the same ratios as CSS.
		const base = trackRef.current?.querySelector<HTMLElement>(".film-base");
		const measured = base?.getBoundingClientRect().height ?? 0;
		const filmH = measured > 40
			? measured
			: Math.min(window.innerHeight * 0.8, 860);
		const frameH = filmH * 0.72;
		const activeH = filmH * 0.84;
		return {
			frameH,
			activeH,
			frameW: frameH * 1.5,
			activeW: activeH * 1.5,
		};
	}, []);

	const bindXTo = useCallback((track: HTMLElement) => {
		xTo.current = gsap.quickTo(track, "x", {
			duration: 0.58,
			ease: "power3.out",
		});
	}, []);

	const setTrackX = useCallback(
		(x: number, animate: boolean) => {
			const track = trackRef.current;
			if (!track) return;
			xPos.current = x;
			if (!animate || reduceMotion.current) {
				gsap.set(track, { x });
				return;
			}
			if (!xTo.current) bindXTo(track);
			xTo.current?.(x);
		},
		[bindXTo],
	);

	/** Stable center measurement from live geometry (transform-safe). */
	const measureCenterX = useCallback((id: string) => {
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return null;
		const el = track.querySelector<HTMLElement>(`[data-frame="${id}"]`);
		if (!el) return null;
		const stageRect = stage.getBoundingClientRect();
		const elRect = el.getBoundingClientRect();
		const currentX = Number(gsap.getProperty(track, "x")) || 0;
		const frameCenter = elRect.left + elRect.width / 2;
		const stageCenter = stageRect.left + stageRect.width / 2;
		return currentX + (stageCenter - frameCenter);
	}, []);

	/**
	 * GSAP-driven frame switch:
	 * animate frame widths/heights (no CSS layout transition),
	 * and lock the active frame to stage center every tick.
	 */
	const animateToIndex = useCallback(
		(next: number, opts?: { immediate?: boolean; onComplete?: () => void }) => {
			const track = trackRef.current;
			const stage = stageRef.current;
			const strip = stripRef.current;
			if (!track || !stage) return;

			const frames = Array.from(
				track.querySelectorAll<HTMLElement>("[data-frame]"),
			);
			if (!frames.length) return;

			const { frameW, activeW, frameH, activeH } = readMetrics();
			const immediate = Boolean(opts?.immediate) || reduceMotion.current;
			const target = frames[next] ?? frames[0];
			const targetId = target?.dataset.frame;
			if (!targetId) return;

			frames.forEach((el) => {
				gsap.killTweensOf(el);
				const wrap = el.querySelector<HTMLElement>(".film-frame-image-wrap");
				if (wrap) gsap.killTweensOf(wrap);
			});
			gsap.killTweensOf(track);
			if (strip) gsap.killTweensOf(strip);

			const applySizes = (el: HTMLElement, active: boolean, animate: boolean, dur = 0.42) => {
				const wrap = el.querySelector<HTMLElement>(".film-frame-image-wrap");
				const w = active ? activeW : frameW;
				const h = active ? activeH : frameH;
				if (!animate) {
					gsap.set(el, { width: w });
					if (wrap) gsap.set(wrap, { height: h });
					return;
				}
				gsap.to(el, {
					width: w,
					duration: dur,
					ease: "power2.inOut",
					overwrite: "auto",
				});
				if (wrap) {
					gsap.to(wrap, {
						height: h,
						duration: dur,
						ease: "power2.inOut",
						overwrite: "auto",
					});
				}
			};

			const placeAt = (x: number) => {
				xPos.current = x;
				gsap.set(track, { x });
			};

			if (immediate) {
				frames.forEach((el, i) => applySizes(el, i === next, false));
				const x = measureCenterX(targetId);
				if (x != null) placeAt(x);
				if (strip) gsap.set(strip, { scale: 1, y: 0, transformOrigin: "50% 50%" });
				bindXTo(track);
				opts?.onComplete?.();
				return;
			}

			// Measure destination with final gate sizes, then restore current sizes.
			const startSizes = frames.map((el) => {
				const wrap = el.querySelector<HTMLElement>(".film-frame-image-wrap");
				return {
					el,
					wrap,
					w: el.getBoundingClientRect().width,
					h: wrap?.getBoundingClientRect().height ?? frameH,
				};
			});
			frames.forEach((el, i) => applySizes(el, i === next, false));
			const toX = measureCenterX(targetId);
			startSizes.forEach(({ el, wrap, w, h }) => {
				gsap.set(el, { width: w });
				if (wrap) gsap.set(wrap, { height: h });
			});

			const fromX = Number(gsap.getProperty(track, "x")) || xPos.current || 0;
			if (toX == null) {
				frames.forEach((el, i) => applySizes(el, i === next, true, 0.5));
				opts?.onComplete?.();
				return;
			}

			// Film transport: pull back → advance strip → push into gate.
			// Whole strip moves (not a floating photo pop).
			const host = strip ?? track;
			gsap.set(host, { transformOrigin: "50% 50%" });
			placeAt(fromX);

			const tl = gsap.timeline({
				overwrite: true,
				onComplete: () => {
					placeAt(toX);
					if (strip) gsap.set(strip, { scale: 1, y: 0 });
					bindXTo(track);
					opts?.onComplete?.();
				},
			});

			// 1) pull out of gate
			tl.to(host, {
				scale: 0.935,
				y: 10,
				duration: 0.16,
				ease: "power2.in",
			});

			// 2) advance the film while still slightly pulled back
			tl.add(() => {
				frames.forEach((el, i) => applySizes(el, i === next, true, 0.48));
			}, ">-0.02");
			tl.to(
				track,
				{
					x: toX,
					duration: 0.5,
					ease: "power2.inOut",
					onUpdate: () => {
						xPos.current = Number(gsap.getProperty(track, "x")) || toX;
					},
				},
				"<0.04",
			);

			// 3) push into the gate
			tl.to(
				host,
				{
					scale: 1,
					y: 0,
					duration: 0.22,
					ease: "power2.out",
				},
				">-0.08",
			);
		},
		[bindXTo, measureCenterX, readMetrics],
	);

	useEffect(() => {
		const track = trackRef.current;
		if (!track) return;
		gsap.set(track, { x: 0, force3D: true });
		bindXTo(track);
		return () => {
			xTo.current = null;
			gsap.killTweensOf(track);
		};
	}, [bindXTo]);

	// Center first frame + play enter animation when a roll becomes active.
	useEffect(() => {
		if (!roll?.id || !source[0]) return;
		if (rolling) return;

		const isSwap = mountedRoll.current != null && mountedRoll.current !== roll.id;
		mountedRoll.current = roll.id;
		firstFrame.current = true;

		const strip = stripRef.current;

		let raf2 = 0;
		const raf1 = requestAnimationFrame(() => {
			raf2 = requestAnimationFrame(() => {
				// snap layout + center for the new roll
				animateToIndex(0, { immediate: true });
				if (!strip) {
					pendingDir.current = 0;
					return;
				}
				if (!isSwap || reduceMotion.current) {
					gsap.set(strip, { autoAlpha: 1, scale: 1, clearProps: "filter,x" });
					pendingDir.current = 0;
					return;
				}
				gsap.fromTo(
					strip,
					{ autoAlpha: 0.1, scale: 0.988 },
					{
						autoAlpha: 1,
						scale: 1,
						duration: 0.42,
						ease: "power3.out",
						onComplete: () => {
							animateToIndex(0, { immediate: true });
							pendingDir.current = 0;
						},
					},
				);
			});
		});

		return () => {
			cancelAnimationFrame(raf1);
			cancelAnimationFrame(raf2);
		};
	}, [roll?.id, rolling, animateToIndex, source[0]?.id, source.length]);

	const goTo = useCallback(
		(next: number) => {
			if (rollBusy.current) return;
			const clamped = Math.max(0, Math.min(source.length - 1, next));
			if (clamped === indexRef.current) {
				animateToIndex(clamped);
				return;
			}
			setIndex(clamped);
		},
		[animateToIndex, source.length],
	);

	const goBy = useCallback((delta: number) => goTo(indexRef.current + delta), [goTo]);

	const goToRoll = useCallback(
		(next: number) => {
			if (rolls.length <= 1) return;
			const clamped = Math.max(0, Math.min(rolls.length - 1, next));
			if (clamped === rollIndexRef.current) return;
			if (rollBusy.current) return;

			const dir = clamped > rollIndexRef.current ? 1 : -1;
			pendingDir.current = dir;
			rollBusy.current = true;
			setRolling(true);

			const strip = stripRef.current;
			const track = trackRef.current;

			let done = false;
			const finish = () => {
				if (done) return;
				done = true;
				setIndex(0);
				setDeveloped(false);
				setHoverId(null);
				setRollIndex(clamped);
				requestAnimationFrame(() => {
					setRolling(false);
					rollBusy.current = false;
				});
			};

			if (!strip || reduceMotion.current) {
				finish();
				return;
			}

			gsap.killTweensOf(strip);
			if (track) gsap.killTweensOf(track);
			const safety = window.setTimeout(finish, 520);
			gsap.to(strip, {
				autoAlpha: 0.08,
				scale: 0.988,
				duration: 0.24,
				ease: "power2.in",
				onComplete: () => {
					window.clearTimeout(safety);
					finish();
				},
			});
		},
		[rolls.length],
	);

	const goRollBy = useCallback(
		(delta: number) => goToRoll(rollIndexRef.current + delta),
		[goToRoll],
	);

	const beginDevelop = useCallback(
		(opts?: { force?: boolean }) => {
			const id = current?.id;
			if (!id) return;
			if (!ready[id] && !opts?.force) return;
			if (developTimer.current) clearTimeout(developTimer.current);
			// Restart bloom so Space always has a visible response.
			setDeveloped(false);
			developTimer.current = setTimeout(() => {
				setDeveloped(true);
			}, reduceMotion.current ? 20 : opts?.force ? 50 : 90);
		},
		[current?.id, ready],
	);

	// Drop color when the frame changes; bloom waits until pan settles.
	useEffect(() => {
		reduceMotion.current =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (developTimer.current) clearTimeout(developTimer.current);
		setDeveloped(false);
		firstFrame.current = false;
		return () => {
			if (developTimer.current) clearTimeout(developTimer.current);
		};
	}, [index, current?.id, roll?.id]);

	useEffect(() => {
		if (!current) return;
		let cancelled = false;
		const cached = colorCache.current.get(current.imageUrl);
		if (cached) {
			setGlow(cached);
			return;
		}
		sampleAverageColor(current.imageUrl).then((rgb) => {
			if (cancelled) return;
			colorCache.current.set(current.imageUrl, rgb);
			setGlow(rgb);
		});
		return () => {
			cancelled = true;
		};
	}, [current?.imageUrl, current]);

	// Drive GSAP pan on index change; start bloom mid-slide so it overlaps the move.
	useEffect(() => {
		if (!current || rolling || rollBusy.current) return;
		let cancelled = false;
		let midTimer = 0;
		let raf2 = 0;
		let developedOnce = false;
		const tryDevelop = () => {
			if (cancelled || developedOnce) return;
			if (!(ready[current.id] || reduceMotion.current)) return;
			developedOnce = true;
			beginDevelop();
		};
		const raf1 = requestAnimationFrame(() => {
			raf2 = requestAnimationFrame(() => {
				animateToIndex(index, {
					// Fallback if image becomes ready only after settle.
					onComplete: () => {
						if (cancelled || developedOnce) return;
						if (ready[current.id]) {
							developedOnce = true;
							beginDevelop();
						}
					},
				});
				// Bloom while still sliding (~40% into the 0.58s pan) — less staged.
				midTimer = window.setTimeout(tryDevelop, reduceMotion.current ? 40 : 230);
			});
		});
		return () => {
			cancelled = true;
			cancelAnimationFrame(raf1);
			cancelAnimationFrame(raf2);
			window.clearTimeout(midTimer);
		};
	}, [animateToIndex, beginDevelop, current, index, ready, rolling]);

	// Image finished decoding after the mid-slide window — still develop once ready.
	useEffect(() => {
		const id = current?.id;
		if (!id || !ready[id] || developed || rolling || rollBusy.current) return;
		const t = window.setTimeout(() => {
			if (!rollBusy.current) beginDevelop();
		}, 280);
		return () => window.clearTimeout(t);
	}, [beginDevelop, current?.id, developed, ready, rolling]);

	useEffect(() => {
		const onResize = () => animateToIndex(indexRef.current, { immediate: true });
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, [animateToIndex]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (hotkeys?.open) return;
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
			if ((e.target as HTMLElement | null)?.isContentEditable) return;

			if (e.key === "ArrowLeft") {
				e.preventDefault();
				goBy(-1);
			} else if (e.key === "ArrowRight") {
				e.preventDefault();
				goBy(1);
			} else if (e.key === "ArrowUp" || e.key === "[") {
				e.preventDefault();
				goRollBy(-1);
			} else if (e.key === "ArrowDown" || e.key === "]") {
				e.preventDefault();
				goRollBy(1);
			} else if (e.key === " " || e.code === "Space") {
				e.preventDefault();
				beginDevelop({ force: true });
			} else if (e.key === "Home") {
				e.preventDefault();
				goTo(0);
			} else if (e.key === "End") {
				e.preventDefault();
				goTo(source.length - 1);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [beginDevelop, goBy, goRollBy, goTo, hotkeys?.open, source.length]);

	const onWheel = (e: ReactWheelEvent) => {
		if (rollBusy.current) return;
		// Default: scroll frames. Shift+wheel switches rolls when multi-roll.
		const preferRoll = multiRoll && e.shiftKey;
		const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
		if (Math.abs(delta) < 8 || wheelLock.current) return;
		e.preventDefault();
		wheelLock.current = true;
		if (preferRoll) goRollBy(delta > 0 ? 1 : -1);
		else goBy(delta > 0 ? 1 : -1);
		window.setTimeout(() => {
			wheelLock.current = false;
		}, 280);
	};

	const snapNearest = useCallback(() => {
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return;
		const stageRect = stage.getBoundingClientRect();
		const mid = stageRect.left + stageRect.width / 2;
		let best = 0;
		let bestDist = Number.POSITIVE_INFINITY;
		const frames = track.querySelectorAll<HTMLElement>("[data-frame]");
		frames.forEach((el, i) => {
			const rect = el.getBoundingClientRect();
			const center = rect.left + rect.width / 2;
			const dist = Math.abs(center - mid);
			if (dist < bestDist) {
				bestDist = dist;
				best = i;
			}
		});
		if (best !== indexRef.current) goTo(best);
		else animateToIndex(best);
	}, [animateToIndex, goTo]);

	const onPointerDown = (e: ReactPointerEvent) => {
		if (rollBusy.current) return;
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return;
		const currentX = Number(gsap.getProperty(track, "x")) || 0;
		xPos.current = currentX;
		gsap.killTweensOf(track);
		gsap.set(track, { x: currentX });
		// layout tweens continue; only pan is grabbed
		dragRef.current = {
			pointerId: e.pointerId,
			startX: e.clientX,
			origin: currentX,
			moved: false,
			lastX: e.clientX,
		};
		setDragging(true);
		stage.setPointerCapture(e.pointerId);
	};

	const onPointerMove = (e: ReactPointerEvent) => {
		const drag = dragRef.current;
		const track = trackRef.current;
		const stage = stageRef.current;
		if (!drag || !track || drag.pointerId !== e.pointerId) return;
		const dx = e.clientX - drag.startX;
		if (Math.abs(dx) > 4) {
			drag.moved = true;
			skipClick.current = true;
		}
		const next = drag.origin + dx;
		xPos.current = next;
		gsap.set(track, { x: next });
		const vel = e.clientX - drag.lastX;
		drag.lastX = e.clientX;
		if (stage) {
			const prev = Number.parseFloat(stage.style.getPropertyValue("--film-sheen") || "48");
			stage.style.setProperty("--film-sheen", `${Math.max(18, Math.min(82, prev + vel * 0.35))}%`);
		}
	};

	const onPointerUp = (e: ReactPointerEvent) => {
		const stage = stageRef.current;
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== e.pointerId) return;
		if (stage?.hasPointerCapture(e.pointerId)) {
			stage.releasePointerCapture(e.pointerId);
		}
		const moved = drag.moved;
		dragRef.current = null;
		setDragging(false);
		if (stage) stage.style.setProperty("--film-sheen", "48%");
		if (moved) snapNearest();
		requestAnimationFrame(() => {
			skipClick.current = false;
		});
	};

	if (!roll || !current) {
		return (
			<div className={cn("darkroom", dark ? "darkroom-dark" : "darkroom-light")}>
				<div className="darkroom-empty">还没有留下的瞬间。</div>
			</div>
		);
	}

	const roomStyle = {
		"--room-glow": `${glow[0]}, ${glow[1]}, ${glow[2]}`,
	} as CSSProperties;

	return (
		<div
			className={cn(
				"darkroom",
				dark ? "darkroom-dark" : "darkroom-light",
				developed && "is-room-lit",
			)}
			style={roomStyle}
		>
			<div className="darkroom-wash" aria-hidden />
			<div className="darkroom-ambient" aria-hidden />
			<div className="darkroom-vignette" aria-hidden />
			<div className="darkroom-grain" aria-hidden />

			<header className="darkroom-chrome">
				<div className="darkroom-chrome-row">
					<div className="darkroom-brand">
						<span className="darkroom-brand-mark">tiny.room</span>
						<span className="darkroom-brand-sep" />
						<span className="darkroom-brand-room">暗房</span>
					</div>

					<div className={cn("darkroom-title", (developed || ready[current.id]) && "is-shown")}>
						<span className="darkroom-title-text">{current.title || "未命名"}</span>
					</div>

					<div className="darkroom-meter">
						<span className="darkroom-frame-no">{frameNo}</span>
						<span className="darkroom-frame-total">
							/ {String(source.length).padStart(2, "0")}
						</span>
						<span className="darkroom-date">{shortDate(current.createdAt)}</span>
					</div>
				</div>

			</header>

			<div
				ref={stageRef}
				className={cn("film-stage", dragging && "is-dragging", rolling && "is-rolling")}
				style={{ "--film-sheen": "48%" } as CSSProperties}
				onWheel={onWheel}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerCancel={onPointerUp}
			>
				<div className="film-mask film-mask-left" aria-hidden />
				<div className="film-mask film-mask-right" aria-hidden />
				<div className="film-focus-rail" aria-hidden />

				<div ref={stripRef} className="film-strip">
					<div
						ref={trackRef}
						className="film-track"
						role="listbox"
						aria-label={`${roll.name} 胶卷`}
						aria-activedescendant={`frame-${current.id}`}
					>
						<div className="film-base">
							<div className="film-sheen" aria-hidden />
							<div className="film-edge-hi film-edge-hi-top" aria-hidden />
							<div className="film-edge-hi film-edge-hi-bottom" aria-hidden />

								<div className="film-sprockets film-sprockets-top" aria-hidden />

							<div className="film-frames">
								<div className="film-leader" aria-hidden>
									<span className="film-leader-burn" />
									<span>135</span>
								</div>

								{source.map((photo, i) => {
									const active = i === index;
									const ad = Math.abs(i - index);
									const near = ad === 1;
									const far = ad >= 2;
									const hovered = hoverId === photo.id;
									const loaded = Boolean(ready[photo.id]);
									return (
										<button
											key={photo.id}
											id={`frame-${photo.id}`}
											type="button"
											role="option"
											aria-selected={active}
											aria-label={photo.title || `第 ${i + 1} 格`}
											data-frame={photo.id}
											className={cn(
												"film-frame",
												active && "is-active",
												active && developed && loaded && "is-developed",
												near && "is-near",
												far && "is-far",
												hovered && !active && "is-hover",
												loaded && "is-loaded",
											)}
											onMouseEnter={() => setHoverId(photo.id)}
											onMouseLeave={() => setHoverId(null)}
											onFocus={() => setHoverId(photo.id)}
											onBlur={() => setHoverId(null)}
											onClick={() => {
												if (skipClick.current || dragging || rolling) return;
												if (active) {
													if (loaded) beginDevelop({ force: true });
													return;
												}
												goTo(i);
											}}
										>
											<span className="film-frame-gate">
												<span className="film-frame-image-wrap">
													{/* mono base — always present once loaded; never removed */}
													<Image
														src={photo.imageUrl}
														alt=""
														fill
														sizes="(max-width: 900px) 86vw, 52vw"
														className="film-frame-image film-frame-bw"
														priority={active || near}
														loading={active || near || ad <= 2 ? "eager" : "lazy"}
														unoptimized={photo.imageUrl.includes("picsum.photos")}
														draggable={false}
														onLoad={() => markReady(photo.id)}
														onLoadingComplete={() => markReady(photo.id)}
													/>
													{/*
														color bloom from center via radial mask.
														Only mount when loaded so we never mask an empty decode.
														Mono stays under it forever — no black hole.
													*/}
													{loaded && ad <= 2 && (
														<Image
															src={photo.imageUrl}
															alt=""
															fill
															sizes="(max-width: 900px) 86vw, 52vw"
															className="film-frame-image film-frame-color"
															priority={active}
															draggable={false}
															unoptimized={photo.imageUrl.includes("picsum.photos")}
														/>
													)}
													<span className="film-frame-grade" aria-hidden />
												</span>
											</span>
											<span className="film-frame-index" aria-hidden>
												{String(i + 1).padStart(2, "0")}
											</span>
										</button>
									);
								})}

								<div className="film-leader film-trailer" aria-hidden>
									<span className="film-leader-burn" />
									<span>END</span>
								</div>
							</div>

								<div className="film-sprockets film-sprockets-bottom" aria-hidden />

							<div className="film-rebate" aria-hidden>
								<span>
									TINY ROOM · {rollNo}/{String(rolls.length).padStart(2, "0")} · {roll.name}
								</span>
								<span>
									{frameNo} · {String(source.length).padStart(2, "0")}
								</span>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
