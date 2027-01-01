// Promotions this visitor has closed (localStorage, ids only), so a popup or
// bar isn't shown to them again.

const KEY = "gokaido:promos-closed";
const MAX = 30;

function read(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const isDismissed = (id: string): boolean => read().includes(id);

export function dismiss(id: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...read().filter((x) => x !== id)].slice(0, MAX)));
  } catch {
    // Storage blocked — closed for this page only.
  }
}
