"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// Coordinates in the original 512 × 330 landscape. Keep the whole course in the mobile crop.
const start = 164;
const lights = [240, 348, 197];

export function Riverbank() {
	const [destination, setDestination] = useState(start);
	const [caught, setCaught] = useState(0);
	const position = useRef(start);
	const boat = useRef<HTMLDivElement>(null);
	const finished = caught === lights.length;
	useEffect(() => {
		const sprite = boat.current;
		if (!sprite || finished) return;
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
			// In reduced motion a single step can cross multiple lights. Only count them in travel order.
			let score = caught;
			let from = x;
			while (
				score < lights.length &&
				lights[score] >= Math.min(from, next) - 11 &&
				lights[score] <= Math.max(from, next) + 11
			) {
				from = lights[score];
				score++;
			}
			if (score !== caught) {
				setCaught(score);
				return;
			}
			if (next !== destination) frame = requestAnimationFrame(sail);
		}
		if (position.current !== destination) frame = requestAnimationFrame(sail);
		return () => cancelAnimationFrame(frame);
	}, [destination, caught, finished]);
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
					<div className="hull">
						{lights.slice(0, caught).map((x) => (
							<i key={x} />
						))}
					</div>
				</div>
				{!finished && (
					<div
						key={caught}
						className="river-light"
						style={{ left: `${(lights[caught] / 512) * 100}%` }}
					/>
				)}
				<input
					type="range"
					className="paddle"
					aria-label="划船收集浮光，点击水面或用左右键移动"
					aria-valuetext={`已收集 ${caught} 颗，${finished ? "已完成" : lights[caught] > destination ? "向右划" : "向左划"}`}
					min={140}
					max={380}
					step={4}
					value={destination}
					disabled={finished}
					onChange={(e) => setDestination(e.currentTarget.valueAsNumber)}
				/>
				<div className="catch-status" aria-live="polite">
					{finished ? (
						<>
							<Link href="/blog">进入笔记河</Link>
							<button
								type="button"
								onClick={() => {
									setDestination(start);
									position.current = start;
									boat.current?.style.setProperty("left", `${(start / 512) * 100}%`);
									setCaught(0);
								}}
							>
								再玩一次
							</button>
						</>
					) : (
						<span>
							{caught === 0 ? "点击水面划船" : "已拾浮光"}　{caught} / {lights.length}
						</span>
					)}
				</div>
			</div>
		</section>
	);
}
