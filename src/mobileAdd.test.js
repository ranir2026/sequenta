import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mentionSuggestions, mergeAdd } from "./mobileAdd";

const COURSES = [{ id: "m", name: "Math" }, { id: "cs", name: "Comp Sci" }];
const merge = (text, choices = {}, defaultDate = null) => mergeAdd(text, choices, COURSES, defaultDate);

beforeEach(() => {
  vi.useFakeTimers();
  // A Thursday
  vi.setSystemTime(new Date(2026, 11, 31, 9, 0));
});
afterEach(() => vi.useRealTimers());

describe("mergeAdd", () => {
  it("is a task with no tk or ev, and an event when ev is typed", () => {
    expect(merge("Essay fri urgent")).toMatchObject({ type: "task", title: "Essay", dueDate: "2027-01-01", priority: "urgent" });
    expect(merge("Essay ev").type).toBe("event");
    expect(merge("Essay ev", { type: "task" }).type).toBe("task");
  });

  it("lets a button beat the typed word, and keeps it that way as typing goes on", () => {
    const choices = { date: "2027-02-02", time: "08:00", courseId: "cs", urgent: false };
    expect(merge("Essay @Math mon 3pm-4pm urgent", choices)).toMatchObject({ dueDate: "2027-02-02", dueDates: ["2027-02-02"], startTime: "08:00", endTime: null, courseId: "cs", priority: "normal", title: "Essay" });
  });

  it("doesn't bring a cleared value back from the words", () => {
    expect(merge("Essay @Math mon 3pm urgent", { date: null, time: null, courseId: null, urgent: false })).toMatchObject({ dueDate: null, dueDates: [], startTime: null, courseId: null, priority: "normal" });
  });

  it("uses the day it was opened from until a date is typed, picked or cleared", () => {
    expect(merge("Essay", {}, "2027-01-12")).toMatchObject({ dueDate: "2027-01-12", dueDates: ["2027-01-12"] });
    expect(merge("Essay tomorrow", {}, "2027-01-12").dueDate).toBe("2027-01-01");
    expect(merge("Essay", { date: null }, "2027-01-12").dueDate).toBeNull();
  });

  it("keeps several typed days as quick add passes them", () => {
    expect(merge("Lecture mon wed weekly ev")).toMatchObject({ repeat: "weekly", repeatDays: ["mon", "wed"], dueDates: ["2027-01-04", "2027-01-06"] });
    expect(merge("Review mon wed ev").dueDates).toHaveLength(2);
    expect(merge("Review mon wed ev", { endDate: "2027-01-09" }).dueDates).toEqual(["2027-01-04"]);
  });

  it("only gives an end date to events, and limits to repeats", () => {
    expect(merge("Fair", { endDate: "2027-01-09", repeatUntil: "2027-02-01", repeatCount: "3" })).toMatchObject({ endDate: null, repeatUntil: null, repeatCount: null });
    expect(merge("Fair ev weekly", { endDate: "2027-01-09", repeatCount: "3" })).toMatchObject({ endDate: "2027-01-09", repeatCount: "3" });
  });

  it("takes notes from the brackets until the field is edited", () => {
    expect(merge("Essay [two pages]").description).toBe("two pages");
    expect(merge("Essay [two pages]", { notes: "" }).description).toBeNull();
  });
});

describe("mentionSuggestions", () => {
  it("offers categories for an @ at the end, names with spaces included", () => {
    expect(mentionSuggestions("Essay @", COURSES).map((item) => item.course.id)).toEqual(["m", "cs"]);
    expect(mentionSuggestions("Essay @comp s", COURSES)[0].text).toBe("Essay @Comp Sci ");
  });

  it("offers nothing for an email address or a finished name", () => {
    expect(mentionSuggestions("write me@m", COURSES)).toEqual([]);
    expect(mentionSuggestions("Essay @Math ", COURSES)).toEqual([]);
  });
});
