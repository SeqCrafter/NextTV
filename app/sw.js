/// <reference lib="webworker" />
/* global self */

import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from "serwist";
import {
  IMAGE_CACHE_NAME,
  PAGE_CACHE_NAME,
  STATIC_CACHE_NAME,
  cleanupOutdatedRuntimeCaches,
  isCacheableImagePath,
  isCacheablePagePath,
  pageCacheValidationPlugin,
} from "../lib/pwa/cache-policy";

const runtimeCaching = [
  {
    // Next.js build assets are content-hashed and safe to serve cache-first.
    matcher: ({ sameOrigin, url }) =>
      sameOrigin && url.pathname.startsWith("/_next/static/"),
    handler: new CacheFirst({
      cacheName: STATIC_CACHE_NAME,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 128,
          maxAgeSeconds: 30 * 24 * 60 * 60,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
  {
    // Only same-origin images are cached. Third-party posters, video streams
    // and API responses always go through the network.
    matcher: ({ request, sameOrigin, url }) =>
      sameOrigin && request.destination === "image" && isCacheableImagePath(url.pathname),
    handler: new StaleWhileRevalidate({
      cacheName: IMAGE_CACHE_NAME,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 64,
          maxAgeSeconds: 7 * 24 * 60 * 60,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
  {
    // Sensitive or user-specific documents are never stored. The shared
    // document fallback still returns offline.html when the network fails.
    matcher: ({ request, sameOrigin, url }) =>
      sameOrigin &&
      request.mode === "navigate" &&
      request.destination === "document" &&
      !isCacheablePagePath(url.pathname),
    handler: new NetworkOnly(),
  },
  {
    // Full application-shell navigations use network-first so online users
    // receive new HTML promptly. RSC payloads, APIs, server actions and
    // cross-origin requests intentionally fall through to network-only.
    matcher: ({ request, sameOrigin, url }) =>
      sameOrigin &&
      request.mode === "navigate" &&
      request.destination === "document" &&
      isCacheablePagePath(url.pathname) &&
      !url.pathname.startsWith("/api/"),
    handler: new NetworkFirst({
      cacheName: PAGE_CACHE_NAME,
      networkTimeoutSeconds: 5,
      plugins: [
        pageCacheValidationPlugin,
        new ExpirationPlugin({
          maxEntries: 32,
          maxAgeSeconds: 7 * 24 * 60 * 60,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
];

const serwist = new Serwist({
  // Serwist replaces this exact expression with the generated precache list.
  // Keep `self.__SW_MANIFEST` as a direct reference.
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  precacheOptions: {
    cleanupOutdatedCaches: true,
  },
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: "/offline.html",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

self.addEventListener("activate", (event) => {
  event.waitUntil(cleanupOutdatedRuntimeCaches());
});

serwist.addEventListeners();
