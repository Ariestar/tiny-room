/**
 * Photo → character/pixel renderer for 笔记河.
 * One fixed, bundled source photo is sampled into either a colored ASCII plate
 * or an ordered-dither pixel plate. No image generation runs in the browser.
 */

export type RenderMode = "ascii" | "pixel";

export interface Camera {
	x: number;
	y: number;
	zoom: number;
}

export interface ViewRect {
	u0: number;
	v0: number;
	vw: number;
	vh: number;
}

const SOURCE = "/images/river-source.jpg";
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const ASCII_RAMP = " .,:;~-=+*x#%&@";
const ASCII_COLS = 168;
const ASCII_CW = 8;
const ASCII_CH = 13;

const DARK_COLORS: [number, number, number][] = [
	[7, 19, 31],
	[12, 35, 49],
	[23, 64, 78],
	[39, 101, 108],
	[74, 145, 141],
	[133, 188, 172],
	[202, 224, 201],
	[47, 36, 72],
	[88, 57, 94],
	[141, 66, 91],
	[198, 80, 84],
	[234, 126, 79],
	[249, 188, 113],
	[255, 233, 180],
];

const PIXEL_DAY = [
	"#142d3a",
	"#1e4654",
	"#2e6970",
	"#4b8d8d",
	"#7db6aa",
	"#b5d0b9",
	"#f2d9a6",
	"#f7e8c3",
	"#ffffff",
	"#6b3c36",
	"#9c4d3b",
	"#d0724c",
	"#e9a05e",
	"#3e3150",
	"#6d4e63",
	"#a66f77",
	"#2f3e2b",
	"#4c693a",
	"#7d924d",
	"#1b1f26",
	"#39434e",
	"#8e9aa0",
];

const PIXEL_NIGHT = [
	"#060d1b",
	"#0b1730",
	"#122646",
	"#1b395d",
	"#265175",
	"#32708b",
	"#5296a4",
	"#86c3b5",
	"#1c1a34",
	"#3b2d5c",
	"#5d3b70",
	"#8e4c78",
	"#c45d74",
	"#e98278",
	"#ffb37a",
	"#ffe0a3",
	"#fff4cf",
	"#0f2020",
	"#1a3a33",
	"#2d5840",
	"#4b7a4b",
];

const sceneCache = new Map<string, HTMLCanvasElement>();
let imagePromise: Promise<HTMLImageElement> | null = null;
let boatPromise: Promise<BoatAssets> | null = null;

export interface BoatAssets {
	launch: HTMLImageElement;
	skiff: HTMLImageElement;
}

function hexToRgb(hex: string): [number, number, number] {
	const n = Number.parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const pixelDayRgb = PIXEL_DAY.map(hexToRgb);
const pixelNightRgb = PIXEL_NIGHT.map(hexToRgb);

function bayer(x: number, y: number) {
	return (BAYER[((x & 3) << 2) | (y & 3)] + 0.5) / 16;
}

function nearest(r: number, g: number, b: number, palette: [number, number, number][]) {
	let best = palette[0];
	let bestD = Infinity;
	for (const p of palette) {
		const dr = r - p[0];
		const dg = g - p[1];
		const db = b - p[2];
		const d = dr * dr * 0.9 + dg * dg * 1.15 + db * db;
		if (d < bestD) {
			bestD = d;
			best = p;
		}
	}
	return best;
}

export function loadRiverImage() {
	if (imagePromise) return imagePromise;
	imagePromise = new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.decoding = "async";
		img.onload = async () => {
			try {
				await document.fonts.ready;
			} catch {
				// Font loading is best-effort; the monospace fallback still renders.
			}
			resolve(img);
		};
		img.onerror = () => reject(new Error("无法加载笔记河底图"));
		img.src = SOURCE;
	});
	return imagePromise;
}

function loadImage(src: string, error: string) {
	return new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.decoding = "async";
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(error));
		img.src = src;
	});
}

