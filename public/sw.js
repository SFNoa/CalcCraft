const CACHE_NAME = 'calccraft-pwa-v5';
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

const NAV_BG_TIMEOUT_MS = 4500;
const NAV_COLD_TIMEOUT_MS = 6000;
const ASSET_TIMEOUT_MS = 8000;

function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => {
    clearTimeout(timer);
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

async function precacheShellAndAssets(cache) {
  // Always try to cache icons/manifest independently so one failure doesn't abort all
  await Promise.allSettled(
    APP_SHELL_URLS.filter((u) => u !== '/' && u !== '/index.html').map((u) =>
      cache.add(u),
    ),
  );

  try {
    const htmlRes = await fetchWithTimeout(
      new Request('/index.html', { cache: 'no-cache' }),
      NAV_COLD_TIMEOUT_MS,
    );
    if (!htmlRes.ok) return;
    const htmlText = await htmlRes.clone().text();
    const assetUrls = extractCriticalAssetUrls(htmlText);

    // Fetch & cache all hashed JS/CSS bundles referenced by index.html atomically
    await Promise.allSettled(
      assetUrls.map(async (assetUrl) => {
        const existing = await cache.match(assetUrl);
        if (existing) return;
        const res = await fetchWithTimeout(assetUrl, ASSET_TIMEOUT_MS);
        if (res.ok) {
          await cache.put(assetUrl, res);
        }
      }),
    );

    await cache.put('/index.html', htmlRes);
  } catch {
    // Ignore install-time network failure; runtime fetch handler will populate cache later
  }
}

async function atomicBackgroundUpdate(cache, currentCachedResponse) {
  try {
    const freshRes = await fetchWithTimeout(
      new Request('/index.html', { cache: 'no-cache' }),
      NAV_BG_TIMEOUT_MS,
    );
    if (!freshRes.ok) return;

    const freshText = await freshRes.clone().text();
    const currentText = currentCachedResponse
      ? await currentCachedResponse.clone().text().catch(() => '')
      : '';

    const assetUrls = extractCriticalAssetUrls(freshText);
    // Ensure every JS/CSS referenced by the new HTML is cached BEFORE overwriting /index.html
    // so an interrupted update never leaves a broken half-cached app offline.
    const results = await Promise.all(
      assetUrls.map(async (assetUrl) => {
        const existing = await cache.match(assetUrl);
        if (existing) return true;
        try {
          const res = await fetchWithTimeout(assetUrl, ASSET_TIMEOUT_MS);
          if (!res.ok) return false;
          await cache.put(assetUrl, res);
          return true;
        } catch {
          return false;
        }
      }),
    );

    if (results.some((ok) => !ok)) {
      return;
    }

    await cache.put('/index.html', freshRes);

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

  // Navigation requests: Cache-First (Stale-While-Revalidate) for instant offline/weak-network launch.
  // Background update atomically fetches new JS/CSS bundles before swapping cached index.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match('/index.html')) || (await cache.match('/'));

        if (cached) {
          event.waitUntil(atomicBackgroundUpdate(cache, cached));
          return cached;
        }

        // Cold first visit (no cached shell yet): fetch with timeout and atomically cache
        try {
          const fresh = await fetchWithTimeout(request, NAV_COLD_TIMEOUT_MS);
          if (fresh.ok) {
            const copy = fresh.clone();
            event.waitUntil(
              (async () => {
                const htmlText = await copy.clone().text().catch(() => '');
                const assetUrls = extractCriticalAssetUrls(htmlText);
                await Promise.allSettled(
                  assetUrls.map(async (assetUrl) => {
                    const existing = await cache.match(assetUrl);
                    if (existing) return;
                    const res = await fetchWithTimeout(assetUrl, ASSET_TIMEOUT_MS);
                    if (res.ok) await cache.put(assetUrl, res);
                  }),
                );
                await cache.put('/index.html', copy);
              })(),
            );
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

  // Hashed static assets, KaTeX fonts, icons & manifest: strict Cache-First with timeout fallback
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

        const response = await fetchWithTimeout(request, ASSET_TIMEOUT_MS);
        if (response.ok) {
          await cache.put(request, response.clone());
        }
        return response;
      })(),
    );
  }
});
