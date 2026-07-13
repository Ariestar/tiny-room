"use client";

import { forwardRef, useRef, useState } from "react";

interface Post {
	slug: string;
	title: string;
	permalink: string;
	created?: string;
	tags: string[];
}

interface Props {
	post: Post;
	index: number;
	isDraggingRef: React.MutableRefObject<boolean>;
	onIgnite: (index: number, permalink: string) => void;
	/** Force title visible (global label mode) */
	labelsOn?: boolean;
}

// Hit target centered on the canvas bead. Label floats above — never offsets the origin.
export const ArticleNode = forwardRef<HTMLButtonElement, Props>(function ArticleNode(
	{ post, index, isDraggingRef, onIgnite, labelsOn = false },
	ref,
) {
	const inner = useRef<HTMLButtonElement>(null);
	const [hovered, setHovered] = useState(false);

	const setRef = (el: HTMLButtonElement | null) => {
		inner.current = el;
		if (typeof ref === "function") ref(el);
		else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = el;
	};

	const handleClick = () => {
		if (isDraggingRef.current) return;
		onIgnite(index, post.permalink);
	};

	const show = labelsOn || hovered;

	return (
		<button
			ref={setRef}
			type="button"
			onClick={handleClick}
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			className="absolute left-0 top-0 z-10 h-11 w-11 cursor-pointer opacity-0"
			aria-label={post.title}
		>
			<span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" />

			<div
				className={`pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-[190px] -translate-x-1/2 border px-2.5 py-1.5 text-center backdrop-blur-md transition-all duration-200 ${
					show ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
				} border-stone-900/10 bg-white/80 text-stone-900 shadow-[0_10px_28px_rgba(28,25,23,0.12)] dark:border-white/10 dark:bg-[#0b1020]/78 dark:text-stone-50 dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)]`}
			>
				<div className="font-serif text-[12px] leading-snug tracking-wide">{post.title}</div>
			</div>
		</button>
	);
});
