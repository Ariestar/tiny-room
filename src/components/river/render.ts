import { halfWidthAt } from "@/lib/river/fit";
import { adaptTheme, FALLBACK, type RGB, type Theme, YEAR_THEME } from "@/lib/river/theme";
import { type Centerline, pointAtArc } from "@/lib/river/world";

const MAX_SAMPLES = 360;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export interface Samples {
	n: number;
	sx: Float32Array;
	sy: Float32Array;
	sdx: Float32Array;
	sdy: Float32Array;
	shw: Float32Array;
	sarc: Float32Array;
}

export function createSamples(): Samples {
	return {
		n: 0,
		sx: new Float32Array(MAX_SAMPLES),
		sy: new Float32Array(MAX_SAMPLES),
		sdx: new Float32Array(MAX_SAMPLES),
		sdy: new Float32Array(MAX_SAMPLES),
		shw: new Float32Array(MAX_SAMPLES),
		sarc: new Float32Array(MAX_SAMPLES),
	};
}

export interface YearPoint {
	year: string;
	arc: number;
}

export interface Particle {
	arc: number;
	lat: number;
	speed: number;
	r: number;
	a: number;
	phase: number;
}

export interface BankMark {
	arc: number;
	side: number;
	len: number;
	phase: number;
}

export interface FrameState {
	ctx: CanvasRenderingContext2D;
	cl: Centerline;
	W: number;
	H: number;
	dpr: number;
	time: number;
	dt: number;
	dark: boolean;
	blend: Theme;
	camArc: number;
	camPt: { x: number; y: number };
	z: number;
	cull: number;
	samples: Samples;
	arcs: number[];
	yearPts: YearPoint[];
	particles: Particle[];
	bankMarks: BankMark[];
	ignite: { index: number; start: number } | null;
	yearThemeAt: (arc: number) => Theme;
}

interface Palette {
	land: RGB;
	landDark: RGB;
	landLight: RGB;
	treeDark: RGB;
	treeMid: RGB;
	treeLight: RGB;
	trunk: RGB;
	wDeep: RGB;
	wMid: RGB;
	wLit: RGB;
	wFoam: RGB;
	outline: RGB;
	ink: RGB;
}

let layer: HTMLCanvasElement | null = null;

function mix(a: RGB, b: RGB, t: number): RGB {
	return [
		Math.round(a[0] + (b[0] - a[0]) * t),
		Math.round(a[1] + (b[1] - a[1]) * t),
		Math.round(a[2] + (b[2] - a[2]) * t),
	];
}

