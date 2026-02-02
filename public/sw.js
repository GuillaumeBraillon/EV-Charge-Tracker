// Ce Service Worker est requis pour que Chrome détecte l'app comme "Installable" (PWA).
// Nous utilisons une stratégie "Network Only" explicite pour éviter les problèmes de cache avec l'API.

self.addEventListener("install", (event) => {
  // Force l'activation immédiate du nouveau service worker
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Prend le contrôle des clients immédiatement et nettoie les anciens caches si nécessaire
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      // Nettoyage optionnel des caches ici si on en utilisait
    ])
  );
});

self.addEventListener("fetch", (event) => {
  // Pour éviter l'avertissement "no-op fetch handler", on répond explicitement avec le réseau.
  // Cela satisfait les critères PWA sans introduire de logique de cache complexe.
  event.respondWith(fetch(event.request));
});
