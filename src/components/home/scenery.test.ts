import { describe, expect, it } from "vitest";
import { getExhibits } from "@/lib/exhibition";
import { lighting, original, parseScene, serializeScene } from "./scenery";

describe("riverbank composition", () => {
	it("keeps the complete composition, including zero and negative values, in a link", () => {
		const composition = { hour: 0, wind: 0, hue: -90, tide: 100, boat: 380 };
		expect(parseScene(serializeScene(composition))).toEqual(composition);
		expect(parseScene(serializeScene(original))).toEqual(original);
		const tinted = { ...original, tint: "b29c77" };
		expect(parseScene(serializeScene(tinted))).toEqual(tinted);
		expect(parseScene(`${serializeScene(original)},bad-color`)).toBeNull();
	});

	it("does not apply partial or unbounded scene parameters", () => {
		for (const value of [
			null,
			"",
			"23,2,3,50",
			"24,2,3,50,180",
			"20,,0,40,140",
			"20,0,91,0,140",
			"4,1,2,55,399",
			"1,2,3,4,155,6",
		]) {
			expect(parseScene(value)).toBeNull();
		}
	});

	it("resolves morning, noon, dusk and midnight symmetrically", () => {
		expect(lighting(0)).toEqual({ night: 1, sunset: 0 });
		expect(lighting(12)).toEqual({ night: 0, sunset: 0 });
		expect(lighting(18)).toEqual({ night: 0.5, sunset: 1 });
		expect(lighting(6)).toEqual(lighting(18));
	});
});

it("indexes a note with its actual permalink, not its compiled body", () => {
	const note = {
		title: "排版",
		created: "2026-02-03 12:00:00",
		tags: ["字体"],
		permalink: "/blog/%E6%8E%92%E7%89%88",
		content: "compiled",
	};
	const entries = getExhibits([note]);
	expect(new Set(entries.map((entry) => entry.href)).size).toBe(entries.length);
	expect(entries.at(-1)).toEqual({
		href: note.permalink,
		action: "字体",
		date: "2026-02-03",
		title: "排版",
		type: "笔记",
	});
});
