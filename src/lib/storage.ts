import type { SavedSession } from "@/types/triage";

export const STORAGE_KEY = "triageng_history_v1";
export const MAX_SESSIONS = 15;

function getLocalStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidSavedSession(value: unknown): value is SavedSession {
  if (!isPlainRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.createdAt === "string" &&
    value.createdAt.length > 0 &&
    isPlainRecord(value.intake) &&
    isPlainRecord(value.result)
  );
}

function persistSessions(sessions: SavedSession[]): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore QuotaExceededError or storage access failures gracefully.
  }
}

/**
 * Loads persisted triage sessions from localStorage, newest first.
 * Recovers safely when running during SSR, when JSON is corrupted, or when storage throws.
 */
export function loadSessions(): SavedSession[] {
  const storage = getLocalStorage();
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isValidSavedSession).slice(0, MAX_SESSIONS);
  } catch {
    return [];
  }
}

/**
 * Deduplicates by session id, prepends the newest session, caps at MAX_SESSIONS,
 * and persists safely to localStorage.
 */
export function saveSession(session: SavedSession): SavedSession[] {
  const existing = loadSessions();
  const updated = [
    session,
    ...existing.filter((item) => item.id !== session.id),
  ].slice(0, MAX_SESSIONS);

  persistSessions(updated);
  return updated;
}

/**
 * Removes a saved session by id and persists the remaining sessions safely.
 */
export function deleteSession(id: string): SavedSession[] {
  const updated = loadSessions().filter((item) => item.id !== id);
  persistSessions(updated);
  return updated;
}

/**
 * Clears all saved triage history from localStorage.
 */
export function clearSessions(): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access failures gracefully.
  }
}
