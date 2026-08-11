"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

interface Props {
	children: React.ReactNode;
	className?: string;
	delay?: number;
}

export function ScrollReveal({ children, className, delay = 0 }: Props) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!ref.current) return;
		const el = ref.current;

		gsap.set(el, { opacity: 0, y: 30 });

		const trigger = ScrollTrigger.create({
			trigger: el,
			start: "top 85%",
			onEnter: () => {
				gsap.to(el, { opacity: 1, y: 0, duration: 0.6, delay, ease: "power2.out" });
			},
			once: true,
		});

		return () => trigger.kill();
	}, [delay]);

	return (
		<div ref={ref} className={className}>
			{children}
		</div>
	);
}
