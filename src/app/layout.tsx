import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Serif_SC } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { LenisProvider } from "@/components/animation/lenis-provider";
import { HotkeyProvider } from "@/components/hotkeys/hotkey-provider";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/lxgw-wenkai/400.css";
import "@/styles/globals.css";
import "@/styles/reading.css";
import "@/styles/river.css";
import "@/styles/studio.css";
import "@/styles/catalog.css";
import "@/styles/letterpress.css";
import "@/styles/rooms.css";
import "@/styles/responsive.css";

const sans = Inter({
	variable: "--font-sans",
	subsets: ["latin"],
});

const mono = JetBrains_Mono({
	variable: "--font-mono",
	subsets: ["latin"],
});

const serif = Noto_Serif_SC({
	weight: ["400", "600", "700"],
	subsets: ["latin"],
	variable: "--font-serif",
	display: "swap",
});

export const viewport: import("next").Viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
};

export const metadata: Metadata = {
	title: { default: "Tiny Room", template: "%s | Tiny Room" },
	description: "Ariestar 的交互作品、摄影与笔记。揭开河岸的一角，试着改变这间小屋的风景。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="zh-CN" suppressHydrationWarning>
			<body className={`${sans.variable} ${mono.variable} ${serif.variable} antialiased`}>
				<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
					<LenisProvider>
						<HotkeyProvider>{children}</HotkeyProvider>
					</LenisProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
