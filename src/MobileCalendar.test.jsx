// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileCalendar from "./MobileCalendar";

beforeEach(() => {
  vi.useFakeTimers();
  // A Thursday at the end of a month, so moving a month clamps and leaves the year
  vi.setSystemTime(new Date(2026, 11, 31, 12));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const todos = [
  { id: "a", type: "task", title: "Essay", courseId: "eng", dueDate: "2026-12-31", repeat: "none", completed: false },
  { id: "b", type: "event", title: "Lecture", courseId: "eng", dueDate: "2027-01-31", startTime: "10:00", endTime: "11:00", repeat: "none", completed: false },
];

function setup() {
  const reported = vi.fn();
  const onEdit = vi.fn();
  const calendarRef = createRef();
  render(<MobileCalendar todos={todos} courseMap={{ eng: { id: "eng", name: "English Lit", color: "#db2777" } }} calendarRef={calendarRef} onEdit={onEdit} onSelectedDateChange={reported} />);
  return { reported, onEdit, calendarRef, latest: () => reported.mock.calls.at(-1)[0] };
}

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));
const view = (name) => fireEvent.click(screen.getByRole("radio", { name }));

describe("MobileCalendar", () => {
  it("starts on today, with its tasks listed and reported", () => {
    const { latest, onEdit } = setup();
    expect(latest()).toBe("2026-12-31");
    const cell = screen.getByRole("button", { name: "Thursday, December 31, 1 item" });
    expect(cell.getAttribute("aria-current")).toBe("date");
    expect(cell.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Today" }).disabled).toBe(true);
    press(/Essay/);
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
  });

  it("selects the tapped day without leaving Month, and says when there is nothing", () => {
    const { latest } = setup();
    press("Wednesday, December 30, no items");
    expect(latest()).toBe("2026-12-30");
    expect(screen.getByText("Nothing on this day. Tap + to add something.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "month" }).getAttribute("aria-checked")).toBe("true");
  });

  it("keeps the day number across months and returns to today", () => {
    const { latest, calendarRef } = setup();
    press("Next");
    expect(latest()).toBe("2027-01-31");
    expect(screen.getByRole("button", { name: /Lecture/ })).toBeTruthy();
    // The desktop's arrow keys come through the ref
    act(() => calendarRef.current.shift(1));
    expect(latest()).toBe("2027-02-28");
    press("Today");
    expect(latest()).toBe("2026-12-31");
  });

  it("reports the day on screen in Day, nothing in Week, and carries the day between views", () => {
    const { latest } = setup();
    press("Wednesday, December 30, no items");
    view("week");
    expect(latest()).toBeNull();
    view("day");
    expect(latest()).toBe("2026-12-30");
    press("Next");
    press("Next");
    expect(latest()).toBe("2027-01-01");
    view("month");
    expect(latest()).toBe("2027-01-01");
    expect(screen.getByRole("button", { name: "Friday, January 1, no items" }).getAttribute("aria-pressed")).toBe("true");
    view("day");
    press("Today");
    expect(latest()).toBe("2026-12-31");
  });
});
