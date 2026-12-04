// Date arithmetic, the Agenda's layout of overlapping blocks, and reading typed entries like
// "Gym 4-5pm". The date helpers work on "YYYY-MM-DD" keys and must not drift across a clock change.
import { describe, expect, it } from "vitest";
import {
  EMPTY_PLANNER,
  addDays,
  daysBetween,
  edgeMask,
  fixedItemsOn,
  hasPhases,
  layoutColumns,
  minutesToTime,
  normalizePlanner,
  parseTodayEntry,
  resolveDayBlocks,
  timeToMinutes,
} from "./planner";

describe("addDays and daysBetween", () => {
  it.each([
    ["2026-10-14", 1, "2026-10-15"],
    ["2026-10-31", 1, "2026-11-01"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-03-07", 2, "2026-03-09"],
    ["2026-10-31", 2, "2026-11-02"],
    ["2026-10-14", 0, "2026-10-14"],
  ])("%s + %i days is %s", (from, days, to) => {
    expect(addDays(from, days)).toBe(to);
    expect(daysBetween(from, to)).toBe(days);
  });

  it("counts whole days across a clock change and a year's end", () => {
    expect(daysBetween("2026-03-01", "2026-03-31")).toBe(30);
    expect(daysBetween("2026-10-01", "2026-11-30")).toBe(60);
    expect(daysBetween("2026-12-25", "2027-01-05")).toBe(11);
    expect(daysBetween("2027-01-05", "2026-12-25")).toBe(-11);
  });
});

describe("timeToMinutes and minutesToTime", () => {
  it("converts both ways", () => {
    expect(timeToMinutes("00:00")).toBe(0);
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("23:59")).toBe(1439);
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(timeToMinutes("14:05"))).toBe("14:05");
  });

  it("keeps a time within the day", () => {
    expect(minutesToTime(-30)).toBe("00:00");
    expect(minutesToTime(24 * 60)).toBe("23:59");
    expect(minutesToTime(5000)).toBe("23:59");
  });
});

describe("layoutColumns", () => {
  const columns = (items) => layoutColumns(items).map((entry) => [entry.item.id, entry.column, entry.columns]);

  it("gives a lone block the whole width", () => {
    expect(columns([{ id: "a", start: 60, end: 120 }])).toEqual([["a", 0, 1]]);
  });

  it("puts overlapping blocks side by side, and later ones back at full width", () => {
    expect(columns([
      { id: "a", start: 0, end: 60 },
      { id: "b", start: 30, end: 90 },
      { id: "c", start: 120, end: 180 },
    ])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 0, 1]]);
  });

  it("doesn't count blocks that only touch as overlapping", () => {
    expect(columns([{ id: "a", start: 0, end: 60 }, { id: "b", start: 60, end: 120 }])).toEqual([["a", 0, 1], ["b", 0, 1]]);
    expect(columns([
      { id: "a", start: 0, end: 60 },
      { id: "b", start: 0, end: 60 },
      { id: "c", start: 60, end: 90 },
    ])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 0, 1]]);
  });

  it("reuses a column freed earlier in the same cluster", () => {
    expect(columns([
      { id: "a", start: 0, end: 60 },
      { id: "b", start: 30, end: 120 },
      { id: "c", start: 60, end: 90 },
    ])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 0, 2]]);
  });

  it("places blocks given in any order, longest first at the same start", () => {
    expect(columns([
      { id: "short", start: 0, end: 30 },
      { id: "late", start: 200, end: 230 },
      { id: "long", start: 0, end: 90 },
    ])).toEqual([["long", 0, 2], ["short", 1, 2], ["late", 0, 1]]);
  });

  it("has nothing to place for an empty day", () => {
    expect(layoutColumns([])).toEqual([]);
  });
});

describe("parseTodayEntry", () => {
  it.each([
    ["Gym 4-5pm", "Gym", "16:00", "17:00"],
    ["Gym 4–5pm", "Gym", "16:00", "17:00"],
    ["Gym 4p-5p", "Gym", "16:00", "17:00"],
    ["Gym 4 p.m. - 5 p.m.", "Gym", "16:00", "17:00"],
    ["Study 9:30-11", "Study", "09:30", "11:00"],
    ["Call 14:00-14:30", "Call", "14:00", "14:30"],
    ["Lunch 11-1", "Lunch", "11:00", "13:00"],
    ["Lab 11-1pm", "Lab", "11:00", "13:00"],
    ["Work 9-5", "Work", "09:00", "17:00"],
    ["Breakfast 7-8", "Breakfast", "07:00", "08:00"],
    ["Dinner 6-7", "Dinner", "18:00", "19:00"],
    ["Late 11pm-12am", "Late", "23:00", "24:00"],
    ["Early 0-1", "Early", "00:00", "01:00"],
    ["Read 10am-2pm", "Read", "10:00", "14:00"],
    ["Meet the team 3-4:30", "Meet the team", "15:00", "16:30"],
  ])("%s → %s, %s to %s", (text, title, start, end) => {
    const result = parseTodayEntry(text);
    expect(result).toMatchObject({ status: "ok", title });
    expect([minutesToTime(result.start), result.end === 1440 ? "24:00" : minutesToTime(result.end)]).toEqual([start, end]);
  });

  it("says what's missing while it's being typed", () => {
    expect(parseTodayEntry("")).toEqual({ status: "empty" });
    expect(parseTodayEntry("   ")).toEqual({ status: "empty" });
    expect(parseTodayEntry("Gym")).toEqual({ status: "needs-time", title: "Gym" });
    expect(parseTodayEntry("Gym 4")).toEqual({ status: "needs-end", title: "Gym 4" });
    expect(parseTodayEntry("Gym 4-")).toEqual({ status: "needs-end", title: "Gym 4-" });
    expect(parseTodayEntry("4-5pm")).toEqual({ status: "needs-title", start: 960, end: 1020 });
  });

  it("turns down times that can't be on a clock, and ranges that run backwards", () => {
    expect(parseTodayEntry("Gym 13pm-2pm")).toEqual({ status: "invalid-time", title: "Gym" });
    expect(parseTodayEntry("Gym 9-25")).toEqual({ status: "invalid-time", title: "Gym" });
    expect(parseTodayEntry("Gym 3pm-2pm")).toEqual({ status: "backwards", title: "Gym", start: 900, end: 840 });
  });
});

