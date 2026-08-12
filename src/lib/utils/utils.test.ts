import { describe, expect, it } from "vitest";
import { decodeSlug } from "../content";
import { cn } from "./cn";
import { formatDate } from "./format";

describe("cn", () => {
	it("merges and dedupes conflicting tailwind classes", () => {
		expect(cn("px-2", "px-4")).toBe("px-4");
		expect(cn("text-sm", false && "text-lg", "text-red-500")).toBe("text-sm text-red-500");
	});
});

describe("formatDate", () => {
	it("formats an ISO date in zh-CN", () => {
		expect(formatDate("2025-01-30T00:00:00.000Z")).toMatch(/2025/);
	});
});

describe("decodeSlug", () => {
	it("decodes percent-encoded slugs", () => {
		expect(decodeSlug("2025%E4%B9%A6%E7%B1%8D")).toBe("2025书籍");
	});

	it("passes through plain slugs", () => {
		expect(decodeSlug("computer-structure")).toBe("computer-structure");
	});

	it("returns the raw value on malformed input", () => {
		expect(decodeSlug("bad%")).toBe("bad%");
	});
});
