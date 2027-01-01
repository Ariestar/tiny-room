import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Serif_SC } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { LenisProvider } from "@/components/animation/lenis-provider";
import { HotkeyProvider } from "@/components/hotkeys/hotkey-provider";
import "@/styles/globals.css";
import "@/styles/reading.css";
import "@/styles/river.css";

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

export const metadata: Metadata = {
	title: { default: "Tiny Room", template: "%s | Tiny Room" },
	description: "A personal space for ideas, code, and food.",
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
