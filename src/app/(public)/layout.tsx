import { ChromeBar } from "./chrome-bar";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
	return (
		<>
			<ChromeBar />
			{children}
		</>
	);
}
