import type { NextConfig } from "next";

const config: NextConfig = {
  // the pin renderer reads font files from node_modules at runtime
  // template uploads (background PNG + font) go through a server action; the default limit is 1 MB
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Vercel runs glibc linux-x64: the musl and wasm builds of sharp were ~27 MB of dead weight in every function
  outputFileTracingExcludes: { "**": [
    "./node_modules/@img/sharp-libvips-linuxmusl-*/**/*",
    "./node_modules/@img/sharp-linuxmusl-*/**/*",
    "./node_modules/@img/sharp-wasm32/**/*",
  ] },
  outputFileTracingIncludes: { "/api/pins/[id]/image": [
    "./node_modules/@fontsource/permanent-marker/files/*.woff",
    "./node_modules/@fontsource/chewy/files/chewy-latin-400-normal.woff",
    "./node_modules/@fontsource/pacifico/files/pacifico-latin-400-normal.woff",
    ...["montserrat", "poppins", "caveat", "archivo-black", "quicksand"].map((f) => `./node_modules/@fontsource/${f}/files/${f}-latin-[47]00-normal.woff`),
  ] },
};

export default config;
