import type { NextConfig } from "next";

const config: NextConfig = {
  // the pin renderer reads font files from node_modules at runtime
  outputFileTracingIncludes: { "/api/pins/[id]/image": ["./node_modules/@fontsource/dm-sans/files/*.woff"] },
};

export default config;
