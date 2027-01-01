import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	agentRules: false,
	images: {
		remotePatterns: [
			{ protocol: "https", hostname: "**.r2.cloudflarestorage.com" },
			{ protocol: "https", hostname: "avatars.githubusercontent.com" },
			{ protocol: "https", hostname: "picsum.photos" },
			{ protocol: "https", hostname: "fastly.picsum.photos" },
		],
	},
};

export default nextConfig;
