import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // A relative prefix makes the static preview usable from file:// while
  // project Pages deployments continue to use their configured base path.
  assetPrefix: process.env.NEXT_PUBLIC_ASSET_PREFIX || undefined,
  // `configure-pages` supplies `/repo-name` for project sites and an empty
  // value for user/organization sites. Public asset URLs use the same prefix.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  output: "export",
  // No Next.js badge in the corner of local screen recordings.
  devIndicators: false,
};

export default nextConfig;
