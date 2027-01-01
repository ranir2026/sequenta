// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActivityHeatmap from "./ActivityHeatmap";

afterEach(cleanup);

// `count` tasks finished `daysAgo` days ago, at noon
function finished(daysAgo, count) {
  const at = new Date();
  at.setDate(at.getDate() - daysAgo);
  at.setHours(12, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => ({ id: `${daysAgo}-${i}`, type: "task", title: "Task", completed: true, completedAt: at.toISOString(), repeat: "none" }));
}

const shadeOf = (cell) => cell.className.split(" ").find((name) => name.startsWith("heat-"));

describe("ActivityHeatmap", () => {
  it("has a shade for each task finished that day, up to 9 or more", () => {
    // Within the last week, so every day is on the grid whatever weekday today is
    const todos = [...finished(0, 1), ...finished(1, 2), ...finished(2, 5), ...finished(3, 9), ...finished(4, 14)];
    const { container } = render(<ActivityHeatmap todos={todos} />);
    const shades = [...container.querySelectorAll(".heatmap-mobile-cell")].map(shadeOf);
    expect(shades.filter((shade) => shade === "heat-1")).toHaveLength(1);
    expect(shades.filter((shade) => shade === "heat-2")).toHaveLength(1);
    expect(shades.filter((shade) => shade === "heat-5")).toHaveLength(1);
    expect(shades.filter((shade) => shade === "heat-9")).toHaveLength(2);
    expect(shades).not.toContain("heat-14");
  });

  it("fills the width it has with more weeks on a phone, and keeps 13 on a computer", () => {
    const days = (ui) => render(ui).container.querySelectorAll(".heatmap-mobile-cell").length;
    expect(days(<ActivityHeatmap todos={[]} />)).toBe(13 * 7);
    cleanup();
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(326);
    expect(days(<ActivityHeatmap todos={[]} fit />)).toBe(20 * 7);
    width.mockRestore();
  });

  it("shows only a few of the shades in the legend", () => {
    const { container } = render(<ActivityHeatmap todos={[]} />);
    expect([...container.querySelectorAll(".heatmap-legend-cell")].map(shadeOf)).toEqual(["heat-0", "heat-1", "heat-3", "heat-6", "heat-9"]);
  });
});
