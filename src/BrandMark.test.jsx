// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import BrandMark from "./BrandMark";

afterEach(cleanup);

describe("BrandMark", () => {
  it("offers small copies of the logo, so a phone doesn't download the 512-pixel icon to show 44", () => {
    const { container } = render(<BrandMark size={44} />);
    const img = container.querySelector("img");
    expect(img.getAttribute("src")).toBe("/brand-mark-44.png");
    expect(img.getAttribute("sizes")).toBe("44px");
    expect(img.getAttribute("srcset")).toBe("/brand-mark-44.png 44w, /brand-mark-88.png 88w, /brand-mark-132.png 132w, /icon.png 512w");
  });
});
