import { halfWidthAt } from "@/lib/river/fit";
import { adaptTheme, FALLBACK, rgba, type Theme, YEAR_THEME } from "@/lib/river/theme";
import { type Centerline, pointAtArc } from "@/lib/river/world";

const MAX_SAMPLES = 360;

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

function breath(a: number) {
	return (
		28 * Math.sin(a * 0.00135) + 12 * Math.sin(a * 0.0029 + 1.1) + 6 * Math.sin(a * 0.006 + 2.2)
	);
}

function sampleAt(st: FrameState, a: number) {
	const { cl } = st;
	if (a >= 0 && a <= cl.total) return pointAtArc(a, cl);
	// Linear extrapolation using endpoint tangent — keeps the ribbon
	// flying off-screen instead of stopping mid-frame.
	const head = pointAtArc(0, cl);
	const tail = pointAtArc(cl.total, cl);
	if (a < 0) {
		return { x: head.x + head.dx * a, y: head.y + head.dy * a, dx: head.dx, dy: head.dy };
	}
	const over = a - cl.total;
	return { x: tail.x + tail.dx * over, y: tail.y + tail.dy * over, dx: tail.dx, dy: tail.dy };
}

/** Sample the river around the camera into the frame's buffers. */
export function sampleRiver(st: FrameState) {
	const { samples, W, H, z, camArc } = st;
	const zz = Math.max(0.04, z);
	const view = (Math.hypot(W, H) * 1.05) / zz;
	const span = view * 2;
	const budget = z < 0.35 ? Math.min(MAX_SAMPLES, 220) : MAX_SAMPLES;
	const step = Math.max(12, span / (budget - 2));
	let n = 0;
	for (let a = camArc - view; a <= camArc + view && n < MAX_SAMPLES; a += step) {
		const p = sampleAt(st, a);
		samples.sx[n] = p.x;
		samples.sy[n] = p.y;
		samples.sdx[n] = p.dx;
		samples.sdy[n] = p.dy;
		samples.shw[n] = 150 + breath(a);
		samples.sarc[n] = a;
		n++;
	}
	samples.n = n;
}

function fillRibbon(st: FrameState, pad: number, color: string) {
	const { ctx, samples: s } = st;
	if (s.n < 2) return;
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const x = s.sx[i] + nx * (s.shw[i] + pad);
		const y = s.sy[i] + ny * (s.shw[i] + pad);
		if (i === 0) ctx.moveTo(x, y);
		else ctx.lineTo(x, y);
	}
	for (let i = s.n - 1; i >= 0; i--) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		ctx.lineTo(s.sx[i] - nx * (s.shw[i] + pad), s.sy[i] - ny * (s.shw[i] + pad));
	}
	ctx.closePath();
	ctx.fillStyle = color;
	ctx.fill();
}

function strokeSideSoft(st: FrameState, sign: number, pad: number, color: string, width: number) {
	const { ctx, samples: s } = st;
	if (s.n < 2) return;
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const x = s.sx[i] + nx * (s.shw[i] + pad) * sign;
		const y = s.sy[i] + ny * (s.shw[i] + pad) * sign;
		if (i === 0) ctx.moveTo(x, y);
		else ctx.lineTo(x, y);
	}
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	ctx.stroke();
}

function drawRiver(st: FrameState) {
	const { ctx, samples: s, blend, dark } = st;
	if (s.n < 2) return;

	const halo = dark
		? [
				[110, 0.035],
				[58, 0.07],
				[22, 0.12],
			]
		: [
				[100, 0.04],
				[52, 0.08],
				[20, 0.12],
			];
	for (const [pad, a] of halo) {
		fillRibbon(st, pad as number, rgba(blend.glow, a as number));
	}

	fillRibbon(st, 8, rgba(blend.mid, dark ? 0.28 : 0.22));
	fillRibbon(st, 0, rgba(blend.mid, dark ? 0.78 : 0.7));

	// Deep channel
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const w = s.shw[i] * 0.62;
		if (i === 0) ctx.moveTo(s.sx[i] + nx * w, s.sy[i] + ny * w);
		else ctx.lineTo(s.sx[i] + nx * w, s.sy[i] + ny * w);
	}
	for (let i = s.n - 1; i >= 0; i--) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const w = s.shw[i] * 0.62;
		ctx.lineTo(s.sx[i] - nx * w, s.sy[i] - ny * w);
	}
	ctx.closePath();
	ctx.fillStyle = rgba(blend.deep, dark ? 0.78 : 0.62);
	ctx.fill();

	// Moving specular
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const wobble = Math.sin(s.sarc[i] * 0.016 - st.time * 1.7) * s.shw[i] * 0.1;
		const bias = s.shw[i] * 0.08;
		if (i === 0) ctx.moveTo(s.sx[i] + nx * (wobble + bias), s.sy[i] + ny * (wobble + bias));
		else ctx.lineTo(s.sx[i] + nx * (wobble + bias), s.sy[i] + ny * (wobble + bias));
	}
	ctx.strokeStyle = rgba(blend.foam, dark ? 0.38 : 0.42);
	ctx.lineWidth = 2.2;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.stroke();

	// Soft bank lips
	strokeSideSoft(st, 1, 1, rgba(blend.lit, dark ? 0.1 : 0.12), 10);
	strokeSideSoft(st, -1, 1, rgba(blend.lit, dark ? 0.1 : 0.12), 10);

	// Secondary flow ribbon
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		const nx = -s.sdy[i];
		const ny = s.sdx[i];
		const lat = -0.22 + 0.06 * Math.sin(s.sarc[i] * 0.01 - st.time * 1.2);
		if (i === 0) ctx.moveTo(s.sx[i] + nx * s.shw[i] * lat, s.sy[i] + ny * s.shw[i] * lat);
		else ctx.lineTo(s.sx[i] + nx * s.shw[i] * lat, s.sy[i] + ny * s.shw[i] * lat);
	}
	ctx.strokeStyle = rgba(blend.foam, dark ? 0.1 : 0.12);
	ctx.lineWidth = 1.2;
	ctx.setLineDash([4, 10]);
	ctx.lineDashOffset = st.time * 18;
	ctx.stroke();
	ctx.setLineDash([]);

	// Quiet dashed center filament
	ctx.beginPath();
	for (let i = 0; i < s.n; i++) {
		if (i === 0) ctx.moveTo(s.sx[i], s.sy[i]);
		else ctx.lineTo(s.sx[i], s.sy[i]);
	}
	ctx.strokeStyle = rgba(blend.foam, dark ? 0.16 : 0.2);
	ctx.lineWidth = 1;
	ctx.setLineDash([10, 14]);
	ctx.lineDashOffset = -st.time * 28;
	ctx.stroke();
	ctx.setLineDash([]);
}

