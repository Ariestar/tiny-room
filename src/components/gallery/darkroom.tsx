"use client";

import { gsap } from "gsap";
import { LayoutGrid, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
	type CSSProperties,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { SiteNav } from "@/components/ui/site-nav";
import type { GalleryRoll } from "@/lib/gallery/rolls";
import { computeZoomFit } from "@/lib/gallery/zoom";
import { cn } from "@/lib/utils/cn";

/** One shared transport tween — every animated pan goes through this. */
const TRANSPORT = { duration: 0.55, ease: "power3.out" };
/** Develop bloom starts as the transport settles. */
const DEVELOP_DELAY = 560;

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

type RGB = [number, number, number];

function shortDate(iso: string) {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}.${m}.${day}`;
}

function sampleAverageColor(url: string): Promise<RGB | null> {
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
					resolve(null);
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
					resolve(null);
					return;
				}
				const lift = (v: number) => Math.min(255, Math.round((v / n) * 0.72 + 48));
				resolve([lift(r), lift(g), lift(b)]);
			} catch {
				resolve(null);
			}
		};
		img.onerror = () => resolve(null);
		img.src = url;
	});
}

export function Darkroom({ rolls: rollsProp }: { rolls: GalleryRoll[] }) {
	const rolls = useMemo(
		() => (rollsProp.length > 0 || process.env.NODE_ENV === "production" ? rollsProp : DEMO_ROLLS),
		[rollsProp],
	);

	const hotkeys = useHotkeysOptional();
	const [rollIndex, setRollIndex] = useState(0);
	const [index, setIndex] = useState(0);
	const [developed, setDeveloped] = useState(false);
	const [zoomed, setZoomed] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [hoverId, setHoverId] = useState<string | null>(null);
	const [sample, setSample] = useState<{ url: string; rgb: RGB } | null>(null);
	const [ready, setReady] = useState<Record<string, boolean>>({});
	const [colorReady, setColorReady] = useState<Record<string, boolean>>({});
	const [photoSize, setPhotoSize] = useState<Record<string, { w: number; h: number }>>({});
	const [rolling, setRolling] = useState(false);
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetRef = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const sheet = sheetRef.current;
		if (!sheetOpen || !sheet) return;
		sheet.showModal();
		return () => sheet.close();
	}, [sheetOpen]);

	const stageRef = useRef<HTMLDivElement>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const trackRef = useRef<HTMLDivElement>(null);
	const stripRef = useRef<HTMLDivElement>(null);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		origin: number;
		moved: boolean;
		lastX: number;
		frameId: string | null;
	} | null>(null);
	const reduceMotion = useRef(false);
	const skipClick = useRef(false);
	const colorCache = useRef(new Map<string, RGB>());
	const wheelAccum = useRef(0);
	const wheelSettle = useRef(0);
	const indexRef = useRef(0);
	const rollIndexRef = useRef(0);
	const rollBusy = useRef(false);
	const firstCenter = useRef(true);

	const safeRollIndex = Math.min(rollIndex, Math.max(0, rolls.length - 1));
	const roll = rolls[safeRollIndex] ?? rolls[0];
	const source = roll?.photos ?? [];
	const current = source[index] ?? source[0];
	const tint =
		sample && sample.url === current?.imageUrl
			? sample.rgb.map((v) => v.toString(16).padStart(2, "0")).join("")
			: null;
	const glow = sample?.rgb ?? [196, 92, 42];
	const multiRoll = rolls.length > 1;
	const frameNo = String(index + 1).padStart(2, "0");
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

	useEffect(() => {
		reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}, []);

	useEffect(() => {
		const track = trackRef.current;
		if (!track) return;
		gsap.set(track, { x: 0, force3D: true });
		return () => {
			gsap.killTweensOf(track);
		};
	}, []);

	/** Track x that puts frame `frameId` at stage center (transform-safe). */
	const measureTargetX = useCallback((frameId: string): number | null => {
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return null;
		const el = track.querySelector<HTMLElement>(`[data-frame="${frameId}"]`);
		if (!el) return null;
		const stageRect = stage.getBoundingClientRect();
		const elRect = el.getBoundingClientRect();
		const currentX = Number(gsap.getProperty(track, "x")) || 0;
		const frameCenter = elRect.left + elRect.width / 2;
		const stageCenter = stageRect.left + stageRect.width / 2;
		return currentX + (stageCenter - frameCenter);
	}, []);

	/** Pan the track so frame `frameIndex` sits in the gate. */
	const centerOn = useCallback(
		(frameIndex: number, opts?: { immediate?: boolean }) => {
			const track = trackRef.current;
			if (!track) return;
			const frames = track.querySelectorAll<HTMLElement>("[data-frame]");
			const el = frames[frameIndex] ?? frames[0];
			const frameId = el?.dataset.frame;
			if (!frameId) return;
			const x = measureTargetX(frameId);
			if (x == null) return;
			gsap.killTweensOf(track);
			if (opts?.immediate || reduceMotion.current) {
				gsap.set(track, { x });
				return;
			}
			// Fresh tween per pan; overwrite retargets cleanly mid-flight.
			gsap.to(track, { x, ...TRANSPORT, overwrite: true });
		},
		[measureTargetX],
	);

	// Follow the active frame; first render snaps without animation.
	useEffect(() => {
		if (!current || rolling || rollBusy.current) return;
		const immediate = firstCenter.current;
		firstCenter.current = false;
		centerOn(index, { immediate });
	}, [centerOn, current, index, rolling]);

	const goTo = useCallback(
		(next: number) => {
			if (rollBusy.current) return;
			const clamped = Math.max(0, Math.min(source.length - 1, next));
			if (clamped !== indexRef.current) {
				indexRef.current = clamped;
				setIndex(clamped);
			}
		},
		[source.length],
	);

	const goBy = useCallback((delta: number) => goTo(indexRef.current + delta), [goTo]);

	/** Roll switch: fade strip out, swap state, snap center, fade back in. */
	const goToRoll = useCallback(
		(next: number) => {
			if (rolls.length <= 1 || rollBusy.current) return;
			const clamped = Math.max(0, Math.min(rolls.length - 1, next));
			if (clamped === rollIndexRef.current) return;

			rollBusy.current = true;
			setRolling(true);

			const strip = stripRef.current;
			let finished = false;
			const swapIn = () => {
				if (finished) return;
				finished = true;
				setIndex(0);
				setHoverId(null);
				setRollIndex(clamped);
				// Wait for the new roll to render, then snap center and fade back.
				requestAnimationFrame(() =>
					requestAnimationFrame(() => {
						centerOn(0, { immediate: true });
						if (strip) {
							gsap.to(strip, {
								autoAlpha: 1,
								duration: 0.3,
								ease: "power2.out",
							});
						}
						setRolling(false);
						rollBusy.current = false;
					}),
				);
			};

			if (!strip || reduceMotion.current) {
				swapIn();
				return;
			}

			gsap.killTweensOf(strip);
			const safety = window.setTimeout(swapIn, 400);
			gsap.to(strip, {
				autoAlpha: 0,
				duration: 0.18,
				ease: "power1.in",
				onComplete: () => {
					window.clearTimeout(safety);
					swapIn();
				},
			});
		},
		[centerOn, rolls.length],
	);

	const goRollBy = useCallback(
		(delta: number) => goToRoll(rollIndexRef.current + delta),
		[goToRoll],
	);

	const currentReady = current ? Boolean(ready[current.id]) : false;
	const currentColorReady = current ? Boolean(colorReady[current.id]) : false;
	const currentId = current?.id;

	// Develop: drop color on frame change, bloom once the pan has settled.
	// Waits for the color layer's own load so the ripple plays on a decoded image.
	useEffect(() => {
		setDeveloped(false);
		if (!currentId || !currentColorReady) return;
		const t = setTimeout(() => setDeveloped(true), reduceMotion.current ? 40 : DEVELOP_DELAY);
		return () => clearTimeout(t);
	}, [currentId, currentColorReady]);

	const toggleZoom = useCallback(() => {
		if (!currentReady) return;
		setZoomed((value) => !value);
	}, [currentReady]);

	const [zoomFit, setZoomFit] = useState({ scale: 1.38, dy: 0 });
	useEffect(() => {
		if (!zoomed) return;
		const apply = () => {
			const stage = stageRef.current;
			if (!stage) return;
			const gate = stage.querySelector<HTMLElement>(".film-frame.is-active .film-frame-gate");
			if (!gate) return;
			const wrap = gate.querySelector<HTMLElement>(".film-frame-image-wrap");
			const size = current ? photoSize[current.id] : null;
			setZoomFit(computeZoomFit(stage.getBoundingClientRect(), gate, wrap, size));
		};
		apply();
		window.addEventListener("resize", apply);
		return () => window.removeEventListener("resize", apply);
	}, [zoomed, current, photoSize]);

	/** Slide the center title over the brand slot while zoomed. */
	const [titleDx, setTitleDx] = useState(0);
	useEffect(() => {
		const root = rootRef.current;
		if (!root) return;
		const apply = () => {
			if (!zoomed) {
				setTitleDx(0);
				return;
			}
			const title = root.querySelector<HTMLElement>(".darkroom-title");
			const brand = root.querySelector<HTMLElement>(".darkroom-brand");
			if (!title || !brand) return;
			const t = title.getBoundingClientRect();
			const b = brand.getBoundingClientRect();
			setTitleDx(b.left - t.left);
		};
		apply();
		window.addEventListener("resize", apply);
		return () => window.removeEventListener("resize", apply);
	}, [zoomed]);

	useEffect(() => {
		if (!current) return;
		let cancelled = false;
		const cached = colorCache.current.get(current.imageUrl);
		if (cached) {
			setSample({ url: current.imageUrl, rgb: cached });
			return;
		}
		sampleAverageColor(current.imageUrl).then((rgb) => {
			if (cancelled) return;
			if (rgb) colorCache.current.set(current.imageUrl, rgb);
			setSample(rgb ? { url: current.imageUrl, rgb } : null);
		});
		return () => {
			cancelled = true;
		};
	}, [current?.imageUrl, current]);

	useEffect(() => {
		const onResize = () => centerOn(indexRef.current, { immediate: true });
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, [centerOn]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (
				hotkeys?.open ||
				e.metaKey ||
				e.ctrlKey ||
				e.altKey ||
				(e.repeat && e.key.toLowerCase() === "i")
			)
				return;
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
			if ((e.target as HTMLElement | null)?.isContentEditable) return;

			if (sheetOpen) {
				if (e.key === "Escape" || e.key.toLowerCase() === "i") {
					e.preventDefault();
					setSheetOpen(false);
				}
				return;
			}
			if (e.key.toLowerCase() === "i") {
				e.preventDefault();
				setSheetOpen(true);
				return;
			}
			if (e.key === " " && (tag === "BUTTON" || tag === "A")) return;
			if (e.key === "Escape" && zoomed) {
				toggleZoom();
				return;
			}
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
				if (!e.repeat) toggleZoom();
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
	}, [goBy, goRollBy, goTo, hotkeys?.open, sheetOpen, zoomed, source.length, toggleZoom]);

	// Native non-passive wheel: deltas accumulate, one frame per STEP of scroll.
	// No hard lock, so fast flicks keep switching instead of dropping input.
	useEffect(() => {
		const stage = stageRef.current;
		if (!stage) return;
		const STEP = 80;
		const onWheel = (e: WheelEvent) => {
			if (rollBusy.current) return;
			// Default: scroll frames. Shift+wheel switches rolls when multi-roll.
			const preferRoll = multiRoll && e.shiftKey;
			const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (!delta) return;
			e.preventDefault();
			wheelAccum.current += delta;
			const steps = Math.trunc(wheelAccum.current / STEP);
			if (steps) {
				wheelAccum.current -= steps * STEP;
				if (preferRoll) goRollBy(steps > 0 ? 1 : -1);
				else goBy(steps);
			}
			window.clearTimeout(wheelSettle.current);
			wheelSettle.current = window.setTimeout(() => {
				wheelAccum.current = 0;
			}, 120);
		};
		stage.addEventListener("wheel", onWheel, { passive: false });
		return () => {
			stage.removeEventListener("wheel", onWheel);
			window.clearTimeout(wheelSettle.current);
		};
	}, [goBy, goRollBy, multiRoll]);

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
		else centerOn(best);
	}, [centerOn, goTo]);

	const onPointerDown = (e: ReactPointerEvent) => {
		if (rollBusy.current) return;
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return;
		const currentX = Number(gsap.getProperty(track, "x")) || 0;
		gsap.killTweensOf(track);
		gsap.set(track, { x: currentX });
		const target = e.target as HTMLElement | null;
		dragRef.current = {
			pointerId: e.pointerId,
			startX: e.clientX,
			origin: currentX,
			moved: false,
			lastX: e.clientX,
			frameId: target?.closest("[data-frame]")?.getAttribute("data-frame") ?? null,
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
		gsap.set(track, { x: drag.origin + dx });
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
		const frameId = drag.frameId;
		dragRef.current = null;
		setDragging(false);
		if (stage) stage.style.setProperty("--film-sheen", "48%");
		if (moved) {
			snapNearest();
		} else if (frameId) {
			const idx = source.findIndex((p) => p.id === frameId);
			if (idx === indexRef.current) toggleZoom();
			else if (idx >= 0) goTo(idx);
		}
		requestAnimationFrame(() => {
			skipClick.current = false;
		});
	};

	if (!roll || !current) {
		return (
			<div className="darkroom darkroom-dark">
				<SiteNav active="darkroom" tone="dark" hideTheme />
				<div className="darkroom-empty">还没有照片</div>
			</div>
		);
	}

	const roomStyle = {
		"--room-glow": `${glow[0]}, ${glow[1]}, ${glow[2]}`,
		"--frame-zoom": String(zoomFit.scale),
		"--frame-zoom-dy": `${zoomFit.dy}px`,
		"--title-dx": `${titleDx}px`,
	} as CSSProperties;

	return (
		<div
			ref={rootRef}
			className={cn("darkroom", "darkroom-dark", developed && "is-room-lit", zoomed && "is-zoomed")}
			style={roomStyle}
		>
			<div className="darkroom-wash" aria-hidden />
			<div className="darkroom-ambient" aria-hidden />
			<div className="darkroom-vignette" aria-hidden />
			<div className="darkroom-grain" aria-hidden />

			<SiteNav
				active="darkroom"
				tone="dark"
				hideTheme
				actions={
					<>
						{tint && (
							<Link
								href={`/#tint=${tint}`}
								className="carry-color"
								aria-label="把照片的颜色带回首页，染上河面"
								title="把照片的颜色带回首页，染上河面"
							>
								<span style={{ background: `#${tint}` }} />
								带回小屋
							</Link>
						)}
						<button
							type="button"
							className={`site-chrome-btn site-chrome-text ${sheetOpen ? "is-on" : ""}`}
							onClick={() => setSheetOpen((v) => !v)}
							aria-pressed={sheetOpen}
							title="印样 I"
						>
							<LayoutGrid size={13} strokeWidth={1.6} aria-hidden="true" />
							<span>印样</span>
						</button>
					</>
				}
			/>

			<header className="darkroom-chrome">
				<div className="darkroom-chrome-row">
					<div className="darkroom-brand">
						<span className="darkroom-brand-room">暗房</span>
						<em className="darkroom-brand-mark" lang="en">
							Darkroom
						</em>
					</div>

					<div className={cn("darkroom-title", (developed || currentReady) && "is-shown")}>
						<span className="darkroom-title-text">{current.title || "未命名"}</span>
					</div>

					<div className="darkroom-meter">
						<span className="darkroom-frame-no">{frameNo}</span>
						<span className="darkroom-frame-total">/ {String(source.length).padStart(2, "0")}</span>
						<span className="darkroom-date">{shortDate(current.createdAt)}</span>
					</div>
				</div>
			</header>

			<div
				ref={stageRef}
				className={cn(
					"film-stage",
					dragging && "is-dragging",
					zoomed && "is-zoomed",
					rolling && "is-rolling",
				)}
				style={{ "--film-sheen": "48%" } as CSSProperties}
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
						tabIndex={0}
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
												active && zoomed && "is-zoomed",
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
													toggleZoom();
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
														onLoad={(e) => {
															const img = e.currentTarget;
															const id = photo.id;
															if (img.naturalWidth && img.naturalHeight) {
																setPhotoSize((prev) =>
																	prev[id]
																		? prev
																		: {
																				...prev,
																				[id]: { w: img.naturalWidth, h: img.naturalHeight },
																			},
																);
															}
															markReady(id);
														}}
													/>
													{/* color bloom over mono, expanded by radial mask.
														Mounted alongside the mono layer so both decode in parallel;
														develop waits for this layer's own load. */}
													{ad <= 2 && (
														<Image
															src={photo.imageUrl}
															alt=""
															fill
															sizes="(max-width: 900px) 86vw, 52vw"
															className="film-frame-image film-frame-color"
															priority={active}
															draggable={false}
															unoptimized={photo.imageUrl.includes("picsum.photos")}
															onLoad={() => {
																const id = photo.id;
																setColorReady((prev) =>
																	prev[id] ? prev : { ...prev, [id]: true },
																);
															}}
															onError={() => {
																const id = photo.id;
																setColorReady((prev) =>
																	prev[id] ? prev : { ...prev, [id]: true },
																);
															}}
														/>
													)}
													<span className="film-frame-grade" aria-hidden />
												</span>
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
								<span className="film-rebate-spacer" />
								{source.map((photo, i) => (
									<span
										key={photo.id}
										className={cn("film-rebate-cell", i === index && "is-active")}
									>
										{String(i + 1).padStart(2, "0")}
									</span>
								))}
								<span className="film-rebate-spacer" />
							</div>
						</div>
					</div>
				</div>
			</div>

			{sheetOpen && (
				<dialog
					ref={sheetRef}
					data-lenis-prevent=""
					className="contact-sheet"
					onCancel={() => setSheetOpen(false)}
					aria-label={`${roll.name} 印样`}
				>
					<div className="contact-sheet-head">
						<div>
							<span>印样</span>
							<b>{roll.name}</b>
							<em lang="en">Contact sheet</em>
						</div>
						<span className="contact-sheet-meta">{source.length} 张照片</span>
						<button
							type="button"
							className="contact-sheet-close"
							onClick={() => setSheetOpen(false)}
							aria-label="关闭印样"
						>
							<X size={16} strokeWidth={1.6} />
						</button>
					</div>
					<div className="contact-sheet-grid">
						{source.map((photo, i) => (
							<button
								key={photo.id}
								type="button"
								className={cn("cs-card", i === index && "is-sel")}
								onClick={() => {
									setSheetOpen(false);
									goTo(i);
								}}
								aria-label={photo.title || `第 ${i + 1} 格`}
							>
								<span className="cs-media">
									<Image
										src={photo.imageUrl}
										alt=""
										fill
										sizes="(max-width: 900px) 70vw, 30vw"
										unoptimized={photo.imageUrl.includes("picsum.photos")}
										draggable={false}
									/>
								</span>
								<span className="cs-mask" aria-hidden="true" />
								<span className="cs-type">{i + 1}</span>

								<span className="cs-cap">{photo.title || "未命名"}</span>
								<span className="cs-date">{shortDate(photo.createdAt)}</span>
							</button>
						))}
					</div>
				</dialog>
			)}
		</div>
	);
}
