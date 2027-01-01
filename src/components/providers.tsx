"use client";

import { HotkeyProvider } from "@/components/hotkeys/hotkey-provider";

export function Providers({ children }: { children: React.ReactNode }) {
	return <HotkeyProvider>{children}</HotkeyProvider>;
}
