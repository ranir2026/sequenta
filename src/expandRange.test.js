// expandRange and currentOccurrence skip straight to the days that can match. The day by day versions
// they replaced are kept here and asked the same questions, so the answers can't drift apart.
import { describe, expect, it } from "vitest";
import { toDateKey } from "./dates";
import { completionMap, currentOccurrence, expandRange, isOccurrenceCompleted, isRepeating, parseDateKey } from "./occurrences";

const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function matches(item, due, cursor) {
  if (item.skipDates?.includes(toDateKey(cursor))) return false;
  if (item.repeat !== "none") {
    if (cursor < due) return false;
    if (item.repeatUntil && cursor > parseDateKey(item.repeatUntil)) return false;
    const dayDifference = Math.round((cursor - due) / 86400000);
    const monthDifference = (cursor.getFullYear() - due.getFullYear()) * 12 + cursor.getMonth() - due.getMonth();
    const occurrenceIndex = item.repeat === "daily" ? dayDifference : item.repeat === "weekly" ? Math.floor(dayDifference / 7) : monthDifference;
    if (item.repeatCount && occurrenceIndex >= Number(item.repeatCount)) return false;
    if (item.repeat === "daily") return true;
    if (item.repeat === "weekly") {
      const repeatDays = item.repeatDays?.length ? item.repeatDays : [DOW[due.getDay()]];
      return repeatDays.includes(DOW[cursor.getDay()]);
    }
    return cursor.getDate() === due.getDate();
  }
  if (item.type === "event" && item.endDate) return cursor >= due && cursor <= parseDateKey(item.endDate);
  return toDateKey(cursor) === toDateKey(due);
}

function expandDayByDay(items, startDate, endDate) {
  const map = {};
  const cursor = new Date(startDate);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  while (cursor <= end) {
    const key = toDateKey(cursor);
    for (const item of items) {
      if (!item.dueDate) continue;
      if (matches(item, parseDateKey(item.dueDate), cursor)) {
        const occurrence = { ...item, occurrenceDate: key };
        if (isRepeating(item)) occurrence.completed = isOccurrenceCompleted(item, key);
        (map[key] ??= []).push(occurrence);
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return map;
}

function currentDayByDay(item) {
  const due = parseDateKey(item.dueDate);
  const lastDone = Object.keys(completionMap(item)).sort().at(-1);
  const cursor = lastDone ? parseDateKey(lastDone) : new Date(due);
  if (lastDone) cursor.setDate(cursor.getDate() + 1);
  const until = item.repeatUntil ? parseDateKey(item.repeatUntil) : null;
  for (let i = 0; i < 3 * 366; i++) {
    if (until && cursor > until) return null;
    if (matches(item, due, cursor)) return toDateKey(cursor);
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}

// The same items every run
function generate(count) {
  let seed = 42;
  const random = (n) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const pick = (list) => list[random(list.length)];
  // Around a year's end and both kinds of clock change
  const anchors = [new Date(2026, 11, 28), new Date(2027, 2, 12), new Date(2027, 2, 28), new Date(2027, 9, 1), new Date(2026, 9, 30), new Date(2028, 1, 27), new Date(2027, 0, 31)];
  const day = (spread) => {
    const date = new Date(pick(anchors));
    date.setDate(date.getDate() + random(spread * 2 + 1) - spread);
    return date;
  };
  const key = (spread) => toDateKey(day(spread));
  const later = (from, by) => {
    const date = parseDateKey(from);
    date.setDate(date.getDate() + by);
    return toDateKey(date);
  };
  return Array.from({ length: count }, (_, i) => {
    const dueDate = pick([null, undefined, "", key(3), key(40), key(40), key(40), key(40), key(40), key(500)]);
    // A missing repeat is left in: the calendar has always walked such an item
    const repeat = pick(["none", "none", "none", "daily", "weekly", "weekly", "monthly", undefined]);
    const item = { id: `i${i}`, type: pick(["task", "task", "event", "milestone"]), title: `Item ${i}`, dueDate, completed: random(4) === 0 };
    if (repeat !== undefined) item.repeat = repeat;
    if (item.type === "event" && dueDate && random(2)) item.endDate = pick([dueDate, later(dueDate, random(6)), later(dueDate, random(50)), later(dueDate, -2), ""]);
    if (dueDate && repeat && repeat !== "none") {
      if (repeat === "weekly" && random(2)) item.repeatDays = pick([[], ["mon"], ["sun", "wed"], ["tue", "thu", "sat"]]);
      if (random(3) === 0) item.repeatUntil = pick([later(dueDate, random(90)), later(dueDate, -3), ""]);
      if (random(3) === 0) item.repeatCount = pick([1, 2, "3", 10, 400, 0, null]);
      if (random(2)) item.completions = Object.fromEntries(Array.from({ length: random(5) }, () => [later(dueDate, random(60) - 5), "2027-01-01T00:00:00Z"]));
    }
    if (dueDate && random(4) === 0) item.skipDates = [dueDate, later(dueDate, 1), later(dueDate, 7), later(dueDate, random(40))];
    return item;
  });
}

const RANGES = [
  [new Date(2026, 11, 1), new Date(2027, 0, 31)],
  [new Date(2026, 10, 1), new Date(2027, 0, 31, 23, 59)],
  [new Date(2027, 1, 1), new Date(2027, 3, 30)],
  [new Date(2027, 2, 14), new Date(2027, 2, 14)],
  [new Date(2027, 2, 28, 15, 30), new Date(2027, 3, 10, 8)],
  [new Date(2027, 8, 20), new Date(2027, 10, 15)],
  [new Date(2028, 1, 1), new Date(2028, 2, 31)],
  [new Date(2031, 0, 1), new Date(2031, 0, 31)],
  [new Date(2020, 0, 1), new Date(2020, 0, 31)],
  [new Date(2027, 5, 10), new Date(2027, 5, 1)],
];

describe("expandRange against the day by day version", () => {
  const items = generate(700);

  it.each(RANGES)("gives the same days, items and order from %s to %s", (start, end) => {
    const expected = expandDayByDay(items, start, end);
    const actual = expandRange(items, start, end);
    expect(Object.keys(actual)).toEqual(Object.keys(expected));
    expect(actual).toStrictEqual(expected);
  });

  it("finds something in these ranges to compare", () => {
    expect(Object.values(expandRange(items, ...RANGES[0])).flat().length).toBeGreaterThan(500);
  });
});

describe("currentOccurrence against the day by day version", () => {
  it("agrees for every repeating item", () => {
    const items = generate(1500).filter(isRepeating);
    expect(items.length).toBeGreaterThan(300);
    expect(items.map(currentOccurrence)).toEqual(items.map(currentDayByDay));
  });
});
