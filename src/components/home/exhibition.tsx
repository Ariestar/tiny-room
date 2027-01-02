"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { rooms } from "@/lib/exhibition";

export function Exhibition() {
	const [active, setActive] = useState(rooms[0] as (typeof rooms)[number]);
	return (
		<section className="exhibition" aria-label="河岸作品">
			<Link href={active.href} tabIndex={-1} aria-hidden="true" className="viewfinder">
				{rooms.map(({ art }) => (
					<span key={art} className={`print print-${art}`} data-visible={art === active.art} />
				))}
				<span className="proof-corners" />
			</Link>
			<div className="exhibit-list">
				{rooms.map((room) => (
					<Link
						className="exhibit"
						key={room.art}
						href={room.href}
						data-active={room.art === active.art}
						onFocus={() => setActive(room)}
						onPointerEnter={() => setActive(room)}
					>
						<span className={`print print-${room.art}`} />
						<span className="caption">
							<strong>
								{room.title} <em lang="en">{room.caption}</em>
							</strong>
							<span>{room.action}</span>
						</span>
						<ArrowUpRight size={20} strokeWidth={1.5} />
					</Link>
				))}
			</div>
		</section>
	);
}