function drawBankMarks(st: FrameState) {
	const { ctx, bankMarks, blend, dark } = st;
	if (st.z <= 0.35) return;
	for (const mk of bankMarks) {
		const p = pointAtArc(mk.arc, st.cl);
		const hw = halfWidthAt(mk.arc);
		const nx = -p.dy;
		const ny = p.dx;
		const edge = hw + 6 + Math.sin(st.time * 0.6 + mk.phase) * 2;
		const x0 = p.x + nx * edge * mk.side;
		const y0 = p.y + ny * edge * mk.side;
		if (Math.abs(x0 - st.camPt.x) > st.cull || Math.abs(y0 - st.camPt.y) > st.cull) continue;
		ctx.beginPath();
		ctx.moveTo(x0, y0);
		ctx.lineTo(p.x + nx * (edge + mk.len) * mk.side, p.y + ny * (edge + mk.len) * mk.side);
		ctx.strokeStyle = rgba(blend.foam, dark ? 0.14 : 0.16);
		ctx.lineWidth = 1;
		ctx.stroke();
	}
}

function drawYearGates(st: FrameState) {
	const { ctx, yearPts, dark } = st;
	for (const ym of yearPts) {
		const p = pointAtArc(ym.arc, st.cl);
		if (Math.abs(p.x - st.camPt.x) > st.cull || Math.abs(p.y - st.camPt.y) > st.cull) continue;
		const hw = halfWidthAt(ym.arc);
		const nx = -p.dy;
		const ny = p.dx;
		const th = adaptTheme(YEAR_THEME[ym.year] ?? FALLBACK, dark);
		const x1 = p.x + nx * (hw + 18);
		const y1 = p.y + ny * (hw + 18);
		const x2 = p.x - nx * (hw + 18);
		const y2 = p.y - ny * (hw + 18);

		const gate = ctx.createLinearGradient(x1, y1, x2, y2);
		gate.addColorStop(0, "rgba(0,0,0,0)");
		gate.addColorStop(0.2, rgba(th.lit, 0.25));
		gate.addColorStop(0.5, rgba(th.foam, 0.7));
		gate.addColorStop(0.8, rgba(th.lit, 0.25));
		gate.addColorStop(1, "rgba(0,0,0,0)");
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x2, y2);
		ctx.strokeStyle = gate;
		ctx.lineWidth = 1.5;
		ctx.stroke();

		for (const [cx, cy] of [
			[x1, y1],
			[x2, y2],
		] as const) {
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(Math.PI / 4);
			ctx.fillStyle = rgba(th.foam, 0.75);
			ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
			ctx.restore();
		}

		ctx.save();
		ctx.translate(p.x + nx * (hw + 58), p.y + ny * (hw + 58));
		ctx.rotate(Math.atan2(p.dy, p.dx));
		const ts = 1 / st.z;
		ctx.scale(ts, ts);
		ctx.font = "600 15px ui-monospace, SFMono-Regular, Menlo, monospace";
		ctx.fillStyle = rgba(th.lit, dark ? 0.78 : 0.82);
		ctx.textAlign = "center";
		ctx.fillText(ym.year, 0, 0);
		ctx.restore();
	}
}

