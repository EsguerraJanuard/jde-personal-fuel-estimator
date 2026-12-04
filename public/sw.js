/* eslint-disable */
/*
 * Offline support for the Ertiga Fuel & Route Estimator.
 *
 *  - Pages: network first, so you always get the newest version when you have a signal.
 *    The last saved copy is used when you are offline or the signal is very slow.
 *  - Files under /_next/static (their names change whenever their content changes),
 *    the icons and the manifest: cache first.
 *  - Everything else (other sites, non-GET requests, Next.js data requests) is left alone.
 *
 * Change VERSION whenever you edit this file, the manifest or the icons.
 */
const VERSION = "v2";
const CACHE_PREFIX = "ertiga-fuel-";
const CACHE = CACHE_PREFIX + VERSION;

const PAGES = ["/", "/compare", "/presets"];
const FILES = [
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
const SLOW_NETWORK_MS = 4000;
const STATIC_ASSET_PATTERN =
  /\/_next\/static\/[A-Za-z0-9_\-.\/~%@+]+\.(?:js|css|woff2?|png|jpe?g|svg|webp|ico)/g;

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (
    url.searchParams.has("_rsc") ||
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(event, request, url));
    return;
  }

  if (isStaticFile(url.pathname)) {
    event.respondWith(cacheFirst(event, request));
  }
});

function isStaticFile(pathname) {
  return pathname.startsWith("/_next/static/") || FILES.includes(pathname);
}

function pageKey(url) {
  const path = url.pathname;
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

function findStaticAssets(html) {
  return Array.from(new Set(html.match(STATIC_ASSET_PATTERN) || []));
}

// Saves the pages and every file they need, so the app also works offline from the very first visit.
async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(FILES);

  for (const page of PAGES) {
    try {
      const response = await fetch(page, { cache: "reload" });
      if (response.status !== 200 || response.redirected) continue;
      await cache.put(page, response.clone());
      const html = await response.text();
      for (const asset of findStaticAssets(html)) assets.add(asset);
    } catch (error) {
      // No signal during install: the files are saved as you use the app instead.
    }
  }

  await Promise.all(
    Array.from(assets).map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: "reload" });
        if (response.status === 200) await cache.put(asset, response);
      } catch (error) {
        // Skip files that cannot be fetched right now.
      }
    }),
  );
}

// Keeps a copy for offline use. Does nothing if the browser already finished handling the request.
function remember(event, key, response) {
  try {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, response)));
  } catch (error) {
    // The request is already finished; skip saving this time.
  }
}

function slowNetwork() {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error("slow network")), SLOW_NETWORK_MS);
  });
}

async function offlineFallback(cache) {
  const home = await cache.match("/");
  return (
    home ||
    new Response(
      "You are offline and this page has not been saved yet. Open the app once with a signal.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    )
  );
}

async function networkFirstPage(event, request, url) {
  const key = pageKey(url);
  const cache = await caches.open(CACHE);
  const saved = await cache.match(key);

  const network = fetch(request).then((response) => {
    if (response.status === 200 && !response.redirected) {
      remember(event, key, response.clone());
    }
    return response;
  });
  network.catch(() => undefined);

  if (!saved) {
    try {
      return await network;
    } catch (error) {
      return offlineFallback(cache);
    }
  }

  try {
    return await Promise.race([network, slowNetwork()]);
  } catch (error) {
    return saved;
  }
}

async function cacheFirst(event, request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true });
  if (saved) return saved;

  const response = await fetch(request);
  if (response.status === 200) remember(event, request, response.clone());
  return response;
}
