const CACHE_NAME = 'calccraft-pwa-v7';
const SHELL_URL = '/';
const STATIC_PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/favicon.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

const NAV_FAST_NETWORK_TIMEOUT_MS = 2200;
const NAV_BG_TIMEOUT_MS = 10000;
const NAV_COLD_TIMEOUT_MS = 8000;
const ASSET_TIMEOUT_MS = 15000;

function fetchWithTimeout(urlOrRequest, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(urlOrRequest, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Rebuilds a clean non-redirected Response (response.redirected === false).
 * Crucial for Chrome/Edge Service Workers: returning a Response with `redirected === true`
 * to a `mode: 'navigate'` request causes Chromium to abort with `ERR_FAILED`.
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

function extractMainScriptPath(htmlText) {
  const match = htmlText.match(/src=["'](\/assets\/index-[^"'?#]+\.js)["']/i);
  return match ? match[1] : null;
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

async function atomicBackgroundUpdate(cache, currentCachedResponse, clientScriptPath) {
  try {
    const freshRes = await fetchWithTimeout(
      SHELL_URL,
      { cache: 'no-cache' },
      NAV_BG_TIMEOUT_MS,
    );
    if (!freshRes.ok) return false;

    const freshText = await freshRes.clone().text();
    const currentText = currentCachedResponse
      ? await currentCachedResponse.clone().text().catch(() => '')
      : '';

    const assetUrls = extractCriticalAssetUrls(freshText);
    const allAssetsReady = await ensureCriticalAssetsCached(cache, assetUrls);
    if (!allAssetsReady) return false;

    const cleanHtml = await createCleanHtmlResponse(freshRes);
    await cache.put(SHELL_URL, cleanHtml);

    const freshScript = extractMainScriptPath(freshText);
    const cachedChanged = Boolean(currentText && freshText !== currentText);
    const differsFromClient = Boolean(
      clientScriptPath && freshScript && freshScript !== clientScriptPath,
    );

    if (cachedChanged || differsFromClient) {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.postMessage({ type: 'CALCCRAFT_SW_UPDATED' });
      }
      return true;
    }
    return false;
  } catch {
    return false;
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
      .then(() => self.clients.claim())
      .then(async () => {
        const clients = await self.clients.matchAll({ type: 'window' });
        for (const client of clients) {
          client.postMessage({ type: 'CALCCRAFT_SW_UPDATED' });
        }
      }),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'CALCCRAFT_CHECK_UPDATE') {
    const clientScriptPath =
      typeof event.data.currentScriptPath === 'string'
        ? event.data.currentScriptPath
        : null;
    const sourceClient = event.source;

    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(SHELL_URL);

        // Immediately detect if cached shell already moved ahead of this running tab
        if (cached && clientScriptPath) {
          const cachedText = await cached.clone().text().catch(() => '');
          const cachedScript = extractMainScriptPath(cachedText);
          if (cachedScript && cachedScript !== clientScriptPath && sourceClient) {
            sourceClient.postMessage({ type: 'CALCCRAFT_SW_UPDATED' });
            return;
          }
        }

        await atomicBackgroundUpdate(cache, cached, clientScriptPath);
      })(),
    );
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

  // Navigation requests: fast Network-First (2.2s ceiling) with clean offline Cache fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(SHELL_URL);

        // Try fresh network shell quickly so 1st refresh always gets latest version when online
        try {
          const fresh = await fetchWithTimeout(
            SHELL_URL,
            { cache: 'no-cache' },
            cached ? NAV_FAST_NETWORK_TIMEOUT_MS : NAV_COLD_TIMEOUT_MS,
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
        } catch {
          // Offline, blocked, or slower than 2.2s: fall back immediately to cached shell
        }

        if (cached) {
          event.waitUntil(atomicBackgroundUpdate(cache, cached, null));
          return cached.redirected ? createCleanHtmlResponse(cached) : cached;
        }

        return new Response(
          '离线模式：首次使用需联网打开一次 CalcCraft 以缓存本地资源，之后即可完全离线秒开。',
          {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          },
        );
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
