/* Le site marche aussi sans réseau (au fond du supermarché). La page vient du réseau quand il répond : elle est toujours à jour. */
const CACHE = "mijoter-8188692e";
const FICHIERS = ["./","f/affiche-H5YPJWRU.webp","f/dessins-c01f6f56.woff2","f/dessins-fe6c8d5c.woff2","f/mijoter-O2GOFPDI.css","f/mijoter-PLFLQR73.js","f/mini-YYQXOQVO.webp","f/mini-plats-TCSHLDAY.webp","f/poppins-latin-400-normal-SFWTNBQB.woff2","f/poppins-latin-500-normal-O53RGPUQ.woff2","f/poppins-latin-600-normal-3BUSBBSI.woff2","f/unbounded-latin-600-normal-PQ76JBZT.woff2","f/unbounded-latin-700-normal-FD5SSX56.woff2","icones/192.png","icones/512.png","icones/apple.png","icones/masque-512.png","icones/onglet.png","manifest.webmanifest"];
const PLUS_TARD = ["f/moteur-3d-e1450d96.js","f/moteur-scan-325b0680.js","f/moteur-lecture-7a394114.js","f/moteur-pdf-9d82dd7b.js","f/moteur-scan-98354cd6.wasm"];
const PHOTOS = "mijoter-photos";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((noms) => Promise.all(noms.filter((n) => n.startsWith("mijoter-") && n !== CACHE && n !== PHOTOS).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  );
});
/* Le globe et le lecteur de PDF : gardés une fois l'appli installée, sans retarder la première visite. */
self.addEventListener("message", (e) => {
  if (e.data === "garder-le-reste") e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PLUS_TARD.map((f) => c.match(f).then((la) => la || c.add(f).catch(() => undefined))))));
});

const auPlus = (promesse, ms) => Promise.race([promesse, new Promise((_, non) => setTimeout(non, ms))]);

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    const ici = new URL("./", self.registration.scope).pathname;
    if (!url.pathname.startsWith(ici)) return;
    if (request.mode === "navigate") {
      // Les pages des recettes partagées et les mentions sont des pages à part.
      if (url.pathname !== ici && url.pathname !== `${ici}index.html`) return;
      e.respondWith(
        auPlus(fetch(request), 4000)
          .then((r) => { if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put("./", copie)); } return r; })
          .catch(() => caches.match("./").then((r) => r || Response.error())),
      );
      return;
    }
    e.respondWith(caches.match(request, { ignoreSearch: true }).then((r) => r || fetch(request).then((f) => { if (f.ok && /\/(f|photos)\//.test(url.pathname)) { const copie = f.clone(); caches.open(CACHE).then((c) => c.put(request, copie)); } return f; })));
    return;
  }
  // Les photos des plats déjà vues, pour les revoir sans réseau. Trois cents au plus.
  if (url.hostname === "images.unsplash.com") {
    e.respondWith(
      caches.open(PHOTOS).then(async (c) => {
        const la = await c.match(request);
        if (la) return la;
        const r = await fetch(request);
        if (r.ok) { await c.put(request, r.clone()); const cles = await c.keys(); if (cles.length > 300) await Promise.all(cles.slice(0, cles.length - 300).map((k) => c.delete(k))); }
        return r;
      }),
    );
  }
});
