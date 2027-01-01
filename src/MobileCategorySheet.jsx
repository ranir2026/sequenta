// The phone's categories: the list with a field for a new one, and one category's settings, in the
// same sheet.
import { useState } from "react";
import BottomSheet from "./BottomSheet";
import { COLOR_PALETTE, getCourseColor } from "./courseColors";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "./icons";

const COLOR_NAMES = ["Blue", "Amber", "Green", "Pink", "Sky blue", "Violet", "Orange", "Teal"];

export default function MobileCategorySheet({ open, focusNew, onClose, courses, todos, openCounts, canRemoveCategory, onAdd, onRename, onRecolor, onArchive, onDelete }) {
  const [editingId, setEditingId] = useState(null);
  const [newName, setNewName] = useState("");
  // What's typed for the category being edited, before it is saved
  const [draft, setDraft] = useState(null);
  const editing = courses.find((course) => course.id === editingId);

  function saveName() {
    if (editing && draft !== null && draft.trim() && draft.trim() !== editing.name) onRename(editing.id, draft);
    setDraft(null);
  }

  function leaveEdit() {
    saveName();
    setEditingId(null);
  }

  function close() {
    leaveEdit();
    setNewName("");
    onClose();
  }

  function add(event) {
    event.preventDefault();
    if (!newName.trim()) return;
    onAdd(newName);
    setNewName("");
  }

  // Archived ones go last
  const ordered = [...courses].sort((a, b) => Number(Boolean(a.archived)) - Number(Boolean(b.archived)));

  return (
    <BottomSheet open={open} onClose={close} label={editing ? "Edit category" : "Categories"} title={editing ? "Edit category" : "Categories"}>
      {(dismiss) => {
        if (!editing) {
          return (
            <>
              <form onSubmit={add} className="flex gap-2">
                <input autoFocus={focusNew} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="New category" aria-label="New category" enterKeyHint="done" className="mobile-sheet-field min-w-0 flex-1" />
                <button type="submit" disabled={!newName.trim()} className="profile-add-button"><PlusIcon className="h-4 w-4" />Add</button>
              </form>
              <ul className="profile-sheet-list">
                {ordered.map((course) => (
                  <li key={course.id}>
                    <button type="button" className="profile-sheet-row" onClick={() => setEditingId(course.id)}>
                      <i style={{ backgroundColor: getCourseColor(course) }} />
                      <span className={`min-w-0 flex-1 truncate ${course.archived ? "text-slate-500" : ""}`}>{course.name}</span>
                      {course.archived && <span className="profile-sheet-value">Archived</span>}
                      <span className="profile-sheet-value tabular-nums">{openCounts[course.id] ?? 0}<span className="sr-only"> open</span></span>
                      <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          );
        }

        // Where deleteCourse moves what is in this one
        const others = courses.filter((course) => course.id !== editing.id);
        const fallback = others.find((course) => !course.archived) ?? others[0];
        const inIt = todos.filter((todo) => todo.courseId === editing.id);
        const noun = inIt.every((todo) => (todo.type ?? "task") === "task") ? "task" : "item";
        const removable = canRemoveCategory(editing);
        const color = getCourseColor(editing);
        const custom = !COLOR_PALETTE.includes(color.toLowerCase());
        const done = (action) => {
          saveName();
          action(editing.id);
          // The Undo message sits under the sheet, so the sheet gets out of its way
          dismiss();
        };

        return (
          <>
            <button type="button" onClick={leaveEdit} className="profile-back"><ChevronLeftIcon className="h-4 w-4" />All categories</button>
            <form onSubmit={(event) => { event.preventDefault(); leaveEdit(); }}>
              <label className="profile-field-label" htmlFor="category-name">Name</label>
              <input id="category-name" value={draft ?? editing.name} onChange={(event) => setDraft(event.target.value)} onBlur={saveName} enterKeyHint="done" className="mobile-sheet-field" />
            </form>
            <fieldset className="mt-3">
              <legend className="profile-field-label">Color</legend>
              <div className="profile-swatches">
                {COLOR_PALETTE.map((swatch, index) => (
                  <label key={swatch} className="profile-swatch" style={{ "--swatch": swatch }}>
                    <input type="radio" name="category-color" aria-label={COLOR_NAMES[index]} checked={color.toLowerCase() === swatch} onChange={() => onRecolor(editing.id, swatch)} />
                    <span><CheckIcon className="h-5 w-5" /></span>
                  </label>
                ))}
                <label className={`profile-swatch profile-swatch-custom ${custom ? "is-checked" : ""}`} style={{ "--swatch": custom ? color : "#fff" }}>
                  <input type="color" aria-label={custom ? "Custom color, selected" : "Custom color"} value={color} onChange={(event) => onRecolor(editing.id, event.target.value)} />
                  <span>{custom ? <CheckIcon className="h-5 w-5" /> : <PlusIcon className="h-5 w-5" />}</span>
                </label>
              </div>
            </fieldset>
            <button type="button" onClick={leaveEdit} className="mobile-sheet-primary mt-4">Done</button>
            <div className="mt-3 space-y-2">
              {editing.archived ? (
                <button type="button" onClick={() => done((id) => onArchive(id, false))} className="mobile-sheet-secondary">Restore</button>
              ) : removable && (
                <button type="button" onClick={() => done((id) => onArchive(id, true))} className="mobile-sheet-secondary">Archive</button>
              )}
              {removable ? (
                <>
                  <button type="button" onClick={() => done(onDelete)} className="mobile-sheet-secondary text-danger-600" aria-describedby="category-delete-note">Delete category</button>
                  <p id="category-delete-note" className="profile-note">
                    {inIt.length ? `${inIt.length === 1 ? `Its 1 ${noun} moves` : `Its ${inIt.length} ${noun}s move`} to ${fallback.name}.` : "Nothing is in it."} You can undo this.
                  </p>
                </>
              ) : (
                <p className="profile-note">This is your only active category, so it can&apos;t be archived or deleted. Add or restore another one first.</p>
              )}
            </div>
          </>
        );
      }}
    </BottomSheet>
  );
}
