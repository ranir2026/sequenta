import { describe, expect, it } from "vitest";
import { buildDataExport, exportFileName } from "./dataExport";
import { ACCOUNT_KEYS, forgetAccountCopy } from "./deviceData";

describe("Download your data", () => {
  const now = new Date("2026-12-01T15:30:00Z");

  it("holds everything the account keeps, under plain names", () => {
    const data = buildDataExport({
      email: "sam@example.com",
      todos: [{ id: "t1", title: "Essay" }],
      courses: [{ id: "c1", name: "Writing" }],
      quickLinks: [{ id: "q1", label: "Canvas", url: "https://canvas.example.edu" }],
      planner: { projects: [] },
      canvas: { feeds: [{ url: "https://canvas.example.edu/feeds/calendars/user_x.ics" }] },
      prefs: { onboarding: { done: true } },
      now,
    });
    expect(data).toEqual({
      app: "sequenta",
      exportedAt: "2026-12-01T15:30:00.000Z",
      account: { email: "sam@example.com" },
      tasksAndEvents: [{ id: "t1", title: "Essay" }],
      categories: [{ id: "c1", name: "Writing" }],
      quickLinks: [{ id: "q1", label: "Canvas", url: "https://canvas.example.edu" }],
      planner: { projects: [] },
      canvas: { feeds: [{ url: "https://canvas.example.edu/feeds/calendars/user_x.ics" }] },
      onboarding: { onboarding: { done: true } },
    });
  });

  it("is still a complete file for an account with nothing in it", () => {
    expect(buildDataExport({ now })).toMatchObject({ account: { email: null }, tasksAndEvents: [], categories: [], planner: {}, canvas: {} });
  });

  it("is named for the day it was made", () => {
    expect(exportFileName(now)).toBe("sequenta-data-2026-12-01.json");
  });
});

describe("This device's copy of an account", () => {
  function storage(entries) {
    const map = new Map(Object.entries(entries));
    return { map, removeItem: (key) => map.delete(key) };
  }

  it("goes on signing out, leaving other accounts and the device's settings alone", () => {
    const keys = Object.fromEntries(ACCOUNT_KEYS.flatMap((name) => [[`${name}:sam`, "[]"], [`${name}:alex`, "[]"]]));
    const store = storage({ ...keys, keymap: "{}", "todo-auth": "{}" });
    forgetAccountCopy("sam", store);
    expect([...store.map.keys()].filter((key) => key.endsWith(":sam"))).toEqual([]);
    expect([...store.map.keys()].filter((key) => key.endsWith(":alex"))).toHaveLength(ACCOUNT_KEYS.length);
    expect(store.map.has("keymap")).toBe(true);
  });

  it("does nothing without an account or without storage", () => {
    const store = storage({ "todos:sam": "[]" });
    forgetAccountCopy(null, store);
    expect(store.map.size).toBe(1);
    expect(() => forgetAccountCopy("sam", { removeItem: () => { throw new Error("blocked"); } })).not.toThrow();
  });
});
