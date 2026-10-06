import { fileURLToPath } from "node:url";

import type { NextConfig } from "next";

/**
 * Server-side URL of the NestJS API. Not exposed to the browser: the browser always talks to
 * this Next.js origin and /api/* is proxied here (ADR-0010, same-origin cookies).
 */
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  // pnpm workspace: trace from the repository root so hoisted packages end up in the build.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
