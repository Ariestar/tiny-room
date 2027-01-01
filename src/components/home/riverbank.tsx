"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// Coordinates in the original 512 × 330 landscape. Keep the whole course in the mobile crop.
const start = 164;
const range = { min: 140, max: 380 };

export function Riverbank() {
	const [destination, setDestination] = useState(start);
	const position = useRef(start);
	const boat = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const sprite = boat.current;
		if (!sprite || position.current === destination) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
		let frame = 0;
		let last = performance.now();

		function sail(now: number) {
			const x = position.current;
			const delta = destination - x;
			const step = reduced ? Math.abs(delta) : Math.min(50, now - last) * 0.095;
			last = now;
			const next = x + Math.sign(delta) * Math.min(Math.abs(delta), step);
			position.current = next;
			sprite?.style.setProperty("left", `${(Math.round(next) / 512) * 100}%`);
			if (next !== destination) frame = requestAnimationFrame(sail);
		}

		frame = requestAnimationFrame(sail);
		return () => cancelAnimationFrame(frame);
	}, [destination]);

	return (
		<section className="shore-scene" aria-label="河边的小屋">
			<div className="waterside">
				<div className="sky-drift" />
				<div className="bank-land" />
				<div className="water-glints" />
				<Link className="stall" href="/foodmap">
					<span>味觉图</span>
				</Link>
				<Link className="house" href="/gallery">
					<span>暗房</span>
				</Link>
				<div ref={boat} className="skiff" style={{ left: `${(start / 512) * 100}%` }}>
					<div className="hull" />
				</div>
				<input
					type="range"
					className="paddle"
					aria-label="划船，点击水面或用左右键移动"
					aria-valuetext={`小船在第 ${destination} 格`}
					min={range.min}
					max={range.max}
					step={4}
					value={destination}
					onChange={(event) => setDestination(event.currentTarget.valueAsNumber)}
				/>
				<span className="sr-only">点击水面或用左右键划船</span>
			</div>
		</section>
	);
}
