/* biome-ignore-all lint/security/noDangerouslySetInnerHtml: MathJax SVG is generated at build time from local notes. */
"use client";

export interface MathSvgProps {
	tex: string;
	svg?: string;
	display?: boolean;
}

/**
 * Build-time rendered MathJax SVG (MathJax 4, TeX input → SVG output).
 * Falls back to readable TeX when MathJax could not parse the expression.
 */
export function MathSvg({ tex, svg, display }: MathSvgProps) {
	if (!svg) {
		if (display) {
			return (
				<pre className="reading-math-fallback">
					<code>{tex}</code>
				</pre>
			);
		}
		return (
			<code className="reading-math-fallback-inline" title={tex}>
				{tex}
			</code>
		);
	}
	const cls = display ? "reading-math-block" : "reading-math-inline";
	return (
		<span
			className={cls}
			data-math-tex={tex}
			role="math"
			aria-label={tex}
			dangerouslySetInnerHTML={{ __html: svg }}
		/>
	);
}
