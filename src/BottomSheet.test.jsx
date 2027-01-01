// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BottomSheet from "./BottomSheet";

beforeEach(() => {
  // Reduced motion, so closing needs no frames
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const locked = () => document.documentElement.classList.contains("sheet-open");
const sheet = (props) => (
  <BottomSheet open label="Options" title="Options" onClose={() => {}} {...props}>
    {() => <button type="button">Inside</button>}
  </BottomSheet>
);

describe("BottomSheet", () => {
  it("holds the page until the last sheet is gone", () => {
    const first = render(sheet());
    const second = render(sheet({ label: "Second", title: "Second" }));
    expect(locked()).toBe(true);
    second.unmount();
    expect(locked()).toBe(true);
    first.unmount();
    expect(locked()).toBe(false);
  });

  it("takes focus, closes on Escape and hands focus back", () => {
    const onClose = vi.fn();
    const opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    const view = render(sheet({ onClose }));
    act(() => vi.runAllTimers());
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    act(() => vi.runAllTimers());
    expect(onClose).toHaveBeenCalledTimes(1);
    view.rerender(sheet({ onClose, open: false }));
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("asks canDismiss before the close button closes it, and can go without one", () => {
    const onClose = vi.fn();
    render(sheet({ onClose, canDismiss: () => false }));
    fireEvent.click(screen.getByRole("button", { name: "Close Options" }));
    expect(onClose).not.toHaveBeenCalled();
    cleanup();
    render(sheet({ closeButton: false }));
    expect(screen.queryByRole("button", { name: "Close Options" })).toBeNull();
  });
});
