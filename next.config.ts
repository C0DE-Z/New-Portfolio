import type { NextConfig } from "next";
import path from "node:path";

const hookDir = path.resolve("node_modules/react95/dist/common/hooks");
const nextConfig: NextConfig = {
  images: {
    // Images inside project readmes. Keep in step with repoImage in app/lib/github.ts.
    remotePatterns: [
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "user-images.githubusercontent.com" },
      { protocol: "https", hostname: "github.com", pathname: "/user-attachments/**" },
    ],
  },
  webpack(config) {
    const shim = path.resolve("app/lib/react95-focus-visible.ts");
    config.resolve.alias = {
      ...config.resolve.alias,
      [path.join(hookDir, "useIsFocusVisible.mjs")]: shim,
      [path.join(hookDir, "useIsFocusVisible.js")]: shim,
    };
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
