import { TypeGrove } from "@/components/grove/type-grove";
import { SiteNav } from "@/components/ui/site-nav";

export const metadata = {
	title: "生成实验 · Tiny Room",
	description: "字林、字流、字阵：三件关于文字、生长与流的生成艺术。",
};

export default function GrovePage() {
	return (
		<>
			<SiteNav active="grove" />
			<main className="grove-page">
				<h1 className="sr-only">字间生成实验</h1>
				<TypeGrove standalone />
			</main>
		</>
	);
}
