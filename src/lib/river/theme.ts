export type RGB = [number, number, number];

export interface Theme {
	deep: RGB;
	mid: RGB;
	lit: RGB;
	foam: RGB;
	bank: RGB;
	glow: RGB;
	void: RGB;
}

/** Chromatic identity per year (tuned for dark; light mode remaps via adaptTheme) */
export const YEAR_THEME: Record<string, Theme> = {
	"2023": {
		deep: [18, 42, 78],
		mid: [36, 88, 148],
		lit: [80, 150, 230],
		foam: [190, 220, 255],
		bank: [22, 32, 48],
		glow: [80, 150, 255],
		void: [6, 10, 20],
	},
	"2024": {
		deep: [12, 58, 62],
		mid: [20, 120, 118],
		lit: [20, 160, 150],
		foam: [180, 255, 240],
		bank: [16, 36, 34],
		glow: [40, 200, 180],
		void: [5, 14, 14],
	},
	"2025": {
		deep: [72, 36, 18],
		mid: [170, 90, 36],
		lit: [200, 120, 40],
		foam: [255, 230, 180],
		bank: [42, 26, 16],
		glow: [255, 160, 60],
		void: [14, 8, 5],
	},
	"2026": {
		deep: [68, 22, 48],
		mid: [168, 48, 96],
		lit: [200, 70, 120],
		foam: [255, 210, 230],
		bank: [40, 16, 28],
		glow: [255, 100, 160],
		void: [12, 5, 10],
	},
};

export const FALLBACK = YEAR_THEME["2025"];

export function yearOf(created?: string) {
	if (!created) return "—";
	const y = created.slice(0, 4);
	return /^\d{4}$/.test(y) ? y : "—";
}

export function monthDay(created?: string) {
	if (!created) return "";
	const d = new Date(created);
	if (Number.isNaN(d.getTime())) return "";
	return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

export function lerp(a: number, b: number, t: number) {
	return a + (b - a) * t;
}

export function lerp3(a: RGB, b: RGB, t: number): RGB {
	return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function rgba(c: RGB, a: number) {
	return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

export function hexOf(c: RGB) {
	const h = (n: number) =>
		Math.max(0, Math.min(255, n | 0))
			.toString(16)
			.padStart(2, "0");
	return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}

/** Remap a year theme into light or dark stage lighting */
export function adaptTheme(base: Theme, dark: boolean): Theme {
	if (dark) return base;
	return {
		deep: lerp3(base.deep, [120, 150, 180], 0.35),
		mid: lerp3(base.mid, [100, 150, 190], 0.25),
		lit: base.lit,
		foam: lerp3(base.foam, [255, 255, 255], 0.15),
		bank: lerp3(base.bank, [228, 222, 214], 0.82),
		glow: base.glow,
		void: lerp3(base.void, [242, 238, 232], 0.94),
	};
}
