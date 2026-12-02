import { describe, expect, it } from "vitest";
import { COLOR_PALETTE, contrastRatio, courseChipStyle, readableOnTint } from "./courseColors";

const rgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const over = (hex, alpha, page) => rgb(hex).map((value, index) => value * alpha + page[index] * (1 - alpha));
const WHITE = [255, 255, 255];
const SLATE_50 = [248, 250, 252];

describe("category chips", () => {
  // Any color a user might pick, not just the presets
  const colors = [...COLOR_PALETTE, "#ffff00", "#00ff00", "#ffffff", "#94a3b8", "#ff0000", "#000000", "#7c3aed"];

  it.each(colors)("keeps %s chip text at WCAG AA on its tint, on white and on the page", (color) => {
    const { backgroundColor, color: text } = courseChipStyle({ color });
    expect(backgroundColor).toBe(`${color}1f`);
    for (const page of [WHITE, SLATE_50]) expect(contrastRatio(rgb(text), over(color, 0x1f / 255, page))).toBeGreaterThanOrEqual(4.5);
  });

  it("darkens a color only as much as it needs, keeping its hue", () => {
    const amber = rgb(readableOnTint("#f59e0b", 0.12));
    // Same proportions as #f59e0b (red > green > blue), just darker
    expect(amber[0]).toBeGreaterThan(amber[1]);
    expect(amber[1]).toBeGreaterThan(amber[2]);
    expect(amber[0]).toBeLessThan(0xf5);
    // A dark color already reads, so it's left alone
    expect(readableOnTint("#1e3a8a", 0.12)).toBe("#1e3a8a");
  });

  it("falls back to gray for a color that isn't one", () => {
    expect(courseChipStyle({ color: "not a color" }).backgroundColor).toBe("#94a3b81f");
    expect(courseChipStyle({ color: "#abc" }, true)).toBeUndefined();
  });
});
