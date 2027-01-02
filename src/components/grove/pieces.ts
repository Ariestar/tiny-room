import { normalizeSeed } from "./tree";

export type ArtTone = "ink" | "soft" | "ember";

export interface ArtGlyph {
	x: number;
	y: number;
	char: string;
	box: number;
	tone: ArtTone;
	hand: boolean;
	rotation: number;
}

export interface PointerState {
	active: boolean;
	x: number;
	y: number;
}

function randomFor(seed: number, salt: number) {
	let a = (normalizeSeed(seed) * 9301 + salt) >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function rgba(hex: string, alpha: number) {
	const value = hex.trim();
	if (/^#[0-9a-f]{6}$/i.test(value)) {
		const n = Number.parseInt(value.slice(1), 16);
		return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
	}
	return value;
}

function flowAngle(u: number, v: number, time: number, phase: number) {
	return (
		-0.16 +
		Math.sin(v * 3.25 + phase + Math.sin(u * 1.65 + phase * 0.7) * 0.85 + time * 0.24) * 0.95 +
		Math.sin(v * 6.8 + phase * 1.7 + u * 1.4) * 0.2
	);
}

function deflect(
	x: number,
	y: number,
	width: number,
	height: number,
	pointer: PointerState,
	reachRatio = 0.34,
) {
	if (!pointer.active) return [0, 0] as const;
	const dx = x - pointer.x * width;
	const dy = y - pointer.y * height;
	const dist = Math.hypot(dx, dy);
	const reach = Math.min(width, height) * reachRatio;
	if (dist >= reach || dist < 0.5) return [0, 0] as const;
	const force = (1 - dist / reach) ** 2;
	return [
		(-dy / dist) * force * 3 - (dx / dist) * force * 0.7,
		(dx / dist) * force * 3 - (dy / dist) * force * 0.7,
	] as const;
}

const FLOW_CHARS = [..."风河水光云雨舟流夜书纸山梦花月"];

interface Particle {
	x: number;
	y: number;
	px: number;
	py: number;
	life: number;
	max: number;
	width: number;
	alpha: number;
	ember: boolean;
}

/** 字流: seeded streamline currents with drifting typographic buoys. */
export class TypeCurrent {
	private random: () => number;
	private trail: HTMLCanvasElement;
	private trailCtx: CanvasRenderingContext2D | null;
	private particles: Particle[] = [];
	glyphs: ArtGlyph[] = [];
	/** Persistent drag-induced deflection shared with the article reader. */
	bias = 0;
	private width = 1;
	private height = 1;
	private dpr = 1;
	private clock = 180 / 30;
	private last = 0;
	private started = false;
	private readonly phase: number;
	private readonly seed: number;

	constructor(
		seed: number,
		private ink: string,
		private artEmber: string,
		private reduced: boolean,
		private options: { chars?: string[]; strength?: number; density?: number } = {},
	) {
		this.phase = normalizeSeed(seed) * 0.013;
		this.seed = normalizeSeed(seed);
		this.random = randomFor(seed, 41);
		this.trail = document.createElement("canvas");
		this.trailCtx = this.trail.getContext("2d");
	}

	resize(width: number, height: number, dpr: number) {
		if (width === this.width && height === this.height && dpr === this.dpr && this.trail.width)
			return;
		this.width = width;
		this.height = height;
		this.dpr = dpr;
		this.trail.width = Math.round(width * dpr);
		this.trail.height = Math.round(height * dpr);
		this.random = randomFor(this.seed, 41);
		const count = Math.max(
			100,
			Math.min(320, Math.round(((width * height) / 1500) * (this.options.density ?? 1))),
		);
		this.particles = Array.from({ length: count }, () => this.spawn());
		const margin = Math.min(width, height) * 0.1;
		const scale = Math.min(1.25, Math.max(0.82, Math.min(width, height) / 520));
		const glyphChars = this.options.chars?.length ? this.options.chars.slice(0, 12) : FLOW_CHARS;
		this.glyphs = glyphChars.map((char, i) => ({
			x: margin + this.random() * (width - margin * 2),
			y: margin + this.random() * (height - margin * 2),
			char,
			box: Math.round((18 + this.random() * 9) * scale),
			tone: i % 6 === 0 ? "ember" : i % 3 === 0 ? "soft" : "ink",
			hand: this.random() < 0.35,
			rotation: (this.random() - 0.5) * 28,
		}));
		this.prewarm(170);
		this.last = 0;
		this.started = false;
	}

	private spawn(): Particle {
		return {
			x: this.random() * this.width,
			y: this.random() * this.height,
			px: 0,
			py: 0,
			life: this.random() * 120,
			max: 160 + this.random() * 220,
			width: 0.55 + this.random() * 1.0,
			alpha: 0.14 + this.random() * 0.36,
			ember: this.random() < 0.11,
		};
	}

	private step(pointer: PointerState, dt: number, time: number, trail: CanvasRenderingContext2D) {
		trail.lineCap = "round";
		for (const p of this.particles) {
			p.life += dt * 60;
			const [dvx, dvy] = deflect(p.x, p.y, this.width, this.height, pointer);
			const angle = flowAngle(p.x / this.width, p.y / this.height, time, this.phase) + this.bias;
			const speed = 64 + 22 * Math.sin((p.x / this.width) * 2.4 + (p.y / this.height) * 1.8);
			p.px = p.x;
			p.py = p.y;
			p.x += (Math.cos(angle) + dvx) * speed * dt;
			p.y += (Math.sin(angle) + dvy) * speed * dt;
			if (
				p.x < -12 ||
				p.y < -12 ||
				p.x > this.width + 12 ||
				p.y > this.height + 12 ||
				p.life > p.max
			) {
				Object.assign(p, this.spawn());
				continue;
			}
			trail.strokeStyle = rgba(
				p.ember ? this.artEmber : this.ink,
				p.alpha * (this.options.strength ?? 1),
			);
			trail.lineWidth = p.width;
			trail.beginPath();
			trail.moveTo(p.px, p.py);
			trail.lineTo(p.x, p.y);
			trail.stroke();
		}
		const margin = Math.min(this.width, this.height) * 0.09;
		for (const g of this.glyphs) {
			const [dvx, dvy] = deflect(g.x, g.y, this.width, this.height, pointer);
			const angle = flowAngle(g.x / this.width, g.y / this.height, time, this.phase) + this.bias;
			const vx = Math.cos(angle) + dvx;
			const vy = Math.sin(angle) + dvy;
			const len = Math.hypot(vx, vy) || 1;
			g.x += (vx / len) * 27 * dt;
			g.y += (vy / len) * 27 * dt;
			if (g.x < margin) g.x = this.width - margin;
			if (g.x > this.width - margin) g.x = margin;
			if (g.y < margin) g.y = this.height - margin;
			if (g.y > this.height - margin) g.y = margin;
			const target = Math.max(-20, Math.min(20, (Math.atan2(vy, vx) * 180 * 0.3) / Math.PI));
			let diff = ((target - g.rotation + 540) % 360) - 180;
			diff = Math.max(-30, Math.min(30, diff));
			g.rotation += diff * Math.min(1, dt * 1.4);
		}
	}

	private prewarm(steps: number) {
		const ctx = this.trailCtx;
		if (!ctx) return;
		ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
		ctx.clearRect(0, 0, this.width, this.height);
		this.clock = 0;
		const idle = { active: false, x: 0, y: 0 };
		for (let i = 0; i < steps; i++) {
			ctx.globalCompositeOperation = "destination-out";
			ctx.fillStyle = "rgba(0,0,0,0.04)";
			ctx.fillRect(0, 0, this.width, this.height);
			ctx.globalCompositeOperation = "source-over";
			this.clock += 1 / 30;
			this.step(idle, 1 / 30, this.clock, ctx);
		}
		// Warm the ink trails first, then scatter the typographic buoys across the whole sheet.
		const margin = Math.min(this.width, this.height) * 0.1;
		for (const g of this.glyphs) {
			g.x = margin + this.random() * (this.width - margin * 2);
			g.y = margin + this.random() * (this.height - margin * 2);
			g.rotation = (this.random() - 0.5) * 24;
		}
	}

	frame(main: CanvasRenderingContext2D, now: number, active: boolean, pointer: PointerState) {
		const ctx = this.trailCtx;
		if (!ctx) return;
		if (!this.started) {
			this.started = true;
			this.last = now;
		}
		const dt = this.reduced ? 0 : Math.min(0.05, (now - this.last) / 1000);
		this.last = now;
		if (dt > 0 && active) {
			this.clock += dt;
			ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
			ctx.globalCompositeOperation = "destination-out";
			ctx.fillStyle = `rgba(0,0,0,${0.035 + dt * 0.55})`;
			ctx.fillRect(0, 0, this.width, this.height);
			ctx.globalCompositeOperation = "source-over";
			this.step(pointer, dt, this.clock, ctx);
		}
		main.clearRect(0, 0, this.width, this.height);
		main.drawImage(this.trail, 0, 0, this.width, this.height);
	}
}

const FIELD_CHARS = [..."风吹过河面字句落在纸上光影缓慢移动山水成行"];

interface FieldTemplate {
	char: string;
	scale: number;
	serif: boolean;
	weight: number;
	ember: boolean;
	phase: number;
}

interface FieldCell extends FieldTemplate {
	x: number;
	y: number;
	reveal: number;
}

/** 字阵: a gridded character field that breathes like reeds and yields around the pointer. */
export class TypeField {
	private templates: FieldTemplate[] = [];
	private cells: FieldCell[] = [];
	private width = 1;
	private height = 1;
	private started = 0;

	constructor(
		seed: number,
		private ink: string,
		private artEmber: string,
		private reduced: boolean,
		private serifStack: string,
		private options: { chars?: string[]; strength?: number; gap?: number; lift?: number } = {},
	) {
		const random = randomFor(seed, 97);
		const vocabulary = options.chars?.length ? options.chars : FIELD_CHARS;
		for (let i = 0; i < 360; i++) {
			this.templates.push({
				char: vocabulary[Math.floor(random() * vocabulary.length)],
				scale: 0.82 + random() * 0.3,
				serif: random() < 0.58,
				weight: random() < 0.35 ? 600 : 400,
				ember: random() < 0.065,
				phase: random() * Math.PI * 2,
			});
		}
	}

	resize(width: number, height: number) {
		if (width === this.width && height === this.height && this.cells.length) return;
		this.width = width;
		this.height = height;
		const spacing = Math.max(
			25,
			Math.min(60, Math.sqrt((width * height) / 280) * (this.options.gap ?? 1)),
		);
		const cols = Math.max(5, Math.floor(width / spacing));
		const rows = Math.max(5, Math.floor(height / spacing));
		const offsetX = (width - (cols - 1) * spacing) / 2;
		const offsetY = (height - (rows - 1) * spacing) / 2;
		const cells: FieldCell[] = [];
		let k = 0;
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				const t = this.templates[k % this.templates.length];
				const distance = Math.hypot(
					(c - (cols - 1) / 2) / (cols / 2),
					(r - (rows - 1) / 2) / (rows / 2),
				);
				cells.push({
					...t,
					x: offsetX + c * spacing,
					y: offsetY + r * spacing,
					reveal: Math.min(1, Math.max(0, 1.15 - distance * 0.72)),
				});
				k++;
			}
		}
		this.cells = cells;
		this.started = 0;
	}

	frame(ctx: CanvasRenderingContext2D, now: number, active: boolean, pointer: PointerState) {
		if (!this.started) this.started = now;
		const elapsed = this.reduced ? 2 : (now - this.started) / 1000;
		const time = active && !this.reduced ? elapsed : 0;
		ctx.clearRect(0, 0, this.width, this.height);
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		const reach = Math.min(this.width, this.height) * 0.34;
		for (const cell of this.cells) {
			const u = cell.x / this.width;
			const v = cell.y / this.height;
			const wave =
				Math.sin(u * 8.2 + time * 0.85 + cell.phase * 0.35) *
					Math.cos(v * 6.4 - time * 0.58 + cell.phase * 0.22) +
				0.45 * Math.sin((u + v) * 10.5 + time * 1.05 + cell.phase * 0.12);
			let dx = wave * 5.4;
			let dy = Math.cos(u * 5.5 - v * 7.2 + time * 0.76 + cell.phase) * 4;
			let lift = 0;
			if (pointer.active) {
				const ox = cell.x - pointer.x * this.width;
				const oy = cell.y - pointer.y * this.height;
				const d = Math.hypot(ox, oy);
				if (d < reach && d > 0.5) {
					const force = (1 - d / reach) ** 2;
					dx += (ox / d) * force * 19;
					dy += (oy / d) * force * 19;
					lift = force;
				}
			}
			const fadeIn = Math.min(1, Math.max(0, (elapsed - (1 - cell.reveal) * 0.75) / 0.6));
			const alpha = Math.min(
				1,
				(0.18 + Math.abs(wave) * 0.42 + lift * 0.62 * (this.options.lift ?? 1)) *
					fadeIn *
					(this.options.strength ?? 1),
			);
			if (alpha <= 0.01) continue;
			ctx.save();
			ctx.translate(cell.x + dx, cell.y + dy);
			ctx.rotate(wave * 0.3);
			ctx.globalAlpha = alpha;
			ctx.fillStyle = cell.ember ? this.artEmber : this.ink;
			ctx.font = `${cell.weight} ${Math.round(17 * cell.scale * (1 + lift * 0.3 + Math.abs(wave) * 0.08))}px ${
				cell.serif ? this.serifStack : '"LXGW WenKai", serif'
			}`;
			ctx.fillText(cell.char, 0, 0);
			ctx.restore();
		}
	}
}
