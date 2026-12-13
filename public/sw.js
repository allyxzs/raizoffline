// Service Worker: guarda o "casco" do app para abrir sem internet.
// O conteúdo dos módulos fica no IndexedDB (download seletivo).
// Caminhos relativos: o escopo acompanha a pasta onde o app está publicado
// (raiz do domínio ou subpath como /raizoffline/ no GitHub Pages).
const V = 'raiz-v2';
const SHELL = ['./', 'index.html', 'professor.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/db.js', 'js/sync.js', 'js/regras.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'data/modulos.json'];

self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  const guardar = !u.pathname.includes('/data/conteudo/'); // módulos vão para o IndexedDB, não para o cache
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    const rede = fetch(r).then(resp => {
      if (resp.ok && guardar) { const copia = resp.clone(); caches.open(V).then(c => c.put(r, copia)); }
      return resp;
    }).catch(() => hit || (r.mode === 'navigate'
      ? caches.match(u.pathname.endsWith('professor.html') ? 'professor.html' : 'index.html')
      : Response.error()));
    return hit || rede; // cache primeiro, rede atualiza para a próxima abertura
  }));
});

// Background Sync: quando a internet volta, pede para o app enviar a fila.
self.addEventListener('sync', e => {
  if (e.tag === 'raiz-sync') e.waitUntil(self.clients.matchAll().then(cs => cs.forEach(c => c.postMessage('sync'))));
});
