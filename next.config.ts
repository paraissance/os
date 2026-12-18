import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // PGlite (local dev database) ships WASM + data files; load it from node_modules.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    return [
      // "Brands" was renamed "Businesses".
      { source: "/brands", destination: "/businesses", permanent: true },
      { source: "/brands/:slug", destination: "/?b=:slug", permanent: true },
      // Videos moved into Social Media.
      { source: "/videos", destination: "/social", permanent: false },
      // Each business lives in its own dashboard tab ("new" and "import" are real pages).
      { source: "/businesses/:slug((?!new$|import$)[a-z0-9-]+)", destination: "/?b=:slug", permanent: false },
    ];
  },
};

export default nextConfig;
