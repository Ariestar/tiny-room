"use client";

import {
	ArrowUpLeft,
	Check,
	ChevronsLeftRight,
	Clock3,
	Layers,
	Link2,
	RotateCcw,
	X,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { Postcard } from "./postcard";
import {
	type Layer,
	layers,
	lighting,
	original,
	parseScene,
	type Scenery,
	serializeScene,
} from "./scenery";

const storageKey = "tiny-room:shore:v1";

// The same five transparent plates form both the panorama and the exploded view.
function Plate({ id }: { id: Layer }) {
	return (
		<span className={`plate plate-${id}`} aria-hidden="true">
			<span className="day-ink" />
			<span className="night-ink" />
		</span>
	);
}

export function Riverbank() {
	const { resolvedTheme } = useTheme();
	const [scene, setScene] = useState<Scenery>(original);
	const [ready, setReady] = useState(false);
	const [open, setOpen] = useState(false);
	const [preview, setPreview] = useState(false);
	const [selected, setSelected] = useState<Layer>("hour");
	const [share, setShare] = useState("");
	const [drag, setDrag] = useState<number | null>(null);
	const start = useRef<{ x: number; y: number } | null>(null);
	const fold = useRef<HTMLButtonElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const wasOpen = useRef(false);
	const lastTheme = useRef<string | undefined>(undefined);
	const baseHour = resolvedTheme === "dark" ? 22 : original.hour;

	useEffect(() => {
		if (!resolvedTheme) return;
		if (!lastTheme.current) {
			const params = new URLSearchParams(location.hash.slice(1));
			const shared = parseScene(params.get("scene"));
			const tint = params.get("tint");
			let saved: Scenery | null = null;
			try {
				saved = parseScene(sessionStorage.getItem(storageKey));
			} catch {
				// Storage can be disabled; editing and link sharing still work.
			}
			const view = shared ?? saved ?? { ...original, hour: baseHour };
			setScene(tint && /^[0-9a-f]{6}$/i.test(tint) ? { ...view, tint } : view);
			setOpen(location.hash === "#layers");
			setReady(true);
		} else if (lastTheme.current !== resolvedTheme) {
			setScene((current) => ({ ...current, hour: baseHour }));
		}
		lastTheme.current = resolvedTheme;
	}, [resolvedTheme, baseHour]);

	useEffect(() => {
		if (!ready) return;
		try {
			sessionStorage.setItem(storageKey, serializeScene(scene));
		} catch {
			// No persistence when the browser blocks storage.
		}
		if (/^#(scene=|tint=|layers$)/.test(location.hash)) {
			window.history.replaceState(null, "", location.pathname + location.search);
		}
		setShare("");
	}, [ready, scene]);

	useEffect(() => {
		if (open) {
			setPreview(false);
			close.current?.focus({ preventScroll: true });
		} else if (wasOpen.current) fold.current?.focus({ preventScroll: true });
		wasOpen.current = open;
		if (!open) return;
		function closeOnEscape(event: KeyboardEvent) {
			if (event.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(false);
		}
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [open]);

	function change(id: Layer, value: number) {
		setSelected(id);
		setScene((current) => ({ ...current, [id]: value }));
	}

	async function shareScene() {
		const link = new URL(location.href);
		link.hash = `scene=${serializeScene(scene)}`;
		try {
			await navigator.clipboard.writeText(link.href);
			setShare("copied");
		} catch {
			setShare(link.href);
		}
	}

	function pull(event: PointerEvent<HTMLButtonElement>) {
		if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const dx = start.current.x - event.clientX;
		const dy = start.current.y - event.clientY;
		if (Math.abs(dx) + Math.abs(dy) > 5) setDrag(Math.max(0, (dx + dy) * 0.85));
	}

	const { night, sunset } = lighting(scene.hour);
	const style = {
		...(ready && { "--night": night, "--dusk": sunset }),
		"--orbit": `${24 + (scene.hour / 23) * 32}%`,
		"--wind": `${168 / Math.max(1, scene.wind)}s`,
		"--cloud-offset": `${-scene.wind * 5}px`,
		"--drift": scene.wind ? "running" : "paused",
		"--bank-hue": `${scene.hue}deg`,
		"--glimmer": scene.tide / 100,
		"--mooring": `${(scene.boat / 512) * 100}%`,
		"--pull": `${drag ?? 0}px`,
		"--river-tint": scene.tint ? `#${scene.tint}` : "transparent",
	} as CSSProperties;

	return (
		<>
			<section
				className="diorama"
				data-open={open}
				data-pulling={drag !== null}
				style={style}
				aria-label="河边的小屋"
			>
				<div className="blueprint" id="scene-layers" inert={!open}>
					<div className="workbench">
						<div className="explosion" data-preview={preview}>
							{layers.map(({ id, name }, i) => (
								<button
									key={id}
									type="button"
									className="specimen"
									disabled={preview}
									style={{ "--level": i } as CSSProperties}
									aria-pressed={selected === id}
									aria-label={`调节${name}`}
									onClick={() => {
										setSelected(id);
										document.getElementById(`tune-${id}`)?.focus({ preventScroll: true });
									}}
								>
									<span className="slice">
										<Plate id={id} />
									</span>
									<span className="specimen-name">{name}</span>
								</button>
							))}
						</div>
						<div className="settings">
							<header>
								<h2>画面背后</h2>
								<button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}>
									<Layers size={16} />
									{preview ? "拆开" : "预览"}
								</button>
								<button type="button" ref={close} onClick={() => setOpen(false)}>
									<X size={16} />
									合上
								</button>
							</header>
							<p>试着换个时间，或让云停一会儿。</p>
							{layers.map(({ id, name, control, min, max, unit }) => (
								<label key={id} data-selected={id === selected}>
									<span>{control}</span>
									<input
										id={`tune-${id}`}
										type="range"
										aria-label={`${name} · ${control}`}
										min={min}
										max={max}
										value={scene[id]}
										onFocus={() => setSelected(id)}
										onChange={(event) => change(id, event.target.valueAsNumber)}
									/>
									<output>
										{id === "hour" ? String(scene[id]).padStart(2, "0") : scene[id]}
										{unit}
									</output>
								</label>
							))}
							<div className="tint-tools">
								<label>
									染水
									<input
										type="color"
										value={`#${scene.tint ?? "78bfc5"}`}
										onChange={(event) => {
											setSelected("tide");
											setScene({ ...scene, tint: event.currentTarget.value.slice(1) });
										}}
									/>
								</label>
								{scene.tint ? (
									<button type="button" onClick={() => setScene({ ...scene, tint: undefined })}>
										清除 #{scene.tint}
									</button>
								) : (
									<Link href="/gallery">从暗房取色</Link>
								)}
							</div>
							<div className="bench-actions">
								<button type="button" onClick={() => change("hour", new Date().getHours())}>
									<Clock3 />
									此刻
								</button>
								<button type="button" onClick={() => setScene({ ...original, hour: baseHour })}>
									<RotateCcw />
									还原
								</button>
								<button type="button" onClick={shareScene} aria-live="polite">
									{share === "copied" ? (
										<>
											<Check />
											已复制
										</>
									) : (
										<>
											<Link2 />
											复制风景链接
										</>
									)}
								</button>
							</div>
							{share.startsWith("http") && (
								<input
									readOnly
									aria-label="复制此风景链接"
									value={share}
									onFocus={(e) => e.target.select()}
								/>
							)}
						</div>
					</div>
				</div>
				<div className="panorama" inert={open}>
					<div className="artboard">
						{layers.map(({ id }) => (
							<Plate key={id} id={id} />
						))}
						<input
							className="paddle sundial"
							aria-label="拖动天空改变时间"
							type="range"
							min={0}
							max={23}
							value={scene.hour}
							aria-valuetext={`${scene.hour}:00`}
							onChange={(event) => change("hour", event.target.valueAsNumber)}
						/>
						<span className="boat-hint clock-hint">
							<ChevronsLeftRight size={14} />
							{String(scene.hour).padStart(2, "0")}:00
						</span>
						<Link className="landmark kiosk" href="/foodmap">
							<span>味觉图</span>
						</Link>
						<Link className="landmark cottage" href="/gallery">
							<span>暗房</span>
						</Link>
						<input
							className="paddle"
							type="range"
							aria-label="拖动水面划船"
							min={140}
							max={380}
							step={1}
							value={scene.boat}
							onChange={(event) => change("boat", event.target.valueAsNumber)}
						/>
						<span className="boat-hint">
							<ChevronsLeftRight size={14} />
							划船
						</span>
					</div>
				</div>
				{scene.tint && !open && (
					<button
						type="button"
						className="tint-receipt"
						onClick={() => setScene({ ...scene, tint: undefined })}
					>
						<span />
						撤下水色 <X size={14} />
					</button>
				)}
				<button
					className="peel"
					ref={fold}
					type="button"
					aria-controls="scene-layers"
					aria-expanded={open}
					inert={open}
					onPointerDown={(event) => {
						if (!event.isPrimary || event.button !== 0) return;
						event.currentTarget.setPointerCapture(event.pointerId);
						start.current = { x: event.clientX, y: event.clientY };
					}}
					onPointerMove={pull}
					onPointerCancel={() => {
						start.current = null;
						setDrag(null);
					}}
					onPointerUp={() => {
						if (start.current && (drag === null || drag > 38)) setOpen(true);
						start.current = null;
						setDrag(null);
					}}
					onClick={(event) => {
						if (event.detail === 0) setOpen(true);
					}}
				>
					<span className="paper-corner" />
					<span className="peel-text">
						<ArrowUpLeft size={17} />
						揭开画面
					</span>
					<Layers className="peel-mark" size={19} />
				</button>
			</section>
			<header className="signature folio">
				<div>
					<h1>
						你好，我是{" "}
						<Link href="/about" lang="en">
							Ariestar
						</Link>
						。
					</h1>
					<p>
						我把笔记放进河里，把照片装回胶卷，
						<wbr />
						也把去过的地方画在地图上。
					</p>
				</div>
				<Postcard scene={scene} style={style}>
					{layers.map(({ id }) => (
						<Plate key={id} id={id} />
					))}
				</Postcard>
			</header>
		</>
	);
}
