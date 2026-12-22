import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Uygulama kimlik doğrulamalı ve tamamen dinamik olduğundan
  // Cache Components yerine klasik (önceki) önbellek modelini kullanıyoruz.
  cacheComponents: false,
  serverExternalPackages: ["unpdf", "mammoth", "postgres"],
  turbopack: {
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