export function loadBoatImages() {
	if (boatPromise) return boatPromise;
	boatPromise = Promise.all([
		loadImage("/images/boats/boat-launch.png", "无法加载主船素材"),
		loadImage("/images/boats/boat-skiff.png", "无法加载小艇素材"),
	]).then(([launch, skiff]) => ({ launch, skiff }));
	return boatPromise;
}

function buildAscii(image: HTMLImageElement) {
	const canvas = document.createElement("canvas");
	const rows = Math.round((ASCII_COLS / (image.width / image.height)) * (ASCII_CW / ASCII_CH));
	const width = ASCII_COLS * ASCII_CW;
	const height = rows * ASCII_CH;
	canvas.width = width;
	canvas.height = height;

	const sample = document.createElement("canvas");
	sample.width = ASCII_COLS;
	sample.height = rows;
	const sctx = sample.getContext("2d", { willReadFrequently: true });
	if (!sctx) return canvas;
	sctx.imageSmoothingEnabled = true;
	sctx.drawImage(image, 0, 0, ASCII_COLS, rows);
	const pixels = sctx.getImageData(0, 0, ASCII_COLS, rows).data;

	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;
	ctx.fillStyle = "#06121d";
	ctx.fillRect(0, 0, width, height);
	ctx.font = `13px "JetBrains Mono", ui-monospace, monospace`;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";

	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < ASCII_COLS; x++) {
			const i = (y * ASCII_COLS + x) * 4;
			const r = pixels[i];
			const g = pixels[i + 1];
			const b = pixels[i + 2];
			const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
			const threshold = bayer(x, y) - 0.5;
			const density = lum ** 0.82 + threshold * 0.15;
			const idx = Math.max(
				0,
				Math.min(ASCII_RAMP.length - 1, Math.floor(density * ASCII_RAMP.length)),
			);
			const ch = ASCII_RAMP[idx];
			if (ch === " ") continue;
			const c = nearest(r, g, b, DARK_COLORS);
			ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
			ctx.fillText(ch, x * ASCII_CW + ASCII_CW / 2, y * ASCII_CH + ASCII_CH - 2);
		}
	}
	return canvas;
}

function buildPixel(image: HTMLImageElement, dark: boolean) {
	const canvas = document.createElement("canvas");
	const pw = 256;
	const ph = Math.round(pw / (image.width / image.height));
	canvas.width = pw;
	canvas.height = ph;

	const sample = document.createElement("canvas");
	sample.width = pw;
	sample.height = ph;
	const sctx = sample.getContext("2d", { willReadFrequently: true });
	if (!sctx) return canvas;
	sctx.imageSmoothingEnabled = true;
	sctx.drawImage(image, 0, 0, pw, ph);
	const src = sctx.getImageData(0, 0, pw, ph).data;
	const out = new ImageData(pw, ph);

	const palette = dark ? pixelNightRgb : pixelDayRgb;
	const colors = dark ? PIXEL_NIGHT : PIXEL_DAY;
	const strength = 30;
	for (let y = 0; y < ph; y++) {
		for (let x = 0; x < pw; x++) {
			const i = (y * pw + x) * 4;
			const d = (bayer(x, y) - 0.5) * strength;
			const r = Math.max(0, Math.min(255, src[i] + d));
			const g = Math.max(0, Math.min(255, src[i + 1] + d));
			const b = Math.max(0, Math.min(255, src[i + 2] + d));
			let best = 0;
			let bestD = Infinity;
			for (let k = 0; k < palette.length; k++) {
				const p = palette[k];
				const dr = r - p[0];
				const dg = g - p[1];
				const db = b - p[2];
				const dist = dr * dr * 0.9 + dg * dg * 1.15 + db * db;
				if (dist < bestD) {
					bestD = dist;
					best = k;
				}
			}
			const c = hexToRgb(colors[best]);
			out.data[i] = c[0];
			out.data[i + 1] = c[1];
			out.data[i + 2] = c[2];
			out.data[i + 3] = 255;
		}
	}
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;
	ctx.putImageData(out, 0, 0);
	return canvas;
}

