const production = process.env.NODE_ENV === "production";
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  ...(production
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
    : []),
];

export default {
  allowedDevOrigins: ['192.168.180.233', "192.168.1.50"],
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["pg"],
  experimental: { cpus: 2 },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
