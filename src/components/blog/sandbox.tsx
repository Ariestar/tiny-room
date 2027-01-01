"use client";

import { useTheme } from "next-themes";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
	buildSandboxDocument,
	SANDBOX_HEIGHT_MESSAGE,
	SANDBOX_THEME_DARK,
	SANDBOX_THEME_LIGHT,
} from "@/lib/blog/sandbox";

export interface SandboxProps {
	code: string;
	title?: string;
	caption?: string;
	height?: string | number;
}

interface HeightMessage {
	type?: string;
	id?: string;
	height?: unknown;
}

function parseHeight(value: string | number | undefined, fallback: number) {
	const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
	return Number.isFinite(n) ? Math.max(120, Math.min(1600, Math.round(n))) : fallback;
}

/**
 * Isolated iframe for arbitrary HTML / SVG / JS snippets.
 * Unique opaque origin + sandboxed scripts; auto-height via postMessage.
 */
export function Sandbox({ code, title = "交互示例", caption, height }: SandboxProps) {
	const { resolvedTheme } = useTheme();
	const [docTheme, setDocTheme] = useState<"light" | "dark">("light");
	const token = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const iframeRef = useRef<HTMLIFrameElement>(null);
	const [openHeight, setOpenHeight] = useState(() => parseHeight(height, 320));
	const [run, setRun] = useState(0);
	useEffect(() => {
		setDocTheme(resolvedTheme === "dark" ? "dark" : "light");
	}, [resolvedTheme]);
	const doc = useMemo(
		() =>
			buildSandboxDocument(
				code,
				docTheme === "dark" ? SANDBOX_THEME_DARK : SANDBOX_THEME_LIGHT,
				token,
			),
		[code, docTheme, token],
	);

	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const data = event.data as HeightMessage | null;
			if (!data || typeof data !== "object") return;
			if (data.type !== SANDBOX_HEIGHT_MESSAGE || data.id !== token) return;
			if (event.source !== iframeRef.current?.contentWindow) return;
			if (typeof data.height !== "number") return;
			const next = Math.max(120, Math.min(1600, Math.ceil(data.height)));
			setOpenHeight(next);
		};
		window.addEventListener("message", onMessage);
		return () => window.removeEventListener("message", onMessage);
	}, [token]);

	const reset = () => {
		setOpenHeight(parseHeight(height, 320));
		setRun((value) => value + 1);
	};

	return (
		<figure className="reading-figure reading-sandbox" data-reading-figure="sandbox">
			<div className="reading-figure-bar">
				<span className="reading-figure-kind">Sandbox</span>
				<span className="reading-figure-title">{title}</span>
				<div className="reading-figure-tools">
					<button type="button" onClick={reset} title="重新运行示例">
						重置
					</button>
				</div>
			</div>
			<iframe
				key={run}
				ref={iframeRef}
				title={title}
				srcDoc={doc}
				sandbox="allow-scripts allow-forms allow-popups"
				referrerPolicy="no-referrer"
				loading="lazy"
				style={{ height: `${openHeight}px` }}
			/>
			{caption && <figcaption>{caption}</figcaption>}
		</figure>
	);
}
