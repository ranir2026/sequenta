// Due dates, overdue and due-soon, and how repeating tasks and events expand into days. CI runs
// these in several time zones, including one with daylight saving time, so a day that is 23 or 25
// hours long is part of what they check.
import { describe, expect, it } from "vitest";
import {
  completionMap,
  completionTimestamps,
  currentOccurrence,
  expandRange,
  getDueMoment,
  isDueSoon,
  isOccurrenceCompleted,
  isOverdue,
  isRepeating,
  parseDateKey,
  resolveTask,
  toggleOccurrence,
} from "./occurrences";

const task = (fields) => ({ id: "t", type: "task", title: "Task", completed: false, completedAt: null, repeat: "none", ...fields });
const day = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

// The days an item lands on between two dates, inclusive
const daysOf = (item, from, to) => Object.keys(expandRange([item], parseDateKey(from), parseDateKey(to)));

// True where the clocks go forward in March 2026, as in America/New_York
const springsForward = day(2026, 3, 1).getTimezoneOffset() !== day(2026, 3, 15).getTimezoneOffset();

describe("parseDateKey", () => {
  it("reads a date key as that local day, never the day before", () => {
    const date = parseDateKey("2026-03-08");
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 2, 8, 0]);
  });
});

describe("getDueMoment", () => {
  it("is the end of the due day for a task without a time", () => {
    expect(getDueMoment(task({ dueDate: "2026-10-14" }))).toEqual(new Date(2026, 9, 14, 23, 59, 59, 999));
  });

  it("is the start time on the due day for a timed task", () => {
    expect(getDueMoment(task({ dueDate: "2026-10-14", startTime: "14:30" }))).toEqual(day(2026, 10, 14, 14, 30));
  });
});

