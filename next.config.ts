import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/**
 * The site is a static export (`out/`) served from S3 + CloudFront; all dynamic work happens
 * in the API behind /api and /auth on the same domain. Server-only Next.js features
 * (cacheComponents, rewrites, headers, cookies, server actions) are not available in this mode.
 *
 * Local development: `COINOISSEUR_API_ORIGIN=https://<dev CloudFront domain> npm run dev`
 * proxies /api and /auth to the deployed dev stack so sign-in and data work on localhost.
 */
const shared: NextConfig = {
  // /receipts/ -> receipts/index.html, which the CloudFront rewrite function serves.
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const apiOrigin = process.env.COINOISSEUR_API_ORIGIN;
    return {
      ...shared,
      // Keep /api/receipts as-is instead of redirecting to /api/receipts/.
      skipTrailingSlashRedirect: true,
      async rewrites() {
        if (!apiOrigin) return [];
        return [
          { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
          { source: "/auth/:path*", destination: `${apiOrigin}/auth/:path*` },
        ];
      },
    };
  }
  return { ...shared, output: "export" };
}
