"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface Restaurant {
	id: string;
	name: string;
	address: string;
	lat: number;
	lng: number;
	rating: number | null;
	tags: string[] | null;
	visitStatus: string;
	priceRange?: string | null;
	description?: string | null;
	openingHours?: string | null;
	phone?: string | null;
	website?: string | null;
	createdAt?: string | null;
}

interface AMapInstance {
	add(marker: AMapMarker): void;
	destroy(): void;
	setZoomAndCenter?(
		zoom: number,
		center: [number, number],
		immediately?: boolean,
		duration?: number,
	): void;
	panTo?(center: [number, number], duration?: number): void;
	setFitView?(markers?: unknown, immediately?: boolean, avoid?: number[]): void;
	zoomIn?(): void;
	zoomOut?(): void;
	getZoom?(): number;
}

interface AMapMarker {
	on(event: "click", handler: () => void): void;
}

interface AMapApi {
	Map: new (
		container: HTMLDivElement,
		options: {
			zoom: number;
			center: [number, number];
			viewMode?: string;
			mapStyle?: string;
			resizeEnable?: boolean;
			showLabel?: boolean;
		},
	) => AMapInstance;
	Marker: new (options: {
		position: [number, number];
		title?: string;
		content?: string | HTMLElement;
		anchor?: string;
		zIndex?: number;
	}) => AMapMarker;
}

type LoadState = "loading" | "ready" | "error";
type MapState = "loading" | "ready" | "fallback";
type StatusFilter = "all" | "eaten" | "want";
type StatusKind = "eaten" | "want";

const DEFAULT_CENTER: [number, number] = [116.4074, 39.9042];

/** Dev-only preview data — mirrors the gallery's DEMO_ROLLS when the DB is empty. */
const DEMO_RESTAURANTS: Restaurant[] = [
	{
		id: "demo-noodle",
		name: "阿婆面馆",
		address: "老城区 · 建国路 12 号",
		lat: 30.2595,
		lng: 120.1586,
		rating: 4.8,
		tags: ["面", "本帮", "夜宵"],
		visitStatus: "吃过",
		priceRange: "¥28",
		openingHours: "17:00 — 02:00",
		description: "一碗葱油拌面，配一碟现炸猪排；深夜也亮着灯。",
	},
	{
		id: "demo-shaobing",
		name: "老陈烧饼",
		address: "巷口 · 晨间 6:00 — 10:00",
		lat: 30.2668,
		lng: 120.1551,
		rating: 4.6,
		tags: ["早餐", "排队"],
		visitStatus: "吃过",
		priceRange: "¥9",
		openingHours: "06:00 — 10:00",
		description: "炭炉现烤，芝麻掉在纸袋里也要吃掉。",
	},
	{
		id: "demo-coffee",
		name: "河岸咖啡",
		address: "滨河步道 3 号 · 河景位",
		lat: 30.2512,
		lng: 120.1648,
		rating: 4.7,
		tags: ["咖啡", "河景"],
		visitStatus: "想吃",
		priceRange: "¥36",
		openingHours: "09:00 — 22:00",
		description: "临河第二张桌子，下午四点光最好。",
	},
	{
		id: "demo-malatang",
		name: "阿香麻辣烫",
		address: "夜市 C 区 18 号 · 21:00 后",
		lat: 30.2556,
		lng: 120.1479,
		rating: 4.5,
		tags: ["川味", "夜宵"],
		visitStatus: "想吃",
		priceRange: "¥32",
		openingHours: "20:30 — 03:00",
	},
	{
		id: "demo-doujiang",
		name: "巷尾豆浆",
		address: "城南 · 旧巷 7 号 · 只开到 9 点",
		lat: 30.2472,
		lng: 120.1608,
		rating: 4.9,
		tags: ["早餐", "甜咸"],
		visitStatus: "吃过",
		priceRange: "¥12",
		openingHours: "05:30 — 09:00",
		description: "咸浆里放虾皮和油条碎，甜浆只放一勺糖。",
	},
	{
		id: "demo-tea",
		name: "一叶茶室",
		address: "栖霞岭 2 号 · 山脚",
		lat: 30.2629,
		lng: 120.1421,
		rating: 4.7,
		tags: ["茶", "安静"],
		visitStatus: "想去",
		priceRange: "¥58",
		openingHours: "13:00 — 23:00",
	},
];

