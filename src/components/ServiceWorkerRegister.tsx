"use client";

import { useEffect } from "react";

const CACHE_PREFIX = "ertiga-fuel-";

/**
 * Turns on offline mode (public/sw.js) in the deployed app. In development it does the opposite:
 * it removes any service worker left over from a local production test, because a service worker
 * would serve stale files and break hot reload.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return undefined;
    }

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((registration) => {
            void registration.unregister();
          });
        })
        .catch(() => undefined);
      if ("caches" in window) {
        caches
          .keys()
          .then((names) => {
            names
              .filter((name) => name.startsWith(CACHE_PREFIX))
              .forEach((name) => {
                void caches.delete(name);
              });
          })
          .catch(() => undefined);
      }
      return undefined;
    }

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => undefined);
    };

    if (document.readyState === "complete") {
      register();
      return undefined;
    }

    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
