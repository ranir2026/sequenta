import { describe, expect, it } from "vitest";
import { calendarTitle, dayDots, itemsByDay, monthCells, shiftMonth, showsToday, timeLabel, toDateKey } from "./calendarDays";

const day = (y, m, d) => new Date(y, m - 1, d);
const today = day(2026, 6, 15);
const item = (fields) => ({ id: fields.title, type: "task", dueDate: null, startTime: null, endDate: null, repeat: "none", completed: false, ...fields });
const titles = (map, key) => (map[key] ?? []).map((entry) => entry.title);

describe("monthCells", () => {
  it("pads whole weeks, including a six-week month and a four-week February", () => {
    const january = monthCells(day(2027, 1, 31));
    expect(january).toHaveLength(42);
    expect(january.indexOf(january.find(Boolean))).toBe(5);
    expect(monthCells(day(2026, 2, 1))).toHaveLength(28);
  });
});

describe("shiftMonth", () => {
  it("keeps the day number, clamped to a shorter month", () => {
    expect(toDateKey(shiftMonth(day(2027, 1, 31), 1, today))).toBe("2027-02-28");
    expect(toDateKey(shiftMonth(day(2028, 1, 31), 1, today))).toBe("2028-02-29");
    expect(toDateKey(shiftMonth(day(2027, 3, 31), -1, today))).toBe("2027-02-28");
    expect(toDateKey(shiftMonth(day(2026, 12, 31), 1, today))).toBe("2027-01-31");
    expect(toDateKey(shiftMonth(day(2027, 1, 10), -1, today))).toBe("2026-12-10");
  });

  it("selects today in the current month", () => {
    expect(toDateKey(shiftMonth(day(2026, 5, 31), 1, today))).toBe("2026-06-15");
    expect(toDateKey(shiftMonth(day(2026, 7, 2), -1, today))).toBe("2026-06-15");
  });
});

describe("itemsByDay", () => {
  it("has tasks on their due day and a multi-day event on each day it covers, across months", () => {
    const map = itemsByDay(
      [item({ title: "Trip", type: "event", dueDate: "2026-12-30", endDate: "2027-01-02" }), item({ title: "Essay", dueDate: "2027-01-01" })],
      day(2026, 12, 1),
      day(2027, 1, 31),
    );
    expect(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"].map((key) => titles(map, key))).toEqual([[], ["Trip"], ["Trip"], ["Trip", "Essay"], ["Trip"], []]);
  });

  it("repeats, and keeps a day's completion to that day", () => {
    const map = itemsByDay([item({ title: "Laundry", dueDate: "2027-03-07", repeat: "weekly", completions: { "2027-03-14": null } })], day(2027, 3, 1), day(2027, 3, 31));
    // Over the spring clock change too
    expect(Object.keys(map)).toEqual(["2027-03-07", "2027-03-14", "2027-03-21", "2027-03-28"]);
    expect(map["2027-03-07"][0].completed).toBe(false);
    expect(map["2027-03-14"][0].completed).toBe(true);
  });

  it("leads with untimed items, milestones first, then goes by time", () => {
    const dueDate = "2027-01-05";
    const map = itemsByDay(
      [item({ title: "Late", dueDate, startTime: "17:00" }), item({ title: "Untimed", dueDate }), item({ title: "Early", type: "event", dueDate, startTime: "09:00" }), item({ title: "Draft", type: "milestone", dueDate })],
      day(2027, 1, 1),
      day(2027, 1, 31),
    );
    expect(titles(map, dueDate)).toEqual(["Draft", "Untimed", "Early", "Late"]);
  });
});

describe("dayDots", () => {
  it("gives up to three, open items first", () => {
    const items = [item({ title: "a", completed: true, courseId: "x" }), item({ title: "b" }), item({ title: "c" }), item({ title: "d" })];
    expect(dayDots(items, { x: { color: "#111111" } }).map((dot) => dot.id)).toEqual(["b", "c", "d"]);
    expect(dayDots([items[0]], { x: { color: "#111111" } })).toEqual([{ id: "a", color: "#111111", done: true }]);
  });
});

describe("timeLabel", () => {
  it("says Due for an untimed task and All day for other untimed things", () => {
    expect(timeLabel(item({ title: "t", dueDate: "2027-01-05" }), "2027-01-05")).toEqual({ main: "Due" });
    expect(timeLabel(item({ title: "m", type: "milestone", dueDate: "2027-01-05" }), "2027-01-05")).toEqual({ main: "All day" });
    expect(timeLabel(item({ title: "e", type: "event", dueDate: "2027-01-05" }), "2027-01-05")).toEqual({ main: "All day" });
  });

  it("gives a timed multi-day event its start, its end, and All day between", () => {
    const trip = item({ title: "trip", type: "event", dueDate: "2027-01-05", endDate: "2027-01-07", startTime: "09:00", endTime: "17:00" });
    expect(timeLabel(trip, "2027-01-05").main).toMatch(/9:00/);
    expect(timeLabel(trip, "2027-01-06")).toEqual({ main: "All day" });
    expect(timeLabel(trip, "2027-01-07")).toMatchObject({ sub: "Ends" });
  });
});

describe("calendarTitle", () => {
  it("leaves out this year, and names another", () => {
    expect(calendarTitle("month", day(2026, 9, 1), today)).not.toMatch(/2026/);
    expect(calendarTitle("month", day(2027, 9, 1), today)).toMatch(/2027/);
    expect(calendarTitle("day", day(2027, 1, 5), today)).toMatch(/2027/);
    expect(calendarTitle("week", day(2026, 6, 15), today)).toMatch(/14.*20/);
  });

  it("knows when Today would change nothing", () => {
    expect(showsToday("month", today, today)).toBe(true);
    expect(showsToday("day", day(2026, 6, 14), today)).toBe(false);
    expect(showsToday("week", day(2026, 6, 14), today)).toBe(true);
    expect(showsToday("week", day(2026, 6, 21), today)).toBe(false);
  });
});
