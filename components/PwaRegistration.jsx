"use client";

import { useEffect } from "react";

const SERVICE_WORKER_URL = "/serwist/sw.js";

/**
 * Registers the service worker after the page has loaded. Development is
 * intentionally excluded so caching cannot interfere with HMR or Turbopack.
 */
export function PwaRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let disposed = false;

    const register = async () => {
      try {
        await navigator.serviceWorker.register(SERVICE_WORKER_URL, {
          scope: "/",
          updateViaCache: "none",
        });
      } catch (error) {
        // Unsupported storage settings or an blocked registration should not
        // break the application. The browser remains usable without PWA cache.
        if (!disposed) {
          console.warn("NextTV PWA registration failed:", error);
        }
      }
    };

    const onLoad = () => {
      void register();
    };

    if (document.readyState === "complete") {
      onLoad();
    } else {
      window.addEventListener("load", onLoad, { once: true });
    }

    return () => {
      disposed = true;
      window.removeEventListener("load", onLoad);
    };
  }, []);

  return null;
}
