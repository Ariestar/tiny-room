// River model: a meandering centerline + a pixel-grid distance field.
// The renderer draws dithered pixel-water cells whose shade alternates to
// convey flow (GBA/SNES water-tile aesthetic).

export interface Pt {
	x: number;
	y: number;
}

export interface Centerline {
	path: Pt[];
	cum: number[];
	total: number;
}

export interface RiverField extends Centerline {
	cell: number;
	cols: number;
	rows: number;
	originX: number;
	originY: number;
	along: Float32Array; // arc length at nearest centerline point
	from: Float32Array; // perpendicular distance to centerline
	sideY: Float32Array; // signed y offset from centerline
}

export function buildPath(): Pt[] {
	const pts: Pt[] = [];
	// Overscan past the "content" span so the ribbon always leaves the viewport
	// instead of ending mid-frame. Content lives roughly in t ∈ [0.12, 0.88].
	const N = 160;
	for (let i = 0; i <= N; i++) {
		const u = i / N;
		// map full path to a wider parametric domain with soft lead-in / lead-out
		const t = -0.18 + u * 1.36;
		const x = 120 + t * 7600;
		const y =
			1180 +
			Math.sin(t * Math.PI * 3.0) * 410 +
			Math.sin(t * Math.PI * 1.5 + 0.8) * 200 +
			Math.sin(t * Math.PI * 6.4 + 2) * 48;
		pts.push({ x, y });
	}
	return pts;
}

function withCumulative(path: Pt[]): Centerline {
	const cum = [0];
	for (let i = 1; i < path.length; i++) {
		cum[i] = cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
	}
	return { path, cum, total: cum[cum.length - 1] };
}

export function buildCenterline(): Centerline {
	return withCumulative(buildPath());
}

export function buildField(cell: number): RiverField {
	const path = buildPath();
	const cl = withCumulative(path);
	const { cum } = cl;

	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const p of path) {
		minX = Math.min(minX, p.x);
		minY = Math.min(minY, p.y);
		maxX = Math.max(maxX, p.x);
		maxY = Math.max(maxY, p.y);
	}
	const pad = 240;
	const originX = Math.floor((minX - pad) / cell) * cell;
	const originY = Math.floor((minY - pad) / cell) * cell;
	const cols = Math.ceil((maxX + pad - originX) / cell);
	const rows = Math.ceil((maxY + pad - originY) / cell);

	const n = cols * rows;
	const along = new Float32Array(n);
	const from = new Float32Array(n);
	const sideY = new Float32Array(n);

	const N = path.length;
	for (let cy = 0; cy < rows; cy++) {
		const wy = originY + cy * cell + cell / 2;
		for (let cx = 0; cx < cols; cx++) {
			const wx = originX + cx * cell + cell / 2;
			let bestD2 = Infinity;
			let bestArc = 0;
			let bestProjY = wy;

			for (let i = 0; i < N - 1; i++) {
				const ax = path[i].x;
				const ay = path[i].y;
				const bx = path[i + 1].x;
				const by = path[i + 1].y;
				const dx = bx - ax;
				const dy = by - ay;
				const len2 = dx * dx + dy * dy || 1;
				let t = ((wx - ax) * dx + (wy - ay) * dy) / len2;
				if (t < 0) t = 0;
				else if (t > 1) t = 1;
				const px = ax + dx * t;
				const py = ay + dy * t;
				const ddx = wx - px;
				const ddy = wy - py;
				const d2 = ddx * ddx + ddy * ddy;
				if (d2 < bestD2) {
					bestD2 = d2;
					bestArc = cum[i] + t * Math.sqrt(len2);
					bestProjY = py;
				}
			}

			const idx = cy * cols + cx;
			along[idx] = bestArc;
			from[idx] = Math.sqrt(bestD2);
			sideY[idx] = wy - bestProjY;
		}
	}

	return { ...cl, cell, cols, rows, originX, originY, along, from, sideY };
}

export function pointAtArc(arc: number, cl: Centerline) {
	const { path, cum } = cl;
	const last = path.length - 2;
	let i = 0;
	if (arc <= 0) i = 0;
	else if (arc >= cl.total) i = last;
	else {
		while (i < last && cum[i + 1] < arc) i++;
	}
	const ax = path[i].x;
	const ay = path[i].y;
	const bx = path[i + 1].x;
	const by = path[i + 1].y;
	const segLen = cum[i + 1] - cum[i] || 1;
	const t = Math.max(0, Math.min(1, (arc - cum[i]) / segLen));
	let dx = bx - ax;
	let dy = by - ay;
	const l = Math.hypot(dx, dy) || 1;
	dx /= l;
	dy /= l;
	return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx, dy };
}
