import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let other devices use the dev server: this computer's Wi-Fi address,
  // and Cloudflare tunnel links (see docs/OPEN_ON_OTHER_DEVICES.md).
  allowedDevOrigins: ["192.168.2.24", "dev.litbox.ca", "*.trycloudflare.com"],
  experimental: {
    // Page-to-page transitions (app/template.tsx).
    viewTransition: true,
  },
  async redirects() {
    return [
      // The Companies page became the Watch List; keep old links working.
      { source: "/companies", destination: "/watchlist", permanent: false },
      // The company lookup page became Search (the ?symbol= query is carried over).
      { source: "/company", destination: "/search", permanent: false },
    ];
  },
};

export default nextConfig;
