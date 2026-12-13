import { describe, expect, test } from "bun:test";
import {
  PAGE_CACHE_NAME,
  cleanupOutdatedRuntimeCaches,
  isCacheableImagePath,
  isCacheablePagePath,
  isCacheablePageResponse,
  isOutdatedRuntimeCache,
  pageCacheValidationPlugin,
} from "./cache-policy";

function pageResponse({ status = 200, redirected = false, cacheControl = "no-cache" } = {}) {
  return new Response("<html></html>", {
    status,
    headers: { "Content-Type": "text/html", "Cache-Control": cacheControl },
  });
}

describe("PWA page cache policy", () => {
  test("limits document caching to the application shell and help page", () => {
    expect(isCacheablePagePath("/")).toBe(true);
    expect(isCacheablePagePath("/help")).toBe(true);
    expect(isCacheablePagePath("/settings")).toBe(false);
    expect(isCacheablePagePath("/search")).toBe(false);
    expect(isCacheablePagePath("/play/123")).toBe(false);
  });

  test("accepts successful same-origin document responses", () => {
    expect(isCacheablePageResponse(pageResponse())).toBe(true);
    expect(isCacheablePageResponse(pageResponse({ cacheControl: "private, max-age=0" }))).toBe(true);
  });

  test.each([
    ["non-200", { status: 404 }],
    ["no-store", { cacheControl: "private, no-store, max-age=0" }],
  ])("rejects %s responses", (_, options) => {
    expect(isCacheablePageResponse(pageResponse(options))).toBe(false);
  });

  test("rejects redirected responses", () => {
    const response = pageResponse();
    Object.defineProperty(response, "redirected", { configurable: true, value: true });
    expect(isCacheablePageResponse(response)).toBe(false);
  });

  test("returns null from the Serwist cache plugin for rejected responses", () => {
    expect(pageCacheValidationPlugin.cacheWillUpdate({ response: pageResponse() })).toBeInstanceOf(Response);
    expect(pageCacheValidationPlugin.cacheWillUpdate({ response: pageResponse({ status: 500 }) })).toBeNull();
  });
});

describe("runtime image cache policy", () => {
  test("excludes API image proxies and Next.js image optimization", () => {
    expect(isCacheableImagePath("/logo.png")).toBe(true);
    expect(isCacheableImagePath("/icons/icon-192.png")).toBe(true);
    expect(isCacheableImagePath("/api/douban/image")).toBe(false);
    expect(isCacheableImagePath("/_next/image")).toBe(false);
  });
});

describe("PWA cache version cleanup", () => {
  test("recognizes only outdated NextTV runtime caches", () => {
    expect(isOutdatedRuntimeCache("nexttv-pwa-pages-v0")).toBe(true);
    expect(isOutdatedRuntimeCache(PAGE_CACHE_NAME)).toBe(false);
    expect(isOutdatedRuntimeCache("workbox-precache-v2")).toBe(false);
    expect(isOutdatedRuntimeCache("unrelated-cache")).toBe(false);
  });

  test("deletes only outdated owned caches and reports deleted names", async () => {
    const deleted = [];
    const storage = {
      keys: async () => [PAGE_CACHE_NAME, "nexttv-pwa-pages-v0", "nexttv-pwa-images-old", "foreign-cache"],
      delete: async (name) => {
        deleted.push(name);
        return true;
      },
    };

    const result = await cleanupOutdatedRuntimeCaches(storage);

    expect(result).toEqual(["nexttv-pwa-pages-v0", "nexttv-pwa-images-old"]);
    expect(deleted).toEqual(result);
  });

  test("is safe when Cache Storage is unavailable", async () => {
    await expect(cleanupOutdatedRuntimeCaches(undefined)).resolves.toEqual([]);
  });
});
