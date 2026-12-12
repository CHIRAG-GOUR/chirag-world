import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // public/ files aren't content-hashed: short fresh window, then serve from cache while revalidating
  async headers() {
    const cache = [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=604800' }];
    return ['models', 'posters', 'projects', 'fonts', 'draco'].map((d) => ({ source: `/${d}/:path*`, headers: cache }));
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
