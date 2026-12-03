// =====================================================================
//  Service worker — Família Enxovais B2B
//  - deixa o app abrir rápido (e mesmo sem internet)
//  - recebe e mostra as notificações no celular
//  Quando mudar o sistema, aumente o número da VERSAO abaixo.
// =====================================================================
const VERSAO = 'familia-enxovais-v2';
const ARQUIVOS = [
  './',
  './index.html',
  './estilo.css',
  './config.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/badge-72.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSAO)
      .then((cache) => cache.addAll(ARQUIVOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Dados do Supabase e do Google sempre direto da internet
  if (/supabase\.(co|in)$/.test(url.hostname) || /google/.test(url.hostname) || /gstatic/.test(url.hostname)) return;

  const ehPagina = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/config.js') || url.pathname.endsWith('/sw.js');
  if (url.origin === self.location.origin && ehPagina) {
    // Página e configuração: tenta a internet primeiro (pega atualizações), senão usa a cópia
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copia = res.clone();
          caches.open(VERSAO).then((c) => c.put(req, copia));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // Resto (estilo, ícones, biblioteca do Supabase): usa a cópia e atualiza por trás
  if (url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.match(req).then((guardado) => {
        const daRede = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copia = res.clone();
              caches.open(VERSAO).then((c) => c.put(req, copia));
            }
            return res;
          })
          .catch(() => guardado);
        return guardado || daRede;
      })
    );
  }
});

// ---------- Notificação chegando
self.addEventListener('push', (event) => {
  let dados = {};
  try {
    dados = event.data ? event.data.json() : {};
  } catch (e) {
    dados = { title: 'Família Enxovais', body: event.data ? event.data.text() : '' };
  }
  const titulo = dados.title || 'Família Enxovais';
  const opcoes = {
    body: dados.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/badge-72.png',
    tag: dados.tag || 'familia-enxovais',
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: dados.url || './' }
  };
  event.waitUntil(self.registration.showNotification(titulo, opcoes));
});

// ---------- Toque na notificação: abre o app na tela certa
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) {
        if (j.url.startsWith(self.registration.scope)) {
          j.postMessage({ tipo: 'abrir', url: destino });
          return j.focus();
        }
      }
      return self.clients.openWindow(destino);
    })
  );
});
