// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deferred } from "./deferred";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Dialog({ open, label }) {
  return <p data-open={String(open)}>{label}</p>;
}

// A download that finishes when the test says so
function slowLoad() {
  let finish;
  const load = vi.fn(() => new Promise((resolve) => { finish = () => resolve({ default: Dialog }); }));
  return { load, finish: () => act(async () => finish()) };
}

describe("deferred", () => {
  it("renders nothing until it's needed, then downloads it and shows it", async () => {
    const { load, finish } = slowLoad();
    const Deferred = deferred(load, (props) => props.open);
    const { rerender } = render(<Deferred open={false} label="Planner" />);
    expect(screen.queryByText("Planner")).toBeNull();

    rerender(<Deferred open label="Planner" />);
    expect(load).toHaveBeenCalledTimes(1);
    await finish();
    expect(screen.getByText("Planner").dataset.open).toBe("true");
  });

  it("stays mounted once it has arrived, so closing can animate", async () => {
    const { load, finish } = slowLoad();
    const Deferred = deferred(load, (props) => props.open);
    const { rerender } = render(<Deferred open label="Planner" />);
    await finish();
    rerender(<Deferred open={false} label="Planner" />);
    expect(screen.getByText("Planner").dataset.open).toBe("false");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("downloads on its own once the page has loaded and the browser is idle", async () => {
    vi.useFakeTimers();
    const { load, finish } = slowLoad();
    const Deferred = deferred(load, (props) => props.open);
    render(<Deferred open={false} label="Planner" />);
    expect(load).not.toHaveBeenCalled();

    await act(async () => vi.runAllTimers());
    expect(load).toHaveBeenCalledTimes(1);
    await finish();
    expect(screen.getByText("Planner").dataset.open).toBe("false");
  });

  it("is one download however many places use it", async () => {
    const { load, finish } = slowLoad();
    const Deferred = deferred(load, (props) => props.open);
    render(<><Deferred open label="One" /><Deferred open label="Two" /></>);
    await finish();
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByText("One")).toBeTruthy();
    expect(screen.getByText("Two")).toBeTruthy();
  });

  it("tries again next time if the download failed while offline", async () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ default: Dialog });
    const Deferred = deferred(load, (props) => props.open);
    const { rerender } = render(<Deferred open label="Planner" />);
    await act(async () => {});
    expect(screen.queryByText("Planner")).toBeNull();

    rerender(<Deferred open={false} label="Planner" />);
    rerender(<Deferred open label="Planner" />);
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Planner")).toBeTruthy();
    onLine.mockRestore();
  });
});
