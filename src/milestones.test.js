// A milestone is reached when every task linked to it is done (or its project is). Its status is
// worked out on every render, never stored, so these pin down how it's worked out.
import { describe, expect, it } from "vitest";
import { isMilestone, withMilestoneStatus } from "./milestones";

const item = (fields) => ({ type: "task", completed: false, completedAt: null, repeat: "none", dueDate: "2026-11-20", ...fields });
const milestone = (fields) => item({ id: "m1", type: "milestone", projectId: "p1", ...fields });
const statusOf = (todos, doneProjects) => withMilestoneStatus(todos, doneProjects).find(isMilestone);

describe("withMilestoneStatus", () => {
  it("returns the same list when there are no milestones", () => {
    const todos = [item({ id: "a" })];
    expect(withMilestoneStatus(todos)).toBe(todos);
  });

  it("isn't reached with no tasks, or while any task is open", () => {
    expect(statusOf([milestone()])).toMatchObject({ completed: false, completedAt: null, progress: { done: 0, total: 0 } });
    expect(statusOf([
      milestone(),
      item({ id: "a", milestoneId: "m1", completed: true, completedAt: "2026-11-10T10:00:00.000Z" }),
      item({ id: "b", milestoneId: "m1" }),
    ])).toMatchObject({ completed: false, progress: { done: 1, total: 2 } });
  });

  it("is reached when its last task is done, at the time that task was done", () => {
    expect(statusOf([
      milestone(),
      item({ id: "a", milestoneId: "m1", completed: true, completedAt: "2026-11-12T10:00:00.000Z" }),
      item({ id: "b", milestoneId: "m1", completed: true, completedAt: "2026-11-10T10:00:00.000Z" }),
    ])).toMatchObject({ completed: true, completedAt: "2026-11-12T10:00:00.000Z", progress: { done: 2, total: 2 } });
  });

  it("counts a repeating task as done only once its whole series is", () => {
    const series = { id: "r", milestoneId: "m1", dueDate: "2026-11-10", repeat: "daily", repeatCount: 2 };
    expect(statusOf([milestone(), item({ ...series, completions: { "2026-11-10": "x" } })]).completed).toBe(false);
    expect(statusOf([milestone(), item({ ...series, completions: { "2026-11-10": "x", "2026-11-11": "y" } })]).completed).toBe(true);
  });

  it("is reached when its project is marked done, even with open tasks", () => {
    expect(statusOf([milestone(), item({ id: "a", milestoneId: "m1" })], { p1: "2026-11-15T09:00:00.000Z" })).toMatchObject({
      completed: true,
      completedAt: "2026-11-15T09:00:00.000Z",
    });
  });

  it("ignores a stored completed flag, and tasks linked to other milestones", () => {
    expect(statusOf([
      milestone({ completed: true, completedAt: "stale" }),
      item({ id: "a", milestoneId: "m1" }),
      item({ id: "b", milestoneId: "other", completed: true }),
    ])).toMatchObject({ completed: false, completedAt: null, progress: { done: 0, total: 1 } });
  });

  it("leaves tasks as they are", () => {
    const task = item({ id: "a", milestoneId: "m1" });
    expect(withMilestoneStatus([milestone(), task])[1]).toBe(task);
  });
});
