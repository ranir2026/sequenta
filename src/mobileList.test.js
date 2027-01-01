import { describe, expect, it } from "vitest";
import { groupByCategory, groupByDate, searchItems, sectionOf, visibleMobileTasks, whenLabel } from "./mobileList";

const NOW = new Date(2026, 11, 31, 12, 0);
const task = (id, patch = {}) => ({ id, type: "task", title: id, courseId: "c1", dueDate: "2027-01-02", completed: false, priority: "normal", repeat: "none", ...patch });
const event = (id, patch = {}) => task(id, { type: "event", ...patch });
const shape = (sections) => sections.map((section) => [section.id, section.items.map((item) => item.id)]);

describe("visibleMobileTasks", () => {
  const tasks = [
    task("later", { dueDate: "2027-01-12" }),
    task("undated", { dueDate: null }),
    task("done", { completed: true }),
    event("lecture"),
    task("draft", { type: "milestone", courseId: "c2", dueDate: "2027-01-01" }),
    task("essay"),
  ];
  const ids = (options) => visibleMobileTasks(tasks, { now: NOW, ...options }).map((item) => item.id);

  it("shows open tasks and milestones, soonest first and undated last, without events", () => {
    expect(ids()).toEqual(["draft", "essay", "later", "undated"]);
  });

  it("narrows by category and due filter, and adds completed tasks when asked", () => {
    expect(ids({ courseId: "c2" })).toEqual(["draft"]);
    expect(ids({ due: "soon" })).toEqual(["draft"]);
    expect(ids({ showCompleted: true })).toContain("done");
  });
});

describe("groupByDate", () => {
  it("splits at yesterday, today, tomorrow, 7 and 8 days out, and keeps the undated", () => {
    const items = [
      task("yesterday", { dueDate: "2026-12-30" }),
      task("today", { dueDate: "2026-12-31" }),
      task("tomorrow", { dueDate: "2027-01-01" }),
      task("two", { dueDate: "2027-01-02" }),
      task("seven", { dueDate: "2027-01-07" }),
      task("eight", { dueDate: "2027-01-08" }),
      task("months", { dueDate: "2027-04-01" }),
      task("undated", { dueDate: null }),
    ];
    expect(shape(groupByDate(items, NOW))).toEqual([
      ["overdue", ["yesterday"]],
      ["today", ["today"]],
      ["tomorrow", ["tomorrow"]],
      ["week", ["two", "seven"]],
      ["later", ["eight", "months"]],
      ["none", ["undated"]],
    ]);
  });

  it("counts a time that has passed today as overdue, like the rest of the app", () => {
    expect(sectionOf(task("a", { dueDate: "2026-12-31", startTime: "09:00" }), NOW)).toBe("overdue");
    expect(sectionOf(task("b", { dueDate: "2026-12-31", startTime: "17:00" }), NOW)).toBe("today");
  });

  it("orders a day by start time with untimed last, then urgent first", () => {
    const day = { dueDate: "2027-01-01" };
    const items = [task("plain", day), task("urgent", { ...day, priority: "urgent" }), task("late", { ...day, startTime: "15:00" }), task("early", { ...day, startTime: "08:00" })];
    expect(groupByDate(items, NOW)[0].items.map((item) => item.id)).toEqual(["early", "late", "urgent", "plain"]);
  });

  it("puts completed items last, most recently finished first", () => {
    const items = [
      task("first", { completed: true, completedAt: "2026-12-01T10:00:00Z" }),
      task("open", { dueDate: null }),
      task("last", { completed: true, completedAt: "2026-12-30T10:00:00Z" }),
    ];
    expect(shape(groupByDate(items, NOW))).toEqual([["none", ["open"]], ["done", ["last", "first"]]]);
  });
});

describe("searchItems", () => {
  const items = [
    task("Final essay", { dueDate: "2027-01-12" }),
    task("Notes only", { description: "essay draft", completed: true }),
    event("Essay workshop", { dueDate: "2026-12-20" }),
    event("Essay club", { dueDate: "2026-12-03", repeat: "weekly" }),
    event("Essay retreat", { dueDate: "2026-12-30", endDate: "2027-01-02" }),
    task("Unrelated"),
  ];

  it("finds titles and notes of any kind and date, past events and finished items last", () => {
    expect(shape(searchItems(items, " ESSAY ", NOW))).toEqual([
      ["today", ["Essay retreat", "Essay club"]],
      ["later", ["Final essay"]],
      ["past", ["Essay workshop"]],
      ["done", ["Notes only"]],
    ]);
  });

  it("shows a repeating event on its next date", () => {
    const [today] = searchItems(items, "club", NOW);
    expect(today.items[0]).toMatchObject({ dueDate: "2026-12-31", occurrenceDate: "2026-12-31" });
  });

  it("finds nothing for an empty query", () => {
    expect(searchItems(items, "  ", NOW)).toEqual([]);
  });
});

