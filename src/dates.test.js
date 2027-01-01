import { describe, expect, it } from "vitest";
import { formatDate, toDateKey } from "./dates";

describe("toDateKey", () => {
  it("matches the locale it replaced, on every day of a leap year and at both ends of the day", () => {
    for (let day = 0; day < 366; day++) {
      for (const time of [[0, 0], [23, 59]]) {
        const date = new Date(2028, 0, 1 + day, ...time);
        expect(toDateKey(date)).toBe(date.toLocaleDateString("en-CA"));
      }
    }
  });
});

describe("formatDate", () => {
  it("says what toLocaleDateString and toLocaleTimeString say", () => {
    const date = new Date(2026, 10, 1, 15, 5);
    for (const options of [{ weekday: "short" }, { weekday: "long", month: "long", day: "numeric", year: "numeric" }, { month: "short", day: "numeric" }]) {
      expect(formatDate(date, options)).toBe(date.toLocaleDateString(undefined, options));
      expect(formatDate(date, options)).toBe(date.toLocaleDateString(undefined, options));
    }
    for (const options of [{ hour: "numeric" }, { hour: "numeric", minute: "2-digit" }]) {
      expect(formatDate(date, options)).toBe(date.toLocaleTimeString(undefined, options));
    }
  });

  it("keeps the day at both ends of it, whatever the time zone", () => {
    expect(formatDate(new Date(2026, 2, 8, 0, 0), { day: "numeric" })).toBe("8");
    expect(formatDate(new Date(2026, 2, 8, 23, 59), { day: "numeric" })).toBe("8");
  });
});
