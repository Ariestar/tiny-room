import { describe, expect, it } from "vitest";
import { type GalleryPhoto, groupPhotosIntoRolls } from "./rolls";

function photo(id: string, createdAt: string, albumId?: string, albumName?: string): GalleryPhoto {
	return {
		id,
		title: id,
		imageUrl: `https://example.com/${id}.jpg`,
		description: null,
		createdAt,
		albumId,
		albumName,
	};
}

describe("groupPhotosIntoRolls", () => {
	it("returns [] for no photos", () => {
		expect(groupPhotosIntoRolls([])).toEqual([]);
	});

	it("groups photos by album, newest first", () => {
		const rolls = groupPhotosIntoRolls([
			photo("a", "2025-01-01", "r1", "A"),
			photo("b", "2025-02-01", "r1", "A"),
			photo("c", "2025-03-01", "r2", "B"),
		]);

		expect(rolls).toHaveLength(2);
		expect(rolls[0]).toMatchObject({ id: "r2", name: "B" });
		expect(rolls[0].photos.map((p) => p.id)).toEqual(["c"]);
		expect(rolls[1]).toMatchObject({ id: "r1", name: "A" });
		expect(rolls[1].photos.map((p) => p.id)).toEqual(["b", "a"]);
	});

	it("collects loose photos into the trailing 散片 roll", () => {
		const rolls = groupPhotosIntoRolls([
			photo("a", "2025-01-01", "r1", "A"),
			photo("b", "2025-02-01"),
			photo("c", "2025-03-01"),
		]);

		expect(rolls).toHaveLength(2);
		expect(rolls[1]).toMatchObject({ id: "__loose__", name: "散片" });
		expect(rolls[1].photos.map((p) => p.id)).toEqual(["c", "b"]);
	});

	it("falls back to 未命名卷 when album name is blank", () => {
		const rolls = groupPhotosIntoRolls([photo("a", "2025-01-01", "r1", "  ")]);
		expect(rolls[0]).toMatchObject({ name: "未命名卷" });
	});
});
