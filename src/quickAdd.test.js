// Quick add reads dates, times, categories and flags out of one typed line. Every date here is
// relative to a frozen clock, so these run the same on any day and (in CI) in several time zones.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUGGESTION_KEYWORDS, parseQuickAdd } from "./quickAdd";

const COURSES = [
  { id: "c1", name: "CS 3500" },
  { id: "c2", name: "Writing" },
  { id: "c3", name: "Organic Chemistry" },
];

const parse = (text, courses = COURSES) => parseQuickAdd(text, courses);

// Wednesday 14 October 2026, 10:00 local time
function freezeAt(date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date);
}

beforeEach(() => freezeAt(new Date(2026, 9, 14, 10, 0)));
afterEach(() => vi.useRealTimers());

describe("parseQuickAdd: plain text", () => {
  it("keeps a line with nothing to read as the title of a normal task", () => {
    expect(parse("Read chapter 3")).toEqual({
      type: "task",
      typeExplicit: false,
      title: "Read chapter 3",
      description: null,
      priority: "normal",
      repeat: "none",
      repeatDays: [],
      courseId: null,
      courseName: null,
      dueDate: null,
      dueDates: [],
      startTime: null,
      endTime: null,
    });
  });

  it("collapses the spaces left where words were taken out", () => {
    expect(parse("  Essay   draft   tomorrow  ").title).toBe("Essay draft");
  });
});

describe("parseQuickAdd: dates", () => {
  it.each([
    ["Essay today", "2026-10-14"],
    ["td Essay", "2026-10-14"],
    ["Essay tomorrow", "2026-10-15"],
    ["Essay tmrw", "2026-10-15"],
    ["Essay TOMORROW", "2026-10-15"],
    ["Essay in 1 day", "2026-10-15"],
    ["Essay in 3 days", "2026-10-17"],
    ["Essay in 20 days", "2026-11-03"],
  ])("%s → %s", (text, dueDate) => {
    const result = parse(text);
    expect(result.dueDate).toBe(dueDate);
    expect(result.dueDates).toEqual([dueDate]);
    expect(result.title).toBe("Essay");
  });

  it.each([
    ["Essay oct 20", "2026-10-20"],
    ["Essay October 20th", "2026-10-20"],
    ["Essay oct. 20", "2026-10-20"],
    ["Essay oct 14", "2026-10-14"],
    ["Essay Dec 25th, 2027", "2027-12-25"],
    ["Essay 2026-12-06", "2026-12-06"],
    ["Essay 10/20", "2026-10-20"],
    ["Essay 1/5/27", "2027-01-05"],
    ["Essay 1/5/2028", "2028-01-05"],
  ])("%s → %s", (text, dueDate) => {
    const result = parse(text);
    expect(result.dueDate).toBe(dueDate);
    expect(result.title).toBe("Essay");
  });

  it("reads a date without a year as its next occurrence, so a passed one is next year", () => {
    expect(parse("Essay sept 21").dueDate).toBe("2027-09-21");
    expect(parse("Essay 9/21").dueDate).toBe("2027-09-21");
  });

  it("leaves a date that doesn't exist in the title instead of moving it to another day", () => {
    expect(parse("Essay feb 30")).toMatchObject({ dueDate: null, title: "Essay feb 30" });
    expect(parse("Essay 2/30")).toMatchObject({ dueDate: null, title: "Essay 2/30" });
  });

  it("doesn't read the month and day of a dashed date as a time range", () => {
    expect(parse("Essay 2026-12-06")).toMatchObject({ startTime: null, endTime: null });
  });

  it("rolls into the next year from the last days of December", () => {
    freezeAt(new Date(2026, 11, 30, 22, 0));
    expect(parse("Essay tomorrow").dueDate).toBe("2026-12-31");
    expect(parse("Essay in 3 days").dueDate).toBe("2027-01-02");
    expect(parse("Essay jan 2").dueDate).toBe("2027-01-02");
    expect(parse("Essay monday").dueDate).toBe("2027-01-04");
  });

  it("knows 29 February only in a leap year", () => {
    expect(parse("Essay feb 29 2028").dueDate).toBe("2028-02-29");
    expect(parse("Essay feb 29 2027").dueDate).toBeNull();
  });
});

