import type { NextConfig } from "next";
import { privatePaths } from "./lib/site";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  ...(process.env.DIRECTOR_STANDALONE === "true" ? { output: "standalone" } : {}),
  async headers() {
    const development = process.env.NODE_ENV !== "production";
    const local = process.env.DIRECTOR_ALLOW_INSECURE_LOCAL_MEDIA === "true" || development
      ? " http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*" : "";
    return [{
      source: "/:path*",
      headers: [
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()" },
        { key: "Content-Security-Policy", value: [
          "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
          "script-src 'self' 'unsafe-inline'" + (development ? " 'unsafe-eval'" : ""), "style-src 'self' 'unsafe-inline'",
          "img-src 'self' https: blob: data:" + local.split(" ws:")[0],
          "media-src 'self' https: data: blob:" + local.split(" ws:")[0],
          "connect-src 'self' https: wss: data: blob:" + local, "frame-src https:", "worker-src 'self' blob:",
        ].join("; ") },
      ],
    }, ...["/capturas/:path*", "/brand/:path*"].map(source => ({
      source, headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    })), ...privatePaths.map(path => ({
      source: path + "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    })), ...["/entrada/:path*", "/mestre"].map(source => ({
      source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }))];
  },
};

export default nextConfig;
