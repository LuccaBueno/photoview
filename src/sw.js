/* PhotoView · service worker (só no site do GitHub Pages; o arquivo baixado não usa).
   Guarda o app e as bibliotecas para abrir sem internet. Gerado por scripts/build.py:
   a cada versão nova o número abaixo muda, o navegador baixa a versão nova em segundo plano
   e a página mostra "Nova versão disponível · Atualizar". Fotos nunca passam por aqui. */
const VERSAO = "__VERSAO__";
const CACHE = "photoview-app-" + VERSAO;
const FONTES = "photoview-fontes";
const APP = ["./", "manifest.webmanifest", "assets/icons/icon-32.png", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/apple-touch-icon.png"];
const LIBS = __LIBS__;
/* modelos baixados só quando a pessoa ativa uma função (ex.: Pessoas): guardados na primeira vez, num cache
   que não muda a cada versão do app */
const MODELOS = __MODELOS__;
const CACHE_MODELOS = "photoview-modelos";

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(APP.map(u => new Request(u, { cache: "reload" })));
    /* bibliotecas têm versão fixa no endereço: reaproveita a cópia da versão anterior quando existir */
    await Promise.all(LIBS.map(async u => {
      try {
        const old = await caches.match(u, { ignoreVary: true });
        const r = old || await fetch(u, { mode: "cors", credentials: "omit" });
        if (r && r.ok) await c.put(u, r);
      } catch (err) {}
    }));
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("photoview-app-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* a página pede para trocar de versão quando a pessoa toca em "Atualizar" */
self.addEventListener("message", e => { if (e.data === "atualizar") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url), base = new URL("./", self.registration.scope);
  /* a página do app: sempre a da versão instalada (abre na hora, com ou sem internet) */
  if (r.mode === "navigate" && u.origin === base.origin && (u.pathname === base.pathname || u.pathname === base.pathname + "index.html")) {
    e.respondWith(caches.open(CACHE).then(c => c.match("./")).then(m => m || fetch(r)));
    return;
  }
  /* fontes do Google: usa a cópia guardada e atualiza em segundo plano */
  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTES).then(async c => {
      const hit = await c.match(r, { ignoreVary: true });
      const net = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (MODELOS.some(m => r.url.startsWith(m))) {
    e.respondWith(caches.open(CACHE_MODELOS).then(async c => {
      const hit = await c.match(r, { ignoreVary: true }); if (hit) return hit;
      const res = await fetch(r); if (res && res.ok) c.put(r, res.clone()); return res;
    }));
    return;
  }
  /* bibliotecas, ícones e manifesto guardados na instalação; o resto (mapas, etc.) vai direto para a internet */
  if (LIBS.includes(r.url) || u.origin === base.origin) {
    e.respondWith(caches.match(r, { ignoreVary: true, ignoreSearch: u.origin === base.origin }).then(m => m || fetch(r)));
  }
});
