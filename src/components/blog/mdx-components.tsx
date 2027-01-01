"use client";

import { type ComponentPropsWithoutRef, createElement } from "react";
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
	return (
		// biome-ignore lint/a11y/useSemanticElements: a scrollable wrapper around the markdown table needs region semantics.
		// biome-ignore lint/a11y/noNoninteractiveTabindex: wide tables are keyboard-scrollable focus targets.
		<div className="reading-table" role="region" aria-label="表格" tabIndex={0}>
			<table {...props} />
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
