import type { NextConfig } from "next"

// Proxy API + WebSocket traffic to the FastAPI backend so the frontend can use
// relative URLs (`/api/v1/...`, `/ws/...`) transparently in dev and in the
// hosted demo. Override the target with BACKEND_PROXY_TARGET if the backend is
// not reachable at the default local address.
const backend = process.env.BACKEND_PROXY_TARGET || "http://127.0.0.1:8000"

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/ws/:path*", destination: `${backend}/ws/:path*` },
    ]
  },
}

export default nextConfig