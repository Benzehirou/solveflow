import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off: almost every page is per-user and rendered at request time (auth + RLS).
  poweredByHeader: false,
  // Never bundle local secret files into server functions.
  outputFileTracingExcludes: { "*": [".env", ".env.local", ".env*.local"] },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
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
