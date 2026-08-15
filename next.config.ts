import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=()",
  },
];

const ngrokDevOrigin = process.env.NGROK_DEV_ORIGIN?.trim();

const nextConfig: NextConfig = {
  ...(ngrokDevOrigin ? { allowedDevOrigins: [ngrokDevOrigin] } : {}),
  async headers() {
    return [
      {
        source: "/((?!widget\\.js|api/widget).*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
