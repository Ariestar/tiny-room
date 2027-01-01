/* biome-ignore-all lint/a11y/noNoninteractiveTabindex: wide markdown tables are keyboard-scrollable focus targets. */
/* biome-ignore-all lint/a11y/useSemanticElements: scrollable markdown table wrappers need region semantics. */
"use client";

import {
	type ComponentPropsWithoutRef,
	createElement,
	type MouseEvent as ReactMouseEvent,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { CanvasStage } from "./canvas-stage";
import { MathSvg } from "./math-svg";
import { Mermaid } from "./mermaid";
import { Sandbox } from "./sandbox";
import { VectorLab } from "./widgets";

function Heading({
	as,
	id,
	children,
	...props
}: ComponentPropsWithoutRef<"h2"> & { as: 2 | 3 | 4 | 5 | 6 }) {
	return createElement(as === 2 ? "h2" : `h${as}`, { id, ...props }, children);
}

function h(level: 1 | 2 | 3 | 4 | 5) {
	const as = Math.min(6, level + 1) as 2 | 3 | 4 | 5 | 6;
	return function MdxHeading(props: ComponentPropsWithoutRef<"h2">) {
		return <Heading as={as} {...props} />;
	};
}

function MdxLink({ href, children, ...props }: ComponentPropsWithoutRef<"a">) {
	const external = typeof href === "string" && /^https?:\/\//i.test(href);
	return (
		<a
			href={href}
			{...props}
			{...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
		>
			{children}
		</a>
	);
}

function MdxTable(props: ComponentPropsWithoutRef<"table">) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const drag = useRef({ active: false, x: 0, left: 0, moved: false });
	const suppressClick = useRef(false);
	const [edges, setEdges] = useState({ scrollable: false, left: false, right: false });

	const measure = useCallback(() => {
		const el = scrollRef.current;
		if (!el) return;
		const max = el.scrollWidth - el.clientWidth;
		const next = {
			scrollable: max > 1,
			left: el.scrollLeft > 1,
			right: el.scrollLeft < max - 1,
		};
		setEdges((prev) =>
			prev.scrollable === next.scrollable && prev.left === next.left && prev.right === next.right
				? prev
				: next,
		);
	}, []);

	useEffect(() => {
		const el = scrollRef.current;
		if (!el) return;
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		if (el.firstElementChild) observer.observe(el.firstElementChild);
		window.addEventListener("resize", measure);
		document.fonts?.ready.then(measure).catch(() => undefined);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, [measure]);

	const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
		const state = drag.current;
		if (!state.active) return;
		if (state.moved) {
			suppressClick.current = true;
			if (e.currentTarget.hasPointerCapture(e.pointerId)) {
				e.currentTarget.releasePointerCapture(e.pointerId);
			}
			e.currentTarget.classList.remove("is-dragging");
		}
		drag.current = { ...state, active: false };
	};

	const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
		const el = e.currentTarget;
		suppressClick.current = false;
		if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth + 1) {
			return;
		}
		drag.current = { active: true, x: e.clientX, left: el.scrollLeft, moved: false };
	};

	const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
		const state = drag.current;
		if (!state.active) return;
		const el = e.currentTarget;
		const dx = e.clientX - state.x;
		if (!state.moved && Math.abs(dx) > 4) {
			state.moved = true;
			el.setPointerCapture(e.pointerId);
			el.classList.add("is-dragging");
		}
		if (state.moved) el.scrollLeft = state.left - dx;
	};

	const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
		if (!suppressClick.current) return;
		suppressClick.current = false;
		e.preventDefault();
		e.stopPropagation();
	};

	const shellClass = [
		"reading-table-frame",
		edges.scrollable ? "is-scrollable" : "",
		edges.left ? "has-left" : "",
		edges.right ? "has-right" : "",
	]
		.filter(Boolean)
		.join(" ");

	return (
		<div className={shellClass}>
			<div
				ref={scrollRef}
				className="reading-table"
				role="region"
				aria-label="表格"
				tabIndex={0}
				onScroll={measure}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={endDrag}
				onPointerCancel={endDrag}
				onClickCapture={onClickCapture}
			>
				<table {...props} />
			</div>
		</div>
	);
}

function MdxImage({ alt = "", ...props }: ComponentPropsWithoutRef<"img">) {
	// biome-ignore lint/performance/noImgElement: note images can be arbitrary remote URLs; next/image cannot optimize them.
	return <img alt={alt} loading="lazy" decoding="async" {...props} />;
}

/** Components available inside post MDX without imports. */
export const mdxComponents = {
	h1: h(1),
	h2: h(2),
	h3: h(3),
	h4: h(4),
	h5: h(5),
	a: MdxLink,
	table: MdxTable,
	img: MdxImage,
	MathSvg,
	Mermaid,
	Sandbox,
	CanvasStage,
	VectorLab,
};
