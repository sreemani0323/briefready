import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The address of a saved brief is its key, so it must not reach other sites or search engines.
  headers: async () => [
    { source: "/(.*)", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
    { source: "/a/:key", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    { source: "/b/:key", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
  ],
};

export default nextConfig;
