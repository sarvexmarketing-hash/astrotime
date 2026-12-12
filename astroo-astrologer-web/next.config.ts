import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  basePath: "/astrologer",
  async redirects() {
    return [
      {
        source: "/",
        destination: "/astrologer",
        permanent: false,
        basePath: false,
      },
    ];
  },
};

export default nextConfig;