describe("parseQuickAdd: weekdays", () => {
  it.each([
    ["Essay thursday", "2026-10-15", ["thu"]],
    ["Essay thurs", "2026-10-15", ["thu"]],
    ["Essay fri", "2026-10-16", ["fri"]],
    ["Essay Sunday", "2026-10-18", ["sun"]],
  ])("%s → the coming %s", (text, dueDate, repeatDays) => {
    expect(parse(text)).toMatchObject({ dueDate, dueDates: [dueDate], repeatDays, title: "Essay" });
  });

  it("reads today's weekday as next week, never today", () => {
    expect(parse("Essay wednesday").dueDate).toBe("2026-10-21");
  });

  it("takes every weekday named, due on the soonest, in the order typed", () => {
    expect(parse("Gym mon wed fri")).toMatchObject({
      title: "Gym",
      dueDate: "2026-10-16",
      dueDates: ["2026-10-16", "2026-10-19", "2026-10-21"],
      repeatDays: ["mon", "wed", "fri"],
    });
  });

  it("counts a weekday named twice once", () => {
    expect(parse("Gym mon monday").repeatDays).toEqual(["mon"]);
  });
});

describe("parseQuickAdd: times", () => {
  it.each([
    ["Call 3pm", "15:00"],
    ["Call 3 pm", "15:00"],
    ["Call 3:30pm", "15:30"],
    ["Call 9am", "09:00"],
    ["Call 12am", "00:00"],
    ["Call 12pm", "12:00"],
    ["Call 14:00", "14:00"],
    ["Call 0:15", "00:15"],
  ])("%s → %s", (text, startTime) => {
    expect(parse(text)).toMatchObject({ startTime, endTime: null, title: "Call" });
  });

  it("leaves a time that can't be on a clock in the title", () => {
    expect(parse("Call 25:00")).toMatchObject({ startTime: null, title: "Call 25:00" });
    expect(parse("Call 9:75")).toMatchObject({ startTime: null, title: "Call 9:75" });
  });

  it.each([
    ["Meeting 2-3pm", "14:00", "15:00"],
    ["Meeting 10am-12pm", "10:00", "12:00"],
    ["Meeting 10am - 11", "10:00", "11:00"],
    ["Meeting 9:30-11", "09:30", "11:00"],
    ["Meeting 13:00-14:30", "13:00", "14:30"],
  ])("%s → %s to %s", (text, startTime, endTime) => {
    expect(parse(text)).toMatchObject({ startTime, endTime, title: "Meeting" });
  });

  it("reads a date and a time on the same line", () => {
    expect(parse("Lab friday 2-4pm")).toMatchObject({ title: "Lab", dueDate: "2026-10-16", startTime: "14:00", endTime: "16:00" });
    expect(parse("Lab oct 20 9am")).toMatchObject({ title: "Lab", dueDate: "2026-10-20", startTime: "09:00" });
  });
});

describe("parseQuickAdd: categories", () => {
  it("matches a category after @, ignoring case", () => {
    expect(parse("Read @writing")).toMatchObject({ courseId: "c2", courseName: "Writing", title: "Read" });
  });

  it("matches the start of a name", () => {
    expect(parse("Read @wri").courseId).toBe("c2");
    expect(parse("Lab report @organic").courseName).toBe("Organic Chemistry");
  });

  it("takes as many words as still name a category, leaving the rest", () => {
    expect(parse("Lab @cs 3500 friday")).toMatchObject({ courseId: "c1", title: "Lab", dueDate: "2026-10-16" });
    expect(parse("Lab @organic chemistry prep")).toMatchObject({ courseId: "c3", title: "Lab prep" });
  });

  it("has no category to find when there are none", () => {
    expect(parse("Read @writing", []).courseId).toBeNull();
  });
});

describe("parseQuickAdd: flags", () => {
  it.each(["Essay!", "Essay !!", "urgent Essay", "Essay URGENT"])("%s is urgent", (text) => {
    expect(parse(text)).toMatchObject({ priority: "urgent", title: "Essay" });
  });

  it.each([
    ["Standup daily", "daily"],
    ["Standup every day", "daily"],
    ["Review weekly", "weekly"],
    ["Review every week", "weekly"],
    ["Rent monthly", "monthly"],
    ["Rent every month", "monthly"],
  ])("%s repeats %s", (text, repeat) => {
    const result = parse(text);
    expect(result.repeat).toBe(repeat);
    expect(result.title).toBe(text.split(" ")[0]);
  });

  it("makes an event with a leading 'event:' or the word ev", () => {
    expect(parse("event: Concert friday")).toMatchObject({ type: "event", typeExplicit: true, title: "Concert", dueDate: "2026-10-16" });
    expect(parse("evt: Concert")).toMatchObject({ type: "event", typeExplicit: true, title: "Concert" });
    expect(parse("Concert ev")).toMatchObject({ type: "event", typeExplicit: true, title: "Concert" });
  });

  it("marks a task explicitly with tk", () => {
    expect(parse("Concert tickets tk")).toMatchObject({ type: "task", typeExplicit: true, title: "Concert tickets" });
  });

  it("doesn't find a flag inside a longer word", () => {
    expect(parse("Every evening")).toMatchObject({ type: "task", typeExplicit: false, repeat: "none", title: "Every evening" });
    expect(parse("Buy stickers")).toMatchObject({ typeExplicit: false, title: "Buy stickers" });
  });

  it("takes text in brackets as the description", () => {
    expect(parse("Essay [cite three sources] friday")).toMatchObject({ title: "Essay", description: "cite three sources", dueDate: "2026-10-16" });
    expect(parse("Essay [intro] [conclusion]").description).toBe("intro conclusion");
    expect(parse("Essay [ ]")).toMatchObject({ title: "Essay", description: null });
  });

  it("doesn't read dates or flags out of the description", () => {
    expect(parse("Essay [due tomorrow, urgent]")).toMatchObject({ dueDate: null, priority: "normal", description: "due tomorrow, urgent" });
  });
});

