import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Ready for PWA / mobile routes in next phase */
  webpack: (config) => {
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      canvas: false,
    };
    return config;
  },
};

export default nextConfig;
