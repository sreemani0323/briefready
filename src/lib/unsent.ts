/** Keeps words that were typed but not sent yet, so a refresh or a closed window does not lose them. */
const PREFIX = "briefready:typed:";

export function readTyped<T>(name: string, empty: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + name) ?? "null");
    return value !== null && typeof value === typeof empty ? value : empty;
  } catch {
    return empty;
  }
}

export function keepTyped(name: string, value: unknown) {
  try {
    if (value) localStorage.setItem(PREFIX + name, JSON.stringify(value));
    else localStorage.removeItem(PREFIX + name);
  } catch {
    // Storage can be blocked or full. Typing still works for this visit.
  }
}
