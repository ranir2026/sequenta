// The one-off merge after the October 2026 outage, when builds without the Supabase config saved
// edits only on the device. It must carry over what was done during the outage and nothing else:
// a wrong merge here would bring back deleted tasks or undo work done on another device.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasRecoveredOutageEdits, markOutageEditsRecovered, mergeOutageEdits } from "./outageRecovery";

const BEFORE = "2026-10-11T16:49:59.000Z";
const DURING = "2026-10-11T18:00:00.000Z";

const task = (fields) => ({ id: "t", title: "Task", completed: false, completedAt: null, repeat: "none", createdAt: "2026-10-01T12:00:00.000Z", ...fields });
const course = (id) => ({ id, name: id });

describe("mergeOutageEdits", () => {
  it("returns null when the device has nothing from the outage", () => {
    const remote = { todos: [task({ id: "a" })], courses: [course("c1")] };
    expect(mergeOutageEdits(remote, structuredClone(remote))).toBeNull();
    expect(mergeOutageEdits({}, {})).toBeNull();
  });

  it("adds tasks created on the device during the outage", () => {
    const added = task({ id: "new", createdAt: DURING });
    const merged = mergeOutageEdits({ todos: [task({ id: "a" })], courses: [] }, { todos: [task({ id: "a" }), added], courses: [] });
    expect(merged.todos.map((todo) => todo.id)).toEqual(["a", "new"]);
  });

  it("doesn't bring back a task created before the outage that the cloud no longer has", () => {
    // It was deleted on another device; this one was only out of date
    expect(mergeOutageEdits({ todos: [], courses: [] }, { todos: [task({ id: "gone", createdAt: BEFORE })], courses: [] })).toBeNull();
  });

  it("checks off a task checked off on the device during the outage", () => {
    const merged = mergeOutageEdits(
      { todos: [task({ id: "a" })], courses: [] },
      { todos: [task({ id: "a", completed: true, completedAt: DURING })], courses: [] },
    );
    expect(merged.todos[0]).toMatchObject({ id: "a", completed: true, completedAt: DURING });
  });

  it("ignores a task checked off before the outage, and never un-checks one", () => {
    expect(mergeOutageEdits(
      { todos: [task({ id: "a" })], courses: [] },
      { todos: [task({ id: "a", completed: true, completedAt: BEFORE })], courses: [] },
    )).toBeNull();
    expect(mergeOutageEdits(
      { todos: [task({ id: "a", completed: true, completedAt: BEFORE })], courses: [] },
      { todos: [task({ id: "a" })], courses: [] },
    )).toBeNull();
  });

  it("adds the occurrences of a repeating task checked off during the outage, keeping the cloud's", () => {
    const series = { id: "r", dueDate: "2026-10-05", repeat: "daily" };
    const merged = mergeOutageEdits(
      { todos: [task({ ...series, completions: { "2026-10-05": "cloud" } })], courses: [] },
      { todos: [task({ ...series, completions: { "2026-10-05": DURING, "2026-10-10": BEFORE, "2026-10-11": DURING } })], courses: [] },
    );
    expect(merged.todos[0]).toMatchObject({ completions: { "2026-10-05": "cloud", "2026-10-11": DURING }, completed: false, completedAt: null });
  });

  it("leaves a repeating task alone when nothing new was checked off", () => {
    const series = { id: "r", dueDate: "2026-10-05", repeat: "daily", completions: { "2026-10-05": "cloud" } };
    expect(mergeOutageEdits({ todos: [task(series)], courses: [] }, { todos: [task({ ...series, completions: { "2026-10-06": BEFORE } })], courses: [] })).toBeNull();
  });

  it("brings along a category only the device has when a carried-over task uses it", () => {
    const merged = mergeOutageEdits(
      { todos: [], courses: [course("c1")] },
      { todos: [task({ id: "new", createdAt: DURING, courseId: "c2" })], courses: [course("c1"), course("c2"), course("c3")] },
    );
    expect(merged.courses.map((entry) => entry.id)).toEqual(["c1", "c2"]);
  });

  it("uses the device's categories when the cloud has none", () => {
    const merged = mergeOutageEdits({ todos: [], courses: [] }, { todos: [task({ id: "new", createdAt: DURING })], courses: [course("c1")] });
    expect(merged.courses).toEqual([course("c1")]);
  });

  it("can run again on its own result without adding anything", () => {
    const local = { todos: [task({ id: "a", completed: true, completedAt: DURING }), task({ id: "new", createdAt: DURING })], courses: [] };
    const merged = mergeOutageEdits({ todos: [task({ id: "a" })], courses: [] }, local);
    expect(mergeOutageEdits(merged, local)).toBeNull();
  });

  it("doesn't change what it was given", () => {
    const remote = { todos: [task({ id: "a" })], courses: [] };
    const local = { todos: [task({ id: "a", completed: true, completedAt: DURING })], courses: [] };
    const before = structuredClone([remote, local]);
    mergeOutageEdits(remote, local);
    expect([remote, local]).toEqual(before);
  });
});

describe("the recovered flag", () => {
  let store;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is kept per account", () => {
    expect(hasRecoveredOutageEdits("user-1")).toBe(false);
    markOutageEditsRecovered("user-1");
    expect(hasRecoveredOutageEdits("user-1")).toBe(true);
    expect(hasRecoveredOutageEdits("user-2")).toBe(false);
  });

  it("counts as recovered when storage can't be read, so the merge isn't forced on every sync", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    expect(hasRecoveredOutageEdits("user-1")).toBe(true);
    expect(() => markOutageEditsRecovered("user-1")).not.toThrow();
  });
});
