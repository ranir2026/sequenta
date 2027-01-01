// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileTasks from "./MobileTasks";

const COURSES = [{ id: "c1", name: "Physics", color: "#f59e0b" }, { id: "c2", name: "History", color: "#0071e3" }];
const task = (id, title, patch = {}) => ({ id, type: "task", title, courseId: "c1", dueDate: null, priority: "normal", repeat: "none", completed: false, ...patch });
const TASKS = [
  task("t1", "Problem set", { dueDate: "2000-01-01" }),
  task("t2", "Read chapter"),
  task("t3", "Old quiz", { completed: true, completedAt: "2026-01-01T10:00:00Z" }),
  task("e1", "Dentist", { type: "event", dueDate: "2999-01-01" }),
];

function renderTasks(props = {}) {
  const ui = (extra) => (
    <MobileTasks courses={COURSES} courseMap={{ c1: COURSES[0], c2: COURSES[1] }} projectMap={{}} tasks={TASKS} onToggle={vi.fn()} onDelete={vi.fn()} onEdit={vi.fn()} willComplete={() => true} {...props} {...extra} />
  );
  const result = render(ui());
  return { rerender: (extra) => result.rerender(ui(extra)) };
}

const button = (name) => screen.getByRole("button", { name });
const type = (value) => fireEvent.change(screen.getByRole("searchbox", { name: "Search tasks and events" }), { target: { value } });
const headings = () => screen.queryAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn(() => ({ matches: true }));
});
afterEach(cleanup);