function isEatenStatus(status: string | null | undefined): boolean {
	const v = (status ?? "").trim();
	if (!v) return false;
	if (v.includes("想") || v.includes("没") || v.includes("未")) return false;
	return v.includes("吃") || v.includes("去过") || v.includes("去了") || v.includes("已去");
}

function kindOf(r: Restaurant): StatusKind {
	return isEatenStatus(r.visitStatus) ? "eaten" : "want";
}

function statusLabel(r: Restaurant): string {
	const raw = r.visitStatus?.trim();
	if (raw) return raw;
	return kindOf(r) === "eaten" ? "吃过" : "想吃";
}

function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function isValidRestaurant(value: unknown): value is Restaurant {
	if (!value || typeof value !== "object") return false;
	const r = value as Record<string, unknown>;
	return (
		typeof r.id === "string" &&
		typeof r.name === "string" &&
		typeof r.address === "string" &&
		typeof r.lat === "number" &&
		typeof r.lng === "number"
	);
}

function pinMarkup(r: Restaurant): string {
	const label = `${escapeHtml(r.name)} · ${escapeHtml(statusLabel(r))}`;
	return `<span class="food-pin-ring" aria-hidden="true"></span><span class="food-pin-dot" aria-hidden="true"></span><span class="food-pin-tag">${escapeHtml(r.name)}</span><span class="sr-only">${label}</span>`;
}

function FallbackMap({
	items,
	selectedId,
	onSelect,
}: {
	items: Restaurant[];
	selectedId: string | null;
	onSelect: (id: string) => void;
}) {
	const positions = useMemo(() => {
		const map = new Map<string, { left: number; top: number }>();
		if (!items.length) return map;
		const lats = items.map((r) => r.lat);
		const lngs = items.map((r) => r.lng);
		const minLat = Math.min(...lats);
		const maxLat = Math.max(...lats);
		const minLng = Math.min(...lngs);
		const maxLng = Math.max(...lngs);
		const spanLat = Math.max(0.008, maxLat - minLat);
		const spanLng = Math.max(0.008, maxLng - minLng);
		for (const r of items) {
			map.set(r.id, {
				left: 12 + ((r.lng - minLng) / spanLng) * 76,
				top: 16 + (1 - (r.lat - minLat) / spanLat) * 66,
			});
		}
		return map;
	}, [items]);

	return (
		<div className="food-fallback" aria-hidden={false}>
			<div className="food-fallback-grid" aria-hidden="true" />
			<div className="food-fallback-river" aria-hidden="true" />
			<div className="food-fallback-orbit" aria-hidden="true" />
			{items.map((r) => {
				const pos = positions.get(r.id);
				if (!pos) return null;
				const on = r.id === selectedId;
				return (
					<button
						key={r.id}
						type="button"
						className={`food-pin fallback ${kindOf(r)} ${on ? "is-sel" : ""}`}
						style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
						onClick={() => onSelect(r.id)}
						aria-label={`${r.name} · ${statusLabel(r)}`}
						aria-pressed={on}
					>
						<span className="food-pin-ring" aria-hidden="true" />
						<span className="food-pin-dot" aria-hidden="true" />
						<span className="food-pin-tag">{r.name}</span>
					</button>
				);
			})}
			{items.length === 0 && <div className="food-fallback-empty">这一格还没有灯</div>}
		</div>
	);
}

