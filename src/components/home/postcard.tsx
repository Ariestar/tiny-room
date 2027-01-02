"use client";

import { Download, Feather, RefreshCw, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { supportsHtmlInCanvas } from "@/components/blog/canvas-stage";
import { lighting, type Scenery } from "./scenery";

const stamps = [
	{ name: "小屋", image: "shore-day" },
	{ name: "河流", image: "print-river" },
	{ name: "胶卷", image: "print-film" },
	{ name: "地图", image: "print-map" },
];
const sources = ["horizon", "orbit", "clouds", "land", "boat"].flatMap((layer) => [
	`${layer}-day`,
	`${layer}-night`,
]);

async function loadPrints() {
	const entries = await Promise.all(
		[...sources, "ripples", ...stamps.map((s) => s.image)].map(async (name) => {
			const image = new Image();
			image.src = `/images/${name}.png`;
			await image.decode();
			return [name, image] as const;
		}),
	);
	return Object.fromEntries(entries);
}

type Prints = Awaited<ReturnType<typeof loadPrints>>;

// The portable print follows the same 512px artwork coordinates as the five HTML plates.
function drawLandscape(ctx: CanvasRenderingContext2D, photos: Prints, scene: Scenery) {
	const { night, sunset } = lighting(scene.hour);
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, 512, 224);
	ctx.clip();
	for (const mode of ["day", "night"]) {
		const plate = document.createElement("canvas");
		plate.width = 512;
		plate.height = 224;
		const ink = plate.getContext("2d");
		if (!ink) throw new Error("Canvas 2D unavailable");
		ink.drawImage(photos[`horizon-${mode}`], 0, 0);
		ink.drawImage(
			photos[`orbit-${mode}`],
			Math.round((0.24 + (scene.hour / 23) * 0.32) * 512) - 20,
			31,
		);
		if (sunset) {
			ink.fillStyle = `rgba(242,134,83,${sunset * 0.25})`;
			ink.fillRect(0, 0, 512, 160);
		}
		const offset = scene.wind * 5;
		ink.drawImage(photos[`clouds-${mode}`], -offset, 43);
		ink.drawImage(photos[`clouds-${mode}`], 512 - offset, 43);
		ink.filter = `hue-rotate(${scene.hue}deg)`;
		ink.drawImage(photos[`land-${mode}`], 0, 0);
		ink.filter = "none";
		if (scene.tint) {
			ink.globalCompositeOperation = "color";
			ink.fillStyle = `#${scene.tint}`;
			ink.fillRect(0, 175, 512, 49);
			ink.globalCompositeOperation = "source-over";
		}
		ink.globalAlpha = scene.tide / 100;
		ink.drawImage(photos.ripples, 0, 165);
		ink.globalAlpha = 1;
		ink.drawImage(photos[`boat-${mode}`], scene.boat - 20, 178);
		ctx.globalAlpha = mode === "day" ? 1 : night;
		ctx.drawImage(plate, 0, 0);
	}
	ctx.restore();
}

