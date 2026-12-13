import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Public assets needed before the first business page is visited. Their
 * revisions are content hashes so changes trigger a Service Worker update.
 */
export const PWA_PUBLIC_PRE_CACHE = [
  "offline.html",
  "manifest.json",
  "logo.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-192.png",
  "icons/icon-maskable-512.png",
];

export async function createPublicPrecacheEntries(cwd = process.cwd()) {
  return Promise.all(
    PWA_PUBLIC_PRE_CACHE.map(async (assetPath) => {
      const content = await readFile(path.join(cwd, "public", ...assetPath.split("/")));
      return {
        url: `/${assetPath}`,
        revision: createHash("sha256").update(content).digest("hex"),
      };
    }),
  );
}
