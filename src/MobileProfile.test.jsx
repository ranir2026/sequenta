// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MobileProfile from "./MobileProfile";

beforeEach(() => {
  // Reduced motion, so sheets open and close at once
  window.matchMedia = (query) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} });
  window.scrollTo = () => {};
});
afterEach(cleanup);

const courses = [
  { id: "old", name: "Old class", color: "#123456", archived: true },
  { id: "bio", name: "Biology", color: "#0071e3" },
  { id: "me", name: "Personal", color: "#f97316" },
];
const task = (id, courseId, type = "task") => ({ id, courseId, type, title: id, dueDate: null, repeat: "none", completed: false });

function setup(props = {}) {
  const handlers = {
    onShowDue: vi.fn(), onAddCategory: vi.fn(), onRenameCategory: vi.fn(), onRecolorCategory: vi.fn(), onArchiveCategory: vi.fn(), onDeleteCategory: vi.fn(),
    onRemoveQuickLink: vi.fn(), onAddQuickLink: vi.fn(), onOpenGuide: vi.fn(),
  };
  const all = { email: "a@b.edu", signedIn: false, syncStatus: "Saved", signOutFlow: { status: "idle" }, todos: [task("t1", "bio"), task("t2", "bio"), task("t3", "bio", "event")], openCounts: { bio: 2 }, courses, quickLinks: [], canvasPanel: null, categoriesRequest: null, canRemoveCategory: () => true, ...handlers, ...props };
  const view = render(<MobileProfile {...all} />);
  return { ...handlers, rerender: (next) => view.rerender(<MobileProfile {...all} {...next} />) };
}

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("MobileProfile categories", () => {
  it("lists archived categories last and marked", () => {
    setup();
    press(/^Categories/);
    const rows = screen.getAllByRole("button", { name: /open$/ }).map((row) => row.textContent);
    expect(rows).toEqual(["Biology2 open", "Personal0 open", "Old classArchived0 open"]);
  });

  it("renames and recolors, saving as it goes", () => {
    const { onRenameCategory, onRecolorCategory } = setup();
    press(/^Categories/);
    press(/^Biology/);
    expect(screen.getByRole("radio", { name: "Blue" }).checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Pink" }));
    expect(onRecolorCategory).toHaveBeenCalledWith("bio", "#ec4899");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Biology II" } });
    press("Done");
    expect(onRenameCategory).toHaveBeenCalledExactlyOnceWith("bio", "Biology II");
  });

  it("keeps the old name when the field is left empty", () => {
    const { onRenameCategory } = setup();
    press(/^Categories/);
    press(/^Biology/);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  " } });
    press("All categories");
    expect(onRenameCategory).not.toHaveBeenCalled();
  });

  it("says where the contents go before deleting, then closes so Undo is in reach", () => {
    const { onDeleteCategory } = setup();
    press(/^Categories/);
    press(/^Biology/);
    // The first other active category, past the archived one
    expect(screen.getByText("Its 3 items move to Personal. You can undo this.")).toBeTruthy();
    press("Delete category");
    expect(onDeleteCategory).toHaveBeenCalledWith("bio");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("archives, and restores an archived one", () => {
    const { onArchiveCategory } = setup();
    press(/^Categories/);
    press(/^Biology/);
    press("Archive");
    expect(onArchiveCategory).toHaveBeenLastCalledWith("bio", true);
    press(/^Categories/);
    press(/^Old class/);
    press("Restore");
    expect(onArchiveCategory).toHaveBeenLastCalledWith("old", false);
  });

  it("explains why the last active category can't be removed", () => {
    setup({ canRemoveCategory: () => false });
    press(/^Categories/);
    press(/^Biology/);
    expect(screen.queryByRole("button", { name: "Delete category" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
    expect(screen.getByText(/only active category/)).toBeTruthy();
  });

  it("opens on the new-category field when another screen asks for it", () => {
    const { rerender, onAddCategory } = setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender({ categoriesRequest: { at: 1 } });
    const field = screen.getByLabelText("New category");
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "Chemistry" } });
    press("Add");
    expect(onAddCategory).toHaveBeenCalledWith("Chemistry");
  });
});

describe("MobileProfile links and Canvas", () => {
  it("removes a link, and closes before asking for a new one", () => {
    const { onRemoveQuickLink, onAddQuickLink } = setup({ quickLinks: [{ id: "q", label: "Library", url: "https://example.com" }] });
    press(/^Quick links/);
    expect(screen.getByRole("link", { name: "Library" }).getAttribute("target")).toBe("_blank");
    press("Remove Library");
    expect(onRemoveQuickLink).toHaveBeenCalledWith("q");
    press("Add link");
    expect(onAddQuickLink).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("has no Canvas row without Canvas", () => {
    setup();
    expect(screen.queryByText("Canvas")).toBeNull();
  });

  const sync = { syncing: false, error: null, syncNow: vi.fn() };
  const panel = (feeds, ready = true) => ({ ready, canvas: { feeds }, sync, onConnect: vi.fn(), onManage: vi.fn(), onFix: vi.fn() });

  it("connects when nothing is connected, and waits while loading", () => {
    const canvasPanel = panel([]);
    const { rerender } = setup({ canvasPanel });
    press(/^Canvas/);
    expect(canvasPanel.onConnect).toHaveBeenCalled();
    rerender({ canvasPanel: panel([], false) });
    expect(screen.getByRole("button", { name: /^Canvas.*Loading…/ }).disabled).toBe(true);
  });

  it("manages a working link and refreshes it", () => {
    const canvasPanel = panel([{ domain: "school.edu" }]);
    setup({ canvasPanel });
    press(/^Canvas/);
    expect(canvasPanel.onManage).toHaveBeenCalled();
    press("Check Canvas now");
    expect(sync.syncNow).toHaveBeenCalledWith({ manual: true });
  });

  it("says a broken link in words, fixes it, and keeps Manage", () => {
    const canvasPanel = panel([{ domain: "school.edu", status: "feed_not_found" }]);
    setup({ canvasPanel });
    press(/This link stopped working.*Fix link/);
    expect(canvasPanel.onFix).toHaveBeenCalledWith("school.edu");
    press("Manage Canvas");
    expect(canvasPanel.onManage).toHaveBeenCalled();
  });
});

describe("MobileProfile overview", () => {
  it("opens due tasks, but not from a zero", () => {
    const yesterday = new Date(Date.now() - 2 * 86400000).toLocaleDateString("en-CA");
    const { onShowDue } = setup({ todos: [{ ...task("late", "bio"), dueDate: yesterday }] });
    press(/^Overdue/);
    expect(onShowDue).toHaveBeenCalledWith("overdue");
    expect(screen.queryByRole("button", { name: /^Due soon/ })).toBeNull();
  });
});