function letterpress(
	ctx: CanvasRenderingContext2D,
	message: string,
	date: string,
	stamp: HTMLImageElement,
) {
	ctx.save();
	ctx.fillStyle = "#fcf6e6";
	ctx.fillRect(0, 224, 512, 106);
	ctx.fillStyle = "#213b43";
	ctx.font = 'italic 23px "Instrument Serif",serif';
	ctx.fillText("Tiny Room", 20, 251);
	ctx.font = '15px "LXGW WenKai",serif';
	const rows = [""];
	for (const character of message) {
		const last = rows.length - 1;
		if (ctx.measureText(rows[last] + character).width > 315) rows.push(character);
		else rows[last] += character;
	}
	rows.forEach((row, i) => {
		ctx.fillText(row, 20, 279 + i * 22, 316);
	});
	ctx.translate(452, 274);
	ctx.rotate(0.09);
	ctx.fillStyle = "#fffef5";
	ctx.fillRect(-42, -32, 84, 64);
	ctx.fillStyle = "#e9dfca";
	for (let x = -39; x < 42; x += 6) {
		for (const y of [-32, 32]) {
			ctx.beginPath();
			ctx.arc(x, y, 1.6, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	const crop = (stamp.height * 74) / 52;
	ctx.drawImage(
		stamp,
		Math.max(0, stamp.width - crop),
		0,
		Math.min(stamp.width, crop),
		stamp.height,
		-37,
		-26,
		74,
		52,
	);
	ctx.translate(-63, 8);
	ctx.rotate(-0.37);
	ctx.fillStyle = ctx.strokeStyle = "#a44331";
	ctx.globalAlpha = 0.86;
	ctx.lineWidth = 0.9;
	for (const radius of [33, 30, 21]) {
		ctx.beginPath();
		ctx.arc(0, 0, radius, 0, Math.PI * 2);
		ctx.stroke();
	}
	for (const y of [-6, 0, 6]) {
		ctx.beginPath();
		ctx.moveTo(32, y);
		ctx.bezierCurveTo(44, y - 11, 55, y + 9, 70, y);
		ctx.stroke();
	}
	ctx.textAlign = "center";
	ctx.font = "bold 7px monospace";
	ctx.fillText("TINY ROOM", 0, -10);
	ctx.fillText("河 畔", 0, 14);
	ctx.fillRect(-28, -6, 56, 12);
	ctx.fillStyle = "#fff5dc";
	ctx.font = "bold 8px monospace";
	ctx.fillText(date, 0, 3);
	ctx.restore();
}

interface PaintCanvas extends HTMLCanvasElement {
	requestPaint(): void;
}
interface PaintContext extends CanvasRenderingContext2D {
	drawElementImage(element: Element, x: number, y: number, w: number, h: number): void;
}

export function Postcard({
	scene,
	style,
	children,
}: {
	scene: Scenery;
	style: CSSProperties;
	children: ReactNode;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const paper = useRef<HTMLCanvasElement>(null);
	const artwork = useRef<HTMLDivElement>(null);
	const [message, setMessage] = useState("见字如晤。今天的河面，留给你。");
	const [stamp, setStamp] = useState(0);
	const [opened, setOpened] = useState(false);
	const [prints, setPrints] = useState<Prints | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const [printed, setPrinted] = useState(false);
	const date = opened ? new Date().toLocaleDateString("sv-SE").replaceAll("-", ".") : "";

	useEffect(() => {
		if (!opened || prints || !loading) return;
		let cancelled = false;
		setError("");
		loadPrints().then(
			(images) => {
				if (!cancelled) setPrints(images);
			},
			() => {
				if (!cancelled) {
					setError("风景素材加载失败");
					setLoading(false);
				}
			},
		);
		return () => {
			cancelled = true;
		};
	}, [opened, prints, loading]);

	useEffect(() => {
		const canvas = paper.current as PaintCanvas | null;
		const layer = artwork.current;
		if (!opened || !canvas || !layer || !prints) return;
		setPrinted(false);
		setError("");
		let cancelled = false;
		let fallback = 0;
		const native = supportsHtmlInCanvas() && typeof canvas.requestPaint === "function";
		if (native) {
			canvas.setAttribute("content", "drawable");
			layer.setAttribute("drawable", "");
		}
		const ctx = canvas.getContext("2d") as PaintContext | null;
		if (!ctx) {
			setError("浏览器无法绘制明信片");
			return;
		}
		function render(useDom: boolean) {
			if (cancelled || !canvas || !ctx || !layer || !prints) return;
			clearTimeout(fallback);
			canvas.removeEventListener("paint", onPaint);
			ctx.setTransform(3, 0, 0, 3, 0, 0);
			ctx.imageSmoothingEnabled = false;
			ctx.clearRect(0, 0, 512, 330);
			if (useDom) {
				try {
					ctx.drawElementImage(layer, 0, 0, 512, 330);
					if (!ctx.getImageData(4, 4, 1, 1).data[3]) useDom = false;
				} catch (err) {
					if (!(err instanceof DOMException)) throw err;
					canvas.width = 1536;
					ctx.setTransform(3, 0, 0, 3, 0, 0);
					ctx.imageSmoothingEnabled = false;
					useDom = false;
				}
			}
			if (!useDom) drawLandscape(ctx, prints, scene);
			canvas.dataset.renderer = useDom ? "html" : "2d";
			letterpress(ctx, message, date, prints[stamps[stamp].image]);
			setPrinted(true);
		}
		function onPaint() {
			render(true);
		}
		Promise.allSettled([
			document.fonts.load('italic 23px "Instrument Serif"'),
			document.fonts.load('15px "LXGW WenKai"', message || "河"),
		]).then(() => {
			if (cancelled) return;
			if (native && typeof ctx.drawElementImage === "function") {
				canvas.addEventListener("paint", onPaint);
				canvas.requestPaint();
				fallback = window.setTimeout(() => render(false), 500);
			} else render(false);
		});
		return () => {
			cancelled = true;
			clearTimeout(fallback);
			canvas.removeEventListener("paint", onPaint);
		};
	}, [date, message, stamp, opened, prints, scene]);

	function download() {
		paper.current?.toBlob((blob) => {
			if (!blob) {
				setError("生成图片失败");
				return;
			}
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = `tiny-room-${date}.png`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 30000);
		});
	}

	return (
		<>
			<button
				type="button"
				className="write-card"
				aria-haspopup="dialog"
				onClick={() => {
					setOpened(true);
					setLoading(true);
					dialog.current?.showModal();
				}}
			>
				<span className="mail-art" aria-hidden="true">
					<span className="stamp">
						<span className="print print-house" />
					</span>
					<span className="cancellation">Tiny Room</span>
				</span>
				<span>
					<Feather size={15} />
					写张明信片
				</span>
			</button>
			<dialog
				className="mailroom"
				ref={dialog}
				aria-labelledby="mail-title"
				data-lenis-prevent
				onClose={() => {
					setOpened(false);
					setPrinted(false);
				}}
			>
				<header>
					<h2 id="mail-title">寄一段河岸</h2>
					<button type="button" onClick={() => dialog.current?.close()} aria-label="收起明信片">
						<X size={20} />
					</button>
				</header>
				{opened && (
					<div className="paper-preview">
						<canvas ref={paper} width={1536} height={990} aria-label={`河岸明信片：${message}`}>
							<div ref={artwork} style={style} className="paper-landscape">
								{children}
							</div>
						</canvas>
						{!prints && !error && <p role="status">正在冲印…</p>}
						{error && (
							<p role="alert">
								{error}。
								<button
									type="button"
									onClick={() => {
										setPrints(null);
										setLoading(true);
									}}
								>
									重试
								</button>
							</p>
						)}
					</div>
				)}
				<label className="mail-line">
					<input
						aria-label="明信片寄语"
						value={message}
						maxLength={36}
						placeholder="写一句想说的话"
						onChange={(e) => setMessage(e.currentTarget.value)}
					/>
					<small>{message.length} / 36</small>
				</label>
				<footer>
					<button type="button" onClick={() => setStamp((stamp + 1) % stamps.length)}>
						<RefreshCw size={15} />
						换邮票 · {stamps[stamp].name}
					</button>
					<button
						className="print-download"
						type="button"
						disabled={!printed || Boolean(error)}
						onClick={download}
					>
						<Download size={16} />
						保存图片
					</button>
				</footer>
			</dialog>
		</>
	);
}