describe("MobileTasks", () => {
  it("groups by date, and by category once asked, remembering it", () => {
    renderTasks();
    expect(headings()).toEqual(["Overdue", "No date"]);
    fireEvent.click(button("List options"));
    fireEvent.click(screen.getByRole("radio", { name: "Category" }));
    expect(headings()).toContain("Physics");
    expect(headings()).not.toContain("Overdue");
    expect(localStorage.getItem("mobileGroupBy")).toBe('"category"');
  });

  describe("a milestone's card", () => {
    const milestone = { ...task("m", "Draft due", { type: "milestone", dueDate: "2999-03-01" }), progress: { done: 1, total: 3 } };
    const inside = [
      task("a", "Write parser", { milestoneId: "m", dueDate: "2000-01-01" }),
      task("b", "Unit tests", { milestoneId: "m", dueDate: "2999-01-12" }),
      task("c", "Sketch grammar", { milestoneId: "m", completed: true, completedAt: "2026-01-01T10:00:00Z" }),
    ];
    const tasks = [milestone, ...inside, task("p", "Plain task", { dueDate: "2999-02-01" })];
    const cardRows = () => [...document.querySelectorAll(".milestone-tasks-mobile .task-title-mobile")].map((title) => title.textContent);
    const detailsOf = (title) => screen.getByText(title).closest(".task-body").textContent.slice(title.length);

    it("is not split across date sections, and each row says its day", () => {
      renderTasks({ tasks });
      expect(headings()).toEqual(["Overdue", "Later"]);
      expect(cardRows()).toEqual(["Write parser", "Unit tests"]);
      expect(detailsOf("Write parser")).toContain("Overdue");
      expect(detailsOf("Unit tests")).toContain("Jan 12");
      expect(screen.getByRole("button", { name: /^Edit milestone Draft due, .*1 of 3 tasks done$/ }).textContent).toContain("1 of 3");
      // The plain task after it isn't drawn inside the card
      expect(screen.getByText("Plain task").closest(".milestone-card-mobile")).toBeNull();
    });

    it("sends a completed task to Done, naming its milestone", () => {
      renderTasks({ tasks });
      fireEvent.click(button("Show completed"));
      expect(cardRows()).not.toContain("Sketch grammar");
      expect(detailsOf("Sketch grammar")).toContain("Milestone Draft due");
    });

    it("keeps search results flat, naming the milestone", () => {
      renderTasks({ tasks });
      fireEvent.click(button("Search tasks"));
      type("unit");
      expect(document.querySelector(".milestone-card-mobile")).toBeNull();
      expect(detailsOf("Unit tests")).toContain("Milestone Draft due");
    });

    it("holds the same rows when grouped by category", () => {
      localStorage.setItem("mobileGroupBy", '"category"');
      renderTasks({ tasks });
      expect(cardRows()).toEqual(["Write parser", "Unit tests"]);
      expect(detailsOf("Unit tests")).toContain("Jan 12");
      expect(screen.getByText("Plain task").closest(".milestone-card-mobile")).toBeNull();
    });
  });

  it("shows completed tasks in their own section from the sheet", () => {
    renderTasks();
    fireEvent.click(button("List options"));
    fireEvent.click(screen.getByRole("switch", { name: "Show completed" }));
    expect(headings()).toContain("Done");
    expect(screen.queryByText("Old quiz")).not.toBeNull();
  });

  it("searches everything, and Cancel puts the list back", () => {
    renderTasks();
    fireEvent.click(button("Search tasks"));
    expect(document.activeElement.getAttribute("type")).toBe("search");
    type("dent");
    expect(screen.queryByText("Dentist")).not.toBeNull();
    expect(screen.queryByText("Problem set")).toBeNull();
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    type("quiz");
    expect(headings()).toEqual(["Done"]);
    type("zzz");
    expect(screen.getByRole("status").textContent).toBe("Nothing matches “zzz”");
    fireEvent.click(button("Clear search"));
    expect(screen.queryByText("Problem set")).not.toBeNull();
    fireEvent.click(button("Cancel"));
    expect(button("Search tasks").getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Dentist")).toBeNull();
  });

  it("opens a result for editing", () => {
    const onEdit = vi.fn();
    renderTasks({ onEdit });
    fireEvent.click(button("Search tasks"));
    type("dent");
    fireEvent.click(screen.getByText("Dentist"));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }));
  });

  it("shows only what a due request asks for, until it's turned off", () => {
    const { rerender } = renderTasks();
    rerender({ dueRequest: { kind: "overdue", at: 1 } });
    expect(screen.queryByText("Read chapter")).toBeNull();
    expect(screen.queryByText("Problem set")).not.toBeNull();
    fireEvent.click(button("Stop showing only overdue"));
    expect(screen.queryByText("Read chapter")).not.toBeNull();
  });

  it("says an empty category is empty and offers everything back", () => {
    renderTasks();
    fireEvent.click(button("History"));
    expect(screen.queryByText("Nothing in History")).not.toBeNull();
    fireEvent.click(button("Show all"));
    expect(screen.queryByText("Read chapter")).not.toBeNull();
  });

  it("says when everything is done, or when there's nothing at all", () => {
    const { rerender } = renderTasks({ tasks: [TASKS[2]] });
    expect(screen.queryByText("All caught up")).not.toBeNull();
    fireEvent.click(button("Show completed"));
    expect(screen.queryByText("Old quiz")).not.toBeNull();
    rerender({ tasks: [] });
    expect(screen.queryByText("Nothing here yet. Tap + to add a task.")).not.toBeNull();
    rerender({ tasks: [], gettingStarted: true });
    expect(screen.queryByText("Nothing here yet. Tap + to add a task.")).toBeNull();
  });

  it("due filter with nothing says so", () => {
    const { rerender } = renderTasks();
    rerender({ dueRequest: { kind: "soon", at: 1 } });
    expect(screen.queryByText("Nothing due soon")).not.toBeNull();
  });

  it("offers an archived category only while it has open tasks, and no pills for a lone category", () => {
    const { rerender } = renderTasks({ courses: [COURSES[0], { ...COURSES[1], archived: true }] });
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    rerender({ tasks: [...TASKS, task("t4", "Essay", { courseId: "c2" })] });
    expect(button("History")).not.toBeNull();
  });
});
