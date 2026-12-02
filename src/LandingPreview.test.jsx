// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPreview from "./LandingPreview";

afterEach(cleanup);

const picture = (container) => container.querySelector(".landing-preview");

describe("The sign-in page's picture of the app", () => {
  it("starts on the list, with a task whose notes link to GitHub", () => {
    const { container } = render(<LandingPreview />);
    expect(screen.getByRole("radio", { name: "List" }).getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[title="https://github.com/"]').textContent).toContain("GitHub");
  });

  it("switches between the views, and says in words what each one shows", () => {
    const { container } = render(<LandingPreview />);
    fireEvent.click(screen.getByRole("radio", { name: "Day plan" }));
    expect(picture(container).textContent).toContain("Lab 4: sorting");
    expect(screen.getByText("Give tasks a time and see your day hour by hour.")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Timeline" }));
    expect(picture(container).textContent).toContain("Draft due");

    fireEvent.click(screen.getByRole("radio", { name: "Calendar" }));
    // This week, Sunday first
    const sunday = new Date();
    sunday.setDate(sunday.getDate() - sunday.getDay());
    expect(picture(container).textContent).toContain(sunday.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    expect(picture(container).textContent).toContain("Study group");
    expect(screen.getByText("Your week at a glance, classes and repeats included.").closest("[aria-live]")).toBeTruthy();
  });

  it("is only a picture: nothing in it can be focused, and it's hidden from assistive tech", () => {
    const { container } = render(<LandingPreview />);
    expect(picture(container).hasAttribute("inert")).toBe(true);
    expect(picture(container).getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Moving through the views by itself", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const shown = () => screen.getAllByRole("radio").find((radio) => radio.getAttribute("aria-checked") === "true").textContent;
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

  it("moves on every three seconds, back to the list after the calendar, without reading each caption out", () => {
    const { container } = render(<LandingPreview />);
    expect(container.querySelector("[aria-live]").getAttribute("aria-live")).toBe("off");
    wait(2999);
    expect(shown()).toBe("List");
    wait(1);
    expect(shown()).toBe("Day plan");
    wait(3000);
    expect(shown()).toBe("Timeline");
    wait(3000);
    expect(shown()).toBe("Calendar");
    wait(3000);
    expect(shown()).toBe("List");
  });

  it("stops for good once a view is picked, even the one already showing, and then reads the caption out", () => {
    const { container } = render(<LandingPreview />);
    fireEvent.click(screen.getByRole("radio", { name: "List" }));
    wait(30000);
    expect(shown()).toBe("List");
    expect(container.querySelector("[aria-live]").getAttribute("aria-live")).toBe("polite");
    fireEvent.click(screen.getByRole("radio", { name: "Timeline" }));
    wait(30000);
    expect(shown()).toBe("Timeline");
  });

  it("holds still under the pointer, and while the keyboard is on it", () => {
    const { container } = render(<LandingPreview />);
    const root = container.firstChild;
    fireEvent.mouseEnter(root);
    wait(20000);
    expect(shown()).toBe("List");
    fireEvent.mouseLeave(root);
    wait(3000);
    expect(shown()).toBe("Day plan");

    act(() => screen.getByRole("radio", { name: "Timeline" }).focus());
    wait(20000);
    expect(shown()).toBe("Day plan");
    // Moving between the views keeps it held; leaving them lets it go on
    act(() => screen.getByRole("radio", { name: "Calendar" }).focus());
    wait(20000);
    expect(shown()).toBe("Day plan");
    act(() => screen.getByRole("radio", { name: "Calendar" }).blur());
    wait(3000);
    expect(shown()).toBe("Timeline");
  });

  it("doesn't move at all for someone who asked their device for less motion", () => {
    vi.stubGlobal("matchMedia", (query) => ({ matches: query === "(prefers-reduced-motion: reduce)" }));
    render(<LandingPreview />);
    wait(30000);
    expect(shown()).toBe("List");
  });
});
