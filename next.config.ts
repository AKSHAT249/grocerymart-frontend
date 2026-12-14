import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Phone on the same Wi-Fi loads the app from this machine's LAN address.
  allowedDevOrigins: ["192.168.1.39", "192.168.*.*", "192.168.0.*"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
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