function drawParticles(st: FrameState) {
	const { ctx, particles, blend, dark } = st;
	if (st.z <= 0.4) return;
	for (const pr of particles) {
		pr.arc = (pr.arc + pr.speed * st.dt) % st.cl.total;
		const p = pointAtArc(pr.arc, st.cl);
		const hw = halfWidthAt(pr.arc);
		const lat = Math.sin(st.time * 0.8 + pr.phase) * 0.1 + pr.lat * 0.7;
		const wx = p.x + -p.dy * hw * lat;
		const wy = p.y + p.dx * hw * lat;
		if (Math.abs(wx - st.camPt.x) > st.cull || Math.abs(wy - st.camPt.y) > st.cull) continue;
		ctx.beginPath();
		ctx.arc(wx, wy, pr.r, 0, Math.PI * 2);
		ctx.fillStyle = rgba(blend.lit, pr.a * (dark ? 1 : 0.75));
		ctx.fill();
	}
}

function drawNoteDots(st: FrameState) {
	const { ctx, arcs } = st;
	if (st.z <= 0.4) {
		for (let i = 0; i < arcs.length; i++) {
			const p = pointAtArc(arcs[i], st.cl);
			if (Math.abs(p.x - st.camPt.x) > st.cull || Math.abs(p.y - st.camPt.y) > st.cull) continue;
			ctx.save();
			ctx.translate(p.x, p.y);
			ctx.rotate(Math.PI / 4);
			ctx.fillStyle = rgba(st.yearThemeAt(arcs[i]).foam, 0.98);
			ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
			ctx.restore();
		}
		return;
	}
	for (let i = 0; i < arcs.length; i++) {
		const p = pointAtArc(arcs[i], st.cl);
		if (Math.abs(p.x - st.camPt.x) > st.cull || Math.abs(p.y - st.camPt.y) > st.cull) continue;
		const near = Math.abs(arcs[i] - st.camArc) < st.cl.total * 0.045;
		const th = st.yearThemeAt(arcs[i]);
		const pulse = 0.6 + 0.4 * Math.sin(st.time * 2.0 + i * 0.65);

		const rad = near ? 26 : 14;
		const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
		g.addColorStop(0, rgba(th.foam, (near ? 0.32 : 0.16) * pulse));
		g.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
		ctx.fill();

		const s = near ? 3.4 : 2.3;
		ctx.save();
		ctx.translate(p.x, p.y);
		ctx.rotate(Math.PI / 4);
		ctx.fillStyle = rgba(th.foam, 0.98);
		ctx.fillRect(-s, -s, s * 2, s * 2);
		ctx.strokeStyle = rgba(th.lit, near ? 0.75 : 0.4);
		ctx.lineWidth = 1;
		ctx.strokeRect(-s * 1.7, -s * 1.7, s * 3.4, s * 3.4);
		ctx.restore();
	}
}

function drawIgnite(st: FrameState) {
	const ig = st.ignite;
	const { ctx } = st;
	if (!ig || st.arcs[ig.index] == null) return;
	const k = (performance.now() - ig.start) / 700;
	if (k >= 1) return;
	const p = pointAtArc(st.arcs[ig.index], st.cl);
	const th = st.yearThemeAt(st.arcs[ig.index]);
	const rad = 10 + k * 160;
	const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
	g.addColorStop(0, rgba(th.foam, 0.8 * (1 - k)));
	g.addColorStop(0.4, rgba(th.lit, 0.3 * (1 - k)));
	g.addColorStop(1, "rgba(0,0,0,0)");
	ctx.fillStyle = g;
	ctx.beginPath();
	ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
	ctx.fill();
}

/** Paint one full frame: background, river, decorations, notes. */
export function drawFrame(st: FrameState) {
	const { ctx, W, H, dpr, blend, dark } = st;

	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.fillStyle = rgba(blend.void, 1);
	ctx.fillRect(0, 0, W, H);
	const wash = ctx.createRadialGradient(
		W * 0.5,
		H * 0.52,
		30,
		W * 0.5,
		H * 0.5,
		Math.max(W, H) * 0.62,
	);
	wash.addColorStop(0, rgba(blend.glow, dark ? 0.14 : 0.1));
	wash.addColorStop(0.55, rgba(blend.deep, dark ? 0.05 : 0.03));
	wash.addColorStop(1, "rgba(0,0,0,0)");
	ctx.fillStyle = wash;
	ctx.fillRect(0, 0, W, H);
	const rim = ctx.createRadialGradient(
		W * 0.5,
		H * 0.5,
		Math.min(W, H) * 0.2,
		W * 0.5,
		H * 0.5,
		Math.max(W, H) * 0.72,
	);
	rim.addColorStop(0, "rgba(0,0,0,0)");
	rim.addColorStop(1, dark ? "rgba(0,0,0,0.28)" : "rgba(40,24,12,0.08)");
	ctx.fillStyle = rim;
	ctx.fillRect(0, 0, W, H);

	// World layer under one camera transform
	const z = Math.max(0.04, st.z);
	ctx.setTransform(
		dpr * z,
		0,
		0,
		dpr * z,
		dpr * (W / 2 - st.camPt.x * z),
		dpr * (H / 2 - st.camPt.y * z),
	);

	sampleRiver(st);
	drawRiver(st);
	drawBankMarks(st);
	drawYearGates(st);
	drawParticles(st);
	drawNoteDots(st);
	drawIgnite(st);
}
