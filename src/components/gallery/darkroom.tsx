"use client";

import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
	type WheelEvent as ReactWheelEvent,
} from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { useHotkeysOptional } from "@/components/hotkeys/hotkey-provider";
import { cn } from "@/lib/utils/cn";

export interface GalleryPhoto {
	id: string;
	title: string;
	imageUrl: string;
	description: string | null;
	createdAt: string;
}

const DEMO_PHOTOS: GalleryPhoto[] = [
	{
		id: "demo-1",
		title: "窗边",
		description: "午后斜进来的一层灰",
		imageUrl: "https://picsum.photos/seed/tinyroom-window/1600/1066",
		createdAt: "2025-11-02T10:00:00.000Z",
	},
	{
		id: "demo-2",
		title: "河岸",
		description: "水还没完全黑下来",
		imageUrl: "https://picsum.photos/seed/tinyroom-river/1600/1066",
		createdAt: "2025-09-18T16:20:00.000Z",
	},
	{
		id: "demo-3",
		title: "空椅",
		description: null,
		imageUrl: "https://picsum.photos/seed/tinyroom-chair/1600/1066",
		createdAt: "2025-06-07T08:40:00.000Z",
	},
	{
		id: "demo-4",
		title: "夜路",
		description: "只剩灯在呼吸",
		imageUrl: "https://picsum.photos/seed/tinyroom-night/1600/1066",
		createdAt: "2025-03-22T21:10:00.000Z",
	},
	{
		id: "demo-5",
		title: "雨停",
		description: "地面把天空翻了一面",
		imageUrl: "https://picsum.photos/seed/tinyroom-rain/1600/1066",
		createdAt: "2024-12-14T14:05:00.000Z",
	},
	{
		id: "demo-6",
		title: "逆光",
		description: null,
		imageUrl: "https://picsum.photos/seed/tinyroom-backlight/1600/1066",
		createdAt: "2024-08-30T17:45:00.000Z",
	},
];

