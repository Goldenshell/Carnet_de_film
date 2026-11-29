/**
 * Proxy Cloudflare Worker vers l'API TMDB.
 * - ajoute le jeton (secret TMDB_TOKEN) côté serveur : il n'est jamais envoyé au navigateur ;
 * - n'autorise que les requêtes GET sur /3/... ;
 * - n'accepte que l'origine de ton site (ALLOWED_ORIGIN) ;
 * - met les réponses en cache 1 h.
 */
interface Env {
  TMDB_TOKEN: string;
  /** ex. "https://carnet-de-film.pages.dev" — plusieurs origines séparées par des virgules */
  ALLOWED_ORIGIN: string;
}

const TMDB = "https://api.themoviedb.org";
const DUREE_CACHE_S = 3600;

function enTetesCors(origine: string | null, env: Env): Record<string, string> {
  const autorisees = env.ALLOWED_ORIGIN.split(",").map((o) => o.trim());
  return origine && autorisees.includes(origine)
    ? { "Access-Control-Allow-Origin": origine, "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" }
    : {};
}

export default {
  async fetch(requete: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const origine = requete.headers.get("Origin");
    const cors = enTetesCors(origine, env);

    if (requete.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (requete.method !== "GET") return new Response("Méthode non autorisée", { status: 405, headers: cors });
    if (origine && !cors["Access-Control-Allow-Origin"]) return new Response("Origine refusée", { status: 403 });

    const url = new URL(requete.url);
    if (!url.pathname.startsWith("/3/")) return new Response("Introuvable", { status: 404, headers: cors });
    url.searchParams.delete("api_key");

    const cible = `${TMDB}${url.pathname}?${url.searchParams}`;
    const cache = (caches as unknown as { default: Cache }).default;
    const cle = new Request(cible);

    let rep = await cache.match(cle);
    if (!rep) {
      const amont = await fetch(cible, { headers: { Authorization: `Bearer ${env.TMDB_TOKEN}`, Accept: "application/json" } });
      rep = new Response(amont.body, amont);
      if (amont.ok) {
        rep.headers.set("Cache-Control", `public, max-age=${DUREE_CACHE_S}`);
        ctx.waitUntil(cache.put(cle, rep.clone()));
      }
    }
    const finale = new Response(rep.body, rep);
    for (const [k, v] of Object.entries(cors)) finale.headers.set(k, v);
    return finale;
  },
};
