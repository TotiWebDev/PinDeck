import type { NextConfig } from "next";

const config: NextConfig = {
  // the pin renderer reads font files from node_modules at runtime
  // template uploads (background PNG + font) go through a server action; the default limit is 1 MB
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  outputFileTracingIncludes: { "/api/pins/[id]/image": ["./node_modules/@fontsource/dm-sans/files/*.woff"] },
};

export default config;
