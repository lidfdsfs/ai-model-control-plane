/* localStorage 封装：统一键名，读写失败时静默降级 */

export const KEYS = {
  connected: 'aimc.connected.v1',
  folds: 'aimc.folds.v1',
  theme: 'aimc.theme.v1'
};

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readList(key) {
  const v = readJSON(key, []);
  return Array.isArray(v) ? v : [];
}
