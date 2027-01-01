/* biome-ignore-all lint/security/noDangerouslySetInnerHtml: Pele renders local Mermaid sources to SVG at build time. */
"use client";

import { useMemo, useState } from "react";

export interface MermaidProps {
	svg: string;
	caption?: string;
}

/**
 * Mermaid diagrams rendered at build time by Pele (synchronous, CSS-variable themed).
 * The client only provides the zoom toolbar; colors follow reading-room tokens live.
 */
export function Mermaid({ svg, caption }: MermaidProps) {
	const [zoom, setZoom] = useState(1);
	const naturalWidth = useMemo(() => {
		const match = svg.match(/viewBox="[^"]*?\s[^"]*?\s([\d.]+)\s/);
		return match ? Number(match[1]) : undefined;
	}, [svg]);

	const stepZoom = (delta: number) => {
		setZoom((value) => Math.round(Math.max(0.6, Math.min(2, value + delta)) * 100) / 100);
	};
	const width = naturalWidth ? naturalWidth * zoom : undefined;

	return (
		<figure className="reading-figure reading-diagram" data-reading-figure="mermaid">
			<div className="reading-figure-bar">
				<span className="reading-figure-kind">Pele</span>
				<div className="reading-figure-tools">
					<button
						type="button"
						onClick={() => stepZoom(-0.2)}
						disabled={zoom <= 0.6}
						aria-label="缩小图表"
					>
						−
					</button>
					<button type="button" onClick={() => setZoom(1)} title="重置缩放">
						{Math.round(zoom * 100)}%
					</button>
					<button
						type="button"
						onClick={() => stepZoom(0.2)}
						disabled={zoom >= 2}
						aria-label="放大图表"
					>
						+
					</button>
				</div>
			</div>
			<div className="reading-diagram-viewport">
				<div
					className="reading-diagram-canvas"
					style={{
						width: width ? `${width}px` : `${zoom * 100}%`,
						maxWidth: zoom <= 1 ? "100%" : "none",
					}}
					role="img"
					aria-label={caption ?? "Mermaid 图表"}
					dangerouslySetInnerHTML={{ __html: svg }}
				/>
			</div>
			<figcaption>{caption ?? "Mermaid 图表"}</figcaption>
		</figure>
	);
}
