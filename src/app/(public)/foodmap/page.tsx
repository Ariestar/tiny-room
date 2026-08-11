import { Suspense } from "react";
import { FoodMapClient } from "./client";

export const metadata = { title: "食物地图" };

export default function FoodMapPage() {
	return (
		<main className="flex h-[calc(100dvh-57px)] flex-col">
			<Suspense
				fallback={
					<div className="flex flex-1 items-center justify-center text-muted-foreground">
						加载地图...
					</div>
				}
			>
				<FoodMapClient />
			</Suspense>
		</main>
	);
}