describe("parseQuickAdd: everything at once", () => {
  it("reads a fully loaded line", () => {
    expect(parse("event: Midterm @cs 3500 oct 20 2-4pm urgent [room 210]")).toEqual({
      type: "event",
      typeExplicit: true,
      title: "Midterm",
      description: "room 210",
      priority: "urgent",
      repeat: "none",
      repeatDays: [],
      courseId: "c1",
      courseName: "CS 3500",
      dueDate: "2026-10-20",
      dueDates: ["2026-10-20"],
      startTime: "14:00",
      endTime: "16:00",
    });
  });
});

// Each of these was misread until December 2026
describe("parseQuickAdd: times and addresses that used to be misread", () => {
  it("reads AM and PM in capitals", () => {
    expect(parse("Call 3PM").startTime).toBe("15:00");
    expect(parse("Call 9 AM").startTime).toBe("09:00");
    expect(parse("Call 12AM").startTime).toBe("00:00");
  });

  it("reads am/pm after a space when the time has minutes", () => {
    expect(parse("Call 3:30 pm")).toMatchObject({ startTime: "15:30", title: "Call" });
    expect(parse("Call 3:30 PM")).toMatchObject({ startTime: "15:30", title: "Call" });
  });

  it("puts the end of a range after its start, as the Agenda's typed entries do", () => {
    expect(parse("Lab 11-1pm")).toMatchObject({ startTime: "11:00", endTime: "13:00", title: "Lab" });
    expect(parse("Work 9-5")).toMatchObject({ startTime: "09:00", endTime: "17:00", title: "Work" });
    expect(parse("Lab 2-4PM")).toMatchObject({ startTime: "14:00", endTime: "16:00" });
    expect(parse("Party 11pm-12am")).toMatchObject({ startTime: "23:00", endTime: "00:00" });
  });

  it("keeps the start of a range that runs backwards and drops its end", () => {
    expect(parse("Shift 14:00-13:00")).toMatchObject({ startTime: "14:00", endTime: null, title: "Shift" });
  });

  it("leaves an email address in the title", () => {
    expect(parse("Email me@example.com").title).toBe("Email me@example.com");
    expect(parse("Email me@example.com @writing")).toMatchObject({ title: "Email me@example.com", courseId: "c2" });
  });
});

describe("SUGGESTION_KEYWORDS", () => {
  // Every word the suggestions offer must be one the parser acts on, with the effect its hint names
  it.each(SUGGESTION_KEYWORDS.map((keyword) => [keyword.insert, keyword.hint]))("%s %s", (insert, hint) => {
    const result = parse(`Thing ${insert}`);
    expect(result.title).toBe("Thing");
    if (hint.startsWith("due")) expect(result.dueDate).not.toBeNull();
    else if (hint.startsWith("repeats")) expect(result.repeat).toBe(insert);
    else if (hint === "marks it urgent") expect(result.priority).toBe("urgent");
    else if (hint === "marks it a task") expect(result).toMatchObject({ type: "task", typeExplicit: true });
    else if (hint === "marks it an event") expect(result).toMatchObject({ type: "event", typeExplicit: true });
    else throw new Error(`No check for the hint "${hint}"`);
  });

  it("names the weekday it lands on", () => {
    for (const { insert, hint } of SUGGESTION_KEYWORDS.filter((keyword) => keyword.hint.startsWith("due next"))) {
      const due = new Date(`${parse(`Thing ${insert}`).dueDate}T12:00`);
      expect(hint).toBe(`due next ${due.toLocaleDateString("en-US", { weekday: "long" })}`);
    }
  });
});
