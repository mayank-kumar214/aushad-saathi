import type { NextConfig } from "next"

// When BACKEND_PROXY_TARGET is explicitly set, proxy API + WebSocket traffic
// to an external FastAPI backend. Otherwise, Next.js built-in route handlers
// under /app/api/v1 serve the full application API directly.
const backend = process.env.BACKEND_PROXY_TARGET

const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT_STANDALONE ? "standalone" : undefined,
  async rewrites() {
    if (!backend) return []
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/ws/:path*", destination: `${backend}/ws/:path*` },
    ]
  },
}

export default nextConfig