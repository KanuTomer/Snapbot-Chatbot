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
  // Dev-server logging prints Server Action arguments verbatim, which leaks
  // provider keys and other secrets submitted through forms.
  logging: { serverFunctions: false },
  // Pages that moved in the sidebar layout (Phase 5); old links keep working.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/organizations", permanent: false },
      { source: "/admin", destination: "/organizations", permanent: false },
      { source: "/admin/provider-keys", destination: "/admin/ai", permanent: false },
      { source: "/admin/assistant", destination: "/admin/ai", permanent: false },
      { source: "/admin/settings", destination: "/admin/platform", permanent: false },
      {
        source: "/organizations/:orgId/settings/integrations",
        destination: "/organizations/:orgId/settings",
        permanent: false,
      },
    ];
  },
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
