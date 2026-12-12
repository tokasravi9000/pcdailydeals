import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Admin feed uploads (Admin → Feeds). Bigger feeds should use a URL instead.
    serverActions: { bodySizeLimit: "50mb" },
    // proxy.ts buffers request bodies; keep the same limit so uploads arrive whole.
    proxyClientMaxBodySize: "50mb",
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