function shortDate(iso: string) {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}.${m}.${day}`;
}

export function Darkroom({ photos }: { photos: GalleryPhoto[] }) {
	const source = photos.length > 0 ? photos : DEMO_PHOTOS;
	const isDemo = photos.length === 0;
	const { resolvedTheme } = useTheme();
	const dark = resolvedTheme !== "light";
	const hotkeys = useHotkeysOptional();

	const [index, setIndex] = useState(0);
	const [developed, setDeveloped] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [hoverId, setHoverId] = useState<string | null>(null);
	const [tx, setTx] = useState(0);

	const stageRef = useRef<HTMLDivElement>(null);
	const trackRef = useRef<HTMLDivElement>(null);
	const baseTx = useRef(0);
	const dragRef = useRef<{ x: number; origin: number; moved: boolean } | null>(null);
	const developTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const reduceMotion = useRef(false);
	const skipClick = useRef(false);

	const current = source[index] ?? source[0];
	const frameNo = useMemo(() => String(index + 1).padStart(2, "0"), [index]);
	const sprocketCount = Math.max(28, source.length * 6);

	const goTo = useCallback(
		(next: number) => {
			const clamped = Math.max(0, Math.min(source.length - 1, next));
			if (clamped === index) return;
			setIndex(clamped);
		},
		[index, source.length],
	);

	const goBy = useCallback((delta: number) => goTo(index + delta), [goTo, index]);

	const centerActive = useCallback(() => {
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track || !current) return;
		const el = track.querySelector<HTMLElement>(`[data-frame="${current.id}"]`);
		if (!el) return;
		const next = stage.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2);
		baseTx.current = next;
		setTx(next);
	}, [current]);

	// B&W → color
	useEffect(() => {
		reduceMotion.current =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		setDeveloped(false);
		if (developTimer.current) clearTimeout(developTimer.current);
		developTimer.current = setTimeout(
			() => setDeveloped(true),
			reduceMotion.current ? 0 : 560,
		);
		return () => {
			if (developTimer.current) clearTimeout(developTimer.current);
		};
	}, [index, current?.id]);

	// Dynamic center — measure after layout & after scale settles
	useLayoutEffect(() => {
		centerActive();
	}, [centerActive, source.length, developed]);

	useEffect(() => {
		const onResize = () => centerActive();
		window.addEventListener("resize", onResize);
		// re-center mid-transition when active frame width expands
		const t1 = window.setTimeout(centerActive, 180);
		const t2 = window.setTimeout(centerActive, 420);
		const t3 = window.setTimeout(centerActive, 700);
		return () => {
			window.removeEventListener("resize", onResize);
			window.clearTimeout(t1);
			window.clearTimeout(t2);
			window.clearTimeout(t3);
		};
	}, [centerActive, index]);

	// One key path only. Do not also register key:Arrow* on the hotkey
	// provider, or both fire and each arrow press skips two frames.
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
			} else if (e.key === " ") {
				e.preventDefault();
				setDeveloped(true);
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
	}, [goBy, goTo, hotkeys?.open, source.length]);

	const wheelLock = useRef(false);
	const onWheel = (e: ReactWheelEvent) => {
		const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
		if (Math.abs(delta) < 8 || wheelLock.current) return;
		e.preventDefault();
		wheelLock.current = true;
		goBy(delta > 0 ? 1 : -1);
		window.setTimeout(() => {
			wheelLock.current = false;
		}, 280);
	};

	// snap nearest frame after free pan settles
	const snapNearest = useCallback(() => {
		const stage = stageRef.current;
		const track = trackRef.current;
		if (!stage || !track) return;
		const mid = stage.clientWidth / 2;
		let best = 0;
		let bestDist = Number.POSITIVE_INFINITY;
		const frames = track.querySelectorAll<HTMLElement>("[data-frame]");
		frames.forEach((el, i) => {
			const center = el.offsetLeft + el.offsetWidth / 2 + baseTx.current;
			const dist = Math.abs(center - mid);
			if (dist < bestDist) {
				bestDist = dist;
				best = i;
			}
		});
		if (best !== index) goTo(best);
		else centerActive();
	}, [centerActive, goTo, index]);

	const onPointerDown = (e: ReactPointerEvent) => {
		const stage = stageRef.current;
		if (!stage) return;
		dragRef.current = { x: e.clientX, origin: baseTx.current, moved: false };
		setDragging(true);
		stage.setPointerCapture(e.pointerId);
	};

	const onPointerMove = (e: ReactPointerEvent) => {
		const drag = dragRef.current;
		if (!drag) return;
		const dx = e.clientX - drag.x;
		if (Math.abs(dx) > 4) {
			drag.moved = true;
			skipClick.current = true;
		}
		const next = drag.origin + dx;
		baseTx.current = next;
		setTx(next);
	};

	const onPointerUp = (e: ReactPointerEvent) => {
		const stage = stageRef.current;
		if (stage?.hasPointerCapture(e.pointerId)) {
			stage.releasePointerCapture(e.pointerId);
		}
		const moved = dragRef.current?.moved;
		dragRef.current = null;
		setDragging(false);
		if (moved) snapNearest();
		requestAnimationFrame(() => {
			setTimeout(() => {
				skipClick.current = false;
			}, 0);
		});
	};

	if (!current) {
		return (
			<div className={cn("darkroom", dark ? "darkroom-dark" : "darkroom-light")}>
				<div className="darkroom-empty">还没有留下的瞬间。</div>
			</div>
		);
	}

	const ease = reduceMotion.current
		? "none"
		: dragging
			? "none"
			: "transform 0.72s cubic-bezier(0.16, 1, 0.3, 1)";

	return (
		<div className={cn("darkroom", dark ? "darkroom-dark" : "darkroom-light")}>
			<div className="darkroom-wash" aria-hidden />
			<div className="darkroom-vignette" aria-hidden />
			<div className="darkroom-grain" aria-hidden />
			<div className="darkroom-focus-glow" aria-hidden />

			<header className="darkroom-chrome">
				<div className="darkroom-brand">
					<span className="darkroom-brand-mark">tiny.room</span>
					<span className="darkroom-brand-sep" />
					<span className="darkroom-brand-room">暗房</span>
				</div>
				<div className="darkroom-meter">
					<span className="darkroom-frame-no">{frameNo}</span>
					<span className="darkroom-frame-total">
						/ {String(source.length).padStart(2, "0")}
					</span>
					{isDemo && <span className="darkroom-demo">demo</span>}
				</div>
			</header>

			{/* full-height film stage */}
			<div
				ref={stageRef}
				className={cn("film-stage", dragging && "is-dragging")}
				onWheel={onWheel}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerCancel={onPointerUp}
			>
				<div className="film-mask film-mask-left" aria-hidden />
				<div className="film-mask film-mask-right" aria-hidden />
				<div className="film-focus-rail" aria-hidden />

				<div
					ref={trackRef}
					className="film-track"
					style={{
						transform: `translate3d(${tx}px, 0, 0)`,
						transition: ease,
					}}
					role="listbox"
					aria-label="胶卷"
					aria-activedescendant={`frame-${current.id}`}
				>
					<div className="film-base">
						<div className="film-sheen" aria-hidden />

						<div className="film-sprockets film-sprockets-top" aria-hidden>
							{Array.from({ length: sprocketCount }, (_, i) => (
								<span key={`t-${i}`} className="film-sprocket" />
							))}
						</div>

						<div className="film-frames">
							<div className="film-leader" aria-hidden>
								<span>135</span>
							</div>

							{source.map((photo, i) => {
								const active = i === index;
								const dist = Math.abs(i - index);
								const near = dist === 1;
								const far = dist >= 2;
								const hovered = hoverId === photo.id;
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
											active && developed && "is-developed",
											near && "is-near",
											far && "is-far",
											hovered && !active && "is-hover",
										)}
										onMouseEnter={() => setHoverId(photo.id)}
										onMouseLeave={() => setHoverId(null)}
										onFocus={() => setHoverId(photo.id)}
										onBlur={() => setHoverId(null)}
										onClick={() => {
											if (skipClick.current || dragging) return;
											if (active) {
												setDeveloped(true);
												return;
											}
											goTo(i);
										}}
									>
										<span className="film-frame-gate">
											<span className="film-frame-image-wrap">
												<Image
													src={photo.imageUrl}
													alt=""
													fill
													sizes={active ? "70vw" : "36vw"}
													className="film-frame-image"
													priority={active || near}
													unoptimized={photo.imageUrl.includes("picsum.photos")}
												/>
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
								<span>END</span>
							</div>
						</div>

						<div className="film-sprockets film-sprockets-bottom" aria-hidden>
							{Array.from({ length: sprocketCount }, (_, i) => (
								<span key={`b-${i}`} className="film-sprocket" />
							))}
						</div>

						<div className="film-rebate" aria-hidden>
							<span>TINY ROOM · 135</span>
							<span>
								{frameNo} · {String(source.length).padStart(2, "0")}
							</span>
						</div>
					</div>
				</div>
			</div>

			<footer className={cn("film-caption", developed && "is-shown")}>
				<div className="film-caption-line">
					{current.title ? (
						<h1 className="film-caption-title">{current.title}</h1>
					) : (
						<h1 className="film-caption-title is-muted">未命名</h1>
					)}
					<span className="film-caption-date">{shortDate(current.createdAt)}</span>
				</div>
				{current.description && (
					<p className="film-caption-text">{current.description}</p>
				)}
			</footer>
		</div>
	);
}
