/* Service Worker GigaEletro — Network-First para navegação (respeita 503 Manutenção) e SWR para assets. */
var CACHE_ESTATICO = "gigaeletro-static-v2026-12-03-20";
var PRECACHE = [
  "/manifest.json",
  "/assets/logo-gigaeletro.jpg?v=3",
  "/assets/loja-gigaeletro.jpg",
  "/css/site.css?v=143",
  "/css/gigavoz.css?v=1.0.100"
];

self.addEventListener("install", function (evento) {
  evento.waitUntil(
    caches.open(CACHE_ESTATICO).then(function (cache) {
      return cache.addAll(PRECACHE).catch(function () {
        return null;
      });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (evento) {
  evento.waitUntil(
    caches.keys().then(function (chaves) {
      return Promise.all(chaves.map(function (chave) {
        if (chave !== CACHE_ESTATICO) return caches.delete(chave);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function ehNavegacaoPrincipal(pedido, url) {
  var caminho = url.pathname || "";
  if (pedido.mode === "navigate") return true;
  return caminho === "/" || caminho === "/index.html";
}

function ehAssetEstatico(url) {
  var caminho = url.pathname || "";
  if (caminho === "/manifest.json") return true;
  if (caminho.indexOf("/css/") === 0) return true;
  if (caminho.indexOf("/js/") === 0) return true;
  if (caminho.indexOf("/assets/") === 0) return true;
  if (caminho === "/versao.json") return true;
  if (caminho === "/data/catalogo.json") return true;
  return false;
}

self.addEventListener("fetch", function (evento) {
  var pedido = evento.request;
  if (pedido.method !== "GET") return;
  var url;
  try {
    url = new URL(pedido.url);
  } catch (erroUrl) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/api/manutencao/status" || url.pathname.indexOf("/api/") === 0) {
    evento.respondWith(fetch(pedido, { cache: "no-store" }));
    return;
  }

  // Navegação principal (/, /index.html): Network-First e nunca serve cache sobre HTTP 503 (Manutenção).
  if (ehNavegacaoPrincipal(pedido, url)) {
    evento.respondWith(
      fetch(pedido, { cache: "no-store" }).then(function (resposta) {
        if (resposta && resposta.status === 503) {
          return resposta;
        }
        if (resposta && resposta.ok) {
          var copia = resposta.clone();
          caches.open(CACHE_ESTATICO).then(function (cache) {
            cache.put(pedido, copia);
          }).catch(function () {});
        }
        return resposta;
      }).catch(function () {
        return caches.open(CACHE_ESTATICO).then(function (cache) {
          return cache.match(pedido);
        }).then(function (cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  if (!ehAssetEstatico(url)) return;

  // Stale-While-Revalidate para assets estáticos (CSS, JS, imagens, catálogo).
  evento.respondWith(
    caches.open(CACHE_ESTATICO).then(function (cache) {
      return cache.match(pedido).then(function (cached) {
        var rede = fetch(pedido).then(function (resposta) {
          if (resposta && resposta.ok) {
            cache.put(pedido, resposta.clone());
          }
          return resposta;
        }).catch(function () {
          return cached || Response.error();
        });
        return cached || rede;
      });
    })
  );
});
