const backendOrigin = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "")

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    if (!backendOrigin) return []
    const url = new URL(backendOrigin)
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== backendOrigin) {
      throw new Error("NEXT_PUBLIC_API_BASE_URL must be an HTTP or HTTPS origin.")
    }
    return [{ source: "/api/:path*", destination: `${backendOrigin}/api/:path*` }]
  },
}

module.exports = nextConfig
