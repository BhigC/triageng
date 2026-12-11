import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  loadSessions,
  saveSession,
  deleteSession,
  clearSessions,
  STORAGE_KEY,
  MAX_SESSIONS,
} from "@/lib/storage";
import type { SavedSession } from "@/types/triage";

const mockStorage = new Map<string, string>();

const installMockWindow = (overrides?: Partial<Storage>) => {
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => mockStorage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          mockStorage.set(k, v);
        },
        removeItem: (k: string) => {
          mockStorage.delete(k);
        },
        ...overrides,
      },
    },
    writable: true,
    configurable: true,
  });
};

const makeSession = (id: string): SavedSession => ({
  id,
  createdAt: new Date().toISOString(),
  intake: {
    language: "en",
    ageGroup: "adult",
    duration: "today",
    severity: 5,
    selectedChips: ["Fever"],
    description: "Fever",
  },
  result: {} as SavedSession["result"],
});

describe("storage", () => {
  beforeEach(() => {
    mockStorage.clear();
    installMockWindow();
  });

  afterEach(() => {
    installMockWindow();
  });

  it("handles SSR environment safely when window is undefined", () => {
    Object.defineProperty(globalThis, "window", {
      value: undefined,
      writable: true,
      configurable: true,
    });

    expect(loadSessions()).toEqual([]);
    const session = makeSession("ssr-1");
    expect(saveSession(session)).toEqual([session]);
    expect(deleteSession("ssr-1")).toEqual([]);
    expect(() => clearSessions()).not.toThrow();
  });

  it("recovers safely from corrupted JSON", () => {
    mockStorage.set(STORAGE_KEY, "{not valid json");
    expect(loadSessions()).toEqual([]);
  });

  it("recovers safely from non-array JSON payloads", () => {
    mockStorage.set(STORAGE_KEY, JSON.stringify({ id: "not-an-array" }));
    expect(loadSessions()).toEqual([]);

    mockStorage.set(STORAGE_KEY, JSON.stringify("just a string"));
    expect(loadSessions()).toEqual([]);

    mockStorage.set(STORAGE_KEY, JSON.stringify(42));
    expect(loadSessions()).toEqual([]);
  });

  it("recovers safely when localStorage.getItem throws", () => {
    installMockWindow({
      getItem: () => {
        throw new Error("SecurityError: storage disabled");
      },
    });

    expect(loadSessions()).toEqual([]);
  });

  it("filters out malformed entries while preserving valid sessions", () => {
    const valid = makeSession("valid-1");
    mockStorage.set(
      STORAGE_KEY,
      JSON.stringify([
        null,
        "bad-entry",
        { id: "missing-fields" },
        { id: 123, createdAt: "now", intake: {}, result: {} },
        valid,
        { id: "no-result", createdAt: "now", intake: {} },
      ]),
    );

    expect(loadSessions()).toEqual([valid]);
  });

  it("deduplicates by session.id and moves updated session to newest first", () => {
    saveSession(makeSession("s-1"));
    saveSession(makeSession("s-2"));
    const updatedS1: SavedSession = {
      ...makeSession("s-1"),
      intake: {
        ...makeSession("s-1").intake,
        description: "Updated fever",
      },
    };

    const result = saveSession(updatedS1);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("s-1");
    expect(result[0].intake.description).toBe("Updated fever");
    expect(result[1].id).toBe("s-2");
    expect(loadSessions().map((s) => s.id)).toEqual(["s-1", "s-2"]);
  });

  it("caps stored sessions at MAX_SESSIONS (15) keeping newest first", () => {
    for (let i = 1; i <= 18; i++) {
      saveSession(makeSession(`s-${i}`));
    }
    const list = loadSessions();
    expect(list).toHaveLength(MAX_SESSIONS);
    expect(list[0].id).toBe("s-18");
    expect(list[MAX_SESSIONS - 1].id).toBe("s-4");
  });

  it("handles QuotaExceededError gracefully when saving", () => {
    installMockWindow({
      setItem: () => {
        const err = new Error("Storage quota exceeded");
        err.name = "QuotaExceededError";
        throw err;
      },
    });

    const session = makeSession("s-quota");
    expect(() => saveSession(session)).not.toThrow();
    expect(saveSession(session)).toEqual([session]);
  });

  it("deletes a session by id and persists the change", () => {
    saveSession(makeSession("s-1"));
    saveSession(makeSession("s-2"));
    saveSession(makeSession("s-3"));

    const afterDelete = deleteSession("s-2");
    expect(afterDelete.map((s) => s.id)).toEqual(["s-3", "s-1"]);
    expect(loadSessions().map((s) => s.id)).toEqual(["s-3", "s-1"]);
  });

  it("clears all stored sessions safely", () => {
    saveSession(makeSession("s-1"));
    saveSession(makeSession("s-2"));
    expect(loadSessions()).toHaveLength(2);

    clearSessions();
    expect(mockStorage.has(STORAGE_KEY)).toBe(false);
    expect(loadSessions()).toEqual([]);
  });
});
