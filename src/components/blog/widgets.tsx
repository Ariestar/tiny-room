"use client";

import { useId, useState } from "react";

/**
 * Example bespoke React SVG widget. Register components like this in
 * mdx-components.tsx and use them directly in MDX: <VectorLab />.
 */
export function VectorLab() {
	const [angle, setAngle] = useState(38);
	const [radius, setRadius] = useState(118);
	const [showProjection, setShowProjection] = useState(true);
	const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const rad = (angle * Math.PI) / 180;
	const cx = 200;
	const cy = 128;
	const x = cx + Math.cos(rad) * radius;
	const y = cy - Math.sin(rad) * radius;
	const projectionX = showProjection ? cx + Math.cos(rad) * radius : cx;
	const projectionY = showProjection ? cy : cy - Math.sin(rad) * radius;

	return (
		<div className="blog-widget vector-lab">
			<svg viewBox="0 0 400 256" role="img" aria-label={`向量：长度 ${radius}，角度 ${angle} 度`}>
				<defs>
					<pattern id={`grid-${id}`} width="32" height="32" patternUnits="userSpaceOnUse">
						<path
							d="M 32 0 L 0 0 0 32"
							fill="none"
							stroke="currentColor"
							strokeOpacity="0.12"
							strokeWidth="1"
						/>
					</pattern>
					<marker
						id={`arrow-${id}`}
						viewBox="0 0 10 10"
						refX="9"
						refY="5"
						markerWidth="7"
						markerHeight="7"
						orient="auto-start-reverse"
					>
						<path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
					</marker>
				</defs>
				<rect x="0" y="0" width="400" height="256" fill={`url(#grid-${id})`} />
				<line x1="28" y1={cy} x2="372" y2={cy} stroke="currentColor" strokeOpacity="0.35" />
				<line x1={cx} y1="244" x2={cx} y2="16" stroke="currentColor" strokeOpacity="0.35" />
				<circle
					cx={cx}
					cy={cy}
					r={radius}
					fill="none"
					stroke="currentColor"
					strokeOpacity="0.16"
					strokeDasharray="3 5"
				/>
				{showProjection && (
					<>
						<line
							x1={x}
							y1={y}
							x2={x}
							y2={cy}
							stroke="var(--ember)"
							strokeOpacity="0.4"
							strokeDasharray="4 4"
						/>
						<line
							x1={x}
							y1={y}
							x2={cx}
							y2={y}
							stroke="var(--ember)"
							strokeOpacity="0.4"
							strokeDasharray="4 4"
						/>
					</>
				)}
				<line
					x1={cx}
					y1={cy}
					x2={x}
					y2={y}
					stroke="var(--ember)"
					strokeWidth="2.5"
					markerEnd={`url(#arrow-${id})`}
				/>
				<circle cx={x} cy={y} r="4.5" fill="var(--ember)" />
				<circle cx={projectionX} cy={projectionY} r="3" fill="currentColor" fillOpacity="0.55" />
			</svg>
			<div className="blog-widget-controls">
				<label>
					<span>角度</span>
					<input
						type="range"
						min="0"
						max="180"
						step="1"
						value={angle}
						onChange={(event) => setAngle(Number(event.currentTarget.value))}
					/>
					<output>{angle}°</output>
				</label>
				<label>
					<span>长度</span>
					<input
						type="range"
						min="40"
						max="150"
						step="1"
						value={radius}
						onChange={(event) => setRadius(Number(event.currentTarget.value))}
					/>
					<output>{radius}</output>
				</label>
				<label className="blog-widget-check">
					<input
						type="checkbox"
						checked={showProjection}
						onChange={(event) => setShowProjection(event.currentTarget.checked)}
					/>
					<span>显示投影</span>
				</label>
			</div>
		</div>
	);
}
