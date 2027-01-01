// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileAddSheet from "./MobileAddSheet";

const COURSES = [{ id: "c1", name: "General", color: "#6366f1" }, { id: "phys", name: "Physics", color: "#f59e0b" }];

beforeEach(() => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
});
afterEach(cleanup);

function setup(props = {}) {
  const onAdd = vi.fn();
  const onClose = vi.fn();
  const ui = (extra) => <MobileAddSheet open courses={COURSES} onAdd={onAdd} onClose={onClose} {...props} {...extra} />;
  const result = render(ui());
  return { onAdd, onClose, rerender: (extra) => result.rerender(ui(extra)) };
}

const field = () => document.getElementById("mobile-add-input");
const type = (value) => fireEvent.change(field(), { target: { value } });
const add = () => screen.getByRole("button", { name: "Add" });

describe("MobileAddSheet", () => {
  it("has the field at once, and adds a task from typed words with no tk or ev", () => {
    const { onAdd, onClose } = setup();
    expect(add().disabled).toBe(true);
    type("Essay urgent");
    fireEvent.submit(field().form);
    expect(onAdd.mock.calls[0][0]).toMatchObject({ type: "task", title: "Essay", priority: "urgent", courseId: null });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the default day and category, and a cleared date stays cleared", () => {
    const { onAdd } = setup({ defaultDate: "2027-01-12" });
    expect(screen.getByLabelText("Date").value).toBe("2027-01-12");
    expect(screen.getByLabelText("Category").value).toBe("c1");
    fireEvent.click(screen.getByRole("button", { name: "Clear date" }));
    type("Essay tomorrow");
    fireEvent.click(add());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ title: "Essay", dueDate: null, dueDates: [] });
  });

  it("turns into an event from More options, with its fields", () => {
    const { onAdd } = setup();
    type("Career fair");
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("radio", { name: "Event" }));
    expect(screen.getByRole("dialog", { name: "Add event" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-08" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2027-01-09" } });
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Bring copies" } });
    fireEvent.click(add());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ type: "event", dueDate: "2027-01-08", endDate: "2027-01-09", description: "Bring copies" });
  });

  it("keeps what was typed through a close, and clears it once added", () => {
    const { rerender } = setup();
    type("Half written");
    rerender({ open: false });
    rerender({ open: true });
    expect(field().value).toBe("Half written");
    fireEvent.click(add());
    rerender({ open: false });
    rerender({ open: true });
    expect(field().value).toBe("");
  });

  it("takes the suggested category on Enter before adding", () => {
    const { onAdd } = setup();
    type("Lab @phy");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(field().value).toBe("Lab @Physics ");
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Category").value).toBe("phys");
  });
});
