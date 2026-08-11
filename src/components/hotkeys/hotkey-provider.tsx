"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { commandsForScope, type HotkeyScope, scopeFromPath } from "@/lib/hotkeys/catalog";

type Handler = (e: KeyboardEvent) => boolean | undefined;

interface HotkeyContextValue {
	open: boolean;
	setOpen: (v: boolean) => void;
	toggle: () => void;
	scope: HotkeyScope;
	/** Register a runtime handler. Returns unregister. */
	register: (id: string, handler: Handler) => () => void;
}

const HotkeyContext = createContext<HotkeyContextValue | null>(null);

export function useHotkeys() {
	const ctx = useContext(HotkeyContext);
	if (!ctx) throw new Error("useHotkeys must be used within HotkeyProvider");
	return ctx;
}

/** Optional — safe when provider missing (e.g. tests) */
export function useHotkeysOptional() {
	return useContext(HotkeyContext);
}

function isTypingTarget(el: EventTarget | null) {
	if (!(el instanceof HTMLElement)) return false;
	const tag = el.tagName;
	if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
	if (el.isContentEditable) return true;
	return Boolean(el.closest("[contenteditable='true']"));
}

export function HotkeyProvider({ children }: { children: ReactNode }) {
	const pathname = usePathname() || "/";
	const router = useRouter();
	const { resolvedTheme, setTheme } = useTheme();
	const scope = scopeFromPath(pathname);

	const [open, setOpen] = useState(false);
	const handlers = useRef(new Map<string, Handler>());
	const scrollRef = useRef<HTMLDivElement | null>(null);
	// chord: "g" then second key
	const chordRef = useRef<string | null>(null);
	const chordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const register = useCallback((id: string, handler: Handler) => {
		handlers.current.set(id, handler);
		return () => {
			handlers.current.delete(id);
		};
	}, []);

	const toggle = useCallback(() => setOpen((v) => !v), []);

	const clearChord = useCallback(() => {
		chordRef.current = null;
		if (chordTimer.current) {
			clearTimeout(chordTimer.current);
			chordTimer.current = null;
		}
	}, []);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return;

			// Always allow overlay toggle / close
			if (e.key === "?" || (e.key === "/" && e.ctrlKey)) {
				e.preventDefault();
				e.stopImmediatePropagation();
				setOpen((v) => !v);
				clearChord();
				return;
			}
			if (e.key === "Escape") {
				if (open) {
					e.preventDefault();
					e.stopImmediatePropagation();
					setOpen(false);
					return;
				}
				// page-scoped escape
				const h = handlers.current.get("post.back") || handlers.current.get("escape");
				if (h) {
					const r = h(e);
					if (r !== false) e.preventDefault();
				}
				return;
			}

			if (open) {
				// Panel is up: swallow all other keys so page handlers never see them
				e.preventDefault();
				e.stopImmediatePropagation();
				return;
			}

			const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

			// G-chord navigation
			if (chordRef.current === "g") {
				clearChord();
				const map: Record<string, string> = {
					h: "/",
					b: "/blog",
					f: "/foodmap",
					a: "/gallery",
				};
				if (map[key]) {
					e.preventDefault();
					router.push(map[key]);
					return;
				}
			}

			if (key === "g" && !e.ctrlKey && !e.metaKey && !e.altKey) {
				chordRef.current = "g";
				chordTimer.current = setTimeout(clearChord, 800);
				return;
			}

			// Theme toggle — global, but not on post when post claims "t"
			if (key === "t" && !e.ctrlKey && !e.metaKey && !e.altKey) {
				const pageT = handlers.current.get("post.top");
				if (scope === "post" && pageT) {
					const r = pageT(e);
					if (r !== false) e.preventDefault();
					return;
				}
				e.preventDefault();
				setTheme(resolvedTheme === "dark" ? "light" : "dark");
				return;
			}

			// Dispatch to registered page handlers by common ids
			const tryIds = [
				`key:${key}`,
				scope === "blog" && (key === "ArrowUp" || key === "ArrowDown") ? "blog.zoom" : "",
				scope === "blog" && (key === "ArrowLeft" || key === "ArrowRight") ? "blog.pan" : "",
				key === "0" ? "blog.zoom.reset" : "",
				key === "Home" || key === "End" ? "blog.ends" : "",
				key === "Backspace" ? "post.back" : "",
			].filter(Boolean) as string[];

			for (const id of tryIds) {
				const h = handlers.current.get(id);
				if (h) {
					const r = h(e);
					if (r !== false) {
						e.preventDefault();
						return;
					}
				}
			}

			// Fallback: any handler that wants raw key
			const raw = handlers.current.get("raw");
			if (raw) raw(e);
		};

		// Capture so we run before page window listeners (river, etc.)
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [open, scope, router, resolvedTheme, setTheme, clearChord]);

	// Close overlay on route change
	useEffect(() => {
		if (!pathname) return;
		setOpen(false);
		clearChord();
	}, [pathname, clearChord]);

	// While open: swallow background input so window-level page handlers
	// (river wheel/drag, etc.) never see events. Listen on document bubble
	// so target handlers (buttons, panel scroll) still run first.
	useEffect(() => {
		if (!open) return;

		const stopToWindow = (e: Event) => {
			e.stopPropagation();
		};

		const stopScrollBleed = (e: Event) => {
			e.stopPropagation();
			const target = e.target;
			if (target instanceof Node && scrollRef.current?.contains(target)) {
				// panel list may scroll; still keep it off the river
				return;
			}
			e.preventDefault();
		};

		const wheelOpts: AddEventListenerOptions = { passive: false };
		document.addEventListener("wheel", stopScrollBleed, wheelOpts);
		document.addEventListener("touchmove", stopScrollBleed, wheelOpts);
		document.addEventListener("pointerdown", stopToWindow);
		document.addEventListener("pointermove", stopToWindow);
		document.addEventListener("pointerup", stopToWindow);
		document.addEventListener("mousedown", stopToWindow);
		document.addEventListener("mousemove", stopToWindow);
		document.addEventListener("mouseup", stopToWindow);
		document.addEventListener("touchstart", stopToWindow);
		document.addEventListener("contextmenu", stopToWindow);
		document.addEventListener("dragstart", stopToWindow);

		const prevOverflow = document.body.style.overflow;
		const prevPaddingRight = document.body.style.paddingRight;
		const scrollbar = window.innerWidth - document.documentElement.clientWidth;
		document.body.style.overflow = "hidden";
		if (scrollbar > 0) {
			document.body.style.paddingRight = `${scrollbar}px`;
		}

		return () => {
			document.removeEventListener("wheel", stopScrollBleed, wheelOpts);
			document.removeEventListener("touchmove", stopScrollBleed, wheelOpts);
			document.removeEventListener("pointerdown", stopToWindow);
			document.removeEventListener("pointermove", stopToWindow);
			document.removeEventListener("pointerup", stopToWindow);
			document.removeEventListener("mousedown", stopToWindow);
			document.removeEventListener("mousemove", stopToWindow);
			document.removeEventListener("mouseup", stopToWindow);
			document.removeEventListener("touchstart", stopToWindow);
			document.removeEventListener("contextmenu", stopToWindow);
			document.removeEventListener("dragstart", stopToWindow);
			document.body.style.overflow = prevOverflow;
			document.body.style.paddingRight = prevPaddingRight;
		};
	}, [open]);

	const value = useMemo(
		() => ({ open, setOpen, toggle, scope, register }),
		[open, toggle, scope, register],
	);

	const commands = commandsForScope(scope);
	const groups = useMemo(() => {
		const map = new Map<string, typeof commands>();
		for (const c of commands) {
			const g = c.group || "其他";
			if (!map.has(g)) map.set(g, []);
			map.get(g)?.push(c);
		}
		return [...map.entries()];
	}, [commands]);

	return (
		<HotkeyContext.Provider value={value}>
			{children}
			{open && (
				<div
					className="fixed inset-0 z-[100] flex items-center justify-center p-6"
					role="dialog"
					aria-modal="true"
					aria-label="快捷键"
				>
					<button
						type="button"
						className="absolute inset-0 bg-black/50 backdrop-blur-sm"
						aria-label="关闭"
						onClick={() => setOpen(false)}
					/>
					<div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-background/95 shadow-[0_30px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl">
						<div className="flex items-center justify-between border-b border-border px-5 py-4">
							<div>
								<div className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
									shortcuts
								</div>
								<div className="mt-1 font-serif text-lg text-foreground">快捷键</div>
							</div>
							<button
								type="button"
								onClick={() => setOpen(false)}
								className="rounded-md border border-border px-2 py-1 font-mono text-[10px] tracking-wider text-muted-foreground transition-colors hover:text-foreground"
							>
								ESC
							</button>
						</div>

						<div
							ref={scrollRef}
							className="max-h-[min(70vh,520px)] space-y-6 overflow-y-auto px-5 py-5"
						>
							{groups.map(([group, items]) => (
								<section key={group}>
									<div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.24em] text-muted-foreground">
										{group}
									</div>
									<ul className="space-y-1.5">
										{items.map((cmd) => (
											<li
												key={cmd.id}
												className="flex items-center justify-between gap-4 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60"
											>
												<span className="text-sm text-foreground/90">{cmd.label}</span>
												<span className="flex flex-wrap items-center justify-end gap-1">
													{cmd.keys.map((k) => (
														<kbd
															key={k}
															className="rounded border border-border bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-muted-foreground"
														>
															{k}
														</kbd>
													))}
												</span>
											</li>
										))}
									</ul>
								</section>
							))}
						</div>

						<div className="border-t border-border px-5 py-3 font-mono text-[10px] tracking-[0.18em] text-muted-foreground">
							? 开关 · 当前 {scope}
						</div>
					</div>
				</div>
			)}
		</HotkeyContext.Provider>
	);
}
