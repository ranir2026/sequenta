// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileHeader from "./MobileHeader";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (run) => { run(); return 0; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function scroll(y) {
  vi.stubGlobal("scrollY", y);
  window.dispatchEvent(new Event("scroll"));
}
const collapse = () => screen.getByRole("banner").style.getPropertyValue("--collapse");

describe("MobileHeader", () => {
  it("collapses in step with the first 40px of scroll", () => {
    render(<MobileHeader title="Tasks" />);
    expect(collapse()).toBe("0");
    scroll(10);
    expect(collapse()).toBe("0.25");
    scroll(300);
    expect(collapse()).toBe("1");
  });

  it("stays large when it doesn't collapse", () => {
    render(<MobileHeader title="Tasks" collapses={false} />);
    scroll(300);
    expect(collapse()).toBe("0");
  });

  it("keeps its state while its tab is hidden, since the scroll is another tab's", () => {
    const { rerender } = render(<div><MobileHeader title="Tasks" /></div>);
    scroll(300);
    rerender(<div hidden><MobileHeader title="Tasks" /></div>);
    scroll(0);
    expect(screen.getByRole("banner", { hidden: true }).style.getPropertyValue("--collapse")).toBe("1");
  });
});

describe("MobileHeader overlay", () => {
  it("draws the overlay in the title's row", () => {
    render(<MobileHeader title="Tasks" overlay={<input aria-label="Search" />} />);
    expect(screen.getByRole("textbox", { name: "Search" }).closest(".mobile-header-bar")).not.toBeNull();
  });
});
