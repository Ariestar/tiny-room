export const layers = [
	{ id: "hour", name: "天光", control: "时刻", min: 0, max: 23, unit: ":00" },
	{ id: "wind", name: "云层", control: "风速", min: 0, max: 8, unit: " m/s" },
	{ id: "hue", name: "河岸", control: "色相", min: -90, max: 90, unit: "°" },
	{ id: "tide", name: "水面", control: "波光", min: 0, max: 100, unit: "%" },
	{ id: "boat", name: "小船", control: "位置", min: 140, max: 380, unit: " px" },
] as const;

export type Layer = (typeof layers)[number]["id"];
export type Scenery = Record<Layer, number> & { tint?: string };
export const original: Scenery = { hour: 12, wind: 2, hue: 0, tide: 64, boat: 164 };

export function serializeScene(scene: Scenery) {
	const values = layers.map(({ id }) => scene[id]).join(",");
	return scene.tint ? `${values},${scene.tint}` : values;
}

export function parseScene(value: string | null): Scenery | null {
	const values = value?.split(",");
	if (!values) return null;
	const result = { ...original };
	if (values.length === layers.length + 1) {
		const tint = values.pop();
		if (!tint || !/^[0-9a-f]{6}$/i.test(tint)) return null;
		result.tint = tint;
	}
	if (values.length !== layers.length) return null;
	for (const [i, { id, min, max }] of layers.entries()) {
		const n = Number(values[i]);
		if (!/^-?\d+$/.test(values[i]) || n < min || n > max) return null;
		result[id] = n;
	}
	return result;
}

export function lighting(hour: number) {
	const distance = Math.abs(hour - 12);
	return {
		night: Math.max(0, Math.min(1, (distance - 4) / 4)),
		sunset: Math.max(0, 1 - Math.abs(distance - 6) / 2),
	};
}