describe("isOverdue", () => {
  const now = day(2026, 10, 14, 10);

  it("is true once the due moment has passed", () => {
    expect(isOverdue(task({ dueDate: "2026-10-13" }), now)).toBe(true);
    expect(isOverdue(task({ dueDate: "2026-10-14", startTime: "09:00" }), now)).toBe(true);
  });

  it("isn't true for a task due later today, or later", () => {
    expect(isOverdue(task({ dueDate: "2026-10-14" }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-10-14", startTime: "11:00" }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-10-20" }), now)).toBe(false);
  });

  it("is never true for a done task, an event or an undated task", () => {
    expect(isOverdue(task({ dueDate: "2026-10-01", completed: true }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-10-01", type: "event" }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: null }), now)).toBe(false);
  });
});

describe("isDueSoon", () => {
  const now = day(2026, 10, 14, 10);

  it("is true within the next 48 hours", () => {
    expect(isDueSoon(task({ dueDate: "2026-10-14" }), now)).toBe(true);
    expect(isDueSoon(task({ dueDate: "2026-10-16", startTime: "10:00" }), now)).toBe(true);
  });

  it("is false past 48 hours, and once overdue", () => {
    expect(isDueSoon(task({ dueDate: "2026-10-16", startTime: "10:01" }), now)).toBe(false);
    expect(isDueSoon(task({ dueDate: "2026-10-16" }), now)).toBe(false);
    expect(isDueSoon(task({ dueDate: "2026-10-13" }), now)).toBe(false);
  });

  it("is never true for a done task, an event or an undated task", () => {
    expect(isDueSoon(task({ dueDate: "2026-10-14", completed: true }), now)).toBe(false);
    expect(isDueSoon(task({ dueDate: "2026-10-14", type: "event" }), now)).toBe(false);
    expect(isDueSoon(task({ dueDate: null }), now)).toBe(false);
  });
});

describe("expandRange: one-off items", () => {
  it("puts a task on its due day only", () => {
    expect(daysOf(task({ dueDate: "2026-10-14" }), "2026-10-10", "2026-10-20")).toEqual(["2026-10-14"]);
  });

  it("leaves out undated items and those outside the range", () => {
    expect(daysOf(task({ dueDate: null }), "2026-10-10", "2026-10-20")).toEqual([]);
    expect(daysOf(task({ dueDate: "2026-11-01" }), "2026-10-10", "2026-10-20")).toEqual([]);
  });

  it("spreads an event over every day to its end date", () => {
    const trip = task({ type: "event", dueDate: "2026-10-30", endDate: "2026-11-02" });
    expect(daysOf(trip, "2026-10-01", "2026-11-30")).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  });

  it("marks each occurrence with its day", () => {
    const map = expandRange([task({ dueDate: "2026-10-14" })], day(2026, 10, 14), day(2026, 10, 14));
    expect(map["2026-10-14"][0].occurrenceDate).toBe("2026-10-14");
  });

  it("uses whole days whatever the time of the range's ends", () => {
    const map = expandRange([task({ dueDate: "2026-10-14" })], day(2026, 10, 14, 23, 30), day(2026, 10, 14, 0, 30));
    expect(Object.keys(map)).toEqual(["2026-10-14"]);
  });
});

describe("expandRange: repeating items", () => {
  it("repeats daily from the due date, never before it", () => {
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "daily" }), "2026-10-12", "2026-10-17")).toEqual([
      "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17",
    ]);
  });

  it("stops after the number of times set", () => {
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "daily", repeatCount: 3 }), "2026-10-01", "2026-10-31")).toEqual([
      "2026-10-14", "2026-10-15", "2026-10-16",
    ]);
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "weekly", repeatDays: ["wed"], repeatCount: "2" }), "2026-10-01", "2026-11-30")).toEqual([
      "2026-10-14", "2026-10-21",
    ]);
  });

  it("stops after the end date, which is included", () => {
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "daily", repeatUntil: "2026-10-16" }), "2026-10-01", "2026-10-31")).toEqual([
      "2026-10-14", "2026-10-15", "2026-10-16",
    ]);
  });

  it("skips the days taken out of the series", () => {
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "daily", repeatCount: 3, skipDates: ["2026-10-15"] }), "2026-10-01", "2026-10-31")).toEqual([
      "2026-10-14", "2026-10-16",
    ]);
  });

  it("repeats weekly on each chosen weekday", () => {
    // 14 October 2026 is a Wednesday
    expect(daysOf(task({ dueDate: "2026-10-14", repeat: "weekly", repeatDays: ["mon", "wed"] }), "2026-10-12", "2026-10-25")).toEqual([
      "2026-10-14", "2026-10-19", "2026-10-21",
    ]);
  });

  it("repeats monthly on the same date, skipping months that don't have it", () => {
    expect(daysOf(task({ dueDate: "2026-01-31", repeat: "monthly" }), "2026-01-01", "2026-07-31")).toEqual([
      "2026-01-31", "2026-03-31", "2026-05-31", "2026-07-31",
    ]);
  });

  it("runs across a year's end", () => {
    expect(daysOf(task({ dueDate: "2026-12-15", repeat: "monthly", repeatCount: 3 }), "2026-12-01", "2027-06-30")).toEqual([
      "2026-12-15", "2027-01-15", "2027-02-15",
    ]);
  });

  it("goes on daily across the autumn clock change", () => {
    expect(daysOf(task({ dueDate: "2026-10-30", repeat: "daily" }), "2026-10-30", "2026-11-03")).toEqual([
      "2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03",
    ]);
  });

  it("marks each occurrence of a repeating task done or not on its own", () => {
    const map = expandRange([task({ dueDate: "2026-10-14", repeat: "daily", completions: { "2026-10-15": "2026-10-15T12:00:00.000Z" } })], day(2026, 10, 14), day(2026, 10, 16));
    expect([map["2026-10-14"][0].completed, map["2026-10-15"][0].completed, map["2026-10-16"][0].completed]).toEqual([false, true, false]);
  });
});

describe("completions", () => {
  it("knows which items repeat", () => {
    expect(isRepeating(task({ dueDate: "2026-10-14", repeat: "weekly" }))).toBe(true);
    expect(isRepeating(task({ dueDate: "2026-10-14" }))).toBe(false);
    expect(isRepeating(task({ dueDate: null, repeat: "daily" }))).toBe(false);
    expect(isRepeating({ dueDate: "2026-10-14" })).toBe(false);
  });

  it("reads an old series checked off as a whole as only its first occurrence done", () => {
    const old = task({ dueDate: "2026-10-14", repeat: "daily", completed: true, completedAt: "2026-10-14T09:00:00.000Z" });
    expect(completionMap(old)).toEqual({ "2026-10-14": "2026-10-14T09:00:00.000Z" });
    expect(isOccurrenceCompleted(old, "2026-10-14")).toBe(true);
    expect(isOccurrenceCompleted(old, "2026-10-15")).toBe(false);
  });

  it("lists every time an item was checked off", () => {
    expect(completionTimestamps(task({ dueDate: "2026-10-14", repeat: "daily", completions: { "2026-10-14": "a", "2026-10-15": null, "2026-10-16": "b" } }))).toEqual(["a", "b"]);
    expect(completionTimestamps(task({ completed: true, completedAt: "c" }))).toEqual(["c"]);
    expect(completionTimestamps(task({ completed: false, completedAt: "c" }))).toEqual([]);
  });
});

