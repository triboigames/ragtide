// Keeps the player's progress in this browser (with a backup copy), and tells
// cloud.js after every save so a player on an account gets it on their other
// devices too. The rules of progress are in progress.js.
import { checkSave, newSave } from './progress.js';
import { cloudSaved } from './cloud.js';

const KEY = 'ragtide.save';

// Reads the save (or its backup if the main copy is broken), mended by checkSave.
export function loadSave() {
  for (const key of [KEY, KEY + '.bak']) {
    try {
      const text = localStorage.getItem(key);
      if (text) return checkSave(JSON.parse(text));
    } catch { /* broken copy: try the next one */ }
  }
  return newSave();
}

// Writes the save, keeping the copy before it as a backup.
export function storeSave(save) {
  save.savedAt = Date.now();
  try {
    const old = localStorage.getItem(KEY);
    if (old) localStorage.setItem(KEY + '.bak', old);
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch { return false; }
  cloudSaved();
  return true;
}

// Starts again from nothing (asked for twice on the settings screen).
export function wipeSave() {
  const fresh = newSave();
  storeSave(fresh);
  return fresh;
}
