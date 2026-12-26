// sw.js — Cache persistente para mídia dos pratos (.glb, .usdz, imagens e wasm).
// Nunca intercepta /api/ nem requisições que não sejam GET.

const CACHE_MIDIA = 'cardapio-midia-v1';
const EXT_MIDIA = /\.(glb|usdz|webp|png|jpe?g|wasm)$/i;

self.addEventListener('install', (event) => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((nomes) =>
            Promise.all(
                nomes
                    .filter((nome) => nome.startsWith('cardapio-midia-') && nome !== CACHE_MIDIA)
                    .map((nome) => caches.delete(nome))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return;
    if (!EXT_MIDIA.test(url.pathname)) return;

    event.respondWith(
        caches.open(CACHE_MIDIA).then(async (cache) => {
            const cached = await cache.match(request, { ignoreVary: true });
            if (cached) return cached;

            const resposta = await fetch(request);
            // Respostas opacas (status 0, sem CORS) não são salvas para evitar cache quebrado
            if (resposta.ok && resposta.type !== 'opaque') {
                cache.put(request, resposta.clone());
            }
            return resposta;
        })
    );
});