describe("whenLabel", () => {
  const label = (patch, section, time) => whenLabel(task("a", patch), section, time, NOW)?.text ?? null;

  it("says only what the heading doesn't", () => {
    expect(label({ dueDate: "2026-12-30" }, "overdue")).toBe("Yesterday");
    expect(label({ dueDate: "2026-12-28" }, "overdue")).toBe("Dec 28");
    expect(label({ dueDate: "2026-12-31" }, "today")).toBeNull();
    expect(label({ dueDate: "2026-12-31" }, "today", "5 PM")).toBe("5 PM");
    expect(label({ dueDate: "2027-01-02" }, "week")).toBe("Sat");
    expect(label({ dueDate: "2027-01-12" }, "later")).toBe("Jan 12");
    expect(label({ dueDate: "2028-01-12" }, "later")).toBe("Jan 12, 2028");
  });
});

describe("groupByDate with milestones", () => {
  const milestone = task("m", { type: "milestone", dueDate: "2027-01-20" });
  const child = (id, patch) => task(id, { milestoneId: "m", ...patch });
  const blocks = (sections) => sections.map((section) => [section.id, section.blocks.map((block) => (block.milestone ? [block.milestone.id, block.tasks.map((item) => item.id)] : block.task.id))]);

  it("keeps a milestone's open tasks in one card, in the section of the earliest", () => {
    const items = [milestone, child("far", { dueDate: "2027-02-01" }), child("soon", { dueDate: "2027-01-01" }), child("undated", { dueDate: null }), task("plain", { dueDate: "2027-01-15" })];
    const sections = groupByDate(items, NOW, [milestone]);
    expect(blocks(sections)).toEqual([["tomorrow", [["m", ["soon", "far", "undated"]]]], ["later", ["plain"]]]);
    expect(sections[0].items.map((item) => item.id)).toEqual(["soon", "far", "undated"]);
  });

  it("orders cards and plain rows in a section by date", () => {
    const items = [task("after", { dueDate: "2027-01-05" }), child("inside", { dueDate: "2027-01-04" }), task("before", { dueDate: "2027-01-03" })];
    expect(blocks(groupByDate(items, NOW, [milestone]))).toEqual([["week", ["before", ["m", ["inside"]], "after"]]]);
  });

  it("heads an overdue card, and leaves a milestone without listed tasks as its own row", () => {
    const other = task("empty", { type: "milestone", dueDate: "2027-01-03" });
    const items = [milestone, other, child("late", { dueDate: "2026-12-01" })];
    expect(blocks(groupByDate(items, NOW, [milestone, other]))).toEqual([["overdue", [["m", ["late"]]]], ["week", ["empty"]]]);
  });

  it("sends completed tasks to Done and leaves the milestone where its own date puts it", () => {
    const items = [milestone, child("ticked", { completed: true, completedAt: "2026-12-30T10:00:00Z" })];
    expect(blocks(groupByDate(items, NOW, [milestone]))).toEqual([["later", ["m"]], ["done", ["ticked"]]]);
  });

  it("keeps search results flat", () => {
    const [section] = searchItems([child("essay draft")], "essay", NOW);
    expect(section.blocks).toEqual([{ key: "essay draft", task: expect.objectContaining({ id: "essay draft" }) }]);
  });
});

describe("whenLabel in a milestone's card", () => {
  const label = (patch, time) => whenLabel(task("a", patch), "card", time, NOW)?.text ?? null;

  it("always says the day in words", () => {
    expect(label({ dueDate: "2026-12-28" })).toBe("Overdue");
    expect(label({ dueDate: "2026-12-31" })).toBe("Today");
    expect(label({ dueDate: "2027-01-01" }, "5 PM")).toBe("Tomorrow 5 PM");
    expect(label({ dueDate: "2027-01-04" })).toBe("Mon");
    expect(label({ dueDate: "2027-01-12" })).toBe("Jan 12");
    expect(label({ dueDate: null })).toBe("No date");
    expect(label({ completed: true })).toBeNull();
  });
});

describe("groupByCategory", () => {
  const courses = [{ id: "c1" }, { id: "c2" }];

  it("keeps tasks however far off and drops empty categories", () => {
    const groups = groupByCategory(courses, [task("near"), task("far", { dueDate: "2027-04-20" })], []);
    expect(groups.map((group) => group.course.id)).toEqual(["c1"]);
    expect(groups[0].tasks.map((item) => item.id)).toEqual(["near", "far"]);
  });

  it("still shows a task whose category is gone", () => {
    const groups = groupByCategory(courses, [task("orphan", { courseId: "gone" })], []);
    expect(groups.map((group) => group.course.name)).toEqual(["No category"]);
  });

  it("puts a milestone's tasks in one block headed by it", () => {
    const milestone = task("m", { type: "milestone" });
    const [group] = groupByCategory(courses, [milestone, task("a", { milestoneId: "m" }), task("b", { milestoneId: "m" })], [milestone]);
    expect(group.blocks).toHaveLength(1);
    expect(group.blocks[0].tasks.map((item) => item.id)).toEqual(["a", "b"]);
  });
});