function css(c: RGB, a = 1) {
	return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function hash(x: number, y: number) {
	let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
	n = Math.imul(n ^ (n >>> 13), 1274126177);
	return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function bayer(x: number, y: number) {
	return (BAYER[((x & 3) << 2) | (y & 3)] + 0.5) / 16;
}

function makePalette(dark: boolean, blend: Theme): Palette {
	if (dark) {
		return {
			land: [22, 35, 53],
			landDark: [19, 31, 48],
			landLight: [27, 42, 57],
			treeDark: [11, 24, 38],
			treeMid: [26, 51, 57],
			treeLight: mix([55, 89, 84], blend.lit, 0.16),
			trunk: [37, 29, 33],
			wDeep: mix([18, 37, 66], blend.deep, 0.22),
			wMid: mix([39, 82, 107], blend.mid, 0.2),
			wLit: mix([101, 152, 168], blend.lit, 0.23),
			wFoam: mix([223, 235, 211], blend.foam, 0.25),
			outline: mix([8, 16, 31], blend.deep, 0.14),
			ink: [8, 15, 27],
		};
	}
	return {
		land: [204, 221, 196],
		landDark: [190, 213, 185],
		landLight: [217, 230, 201],
		treeDark: [38, 82, 82],
		treeMid: [71, 131, 102],
		treeLight: mix([152, 188, 105], blend.lit, 0.17),
		trunk: [119, 81, 62],
		wDeep: mix([68, 137, 161], blend.deep, 0.16),
		wMid: mix([118, 182, 194], blend.mid, 0.14),
		wLit: mix([186, 228, 220], blend.lit, 0.14),
		wFoam: [254, 250, 228],
		outline: mix([47, 96, 110], blend.deep, 0.18),
		ink: [23, 48, 63],
	};
}

function toPixel(st: FrameState, pixel: number, wx: number, wy: number) {
	return {
		x: Math.floor(((wx - st.camPt.x) * st.z + st.W / 2) / pixel),
		y: Math.floor(((wy - st.camPt.y) * st.z + st.H / 2) / pixel),
	};
}

function riverAtX(st: FrameState, wx: number) {
	const { path, cum, total } = st.cl;
	let lo = 0;
	let hi = path.length - 1;
	if (wx <= path[0].x) {
		hi = 1;
	} else if (wx >= path[hi].x) {
		lo = hi - 1;
	} else {
		while (hi - lo > 1) {
			const mid = (lo + hi) >>> 1;
			if (path[mid].x <= wx) lo = mid;
			else hi = mid;
		}
	}
	const a = path[lo];
	const b = path[hi];
	const segX = b.x - a.x || 1;
	const segY = b.y - a.y;
	const len = Math.hypot(segX, segY);
	const t = (wx - a.x) / segX;
	const arc = Math.max(0, Math.min(total, cum[lo] + t * len));
	return {
		arc,
		y: a.y + segY * t,
		dx: segX / len,
		dy: segY / len,
		hw: halfWidthAt(arc),
	};
}

function drawGround(
	st: FrameState,
	g: CanvasRenderingContext2D,
	pal: Palette,
	pixel: number,
	gw: number,
	gh: number,
) {
	const ox = Math.floor((st.camPt.x * st.z) / pixel);
	const oy = Math.floor((st.camPt.y * st.z) / pixel);
	const bs = 4;
	const bx0 = Math.floor(ox / bs);
	const bx1 = Math.floor((ox + gw) / bs);
	const by0 = Math.floor(oy / bs);
	const by1 = Math.floor((oy + gh) / bs);
	g.fillStyle = css(pal.land);
	g.fillRect(0, 0, gw, gh);
	for (let by = by0; by <= by1; by++) {
		for (let bx = bx0; bx <= bx1; bx++) {
			const h = hash(bx * 7 + 19, by * 11 + 43);
			if (h > 0.24) continue;
			g.fillStyle = css(h < 0.16 ? pal.landDark : pal.landLight);
			const sx = bx * bs - ox;
			const sy = by * bs - oy;
			g.fillRect(sx, sy, bs, bs);
			if (h < 0.028) {
				g.fillStyle = css(h < 0.018 ? pal.treeLight : pal.landDark);
				g.fillRect(sx + (bx & 2), sy + (by & 2), 1, 1);
			}
		}
	}
}

function drawTree(
	st: FrameState,
	g: CanvasRenderingContext2D,
	pal: Palette,
	pixel: number,
	k: number,
) {
	const total = st.cl.total;
	const spacing = 235;
	const arc = 85 + k * spacing + (hash(k, 9) - 0.5) * 90;
	if (arc <= 0 || arc >= total) return;
	const p = pointAtArc(arc, st.cl);
	const hw = halfWidthAt(arc);
	const side = k % 2 === 0 ? -1 : 1;
	const off = hw + 88 + hash(k, 5) * 75;
	const wx = p.x + -p.dy * off * side;
	const wy = p.y + p.dx * off * side;
	const a = toPixel(st, pixel, wx, wy);
	const block = Math.max(3, Math.round(((125 + hash(k, 17) * 60) * st.z) / pixel));
	if (a.x < -block || a.x > st.W / pixel + block || a.y < -block || a.y > st.H / pixel + block)
		return;

	const trunkH = Math.max(1, Math.round(block * 0.28));
	const trunkW = Math.max(1, Math.round(block * 0.1));
	const canopyH = Math.max(2, block - trunkH);
	const width = Math.max(2, Math.round(block * (0.82 + hash(k, 3) * 0.28)));
	const top = a.y - block;
	const pine = k % 3 !== 0;

	g.fillStyle = css(pal.trunk);
	g.fillRect(a.x - (trunkW >> 1), a.y - trunkH, trunkW, trunkH);
	for (let row = 0; row < canopyH; row++) {
		const t = (row + 1) / canopyH;
		let half: number;
		if (pine) {
			half = Math.max(0, Math.round((width / 2) * t ** 0.86));
			if (row > 1 && row % 3 === 2) half = Math.max(0, half - 1);
		} else {
			const u = t * 2 - 1;
			half = Math.round((width / 2) * Math.sqrt(Math.max(0, 1 - u * u * 0.88)));
		}
		if (half < 0) continue;
		const tone = t < 0.42 ? pal.treeMid : t < 0.74 ? pal.treeMid : pal.treeDark;
		g.fillStyle = css(tone);
		g.fillRect(a.x - half, top + row, half * 2 + 1, 1);
		if (row % 3 === 0 && half > 0) {
			g.fillStyle = css(pal.treeLight);
			g.fillRect(a.x - half + 1, top + row, Math.max(1, Math.floor(half * 0.55)), 1);
		}
		if (pine && row % 4 === 1 && half > 1) {
			g.fillStyle = css(pal.treeDark);
			g.fillRect(a.x - half, top + row, 1, 1);
			g.fillRect(a.x + half, top + row, 1, 1);
		}
	}
	g.fillStyle = css(pal.landDark);
	g.fillRect(a.x - Math.max(1, trunkW), a.y, trunkW * 2 + 1, 1);
}

function drawRiver(
	st: FrameState,
	g: CanvasRenderingContext2D,
	pal: Palette,
	pixel: number,
	gw: number,
	gh: number,
) {
	const ox = Math.floor((st.camPt.x * st.z) / pixel);
	const oy = Math.floor((st.camPt.y * st.z) / pixel);
	const flow = Math.floor(st.time * (st.dark ? 6 : 5));
	const bands: RGB[] = [pal.wLit, pal.wMid, pal.wDeep];
	for (let gx = 0; gx < gw; gx++) {
		const screenX = (gx + 0.5) * pixel;
		const wx = st.camPt.x + (screenX - st.W / 2) / st.z;
		const r = riverAtX(st, wx);
		const screenY = (r.y - st.camPt.y) * st.z + st.H / 2;
		const cy = screenY / pixel;
		const half = Math.max(2, (r.hw / Math.max(0.28, Math.abs(r.dx))) * (st.z / pixel));
		const top = Math.floor(cy - half);
		const bottom = Math.ceil(cy + half);
		const yStart = Math.max(0, top - 1);
		const yEnd = Math.min(gh - 1, bottom + 1);
		for (let gy = yStart; gy <= yEnd; gy++) {
			if (gy < top || gy > bottom) {
				g.fillStyle = css(pal.outline);
				g.fillRect(gx, gy, 1, 1);
				continue;
			}
			const d = Math.abs((gy + 0.5 - cy) / half);
			const wave = Math.sin(r.arc * 0.012 - st.time * 1.6 + (gy - cy) * 0.17);
			const depth = 1 - d + wave * 0.06;
			const b = bayer(gx + ox, gy + oy);
			let color: RGB;
			if (d > 0.975) {
				color = half >= 5 ? pal.wFoam : pal.wLit;
			} else {
				const idx = Math.max(0, Math.min(2, Math.floor(depth * 2.85 + (b - 0.5) * 0.95)));
				color = bands[idx];
			}
			const fx = gx + ox - flow;
			const streak = hash(Math.floor(fx / 5) + 73, gy + oy);
			if (d < 0.88 && streak < 0.125) {
				color = streak < 0.045 ? pal.wFoam : pal.wLit;
			} else if (d > 0.9 && hash(Math.floor(fx / 2) + 11, gy + oy) < 0.17) {
				color = pal.wFoam;
			}
			g.fillStyle = css(color);
			g.fillRect(gx, gy, 1, 1);
		}
	}
}

function drawReeds(st: FrameState, g: CanvasRenderingContext2D, pal: Palette, pixel: number) {
	for (const mark of st.bankMarks) {
		const p = pointAtArc(mark.arc, st.cl);
		const hw = halfWidthAt(mark.arc);
		const edge = hw + 10 + Math.sin(st.time * 0.5 + mark.phase) * 1.8;
		const wx = p.x + -p.dy * edge * mark.side;
		const wy = p.y + p.dx * edge * mark.side;
		const a = toPixel(st, pixel, wx, wy);
		if (a.x < -2 || a.y < -4 || a.x > st.W / pixel + 2 || a.y > st.H / pixel + 4) continue;
		const tall = Math.max(1, Math.round((mark.len * 0.55 * st.z) / pixel));
		g.fillStyle = css(pal.treeMid);
		g.fillRect(a.x, a.y - tall, 1, tall);
		g.fillRect(a.x + 1, a.y - Math.max(1, tall - 1), 1, Math.max(1, tall - 1));
		g.fillStyle = css(mark.side > 0 ? pal.treeLight : pal.wLit);
		g.fillRect(a.x, a.y - tall, 1, 1);
	}
}

function drawYearSigns(st: FrameState, g: CanvasRenderingContext2D, pal: Palette, pixel: number) {
	for (const ym of st.yearPts) {
		const p = pointAtArc(ym.arc, st.cl);
		const hw = halfWidthAt(ym.arc);
		const th = adaptTheme(YEAR_THEME[ym.year] ?? FALLBACK, st.dark);
		const nx = -p.dy;
		const ny = p.dx;
		// A pair of pixel lantern posts marks each year crossing; labels stay on the year rail.
		for (const side of [-1, 1]) {
			const off = (hw + 19) * side;
			const a = toPixel(st, pixel, p.x + nx * off, p.y + ny * off);
			if (a.x < 0 || a.y < 0 || a.x > st.W / pixel || a.y > st.H / pixel) continue;
			const h = Math.max(3, Math.round((45 * st.z) / pixel));
			g.fillStyle = css(pal.ink);
			g.fillRect(a.x, a.y - h, Math.max(1, Math.round(pixel * 0.5)), h);
			g.fillStyle = css(th.lit);
			g.fillRect(a.x - 1, a.y - h - 2, 3, 3);
			g.fillStyle = css(th.foam);
			g.fillRect(a.x, a.y - h - 1, 1, 1);
		}
	}
}

function drawParticles(st: FrameState, g: CanvasRenderingContext2D, pal: Palette, pixel: number) {
	for (const pr of st.particles) {
		pr.arc = (pr.arc + pr.speed * st.dt) % st.cl.total;
		const p = pointAtArc(pr.arc, st.cl);
		const hw = halfWidthAt(pr.arc);
		const lat = Math.sin(st.time * 0.8 + pr.phase) * 0.1 + pr.lat * 0.76;
		const a = toPixel(st, pixel, p.x + -p.dy * hw * lat, p.y + p.dx * hw * lat);
		if (a.x < 0 || a.y < 0 || a.x >= st.W / pixel || a.y >= st.H / pixel) continue;
		const size = Math.max(1, Math.min(2, Math.round(pr.r * st.z + 0.25)));
		g.fillStyle = css(hash(pr.phase * 100, Math.floor(st.time * 2)) > 0.45 ? pal.wFoam : pal.wLit);
		g.fillRect(a.x, a.y, size, size);
	}
}

function drawNoteDots(st: FrameState, g: CanvasRenderingContext2D, pal: Palette, pixel: number) {
	const ox = Math.floor((st.camPt.x * st.z) / pixel);
	const oy = Math.floor((st.camPt.y * st.z) / pixel);
	for (let i = 0; i < st.arcs.length; i++) {
		const arc = st.arcs[i];
		const p = pointAtArc(arc, st.cl);
		const a = toPixel(st, pixel, p.x, p.y);
		if (a.x < -8 || a.y < -8 || a.x > st.W / pixel + 8 || a.y > st.H / pixel + 8) continue;
		const near = Math.abs(arc - st.camArc) < st.cl.total * 0.045;
		const th = st.yearThemeAt(arc);
		const ph = hash(i + ox, oy);
		const pulse = Math.sin(st.time * 2.1 + i * 0.7) > 0.15;
		const reach = near ? 5 : 3;
		for (let dy = -reach; dy <= reach; dy++) {
			for (let dx = -reach; dx <= reach; dx++) {
				const dist = Math.abs(dx) + Math.abs(dy);
				if (dist < 2 || dist > reach || Math.abs(dx) > reach - 1) continue;
				if ((dx + dy + i + ph * 9) % 3 !== 0) continue;
				g.fillStyle = css(pulse ? th.lit : th.foam);
				g.fillRect(a.x + dx, a.y + dy, 1, 1);
			}
		}
		const half = near ? 2 : 1;
		g.fillStyle = css(pal.ink);
		g.fillRect(a.x - half - 1, a.y - half - 1, half * 2 + 3, half * 2 + 3);
		g.fillStyle = css(pulse ? th.lit : th.foam);
		g.fillRect(a.x - half, a.y - half, half * 2 + 1, half * 2 + 1);
		g.fillStyle = css(th.foam);
		g.fillRect(a.x - half + 1, a.y - half + 1, Math.max(1, half), 1);
		g.fillStyle = css(pal.ink);
		g.fillRect(a.x, a.y - half - 2, 1, 1);
	}
}

function drawIgnite(st: FrameState, g: CanvasRenderingContext2D, pal: Palette, pixel: number) {
	const ig = st.ignite;
	if (!ig || st.arcs[ig.index] == null) return;
	const k = (performance.now() - ig.start) / 700;
	if (k >= 1) return;
	const p = pointAtArc(st.arcs[ig.index], st.cl);
	const th = st.yearThemeAt(st.arcs[ig.index]);
	const center = toPixel(st, pixel, p.x, p.y);
	const radius = 4 + k * 42;
	for (let i = 0; i < 24; i++) {
		const ang = (i / 24) * Math.PI * 2 + k * 0.8;
		const r = radius * (0.55 + (i % 3) * 0.15);
		const x = Math.round(center.x + Math.cos(ang) * r);
		const y = Math.round(center.y + Math.sin(ang) * r);
		const size = Math.max(1, Math.round((1 - k) * 3 + 1));
		g.fillStyle = css(k < 0.38 ? th.foam : i % 2 ? th.lit : pal.wFoam);
		g.fillRect(x, y, size, size);
	}
}

/** Paint one full frame in a low-resolution palette buffer, then upscale without smoothing. */
export function drawFrame(st: FrameState) {
	const { ctx, W, H, dpr, dark, blend } = st;
	const pixel = Math.max(3, Math.round(Math.min(W, H) / 220));
	const gw = Math.ceil(W / pixel);
	const gh = Math.ceil(H / pixel);
	if (!layer) layer = document.createElement("canvas");
	if (layer.width !== gw || layer.height !== gh) {
		layer.width = gw;
		layer.height = gh;
	}
	const g = layer.getContext("2d");
	if (!g) return;
	g.imageSmoothingEnabled = false;
	const pal = makePalette(dark, blend);

	drawGround(st, g, pal, pixel, gw, gh);
	const treeCount = Math.ceil((st.cl.total - 85) / 235);
	for (let k = 0; k < treeCount; k++) drawTree(st, g, pal, pixel, k);
	drawRiver(st, g, pal, pixel, gw, gh);
	drawReeds(st, g, pal, pixel);
	drawYearSigns(st, g, pal, pixel);
	drawParticles(st, g, pal, pixel);
	drawNoteDots(st, g, pal, pixel);
	drawIgnite(st, g, pal, pixel);

	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.imageSmoothingEnabled = false;
	ctx.fillStyle = css(dark ? pal.ink : pal.land);
	ctx.fillRect(0, 0, W, H);
	ctx.drawImage(layer, 0, 0, gw, gh, 0, 0, gw * pixel, gh * pixel);
}
