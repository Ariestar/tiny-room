import { TypeGrove } from "@/components/grove/type-grove";
import { SiteNav } from "@/components/ui/site-nav";

export const metadata = {
	title: "字林 · Type Grove",
	description: "一棵由种子随机长出的字树；枝条是墨线，叶子是随风摇动的汉字。",
};

export default function GrovePage() {
	return (
		<>
			<SiteNav active="grove" />
			<main className="grove-page">
				<h1 className="sr-only">字林 Type Grove</h1>
				<TypeGrove standalone />
			</main>
		</>
	);
}
