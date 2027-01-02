import { describe, expect, it } from "vitest";
import { generateTree, growthProgress, normalizeSeed, swayPoint } from "./tree";

describe("Type Grove", () => {
	it("always grows the same tree from the same seed", () => {
		const first = generateTree(777);
		const second = generateTree(777);
		const other = generateTree(778);
		expect(first).toEqual(second);
		expect(first).not.toEqual(other);
	});

	it("normalises seed links into the supported range", () => {
		expect(normalizeSeed(0)).toBe(416);
		expect(normalizeSeed(-42)).toBe(42);
		expect(normalizeSeed(123456)).toBe(123456 % 99999);
	});

	it("keeps growth clocks, widths and leaf counts bounded", () => {
		const tree = generateTree(416);
		expect(tree.branches.length).toBeGreaterThan(40);
		expect(tree.leaves.length).toBeGreaterThan(40);
		expect(tree.leaves.length).toBeLessThanOrEqual(86);
		expect(tree.height).toBeGreaterThan(40);
		for (const branch of tree.branches) {
			expect(branch.born).toBeGreaterThanOrEqual(0);
			expect(branch.grown).toBeLessThanOrEqual(1.0001);
			expect(branch.grown).toBeGreaterThanOrEqual(branch.born);
			expect(branch.widthEnd).toBeLessThanOrEqual(branch.widthStart);
			expect(
				branch.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
			).toBe(true);
		}
		for (const leaf of tree.leaves) {
			expect(leaf.born).toBeGreaterThanOrEqual(0);
			expect(leaf.born).toBeLessThanOrEqual(0.98);
		}
	});

	it("keeps the root fixed and lets the outer crown move in the wind", () => {
		const tree = generateTree(416);
		const root = tree.branches[0].points[0];
		expect(swayPoint(root, 1.2, 2, 0.4)).toEqual(root);
		const tip = tree.branches[0].points.at(-1);
		expect(tip).toBeDefined();
		if (!tip) return;
		expect(swayPoint(tip, 1.2, 2, 0.4)).not.toEqual(tip);
		expect(swayPoint(tip, 1.2, 0, 0.4)).toEqual(tip);
		expect(growthProgress(tree.branches[0], 0)).toBe(0);
		expect(growthProgress(tree.branches[0], 1)).toBe(1);
	});
});
