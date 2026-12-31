// Who is playing: the one place the game asks the accounts service
// (triboigames/accounts) about a player. The game's Worker reaches it through
// the ACCOUNTS service binding in wrangler.jsonc, passing on the cookie the
// browser sent, so the browser never talks to accounts itself and can't make
// up who it is. The same as Tidebound's (core's NEW-GAME.md step 2).
//
// The live game's binding reaches the accounts service; a Preview's reaches
// accounts-test, the test copy on the dev database. A local copy
// (wrangler dev) has none unless the accounts service is running next to it:
// then nobody has a name and the game plays as it did before accounts.

// How long the tg_profile cookie lasts: a year, as the accounts service sets it.
const PROFILE_COOKIE_SECONDS = 365 * 24 * 60 * 60;

// True for a copy of the game running on this computer (wrangler dev). There
// the visitor is the computer itself (127.0.0.1); wrangler dev changes the
// address in request.url to the live one, so that can't tell us. On the live
// game Cloudflare always puts the player's real address here.
const isLocal = request => ["127.0.0.1", "::1"].includes(request.headers.get("cf-connecting-ip"));

// The accounts service, or null when this copy of the game has none: no
// binding, or a local copy with no accounts service running. On the live
// game an accounts error is never taken as "none": it's passed on.
export async function accountsFor(request, env) {
  if (!env.ACCOUNTS) return null;
  if (!isLocal(request)) return env.ACCOUNTS;
  try { await env.ACCOUNTS.profileFromCookie(""); return env.ACCOUNTS; } catch { return null; }
}

// Who is playing, making a new free player when the device has none (a random
// made-up name from accounts, nothing else). Returns {player, setCookie}:
// player is {id, name, member}, and setCookie is the tg_profile cookie to send
// back for a new player, or null.
export async function currentOrNewPlayer(request, accounts) {
  const player = await accounts.profileFromCookie(request.headers.get("cookie") || "");
  if (player) return { player, setCookie: null };
  const made = await accounts.createFreePlayer(request.headers.get("cf-connecting-ip") || "");
  return { player: { id: made.id, name: made.name, member: false }, setCookie: profileCookie(made.token, request) };
}

// The tg_profile cookie for a new free player, set the way the accounts
// service and the other games set it: on all of triboigames.com, so every game
// there sees the same player. On a Preview it's on all of
// triboigames.workers.dev instead, so every dev copy sees the same test
// player. On a local copy it's for localhost only (where a local accounts
// service sets it too), and without Secure, as that's http.
function profileCookie(token, request) {
  const local = isLocal(request);
  const preview = new URL(request.url).hostname.endsWith(".triboigames.workers.dev");
  const domain = local ? "" : preview ? "; Domain=triboigames.workers.dev" : "; Domain=triboigames.com";
  const secure = local ? "" : "; Secure";
  return `tg_profile=${token}; Path=/${domain}; HttpOnly; SameSite=Lax; Max-Age=${PROFILE_COOKIE_SECONDS}${secure}`;
}