export function FoodMapClient() {
	const { resolvedTheme } = useTheme();
	const [mounted, setMounted] = useState(false);
	const dark = mounted ? resolvedTheme !== "light" : true;
	useEffect(() => setMounted(true), []);

	const [dataState, setDataState] = useState<LoadState>("loading");
	const [rawItems, setRawItems] = useState<Restaurant[]>([]);
	const [attempt, setAttempt] = useState(0);
	const [filter, setFilter] = useState<StatusFilter>("all");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [mapState, setMapState] = useState<MapState>("loading");

	const mapContainerRef = useRef<HTMLDivElement>(null);
	const mapRef = useRef<AMapInstance | null>(null);
	const markerElsRef = useRef<Map<string, HTMLElement>>(new Map());
	const selectRef = useRef<(id: string) => void>(() => {});

	// fetch — abort after 8s, keep loading/error states explicit
	useEffect(() => {
		const controller = new AbortController();
		const timer = window.setTimeout(() => controller.abort(), 8000);
		let cancelled = false;
		setDataState("loading");
		fetch(`/api/restaurants?t=${attempt}`, { signal: controller.signal })
			.then((r) => {
				if (!r.ok) throw new Error(r.statusText);
				return r.json();
			})
			.then((data: unknown) => {
				if (cancelled) return;
				if (!Array.isArray(data) || !data.every(isValidRestaurant))
					throw new Error("Invalid restaurant response");
				const list = data;
				const withDemo =
					list.length === 0 && process.env.NODE_ENV !== "production" ? DEMO_RESTAURANTS : list;
				const sorted = [...withDemo].sort((a, b) => {
					const ra = a.rating ?? -1;
					const rb = b.rating ?? -1;
					if (rb !== ra) return rb - ra;
					return a.name.localeCompare(b.name, "zh-CN");
				});
				setRawItems(sorted);
				setDataState("ready");
			})
			.catch(() => {
				if (!cancelled) setDataState("error");
			})
			.finally(() => window.clearTimeout(timer));
		return () => {
			cancelled = true;
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [attempt]);

	const items = rawItems;

	const counts = useMemo(() => {
		let eaten = 0;
		for (const r of items) if (kindOf(r) === "eaten") eaten++;
		return { eaten, want: items.length - eaten };
	}, [items]);

	const filtered = useMemo(
		() => items.filter((r) => filter === "all" || kindOf(r) === filter),
		[items, filter],
	);

	// keep selection inside the visible list
	useEffect(() => {
		if (!filtered.length) {
			if (selectedId) setSelectedId(null);
			return;
		}
		if (!selectedId || !filtered.some((r) => r.id === selectedId)) {
			setSelectedId(filtered[0].id);
		}
	}, [filtered, selectedId]);

	const handleSelect = useCallback((id: string) => setSelectedId(id), []);
	selectRef.current = handleSelect;

	// AMap — custom night / paper style with lantern pins
	useEffect(() => {
		if (dataState !== "ready") return;
		const container = mapContainerRef.current;
		const key = process.env.NEXT_PUBLIC_AMAP_KEY;
		if (!container || !key) {
			setMapState("fallback");
			return;
		}
		let cancelled = false;
		let map: AMapInstance | null = null;
		setMapState("loading");

		const list = items;
		const center: [number, number] = list.length
			? [
					list.reduce((sum, r) => sum + r.lng, 0) / list.length,
					list.reduce((sum, r) => sum + r.lat, 0) / list.length,
				]
			: DEFAULT_CENTER;
		const lats = list.map((r) => r.lat);
		const lngs = list.map((r) => r.lng);
		const span = list.length
			? Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs))
			: 0;
		const zoom = span > 0.6 ? 10 : span > 0.16 ? 12 : 14;

		import("@amap/amap-jsapi-loader")
			.then((AMapLoader) =>
				AMapLoader.default.load({
					key,
					version: "2.0",
				}),
			)
			.then((AMapRaw: unknown) => {
				if (cancelled) return;
				const AMap = AMapRaw as AMapApi;
				const instance = new AMap.Map(container, {
					zoom,
					center,
					viewMode: "2D",
					mapStyle: dark ? "amap://styles/dark" : "amap://styles/whitesmoke",
					resizeEnable: true,
					showLabel: true,
				});
				map = instance;
				mapRef.current = instance;
				const els = new Map<string, HTMLElement>();
				for (const r of list) {
					const el = document.createElement("button");
					el.type = "button";
					el.className = `food-pin ${kindOf(r)}`;
					el.title = `${r.name} · ${statusLabel(r)}`;
					el.setAttribute("aria-label", `${r.name} · ${statusLabel(r)}`);
					el.innerHTML = pinMarkup(r);
					el.addEventListener("click", (event) => {
						event.stopPropagation();
						selectRef.current(r.id);
					});
					const marker = new AMap.Marker({
						position: [r.lng, r.lat],
						title: r.name,
						content: el,
						anchor: "center",
						zIndex: 10,
					});
					marker.on("click", () => selectRef.current(r.id));
					instance.add(marker);
					els.set(r.id, el);
				}
				markerElsRef.current = els;
				setMapState("ready");
			})
			.catch(() => {
				if (!cancelled) setMapState("fallback");
			});

		return () => {
			cancelled = true;
			markerElsRef.current = new Map();
			mapRef.current = null;
			try {
				map?.destroy();
			} catch {
				// map may not have finished initialising
			}
		};
	}, [dataState, items, dark]);

	// sync marker classes + visibility with filter & selection, then pan map
	useEffect(() => {
		const visible = new Set(filtered.map((r) => r.id));
		markerElsRef.current.forEach((el, id) => {
			el.style.display = visible.has(id) ? "" : "none";
			el.classList.toggle("is-sel", id === selectedId);
			el.setAttribute("aria-pressed", String(id === selectedId));
		});
		if (!selectedId || mapState !== "ready") return;
		const r = items.find((x) => x.id === selectedId);
		const map = mapRef.current;
		if (!r || !map) return;
		if (map.setZoomAndCenter) {
			map.setZoomAndCenter(Math.max(14, map.getZoom?.() ?? 14), [r.lng, r.lat], false, 520);
		} else {
			map.panTo?.([r.lng, r.lat], 520);
		}
	}, [filtered, selectedId, mapState, items]);

	const selected = selectedId ? (items.find((r) => r.id === selectedId) ?? null) : null;

	const zoom = (dir: "in" | "out" | "reset") => {
		const map = mapRef.current;
		if (!map) return;
		if (dir === "in") map.zoomIn?.();
		else if (dir === "out") map.zoomOut?.();
		else if (selected && map.setZoomAndCenter)
			map.setZoomAndCenter(15, [selected.lng, selected.lat], false, 420);
	};

	const showFallback = mapState !== "ready";
	const loading = dataState === "loading";
	const error = dataState === "error";

	return (
		<main className="food-room">
			<section className="food-map-pane" aria-label="味觉地图">
				<div
					ref={mapContainerRef}
					className={`food-map-canvas ${mapState === "ready" ? "is-ready" : ""}`}
				/>
				{showFallback && (
					<FallbackMap items={filtered} selectedId={selectedId} onSelect={handleSelect} />
				)}

				{mapState === "ready" && (
					<div className="food-map-ctl">
						<button type="button" onClick={() => zoom("in")} aria-label="放大">
							<Plus size={15} strokeWidth={1.6} />
						</button>
						<button type="button" onClick={() => zoom("out")} aria-label="缩小">
							<Minus size={15} strokeWidth={1.6} />
						</button>
						<button type="button" onClick={() => zoom("reset")} aria-label="回到选中的店">
							<RotateCcw size={14} strokeWidth={1.6} />
						</button>
					</div>
				)}
				{mapState === "fallback" && <div className="food-map-attrib">地图不可用，显示相对位置</div>}
			</section>

			<aside className="food-panel" aria-label="味觉索引">
				<header className="food-panel-head">
					<h1>
						味觉图 <em lang="en">Taste Atlas</em>
					</h1>
					<p className="food-panel-dek">吃过的地方，和想去的下一顿。</p>
					{process.env.NODE_ENV !== "production" &&
						items.some((r) => DEMO_RESTAURANTS.includes(r)) && (
							<p className="food-demo">示例数据</p>
						)}
				</header>

				<div className="food-filters" role="toolbar" aria-label="按状态筛选">
					<button
						type="button"
						aria-pressed={filter === "all"}
						className={`food-filter ${filter === "all" ? "is-on" : ""}`}
						onClick={() => setFilter("all")}
					>
						全部
						<em>{loading ? "—" : items.length}</em>
					</button>
					<button
						type="button"
						aria-pressed={filter === "eaten"}
						className={`food-filter ${filter === "eaten" ? "is-on" : ""}`}
						onClick={() => setFilter("eaten")}
					>
						吃过
						<em>{loading ? "—" : counts.eaten}</em>
					</button>
					<button
						type="button"
						aria-pressed={filter === "want"}
						className={`food-filter ${filter === "want" ? "is-on" : ""}`}
						onClick={() => setFilter("want")}
					>
						想吃
						<em>{loading ? "—" : counts.want}</em>
					</button>
				</div>

				<div className="food-list-wrap">
					{loading && (
						<div className="food-list" aria-busy="true">
							{[0, 1, 2, 3].map((i) => (
								<div className="food-item food-item-skeleton" key={i}>
									<span className="food-sk-plate shimmer" />
									<span className="food-sk-body">
										<span className="shimmer w70" />
										<span className="shimmer w50" />
										<span className="shimmer w40" />
									</span>
								</div>
							))}
						</div>
					)}

					{error && (
						<div className="food-state" role="alert">
							<div className="food-state-mark" aria-hidden="true">
								!
							</div>
							<b>店铺列表加载失败</b>
							<button type="button" className="food-retry" onClick={() => setAttempt((n) => n + 1)}>
								再试一次
							</button>
						</div>
					)}

					{!loading && !error && filtered.length === 0 && (
						<div className="food-state">
							<div className="food-state-mark" aria-hidden="true">
								○
							</div>
							<b>{items.length ? "没有符合条件的店铺" : "还没有记录店铺"}</b>
							{items.length > 0 && (
								<button type="button" className="food-retry" onClick={() => setFilter("all")}>
									看全部
								</button>
							)}
						</div>
					)}

					{!loading && !error && filtered.length > 0 && (
						<div className="food-list">
							{filtered.map((r, position) => {
								const on = r.id === selectedId;
								const kind = kindOf(r);
								return (
									<button
										key={r.id}
										type="button"
										className={`food-item ${on ? "is-sel" : ""}`}
										onClick={() => handleSelect(r.id)}
										aria-pressed={on}
									>
										<span className="food-item-no" aria-hidden="true">
											{String(position + 1).padStart(2, "0")}
										</span>
										<span className="food-item-body">
											<span className="food-item-head">
												<span className="food-item-name">{r.name}</span>
												<span className="food-rating">
													{r.rating != null ? (
														<>
															<i>★</i>
															{r.rating.toFixed(1)}
														</>
													) : (
														"—"
													)}
												</span>
											</span>
											<span className="food-item-addr">{r.address}</span>
											<span className="food-item-foot">
												<span className="food-item-tags">
													{(r.tags ?? []).slice(0, 3).map((tag) => (
														<span key={tag}>{tag}</span>
													))}
													{r.priceRange && <span>{r.priceRange}</span>}
												</span>
												<span className={`food-status ${kind}`}>{statusLabel(r)}</span>
											</span>
											{on && (r.description || r.openingHours) && (
												<span className="food-item-extra">
													{r.openingHours && (
														<span className="food-hours">营业 · {r.openingHours}</span>
													)}
													{r.description && <span className="food-note">{r.description}</span>}
												</span>
											)}
										</span>
									</button>
								);
							})}
						</div>
					)}
				</div>

				<footer className="food-panel-foot">
					<span className="food-legend">
						<i className="eaten" aria-hidden="true" />
						吃过
						<i className="want" aria-hidden="true" />
						想吃
					</span>
					<span>{selected?.name}</span>
				</footer>
			</aside>
		</main>
	);
}
