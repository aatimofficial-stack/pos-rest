// Food Palace ROS — Service Worker
// Network-first for everything (always get latest code), cache fallback for offline.
// Bump CACHE_VERSION whenever you deploy new features.

const CACHE_VERSION = 'fp-ros-v5-2026-06-26-final'
const APP_SHELL = [
  '/',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return

  // Skip non-GET
  if (event.request.method !== 'GET') return

  // Network-first for ALL requests (API calls, pages, static assets)
  // This ensures the user always gets the latest code.
  // Cache is only used as fallback when offline.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cache a copy for offline use
        if (response.ok && (response.type === 'basic' || response.type === 'default')) {
          const clone = response.clone()
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone))
        }
        return response
      })
      .catch(() => {
        // Offline: try cache
        return caches.match(event.request).then((cached) => {
          if (cached) return cached
          // If no cache and offline, return a basic offline page for navigation requests
          if (event.request.mode === 'navigate') {
            return caches.match('/')
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' })
        })
      })
  )
})
