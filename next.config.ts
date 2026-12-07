import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https" as const,
        hostname: "*.googleusercontent.com",
      },
      ...(process.env.CLOUDINARY_CLOUD_NAME
        ? [
          {
            protocol: "https" as const,
            hostname: "res.cloudinary.com",
            pathname: `/${process.env.CLOUDINARY_CLOUD_NAME}/image/authenticated/**`,
          },
        ]
        : []),
    ],
  },
};

export default nextConfig;
