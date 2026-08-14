import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { LenisProvider } from "@/components/animation/lenis-provider";
import { HotkeyProvider } from "@/components/hotkeys/hotkey-provider";
import "@/styles/globals.css";

const sans = Inter({
	variable: "--font-sans",
	subsets: ["latin"],
});

const mono = JetBrains_Mono({
	variable: "--font-mono",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: { default: "Tiny Room", template: "%s | Tiny Room" },
	description: "A personal space for ideas, code, and food.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="zh-CN" suppressHydrationWarning>
			<body className={`${sans.variable} ${mono.variable} antialiased`}>
				<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
					<LenisProvider>
						<HotkeyProvider>{children}</HotkeyProvider>
					</LenisProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
