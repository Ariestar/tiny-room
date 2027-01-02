/**
 * Photo → indexed pixel art renderer for 笔记河.
 * One fixed, bundled source photo is sampled into a clean 16-color pixel plate.
 * Light and dark themes share the same quantized index map, so shapes and
 * regions stay identical across themes and only the palette changes.
 */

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
const SCENE_COLS = 192;
const SCENE_ROWS = 120;

/** Master palette (daylight), median-cut from the source photo so hues stay faithful. */
export const DAY_PALETTE = [
	"#f4f1d5",
	"#eadeaf",
	"#dbd5b4",
	"#a7d4c1",
	"#d0c392",
	"#c2ac7d",
	"#a8a582",
	"#85aa99",
	"#a7805c",
	"#8a7c66",
	"#6d7876",
	"#635e61",
	"#5f4547",
	"#423e51",
	"#3e2737",
	"#1a1329",
];

/**
 * Night palette, index-for-index with DAY_PALETTE:
 * each slot keeps its hue role but shifts into a moonlit slate/teal range.
 */
export const NIGHT_PALETTE = [
	"#8aa3a1",
	"#6f8987",
	"#5d7475",
	"#356a75",
	"#6f6a56",
	"#635c4a",
	"#555a4d",
	"#2c5058",
	"#5c4534",
	"#4a443a",
	"#364a4e",
	"#33363d",
	"#332a2d",
	"#232433",
	"#1d1724",
	"#0a0c16",
];

/** Darkest palette slot, used for sprite outlines and cast shadows. */
export const INK_INDEX = 15;
/** Lightest palette slot, used for wakes and water glints. */
export const LIGHT_INDEX = 0;

export const BOAT_KINDS = [
	"launch",
	"skiff",
	"narrowboat",
	"rowboat",
	"taxi",
	"rescue",
	"fishing",
] as const;

export type BoatKind = (typeof BOAT_KINDS)[number];

const BOAT_SOURCES: Record<BoatKind, string> = {
	launch: "/images/boats/boat-launch.png",
	skiff: "/images/boats/boat-skiff.png",
	narrowboat: "/images/boats/boat-narrowboat.png",
	rowboat: "/images/boats/boat-rowboat.png",
	taxi: "/images/boats/boat-taxi.png",
	rescue: "/images/boats/boat-rescue.png",
	fishing: "/images/boats/boat-fishing.png",
};

export interface BoatAssets {
	boats: Record<BoatKind, HTMLImageElement>;
}

function hexToRgb(hex: string): [number, number, number] {
	const n = Number.parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const dayRgb = DAY_PALETTE.map(hexToRgb);
const nightRgb = NIGHT_PALETTE.map(hexToRgb);

export function paletteRgb(dark: boolean) {
	return dark ? nightRgb : dayRgb;
}

const indexCache = new WeakMap<HTMLImageElement, { w: number; h: number; indices: Uint8Array }>();
let imagePromise: Promise<HTMLImageElement> | null = null;
let boatPromise: Promise<BoatAssets> | null = null;

function nearestIndex(r: number, g: number, b: number) {
	let best = 0;
	let bestD = Infinity;
	for (let k = 0; k < dayRgb.length; k++) {
		const p = dayRgb[k];
		const dr = r - p[0];
		const dg = g - p[1];
		const db = b - p[2];
		const d = dr * dr + dg * dg + db * db;
		if (d < bestD) {
			bestD = d;
			best = k;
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
	boatPromise = Promise.all(
		BOAT_KINDS.map((kind) => loadImage(BOAT_SOURCES[kind], `无法加载船只素材：${kind}`)),
	).then((images) => {
		const boats = {} as Record<BoatKind, HTMLImageElement>;
		BOAT_KINDS.forEach((kind, i) => {
			boats[kind] = images[i];
		});
		return { boats };
	});
	return boatPromise;
}

/** Remove isolated single-pixel colour noise without blurring region edges. */
function cleanIndices(indices: Uint8Array, w: number, h: number) {
	const out = new Uint8Array(indices);
	for (let y = 1; y < h - 1; y++) {
		for (let x = 1; x < w - 1; x++) {
			const i = y * w + x;
			const c = indices[i];
			const n = [indices[i - w], indices[i + w], indices[i - 1], indices[i + 1]];
			if (n.includes(c)) continue;
			let replacement = -1;
			for (const candidate of n) {
				let count = 0;
				for (const other of n) if (other === candidate) count++;
				if (count >= 2) {
					replacement = candidate;
					break;
				}
			}
			if (replacement >= 0) out[i] = replacement;
		}
	}
	return out;
}

function sampleIndices(image: HTMLImageElement, cols: number, rows: number) {
	const sample = document.createElement("canvas");
	sample.width = cols;
	sample.height = rows;
	const sctx = sample.getContext("2d", { willReadFrequently: true });
	if (!sctx) return { w: cols, h: rows, indices: new Uint8Array(cols * rows) };
	sctx.imageSmoothingEnabled = true;
	sctx.imageSmoothingQuality = "high";
	sctx.drawImage(image, 0, 0, cols, rows);
	const data = sctx.getImageData(0, 0, cols, rows).data;
	const raw = new Uint8Array(cols * rows);
	for (let i = 0, p = 0; i < raw.length; i++, p += 4) {
		raw[i] = nearestIndex(data[p], data[p + 1], data[p + 2]);
	}
	const cleaned = cleanIndices(raw, cols, rows);
	// A second pass removes the small speckles left after isolated-pixel cleanup.
	return { w: cols, h: rows, indices: cleanIndices(cleaned, cols, rows) };
}

/** The fixed low-resolution index plate shared by both themes. */
export function getSceneIndices(image: HTMLImageElement) {
	const cached = indexCache.get(image);
	if (cached) return cached;
	const built = sampleIndices(image, SCENE_COLS, SCENE_ROWS);
	indexCache.set(image, built);
	return built;
}

/** Downsample a transparent cutout into a palette-locked pixel sprite. */
export function pixelateImage(source: HTMLImageElement, width: number, dark: boolean) {
	const w = Math.max(6, width);
	const h = Math.max(4, Math.round((w * source.height) / source.width));
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) return canvas;
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(source, 0, 0, w, h);
	const image = ctx.getImageData(0, 0, w, h);
	const data = image.data;
	const palette = paletteRgb(dark);
	for (let i = 0, p = 0; i < w * h; i++, p += 4) {
		if (data[p + 3] < 128) {
			data[p + 3] = 0;
			continue;
		}
		const c = palette[nearestIndex(data[p], data[p + 1], data[p + 2])];
		data[p] = c[0];
		data[p + 1] = c[1];
		data[p + 2] = c[2];
		data[p + 3] = 255;
	}
	ctx.putImageData(image, 0, 0);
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
