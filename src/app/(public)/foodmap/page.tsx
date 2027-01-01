import { Suspense } from "react";
import { FoodMapClient } from "./client";

export const metadata = { title: "味觉图" };

export default function FoodMapPage() {
	return (
		<Suspense
			fallback={
				<main className="food-room">
					<section className="food-map-pane">
						<div className="food-fallback">
							<div className="food-fallback-grid" aria-hidden="true" />
						</div>
					</section>
					<aside className="food-panel">
						<div className="food-state">
							<b>正在挂灯笼…</b>
						</div>
					</aside>
				</main>
			}
		>
			<FoodMapClient />
		</Suspense>
	);
}
