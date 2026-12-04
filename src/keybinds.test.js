// normalizeCombo turns a key press into the text a shortcut is saved as. Every default shortcut
// must be one a real key press can produce, or it could never fire.
import { describe, expect, it } from "vitest";
import { ACTION_LABELS, DEFAULT_KEYMAP, normalizeCombo, shortcutClashes } from "./keybinds";

const press = (key, modifiers = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...modifiers });

// The key press that should produce a saved combo, as a browser would report it
function pressFor(combo) {
  const parts = combo.split(/\+(?=.)/);
  const key = parts.at(-1);
  return press(key === "space" ? " " : key.length > 1 ? key[0].toUpperCase() + key.slice(1) : key, {
    ctrlKey: parts.includes("ctrl"),
    altKey: parts.includes("alt"),
    shiftKey: parts.includes("shift"),
  });
}

describe("normalizeCombo", () => {
  it.each([
    [press("k", { ctrlKey: true }), "ctrl+k"],
    [press("k", { metaKey: true }), "ctrl+k"],
    [press("N", { shiftKey: true }), "shift+n"],
    [press("1", { altKey: true }), "alt+1"],
    [press(" ", { ctrlKey: true }), "ctrl+space"],
    [press("ArrowLeft"), "arrowleft"],
    [press("?", { shiftKey: true }), "shift+?"],
    [press("x", { ctrlKey: true, altKey: true, shiftKey: true }), "ctrl+alt+shift+x"],
  ])("%o is %s", (event, combo) => {
    expect(normalizeCombo(event)).toBe(combo);
  });

  it("gives just the modifiers while only modifiers are held", () => {
    expect(normalizeCombo(press("Shift", { shiftKey: true }))).toBe("");
    expect(normalizeCombo(press("Control", { ctrlKey: true }))).toBe("ctrl");
    expect(normalizeCombo(press("Meta", { metaKey: true }))).toBe("ctrl");
    expect(normalizeCombo(press("Alt", { altKey: true }))).toBe("alt");
  });

  it.each(Object.entries(DEFAULT_KEYMAP))("can produce the default for %s (%s)", (_action, combo) => {
    expect(normalizeCombo(pressFor(combo))).toBe(combo);
  });
});

describe("the default keymap", () => {
  it("has a key and a label for every action, and no clashes", () => {
    expect(Object.keys(DEFAULT_KEYMAP).sort()).toEqual(Object.keys(ACTION_LABELS).sort());
    expect(shortcutClashes(DEFAULT_KEYMAP)).toEqual({});
  });

  it("names every clash on both sides, and ignores unset actions", () => {
    expect(shortcutClashes({ ...DEFAULT_KEYMAP, toggleView: "n", toggleSort: "", moveDown: "" })).toEqual({
      quickAdd: ["toggleView"],
      toggleView: ["quickAdd"],
    });
  });
});
