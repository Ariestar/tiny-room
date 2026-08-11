"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

export function useGsap(callback: (ctx: gsap.Context) => void, deps: unknown[] = []) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!ref.current) return;
		const ctx = gsap.context(() => callback(ctx), ref.current);
		return () => ctx.revert();
		// biome-ignore lint/correctness/useExhaustiveDependencies: callers own the dependency list.
	}, deps);

	return ref;
}