describe("currentOccurrence and resolveTask", () => {
  const daily = task({ dueDate: "2026-10-12", repeat: "daily" });

  it("starts at the due date", () => {
    expect(currentOccurrence(daily)).toBe("2026-10-12");
  });

  it("moves to the day after the latest one checked off, even past missed ones", () => {
    expect(currentOccurrence({ ...daily, completions: { "2026-10-12": "x", "2026-10-13": "x" } })).toBe("2026-10-14");
    expect(currentOccurrence({ ...daily, completions: { "2026-10-14": "x" } })).toBe("2026-10-15");
  });

  it("is null once the series has ended, and the task then reads as done", () => {
    const finished = { ...daily, repeatCount: 2, completions: { "2026-10-12": "x", "2026-10-13": "x" } };
    expect(currentOccurrence(finished)).toBeNull();
    expect(resolveTask(finished).completed).toBe(true);
  });

  it("shows a repeating task as its current occurrence, open", () => {
    expect(resolveTask({ ...daily, completions: { "2026-10-12": "x" } })).toMatchObject({ dueDate: "2026-10-13", occurrenceDate: "2026-10-13", completed: false });
  });

  it("leaves a one-off task as it is", () => {
    const once = task({ dueDate: "2026-10-12" });
    expect(resolveTask(once)).toBe(once);
  });

  it("finds the next chosen weekday", () => {
    const gym = task({ dueDate: "2026-10-14", repeat: "weekly", repeatDays: ["mon", "fri"] });
    expect(currentOccurrence(gym)).toBe("2026-10-16");
    expect(currentOccurrence({ ...gym, completions: { "2026-10-16": "x" } })).toBe("2026-10-19");
  });
});

describe("toggleOccurrence", () => {
  const now = new Date("2026-10-14T15:00:00.000Z");
  const daily = task({ dueDate: "2026-10-12", repeat: "daily" });

  it("checks off the current occurrence when no day is given", () => {
    expect(toggleOccurrence(daily, undefined, now).completions).toEqual({ "2026-10-12": now.toISOString() });
  });

  it("checks off and un-checks a given day", () => {
    const checked = toggleOccurrence(daily, "2026-10-13", now);
    expect(checked.completions).toEqual({ "2026-10-13": now.toISOString() });
    expect(toggleOccurrence(checked, "2026-10-13", now).completions).toEqual({});
  });

  it("un-checks the latest occurrence of a finished series", () => {
    const finished = { ...daily, repeatCount: 2, completions: { "2026-10-12": "a", "2026-10-13": "b" } };
    expect(toggleOccurrence(finished, undefined, now).completions).toEqual({ "2026-10-12": "a" });
  });

  it("keeps the series itself open", () => {
    expect(toggleOccurrence({ ...daily, completed: true, completedAt: "x" }, "2026-10-13", now)).toMatchObject({ completed: false, completedAt: null });
  });

  it("doesn't change the task it was given", () => {
    const before = structuredClone(daily);
    toggleOccurrence(daily, "2026-10-13", now);
    expect(daily).toEqual(before);
  });
});

// Known bugs, found when these tests were written (December 2026). Each is marked it.fails where
// it happens, so it passes while the bug is there and fails once it's fixed: then make it a plain it.
describe("known bugs", () => {
  // Saving "Repeats weekly" without picking days stores repeatDays: null (App.jsx, EditItemModal.jsx)
  it.fails("repeats a weekly task with no days picked on its due date's weekday, not every day", () => {
    const review = task({ dueDate: "2026-10-14", repeat: "weekly", repeatDays: null });
    expect(daysOf(review, "2026-10-14", "2026-10-28")).toEqual(["2026-10-14", "2026-10-21", "2026-10-28"]);
    expect(currentOccurrence({ ...review, completions: { "2026-10-14": "x" } })).toBe("2026-10-21");
  });

  // Occurrences are counted as whole 24-hour spans, and the day the clocks go forward is 23 hours
  (springsForward ? it.fails : it)("counts a repeat limit right across the spring clock change", () => {
    expect(daysOf(task({ dueDate: "2026-03-01", repeat: "daily", repeatCount: 10 }), "2026-02-25", "2026-03-31")).toHaveLength(10);
    expect(daysOf(task({ dueDate: "2026-03-02", repeat: "weekly", repeatDays: ["mon"], repeatCount: 2 }), "2026-02-25", "2026-03-31")).toEqual([
      "2026-03-02", "2026-03-09",
    ]);
  });
});