describe("resolveDayBlocks", () => {
  const essay = { id: "t1", title: "Essay (renamed)", courseId: "c1", dueDate: "2026-10-14", repeat: "none", completed: true };
  const todoById = new Map([[essay.id, essay]]);
  const courseMap = { c1: { id: "c1", name: "Writing" } };

  it("follows the task a block points at", () => {
    const [block] = resolveDayBlocks({ blocks: [{ id: "b1", todoId: "t1", title: "Essay", start: "09:00", end: "10:30" }] }, todoById, courseMap);
    expect(block).toMatchObject({ title: "Essay (renamed)", done: true, course: courseMap.c1, startMinutes: 540, endMinutes: 630 });
  });

  it("drops a block whose task was deleted, and keeps a block with no task", () => {
    const blocks = resolveDayBlocks({
      blocks: [
        { id: "b1", todoId: "deleted", title: "Old", start: "09:00", end: "10:00" },
        { id: "b2", title: "Lunch", start: "12:00", end: "13:00", done: true },
      ],
    }, todoById, courseMap);
    expect(blocks.map((block) => [block.id, block.title, block.done, block.todo])).toEqual([["b2", "Lunch", true, null]]);
  });

  it("reads the occurrence of a repeating task the block was made for", () => {
    const run = { id: "r", title: "Run", dueDate: "2026-10-12", repeat: "daily", completions: { "2026-10-13": "x" } };
    const blocks = resolveDayBlocks({
      blocks: [
        { id: "b1", todoId: "r", occurrenceDate: "2026-10-13", start: "07:00", end: "08:00" },
        { id: "b2", todoId: "r", occurrenceDate: "2026-10-14", start: "07:00", end: "08:00" },
      ],
    }, new Map([["r", run]]), {});
    expect(blocks.map((block) => block.done)).toEqual([true, false]);
  });
});

describe("fixedItemsOn", () => {
  const item = (fields) => ({ type: "task", repeat: "none", dueDate: "2026-10-14", ...fields });
  const todos = [
    item({ id: "lecture", type: "event", startTime: "10:00", endTime: "11:15" }),
    item({ id: "quiz", startTime: "09:00" }),
    item({ id: "blip", type: "event", startTime: "13:00", endTime: "13:05" }),
    item({ id: "holiday", type: "event" }),
    item({ id: "essay" }),
    item({ id: "draft", type: "milestone" }),
    item({ id: "planned", startTime: "15:00" }),
    item({ id: "tomorrow", startTime: "09:00", dueDate: "2026-10-15" }),
  ];

  it("lists timed items with their span, and all-day events, leaving out what's scheduled", () => {
    const { timed, allDay } = fixedItemsOn(todos, "2026-10-14", new Set(["planned"]));
    expect(timed.map((entry) => [entry.id, entry.startMinutes, entry.endMinutes])).toEqual([
      ["lecture", 600, 675],
      ["quiz", 540, 570],
      ["blip", 780, 795],
    ]);
    expect(allDay.map((entry) => entry.id)).toEqual(["holiday"]);
  });
});

describe("edgeMask", () => {
  it("fades only an edge with more behind it", () => {
    expect(edgeMask({ top: false, bottom: false })).toBeUndefined();
    expect(edgeMask({ top: true, bottom: false })).toContain("transparent 0");
    expect(edgeMask({ top: false, bottom: true })).toContain("transparent 100%");
    expect(edgeMask({ top: true, bottom: true })).toMatch(/transparent 0.*transparent 100%/);
  });
});

describe("normalizePlanner", () => {
  it("fills in what's missing or the wrong shape", () => {
    expect(normalizePlanner(undefined)).toEqual(EMPTY_PLANNER);
    expect(normalizePlanner({ days: "x", projects: {}, deleted: null })).toEqual(EMPTY_PLANNER);
  });

  it("drops phases, which projects no longer have", () => {
    const planner = { days: {}, projects: [{ id: "p1", name: "Thesis", phases: [{ id: "x" }] }, { id: "p2" }] };
    expect(hasPhases(planner)).toBe(true);
    expect(normalizePlanner(planner).projects).toEqual([{ id: "p1", name: "Thesis" }, { id: "p2" }]);
    expect(hasPhases(normalizePlanner(planner))).toBe(false);
  });

  it("returns the same projects when there's nothing to drop", () => {
    const projects = [{ id: "p1" }];
    expect(normalizePlanner({ projects }).projects).toBe(projects);
  });
});
