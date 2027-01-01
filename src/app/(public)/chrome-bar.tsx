"use client";

import { usePathname } from "next/navigation";
import { SiteNav } from "@/components/ui/site-nav";

export function ChromeBar() {
	const pathname = usePathname();
	return pathname.startsWith("/foodmap") ? <SiteNav active="foodmap" /> : null;
}
