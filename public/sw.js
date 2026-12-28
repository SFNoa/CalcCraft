const CACHE_NAME = 'calccraft-pwa-v6';
const SHELL_URL = '/';
const STATIC_PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/favicon.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

const NAV_BG_TIMEOUT_MS = 4500;
const NAV_COLD_TIMEOUT_MS = 7000;
const ASSET_TIMEOUT_MS = 8000;

function fetchWithTimeout(urlOrRequest, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(urlOrRequest, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Rebuilds a clean non-redirected Response (response.redirected === false).
 * Crucial for Chrome Service Workers: returning a Response with `redirected === true`
 * to a `mode: 'navigate'` request causes Chrome to abort with `ERR_FAILED`.
 */
async function createCleanHtmlResponse(response) {
  const body = await response.clone().arrayBuffer();
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  if (!headers.has('content-type')) {
    headers.set('content-type', 'text/html; charset=utf-8');
  }
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function extractCriticalAssetUrls(htmlText) {
  const urls = new Set();
  const regex = /(?:src|href)=["'](\/assets\/[^"'?#]+(?:\.js|\.css))["']/gi;
  let match;
  while ((match = regex.exec(htmlText)) !== null) {
    if (match[1]) urls.add(match[1]);
  }
  return Array.from(urls);
}

async function ensureCriticalAssetsCached(cache, assetUrls) {
  const results = await Promise.all(
    assetUrls.map(async (assetUrl) => {
      const existing = await cache.match(assetUrl);
      if (existing) return true;
      try {
        const res = await fetchWithTimeout(assetUrl, {}, ASSET_TIMEOUT_MS);
        if (!res.ok) return false;
        await cache.put(assetUrl, res);
        return true;
      } catch {
        return false;
      }
    }),
  );
  return results.every(Boolean);
}

async function precacheShellAndAssets(cache) {
  await Promise.allSettled(
    STATIC_PRECACHE_URLS.map(async (u) => {
      const res = await fetchWithTimeout(u, {}, ASSET_TIMEOUT_MS);
      if (res.ok) await cache.put(u, res);
    }),
  );

  try {
    // Always fetch '/' directly (Cloudflare redirects '/index.html' -> '/' with 307)
    const rawHtmlRes = await fetchWithTimeout(
      SHELL_URL,
      { cache: 'no-cache' },
      NAV_COLD_TIMEOUT_MS,
    );
    if (!rawHtmlRes.ok) return;

    const htmlText = await rawHtmlRes.clone().text();
    const assetUrls = extractCriticalAssetUrls(htmlText);
    const allAssetsReady = await ensureCriticalAssetsCached(cache, assetUrls);
    if (!allAssetsReady) return;

    const cleanHtml = await createCleanHtmlResponse(rawHtmlRes);
    await cache.put(SHELL_URL, cleanHtml);
  } catch {
    // Ignore install-time network failure; runtime fetch handler will serve or populate later
  }
}

async function atomicBackgroundUpdate(cache, currentCachedResponse) {
  try {
    const freshRes = await fetchWithTimeout(
      SHELL_URL,
      { cache: 'no-cache' },
      NAV_BG_TIMEOUT_MS,
    );
    if (!freshRes.ok) return;

    const freshText = await freshRes.clone().text();
    const currentText = currentCachedResponse
      ? await currentCachedResponse.clone().text().catch(() => '')
      : '';

    const assetUrls = extractCriticalAssetUrls(freshText);
    const allAssetsReady = await ensureCriticalAssetsCached(cache, assetUrls);
    if (!allAssetsReady) return;

    const cleanHtml = await createCleanHtmlResponse(freshRes);
    await cache.put(SHELL_URL, cleanHtml);

    if (currentText && freshText !== currentText) {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.postMessage({ type: 'CALCCRAFT_SW_UPDATED' });
      }
    }
  } catch {
    // Offline or blocked network: keep existing cached shell silently
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => precacheShellAndAssets(cache))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic sync API or Vite HMR endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.includes('__vite')
  ) {
    return;
  }

  // Navigation requests: Cache-First (Stale-While-Revalidate) with clean non-redirected Response
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(SHELL_URL);

        if (cached) {
          event.waitUntil(atomicBackgroundUpdate(cache, cached));
          // Defensive rebuild if any cached response were ever flagged redirected
          return cached.redirected ? createCleanHtmlResponse(cached) : cached;
        }

        // Cold first visit (no cached shell yet): fetch '/' directly by URL string
        try {
          const fresh = await fetchWithTimeout(
            SHELL_URL,
            { cache: 'no-cache' },
            NAV_COLD_TIMEOUT_MS,
          );
          if (fresh.ok) {
            const htmlText = await fresh.clone().text().catch(() => '');
            const cleanHtml = await createCleanHtmlResponse(fresh);
            event.waitUntil(
              (async () => {
                const assetUrls = extractCriticalAssetUrls(htmlText);
                const ok = await ensureCriticalAssetsCached(cache, assetUrls);
                if (ok) {
                  await cache.put(SHELL_URL, cleanHtml.clone());
                }
              })(),
            );
            return cleanHtml;
          }
          return fresh;
        } catch {
          return new Response(
            '离线模式：首次使用需联网打开一次 CalcCraft 以缓存本地资源，之后即可完全离线秒开。',
            {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            },
          );
        }
      })(),
    );
    return;
  }

  // Hashed static assets, KaTeX fonts, icons & manifest: strict Cache-First with safe error fallback
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.woff') ||
    url.pathname.endsWith('.ttf') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;

        try {
          const response = await fetchWithTimeout(
            request.url,
            {},
            ASSET_TIMEOUT_MS,
          );
          if (response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline Asset Miss' });
        }
      })(),
    );
  }
});
