import { createSerwistRoute } from "@serwist/turbopack";
import { createPublicPrecacheEntries } from "@/lib/pwa/precache-assets";

const additionalPrecacheEntries = await createPublicPrecacheEntries();

export const { generateStaticParams, GET } = createSerwistRoute({
  swSrc: "app/sw.js",
  useNativeEsbuild: true,
  // Only hashed Next assets are discovered by glob. Public PWA files are
  // declared above with explicit root URLs and content-hash revisions.
  globPatterns: [".next/static/**/*.{js,css,html,ico,png,svg,webp,json,webmanifest}"],
  additionalPrecacheEntries,
  // Serwist 9.6's config loader can resolve an empty basePath/assetPrefix as
  // undefined under Next 16, leaving ".next/static" instead of "/_next/static".
  nextConfig: {
    distDir: ".next",
    basePath: "/",
    assetPrefix: "",
  },
});
