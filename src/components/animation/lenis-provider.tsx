"use client";

import { gsap } from "gsap";
import Lenis from "lenis";
import { useEffect } from "react";

export function LenisProvider({ children }: { children: React.ReactNode }) {
	useEffect(() => {
		const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });

		gsap.ticker.add((time) => {
			lenis.raf(time * 1000);
		});
		gsap.ticker.lagSmoothing(0);

		return () => {
			lenis.destroy();
			gsap.ticker.remove(lenis.raf);
		};
	}, []);

	return <>{children}</>;
}
