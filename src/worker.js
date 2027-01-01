const version = 'town-shell-@@VERSION@@',
  assets = ['__PRECACHE__'],
  photos = 'town-recent-v1'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(assets.map((path) => new Request(path, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('town-shell-') && name !== version) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
async function imageResult(req) {
  const cache = await caches.open(photos)
  const hit = await cache.match(req)
  if (hit) return hit
  const fresh = await fetch(req)
  if (fresh.ok && fresh.headers.get('content-type')?.startsWith('image/')) {
    try {
      await cache.put(req, fresh.clone())
      const excess = (await cache.keys()).slice(0, -70)
      await Promise.all(excess.map((key) => cache.delete(key)))
    } catch {}
  }
  return fresh
}
self.addEventListener('message', (e) => {
  if (e.data?.type === 'cleanup' && Array.isArray(e.data.paths))
    e.waitUntil(
      (async () => {
        const cache = await caches.open(photos)
        const keep = new Set(e.data.paths.map((u) => new URL(u, self.location.origin).href))
        await Promise.all(
          (await cache.keys()).filter((k) => !keep.has(k.url)).map((k) => cache.delete(k)),
        )
      })(),
    )
})
self.addEventListener('fetch', (event) => {
  const req = event.request,
    u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== location.origin) return
  if (u.pathname === '/.netlify/functions/town' && u.searchParams.has('image')) {
    event.respondWith(imageResult(req))
    return
  }
  const file = u.pathname === '/' ? '/index.html' : u.pathname
  if (assets.includes(file))
    event.respondWith(
      (async () => (await (await caches.open(version)).match(file)) || fetch(req))(),
    )
})
