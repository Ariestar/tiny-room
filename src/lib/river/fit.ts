import { type Centerline, pointAtArc } from "./world";

export function halfWidthAt(arc: number) {
	// Gentle breathing only — never pinches into a ugly strait.
	// Base ~150, swing ~±36 so the channel always reads as a river.
	const breathe =
		28 * Math.sin(arc * 0.00135) +
		12 * Math.sin(arc * 0.0029 + 1.1) +
		6 * Math.sin(arc * 0.006 + 2.2);
	return 150 + breathe;
}

/**
 * True fit under path-constrained camera for a contiguous note range.
 * screen = (world - cam(arc)) * z + center
 * For each candidate cam arc, z = min over points of halfView/|offset|.
 * Pick the candidate that maximizes z (best framing). No arc-length guesses.
 */
export function computeFit(
	arcs: number[],
	cl: Centerline,
	fromIdx: number,
	toIdx: number,
	vw: number,
	vh: number,
	camArc: number,
): { z: number; arc: number } {
	const lo = Math.max(0, Math.min(fromIdx, toIdx));
	const hi = Math.min(arcs.length - 1, Math.max(fromIdx, toIdx));
	if (!arcs.length || lo > hi || vw < 2 || vh < 2) {
		return { z: 1, arc: camArc };
	}

	const range = arcs.slice(lo, hi + 1);
	const aFirst = range[0];
	const aLast = range[range.length - 1];
	const span = Math.max(1, aLast - aFirst);

	const pts: { x: number; y: number }[] = [];
	const pushBank = (a: number, bankPad: number, edgePad: number) => {
		const p = pointAtArc(a, cl);
		const hw = halfWidthAt(a);
		const nx = -p.dy;
		const ny = p.dx;
		pts.push({ x: p.x, y: p.y });
		pts.push({ x: p.x + nx * (hw + bankPad), y: p.y + ny * (hw + bankPad) });
		pts.push({ x: p.x - nx * (hw + bankPad), y: p.y - ny * (hw + bankPad) });
		pts.push({ x: p.x + nx * (hw + edgePad), y: p.y + ny * (hw + edgePad) });
		pts.push({ x: p.x - nx * (hw + edgePad), y: p.y - ny * (hw + edgePad) });
	};

	for (const a of range) pushBank(a, 8, 56);
	const dens = Math.max(24, range.length * 8);
	for (let i = 0; i <= dens; i++) {
		pushBank(aFirst + (span * i) / dens, 0, 48);
	}

	const halfW = vw * 0.42;
	const halfH = vh * 0.38;

	const scoreArc = (cam: { x: number; y: number }) => {
		let maxDx = 1;
		let maxDy = 1;
		for (const p of pts) {
			maxDx = Math.max(maxDx, Math.abs(p.x - cam.x));
			maxDy = Math.max(maxDy, Math.abs(p.y - cam.y));
		}
		return Math.min(halfW / maxDx, halfH / maxDy);
	};

	let bestArc = (aFirst + aLast) / 2;
	let bestZ = scoreArc(pointAtArc(bestArc, cl));
	const cand = range.length <= 2 ? 8 : 25;
	for (let i = 0; i <= cand; i++) {
		const a = aFirst + (span * i) / cand;
		const z = scoreArc(pointAtArc(a, cl));
		if (z > bestZ) {
			bestZ = z;
			bestArc = a;
		}
	}
	for (const d of [-span * 0.04, -span * 0.02, span * 0.02, span * 0.04]) {
		const a = Math.min(aLast, Math.max(aFirst, bestArc + d));
		const z = scoreArc(pointAtArc(a, cl));
		if (z > bestZ) {
			bestZ = z;
			bestArc = a;
		}
	}

	return {
		z: Math.min(1.8, Math.max(0.05, bestZ * 0.98)),
		arc: bestArc,
	};
}
