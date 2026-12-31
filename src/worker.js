// The game's server: the only part that runs on Cloudflare and not in the
// browser. Every other address is a file of the game, served as it is; only
// /api/* reaches this code (run_worker_first in wrangler.jsonc).
//
//   GET /api/player   who is playing: {accounts, player: {id, name, member}}
//   GET /api/save     this player's saved game: {save: {save, savedAt} | null}
//   PUT /api/save     keep it: {save, savedAt} -> {stored}
import { accountsFor, currentOrNewPlayer } from "./player.js";
import { loadSave, storeSave } from "./save.js";

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

// Only pages on this site may ask (stops other websites using it).
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

// Answers one /api/ request.
async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  if (!sameOrigin(request)) return json({ error: "Not allowed" }, 403);

  // Who is playing. With no accounts service (a local copy with none running)
  // the answer is {accounts: false} and the game plays without a name.
  if (pathname === "/api/player" && request.method === "GET") {
    const accounts = await accountsFor(request, env);
    if (!accounts) return json({ accounts: false, player: null });
    const { player, setCookie } = await currentOrNewPlayer(request, accounts);
    return json({ accounts: true, player }, 200, setCookie ? { "set-cookie": setCookie } : {});
  }

  if (pathname === "/api/save" && request.method === "GET") return json({ save: await loadSave(request, env) });
  if (pathname === "/api/save" && request.method === "PUT") return json(await storeSave(request, env));

  return json({ error: "Not found" }, 404);
}

export default {
  // Sends /api/ requests to handleApi and everything else to the game's files.
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/")) {
      try { return await handleApi(request, env); }
      catch (err) {
        // A save turned down by save.js comes with its own status (400 or 413).
        if (err?.status >= 400 && err.status < 500) return json({ error: err.message }, err.status);
        console.error(err);
        return json({ error: "Something went wrong. Try again." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
