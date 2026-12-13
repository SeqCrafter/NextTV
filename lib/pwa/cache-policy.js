export const PWA_CACHE_PREFIX = "nexttv-pwa-";
export const PAGE_CACHE_NAME = `${PWA_CACHE_PREFIX}pages-v1`;
export const STATIC_CACHE_NAME = `${PWA_CACHE_PREFIX}static-v1`;
export const IMAGE_CACHE_NAME = `${PWA_CACHE_PREFIX}images-v1`;

export const RUNTIME_CACHE_NAMES = new Set([
  PAGE_CACHE_NAME,
  STATIC_CACHE_NAME,
  IMAGE_CACHE_NAME,
]);

/**
 * Only complete, successful same-origin document responses may be reused.
 * Redirects (notably auth redirects) and explicit no-store responses are not
 * persisted in the Cache Storage.
 */
export function isCacheablePageResponse(response) {
  if (!response || response.status !== 200 || response.redirected) return false;

  const cacheControl = response.headers?.get("cache-control") || "";
  return !/(?:^|,)\s*(?:no-store)\s*(?:,|$)/i.test(cacheControl);
}

// Only public application shells are persisted. Settings, playback, search and
// browsing documents can contain user-specific state and are not stored offline.
const CACHEABLE_PAGE_PATHS = new Set(["/", "/help"]);

export function isCacheablePagePath(pathname) {
  return CACHEABLE_PAGE_PATHS.has(pathname);
}

export const pageCacheValidationPlugin = {
  cacheWillUpdate({ response }) {
    return isCacheablePageResponse(response) ? response : null;
  },
};

export function isCacheableImagePath(pathname) {
  return !pathname.startsWith("/api/") && pathname !== "/_next/image";
}

export function isOutdatedRuntimeCache(cacheName) {
  return (
    typeof cacheName === "string" &&
    cacheName.startsWith(PWA_CACHE_PREFIX) &&
    !RUNTIME_CACHE_NAMES.has(cacheName)
  );
}

/**
 * Removes runtime caches from older PWA policy versions. Precached assets are
 * handled separately by Serwist's cleanupOutdatedCaches option.
 */
export async function cleanupOutdatedRuntimeCaches(cacheStorage = globalThis.caches) {
  if (!cacheStorage?.keys) return [];

  const cacheNames = await cacheStorage.keys();
  const outdatedNames = cacheNames.filter(isOutdatedRuntimeCache);
  await Promise.all(outdatedNames.map((name) => cacheStorage.delete(name)));
  return outdatedNames;
}
