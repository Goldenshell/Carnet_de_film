/* Service worker du Carnet de films (V5), écrit à la main, sans dépendance.
 * - page d'accueil : réseau d'abord, repli sur la copie en cache (l'appli s'ouvre hors connexion) ;
 * - fichiers assets/ (noms hachés, donc immuables) : cache d'abord ;
 * - le reste (TMDB, images, manifeste) n'est pas intercepté : le cache HTTP du navigateur s'en charge.
 */
const CACHE = "carnet-de-films-v1";
const ACCUEIL = self.registration.scope; // l'adresse du dossier de l'appli sert la page d'accueil

const estAsset = (url) => url.startsWith(ACCUEIL + "assets/");

/** Adresses des fichiers assets/ que référence la page d'accueil. */
const assetsDe = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => new URL(m[1], ACCUEIL).href);

/** Met en cache la page d'accueil et ses fichiers, puis supprime les fichiers qu'elle ne référence plus. */
async function memoriser(reponse) {
  const cache = await caches.open(CACHE);
  const assets = assetsDe(await reponse.clone().text());
  await Promise.all(
    assets.map(async (u) => {
      if (!(await cache.match(u))) await cache.add(u);
    }),
  );
  await cache.put(ACCUEIL, reponse);
  const gardes = new Set(assets);
  for (const req of await cache.keys()) {
    if (estAsset(req.url) && !gardes.has(req.url)) await cache.delete(req);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch(ACCUEIL, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error("Page d'accueil indisponible");
      return memoriser(r);
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const nom of await caches.keys()) if (nom !== CACHE) await caches.delete(nom);
      const enCache = await (await caches.open(CACHE)).match(ACCUEIL);
      if (enCache) await memoriser(enCache);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(ACCUEIL)) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const r = await fetch(req);
          const html = (r.headers.get("content-type") || "").includes("text/html");
          if (r.ok && html) event.waitUntil(memoriser(r.clone()).catch(() => {}));
          return r;
        } catch {
          const enCache = await caches.match(ACCUEIL);
          if (enCache) return enCache;
          throw new Error("Hors connexion et page non mise en cache");
        }
      })(),
    );
    return;
  }

  if (estAsset(req.url)) {
    event.respondWith(
      (async () => {
        const enCache = await caches.match(req);
        if (enCache) return enCache;
        const r = await fetch(req);
        if (r.ok) {
          const copie = r.clone();
          event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copie)));
        }
        return r;
      })(),
    );
  }
});
