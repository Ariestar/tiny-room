import { describe, expect, it } from "vitest";
import { computeFit } from "./fit";
import { buildCenterline } from "./world";

describe("computeFit", () => {
	const cl = buildCenterline();

	it("returns a sane fit for a full range", () => {
		const arcs = [100, 200, 300, 400];
		const fit = computeFit(arcs, cl, 0, arcs.length - 1, 1920, 1080, 250);
		expect(fit.z).toBeGreaterThan(0);
		expect(fit.z).toBeLessThanOrEqual(1.8);
		expect(fit.arc).toBeGreaterThanOrEqual(arcs[0]);
		expect(fit.arc).toBeLessThanOrEqual(arcs[arcs.length - 1]);
	});

	it("clamps to a single-note fit", () => {
		const arcs = [100, 200];
		const fit = computeFit(arcs, cl, 1, 1, 1920, 1080, 200);
		expect(fit.z).toBeGreaterThan(0);
		expect(fit.arc).toBeCloseTo(200, 0);
	});

	it("falls back gracefully on empty arcs", () => {
		const fit = computeFit([], cl, 0, 0, 1920, 1080, 42);
		expect(fit).toEqual({ z: 1, arc: 42 });
	});
});
