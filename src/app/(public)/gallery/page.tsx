import { Noto_Serif_SC } from "next/font/google";
import { GalleryClient } from "./client";

const serif = Noto_Serif_SC({
	weight: ["400", "600", "700"],
	subsets: ["latin"],
	display: "swap",
});

export const metadata = { title: "暗房" };

export default function GalleryPage() {
	return (
		<div className={serif.className} style={{ fontFamily: serif.style.fontFamily }}>
			<GalleryClient />
		</div>
	);
}
