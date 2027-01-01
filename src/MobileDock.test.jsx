// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileDock from "./MobileDock";

const TABS = [{ id: "tasks", label: "Tasks" }, { id: "calendar", label: "Calendar" }, { id: "profile", label: "Profile" }];

let selected;
let setTab;
function Harness() {
  const [tab, change] = useState("tasks");
  useEffect(() => { setTab = change; }, []);
  // The same function each time, as App passes it
  const [onSelect] = useState(() => (id) => { selected.push(id); change(id); });
  return <MobileDock tabs={TABS} tab={tab} onSelect={onSelect} onAdd={() => {}} />;
}

const button = (name) => screen.getByRole("button", { name });
const lit = () => document.querySelector(".mobile-nav-active").textContent;
const current = () => document.querySelector('[aria-current="page"]').textContent;
const down = (name) => fireEvent.pointerDown(button(name), { isPrimary: true, button: 0 });
const paint = () => act(() => vi.advanceTimersByTime(40));

beforeEach(() => {
  selected = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  // jsdom's PointerEvent drops isPrimary and button
  window.PointerEvent = class extends MouseEvent {
    constructor(type, init) {
      super(type, init);
      this.isPrimary = init?.isPrimary;
    }
  };
  render(<Harness />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("MobileDock", () => {
  it("highlights on the press and switches after the frame, once", () => {
    down("Calendar");
    expect(lit()).toBe("Calendar");
    expect(current()).toBe("Tasks");
    expect(selected).toEqual([]);
    fireEvent.click(button("Calendar"));
    paint();
    fireEvent.click(button("Calendar"));
    paint();
    expect(selected).toEqual(["calendar"]);
    expect(current()).toBe("Calendar");
  });

  it("ends on the last tab pressed, including back to the one on show", () => {
    down("Calendar");
    down("Profile");
    paint();
    expect(selected).toEqual(["profile"]);
    down("Tasks");
    down("Profile");
    paint();
    expect(selected).toEqual(["profile"]);
    expect(lit()).toBe("Profile");
  });

  it("switches on a click alone, as a keyboard gives", () => {
    fireEvent.click(button("Profile"));
    paint();
    expect(selected).toEqual(["profile"]);
  });

  it("follows a change the app makes, over a press still waiting", () => {
    down("Calendar");
    act(() => setTab("profile"));
    paint();
    expect(selected).toEqual([]);
    expect(lit()).toBe("Profile");
    expect(current()).toBe("Profile");
  });
});
