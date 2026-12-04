// The Filter button's badge counts the filters changed from their defaults
import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, activeFilterCount } from "./filters";

describe("activeFilterCount", () => {
  it("is 0 for the defaults and counts each filter changed", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, courseFilter: "c1" })).toBe(1);
    expect(activeFilterCount({ courseFilter: "c1", typeFilter: "event", priorityFilter: "urgent", dueFilter: "soon" })).toBe(4);
  });
});
