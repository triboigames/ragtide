// Saved games that follow a player between devices. The accounts service
// keeps one save per player for each game, through the ACCOUNTS binding, for
// any player on an account. A free player (no account), or a copy of the game
// with no accounts service, gets nothing back: their game stays in their
// browser, as before. The same as Paint Party's.
import { accountsFor } from "./player.js";

// This game's name in the accounts service's list of games (GAMES in its saves.js).
const GAME = "ragtide";
const MAX_BODY_BYTES = 1_100_000;   // the most a request to keep a save may be
const MAX_SAVE_CHARS = 1_000_000;   // the most a save may be, as the accounts service counts it

// The cloud copy of this player's save, {save, savedAt}, or null.
export async function loadSave(request, env) {
  const accounts = await accountsFor(request, env);
  if (!accounts) return null;
  return accounts.loadSave(request.headers.get("cookie") || "", GAME);
}

// Keeps this player's save. The body is {save, savedAt}. Returns {stored}:
// false for a free player, or when the cloud already had a newer save.
export async function storeSave(request, env) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw Object.assign(new Error("That save is too big."), { status: 413 });
  let body;
  try { body = await request.json(); } catch { throw Object.assign(new Error("That save isn't readable."), { status: 400 }); }
  // Checked here as well as in the accounts service, because an error's
  // status (400, 413) doesn't come back through the binding.
  if (!body?.save || typeof body.save !== "object" || Array.isArray(body.save) || !Number.isSafeInteger(body.savedAt)) throw Object.assign(new Error("That save isn't readable."), { status: 400 });
  if (JSON.stringify(body.save).length > MAX_SAVE_CHARS) throw Object.assign(new Error("That save is too big to keep."), { status: 413 });
  const accounts = await accountsFor(request, env);
  if (!accounts) return { stored: false };
  const result = await accounts.storeSave(request.headers.get("cookie") || "", GAME, { save: body.save, savedAt: body.savedAt });
  return { stored: !!result?.stored };
}