/** Downsample a transparent cutout into a dithered, limited-palette pixel sprite. */
export function pixelateImage(source: HTMLImageElement, width: number, dark: boolean) {
	const height = Math.max(4, Math.round((width * source.height) / source.width));
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) return canvas;
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(source, 0, 0, width, height);
	const image = ctx.getImageData(0, 0, width, height);
	const palette = dark ? pixelNightRgb : pixelDayRgb;
	const strength = 24;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4;
			if (image.data[i + 3] < 112) {
				image.data[i + 3] = 0;
				continue;
			}
			const d = (bayer(x, y) - 0.5) * strength;
			const r = Math.max(0, Math.min(255, image.data[i] + d));
			const g = Math.max(0, Math.min(255, image.data[i + 1] + d));
			const b = Math.max(0, Math.min(255, image.data[i + 2] + d));
			let best = 0;
			let bestD = Infinity;
			for (let k = 0; k < palette.length; k++) {
				const p = palette[k];
				const dr = r - p[0];
				const dg = g - p[1];
				const db = b - p[2];
				const dist = dr * dr * 0.9 + dg * dg * 1.15 + db * db;
				if (dist < bestD) {
					bestD = dist;
					best = k;
				}
			}
			const c = palette[best];
			image.data[i] = c[0];
			image.data[i + 1] = c[1];
			image.data[i + 2] = c[2];
			image.data[i + 3] = 255;
		}
	}
	ctx.putImageData(image, 0, 0);
	return canvas;
}

export function getSceneCanvas(image: HTMLImageElement, dark: boolean, mode: RenderMode) {
	const key = `${mode}-${dark ? "dark" : "light"}`;
	const cached = sceneCache.get(key);
	if (cached) return cached;
	const canvas = mode === "ascii" ? buildAscii(image) : buildPixel(image, dark);
	sceneCache.set(key, canvas);
	return canvas;
}

/** Normalized view rectangle (u,v ∈ [0,1]) over the source image. */
export function getViewRect(viewAspect: number, imageAspect: number, cam: Camera): ViewRect {
	const ratio = viewAspect / imageAspect;
	let baseW = 1;
	let baseH = 1;
	if (ratio > 1) baseH = 1 / ratio;
	else baseW = ratio;
	const vw = baseW / cam.zoom;
	const vh = baseH / cam.zoom;
	const minX = vw / 2;
	const maxX = 1 - vw / 2;
	const minY = vh / 2;
	const maxY = 1 - vh / 2;
	const x = vw >= 1 ? 0.5 : Math.max(minX, Math.min(maxX, cam.x));
	const y = vh >= 1 ? 0.5 : Math.max(minY, Math.min(maxY, cam.y));
	return { u0: x - vw / 2, v0: y - vh / 2, vw, vh };
}

export function projectPoint(
	u: number,
	v: number,
	view: ViewRect,
	width: number,
	height: number,
): { x: number; y: number; visible: boolean } {
	const x = ((u - view.u0) / view.vw) * width;
	const y = ((v - view.v0) / view.vh) * height;
	return {
		x,
		y,
		visible: x >= -160 && x <= width + 160 && y >= -120 && y <= height + 120,
	};
}

/** The route of 28 note lights through the canal in the source photograph. */
const RIVER_PATH: [number, number][] = [
	[0.735, 0.545],
	[0.695, 0.59],
	[0.655, 0.64],
	[0.615, 0.695],
	[0.57, 0.75],
	[0.52, 0.8],
	[0.46, 0.85],
	[0.39, 0.89],
];

export function riverPoint(t: number): { u: number; v: number; nu: number; nv: number } {
	const clamped = Math.max(0, Math.min(1, t));
	const scaled = clamped * (RIVER_PATH.length - 1);
	const i = Math.min(RIVER_PATH.length - 2, Math.floor(scaled));
	const local = scaled - i;
	const a = RIVER_PATH[i];
	const b = RIVER_PATH[i + 1];
	const du = b[0] - a[0];
	const dv = b[1] - a[1];
	const len = Math.hypot(du, dv) || 1;
	return {
		u: a[0] + du * local,
		v: a[1] + dv * local,
		nu: -dv / len,
		nv: du / len,
	};
}
