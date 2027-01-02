export interface Point {
	x: number;
	y: number;
}

export interface Branch {
	/** Branch centre line in local units: y is negative growing upward. */
	points: Point[];
	widthStart: number;
	widthEnd: number;
	born: number;
	grown: number;
	depth: number;
}

export type LeafTone = "ink" | "soft" | "ember";

export interface Leaf {
	x: number;
	y: number;
	char: string;
	/** World-unit box; the renderer scales this to pixels. */
	size: number;
	tone: LeafTone;
	hand: boolean;
	born: number;
	phase: number;
}

export interface Tree {
	seed: number;
	branches: Branch[];
	leaves: Leaf[];
	/** Approximate vertical extent in world units, for framing and UI. */
	height: number;
}

interface LeafCandidate {
	x: number;
	y: number;
	time: number;
	depth: number;
}

const CHARACTERS = [..."风光纸字木山水云河岸影书生长叶梦雨夜夏秋"];
const UP = -Math.PI / 2;

function mulberry32(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function normalizeSeed(seed: number) {
	const s = Math.abs(Math.trunc(seed)) % 99999;
	return s || 416;
}

export function generateTree(rawSeed: number): Tree {
	const seed = normalizeSeed(rawSeed);
	const random = mulberry32(seed * 7919 + 17);
	const branches: Branch[] = [];
	const candidates: LeafCandidate[] = [];
	let longest = 0;
	let lowest = 0;

	function clampAngle(angle: number) {
		const ceiling = -0.2;
		const floor = -Math.PI + 0.2;
		if (angle > ceiling) return ceiling - random() * 0.12;
		if (angle < floor) return floor + random() * 0.12;
		return angle;
	}

	function grow(
		x: number,
		y: number,
		angle: number,
		length: number,
		width: number,
		depth: number,
		born: number,
	): number {
		const steps = depth >= 3 ? 5 : 3;
		const points: Point[] = [{ x, y }];
		const curl = (random() - 0.5) * 0.4;
		let currentAngle = angle;
		let px = x;
		let py = y;
		for (let s = 1; s <= steps; s++) {
			currentAngle += curl / steps + (random() - 0.5) * 0.055;
			currentAngle += (UP - currentAngle) * 0.055;
			currentAngle = clampAngle(currentAngle);
			px += (Math.cos(currentAngle) * length) / steps;
			py += (Math.sin(currentAngle) * length) / steps;
			points.push({ x: px, y: py });
		}
		const grown = born + length;
		branches.push({
			points,
			widthStart: width,
			widthEnd: width * (depth >= 4 ? 0.8 : 0.66),
			born,
			grown,
			depth,
		});
		if (grown > longest) longest = grown;
		if (py < lowest) lowest = py;
		candidates.push({ x: px, y: py, time: grown, depth });

		if (depth <= 1) return grown;

		const childCount = depth >= 4 ? 2 : random() < 0.22 ? 3 : 2;
		let branchEnd = grown;
		for (let c = 0; c < childCount; c++) {
			const side = childCount === 2 ? (c === 0 ? -1 : 1) : c === 1 ? 0 : c === 0 ? -1 : 1;
			const spread = 0.3 + random() * 0.32;
			const nextAngle = clampAngle(
				currentAngle + side * spread * (side === 0 ? 0.3 : 1) + (random() - 0.5) * 0.16,
			);
			const nextLength = length * (0.69 + random() * 0.14) * (side === 0 ? 0.84 : 1);
			const nextWidth = width * (0.63 + random() * 0.09);
			const end = grow(px, py, nextAngle, nextLength, nextWidth, depth - 1, grown);
			if (end > branchEnd) branchEnd = end;
		}
		return branchEnd;
	}

	// The trunk is a short, slightly leaning chain before it splits into boughs.
	const trunkSegments = 3;
	let trunkX = 0;
	let trunkY = 0;
	let trunkAngle = UP + (random() - 0.5) * 0.12;
	let trunkWidth = 2.85;
	let clock = 0;
	let crownX = 0;
	let crownY = 0;
	let crownAngle = trunkAngle;
	for (let i = 0; i < trunkSegments; i++) {
		const angle = trunkAngle + (random() - 0.5) * 0.12;
		const length = 6.2 + (i === 0 ? random() * 1.4 : 0);
		const nx = trunkX + Math.cos(angle) * length;
		const ny = trunkY + Math.sin(angle) * length;
		branches.push({
			points: [
				{ x: trunkX, y: trunkY },
				{ x: nx, y: ny },
			],
			widthStart: trunkWidth,
			widthEnd: trunkWidth * 0.87,
			born: clock,
			grown: clock + length,
			depth: 10,
		});
		trunkX = nx;
		trunkY = ny;
		trunkAngle = angle;
		trunkWidth *= 0.85;
		clock += length;
		if (ny < lowest) lowest = ny;
		if (clock > longest) longest = clock;
		crownX = nx;
		crownY = ny;
		crownAngle = angle;
	}

	const boughCount = random() < 0.22 ? 2 : 3;
	for (let b = 0; b < boughCount; b++) {
		const side = boughCount === 2 ? (b === 0 ? -1 : 1) : b === 1 ? 0 : b === 0 ? -1 : 1;
		const open = side === 0 ? (random() - 0.5) * 0.18 : side * (0.48 + random() * 0.26);
		const angle = clampAngle(crownAngle + open + (random() - 0.5) * 0.08);
		const length = side === 0 && boughCount === 3 ? 20 + random() * 5 : 15.5 + random() * 4;
		grow(
			crownX,
			crownY,
			angle,
			length,
			side === 0 ? trunkWidth * 0.82 : trunkWidth * 0.72,
			6,
			clock,
		);
	}

	// Sample leaves from the whole outer crown, not only the highest tips.
	const targetLeaves = 86 + Math.floor(random() * 16);
	const shuffled = candidates
		.filter((candidate) => candidate.depth <= 2)
		.map((candidate) => ({
			candidate,
			order: random() + (candidate.depth === 2 ? 0.55 : 0),
		}))
		.sort((a, b) => a.order - b.order)
		.map(({ candidate }) => candidate);
	const picked = shuffled.slice(0, targetLeaves);
	const ANCHOR_CHARS = [..."林河光字书屋影风"];
	const anchorCount = 4 + Math.floor(random() * 3);
	const ranked = [...picked].sort(
		(a, b) => Math.abs(b.x) - b.y * 0.55 - (Math.abs(a.x) - a.y * 0.55),
	);
	const anchorList: LeafCandidate[] = [];
	for (const candidate of ranked) {
		if (
			anchorList.every((other) => Math.hypot(candidate.x - other.x, candidate.y - other.y) > 12)
		) {
			anchorList.push(candidate);
		}
		if (anchorList.length >= anchorCount) break;
	}
	const anchors = new Map(anchorList.map((candidate, index) => [candidate, index]));
	const drafted: Leaf[] = picked.map((candidate) => {
		const anchorIndex = anchors.get(candidate);
		const isAnchor = anchorIndex !== undefined;
		const toneRoll = random();
		const scaleRoll = random();
		return {
			x: candidate.x + (random() - 0.5) * 1.5,
			y: candidate.y + (random() - 0.5) * 1.5,
			char: isAnchor
				? ANCHOR_CHARS[(anchorIndex + seed) % ANCHOR_CHARS.length]
				: CHARACTERS[Math.floor(random() * CHARACTERS.length)],
			size: isAnchor
				? 6.1 + random() * 1.5
				: scaleRoll < 0.28
					? 2.15 + random() * 0.65
					: 3.0 + random() * 1.15,
			tone: isAnchor
				? toneRoll < 0.3
					? "ember"
					: "ink"
				: toneRoll < 0.2
					? "ember"
					: toneRoll < 0.62
						? "ink"
						: "soft",
			hand: isAnchor ? false : random() < 0.38,
			born: candidate.time + random() * 0.03 * (longest || 1),
			phase: random() * Math.PI * 2,
		};
	});
	// Larger leaves win their space first; smaller leaves fill the gaps without piling up.
	drafted.sort((a, b) => b.size - a.size);
	const leaves: Leaf[] = [];
	for (const leaf of drafted) {
		const clashes = leaves.some((other) => {
			const dx = leaf.x - other.x;
			const dy = leaf.y - other.y;
			return dx * dx + dy * dy < ((leaf.size + other.size) * 0.36) ** 2;
		});
		if (!clashes) leaves.push(leaf);
	}
	// Normalise all clocks to 0..1 so growth speed does not depend on seed geometry.
	const span = longest || 1;
	for (const branch of branches) {
		branch.born /= span;
		branch.grown /= span;
	}
	for (const leaf of leaves) leaf.born = Math.min(0.98, leaf.born / span);
	return { seed, branches, leaves, height: Math.max(1, -lowest) };
}

/** Apply the same slow wind field to branches and leaves so every tip moves together. */
export function swayPoint(point: Point, time: number, force: number, phase: number): Point {
	const height = Math.min(1.2, Math.max(0, -point.y / 88));
	if (height === 0) return point;
	const lift = height ** 1.55;
	const wave = time * 1.05 + phase;
	const dx =
		force *
		lift *
		(2.1 * Math.sin(wave + point.y * 0.045) +
			0.75 * Math.sin(wave * 1.86 + point.x * 0.06 + phase * 0.7));
	const dy = force * lift * 0.42 * Math.cos(wave * 0.91 + point.x * 0.04 + phase * 0.4);
	return { x: point.x + dx, y: point.y + dy * 0.36 };
}

export function growthProgress(branch: Branch, time: number) {
	const span = branch.grown - branch.born;
	return span <= 0 ? 1 : Math.max(0, Math.min(1, (time - branch.born) / span));
}
