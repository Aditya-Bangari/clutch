import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Hide the floating Next.js dev badge (errors still show)
  devIndicators: false,
  images: {
    // Team logos + player photos from PandaScore (permission confirmed with PandaScore, 2026-12-09)
    remotePatterns: [new URL("https://cdn-api.pandascore.co/images/**")],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
