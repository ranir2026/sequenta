import { formatDate as formatWith, toDateKey } from "./dates";
import { useId, useState } from "react";
import BottomSheet from "./BottomSheet";
import Collapsible, { Chevron } from "./Collapsible";
import { CheckIcon, CloseIcon } from "./icons";
import { mentionSuggestions, mergeAdd } from "./mobileAdd";
import { parseDateKey, REPEAT_OPTIONS } from "./occurrences";
import SegmentedControl from "./SegmentedControl";
import Tip from "./Tip";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
// Jan 4, 2026 was a Sunday, so the week from there names the days in DAYS order, in the user's language
const dayName = (index, weekday) => formatWith(new Date(2026, 0, 4 + index), { weekday });
const REPEAT_UNITS = { daily: "days", weekly: "weeks", monthly: "months" };
const TYPE_OPTIONS = [{ id: "task", label: "Task" }, { id: "event", label: "Event" }];
const QUICK_DATES = [{ label: "Today", days: 0 }, { label: "Tomorrow", days: 1 }, { label: "Next week", days: 7 }];
const EMPTY = { text: "", choices: {}, more: false, added: false };

function dayKey(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

function formatDate(key) {
  const date = parseDateKey(key);
  // The year only when the month and day could be taken for another one, so a date just past New Year
  // stays short
  const year = Math.abs(date - new Date()) < 300 * 86400000 ? undefined : "numeric";
  return formatWith(date, { weekday: "short", month: "short", day: "numeric", year });
}

function formatTime(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return formatWith(new Date(2000, 0, 1, hours, minutes), { hour: "numeric", minute: "2-digit" });
}

// Tapping a button beside the field mustn't take the keyboard away
const keepFocus = (event) => event.preventDefault();

// The phone's own picker opens from the field itself, which lies unseen over the button
function openPicker(event) {
  try {
    event.currentTarget.showPicker?.();
  } catch {
    // Some browsers only open it their own way
  }
}

// A value's button: what it shows, the field over it, and a way to clear what's been set
function Choice({ set, onClear, clearLabel, children }) {
  return (
    <div className={`mobile-choice ${set ? "is-set" : ""}`}>
      <div className="mobile-choice-value">{children}</div>
      {onClear && (
        <button type="button" onMouseDown={keepFocus} onClick={onClear} aria-label={clearLabel} className="mobile-choice-clear">
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function Field({ id, label, className = "", children }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1.5 block text-subhead font-medium text-slate-500">{label}</label>
      {children}
    </div>
  );
}

// The phone's add sheet. One field understands typed words as quick add does; the buttons under it
// show what was understood and set the same things, and More options has the rest. The app focuses
// the field inside the tap that opens the sheet. `initialText` opens it with an example typed in (from
// Getting started). `defaultDate` is the day it was opened from. What was typed is kept until it's
// added, so a stray swipe down loses nothing.
export default function MobileAddSheet({ open, courses, onAdd, onClose, initialText = "", onType, tip = null, defaultDate = null }) {
  const [draft, setDraft] = useState(() => ({ ...EMPTY, text: initialText }));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      if (initialText) setDraft({ ...EMPTY, text: initialText });
      else if (draft.added || !draft.text.trim()) setDraft(EMPTY);
    }
  }
  const { text, choices, more } = draft;
  const ids = useId();
  const id = (name) => `${ids}-${name}`;

  const item = mergeAdd(text, choices, courses, defaultDate);
  const isEvent = item.type === "event";
  const urgent = item.priority === "urgent";
  const picked = courses.find((course) => course.id === item.courseId);
  const course = picked ?? courses[0];
  const suggestions = mentionSuggestions(text, courses);
  const severalDays = item.repeatDays.length > 1 ? item.repeatDays.map((day) => dayName(DAYS.indexOf(day), "short")).join(", ") : null;
  const dateText = item.dueDate && (severalDays ?? `${formatDate(item.dueDate)}${item.dueDates.length > 1 && isEvent ? ` +${item.dueDates.length - 1}` : ""}`);
  const selectedDays = item.repeatDays.length ? item.repeatDays : [DAYS[(item.dueDate ? parseDateKey(item.dueDate) : new Date()).getDay()]];
  const heading = isEvent ? "Add event" : "Add task";

  function choose(changes) {
    setDraft((previous) => ({ ...previous, choices: { ...previous.choices, ...changes } }));
  }

  function type(value) {
    setDraft((previous) => ({ ...previous, text: value }));
    onType?.();
  }

  // Picking a suggested category is a choice too, so it replaces one made with the button
  function accept(suggestion) {
    setDraft((previous) => {
      const rest = { ...previous.choices };
      delete rest.courseId;
      return { ...previous, text: suggestion.text, choices: rest };
    });
  }

  // A weekly repeat keeps at least one day
  function toggleDay(day) {
    const next = selectedDays.includes(day) ? selectedDays.filter((candidate) => candidate !== day) : [...selectedDays, day];
    if (next.length) choose({ repeatDays: DAYS.filter((candidate) => next.includes(candidate)) });
  }

  function handleKeyDown(event) {
    // Enter takes the suggested category first, as quick add does
    if (event.key === "Enter" && suggestions.length) {
      event.preventDefault();
      accept(suggestions[0]);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!item.title || !open || draft.added) return;
    onAdd(item);
    // Cleared at the next opening, so the form doesn't empty while the sheet is still leaving
    setDraft((previous) => ({ ...previous, added: true }));
    onClose();
  }

  return (
    <BottomSheet open={open} onClose={onClose} label={heading} title={heading} className="has-footer">
      {() => (
        <form onSubmit={submit} aria-label={heading}>
          <input
            id="mobile-add-input"
            value={text}
            onChange={(event) => type(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isEvent ? "Study group thu 3pm" : "Essay draft fri 3pm"}
            aria-label={isEvent ? "Event name" : "Task name"}
            autoCapitalize="sentences"
            autoComplete="off"
            enterKeyHint="done"
            className="mobile-sheet-field"
          />

          {suggestions.length > 0 && (
            <ul aria-label="Matching categories" className="mobile-suggestions">
              {suggestions.map((suggestion) => (
                <li key={suggestion.course.id}>
                  <button type="button" onMouseDown={keepFocus} onClick={() => accept(suggestion)}>
                    <span aria-hidden="true" className="mobile-dot" style={{ backgroundColor: suggestion.course.color }} />
                    <span className="truncate">{suggestion.course.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {item.title && item.title !== text.trim() && (
            <p className="mt-2 px-1 text-subhead break-words text-slate-500">Title: <span className="font-medium text-slate-800">{item.title}</span></p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <Choice set={Boolean(item.dueDate)} clearLabel="Clear date" onClear={item.dueDate ? () => choose({ date: null, endDate: null }) : null}>
              <span aria-hidden="true">{dateText || "Date"}</span>
              <input type="date" aria-label="Date" value={item.dueDate ?? ""} onClick={openPicker} onChange={(event) => choose({ date: event.target.value || null })} />
            </Choice>
            <Choice set={Boolean(item.startTime)} clearLabel="Clear time" onClear={item.startTime ? () => choose({ time: null, endTime: null }) : null}>
              <span aria-hidden="true">{item.startTime ? formatTime(item.startTime) : "Time"}</span>
              <input type="time" aria-label={isEvent ? "Start time" : "Time"} value={item.startTime ?? ""} onClick={openPicker} onChange={(event) => choose({ time: event.target.value || null })} />
            </Choice>
            {courses.length > 0 && (
              <Choice set={Boolean(picked)} clearLabel="Clear category" onClear={picked ? () => choose({ courseId: null }) : null}>
                <span aria-hidden="true" className="mobile-dot" style={{ backgroundColor: course.color }} />
                <span aria-hidden="true" className="truncate">{course.name}</span>
                <select aria-label="Category" value={course.id} onChange={(event) => choose({ courseId: event.target.value })}>
                  {courses.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                </select>
              </Choice>
            )}
            <button type="button" aria-pressed={urgent} onMouseDown={keepFocus} onClick={() => choose({ urgent: !urgent })} className={`mobile-pill ${urgent ? "is-urgent" : ""}`}>
              {urgent && <CheckIcon className="h-4 w-4" />}
              Urgent
            </button>
          </div>

          <div role="group" aria-label="Quick dates" className="mt-2 flex gap-2">
            {QUICK_DATES.map(({ label, days }) => (
              <button key={label} type="button" aria-pressed={item.dueDate === dayKey(days)} onMouseDown={keepFocus} onClick={() => choose({ date: dayKey(days) })} className="mobile-quick-date">
                {label}
              </button>
            ))}
          </div>

          {tip && <Tip mobile className="mt-3" onDismiss={tip.onDismiss}>{tip.text}</Tip>}

          <button type="button" aria-expanded={more} aria-controls={id("more")} onClick={() => setDraft((previous) => ({ ...previous, more: !more }))} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-[var(--tint)]">
            <Chevron open={more} />
            More options
          </button>

          <Collapsible open={more} id={id("more")}>
            <div className="space-y-4 pt-1">
              <SegmentedControl label="Type" options={TYPE_OPTIONS} value={item.type} onChange={(value) => choose({ type: value })} className="grid w-full" segmentClassName="min-h-11 px-2 text-subhead" />

              <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
                {isEvent && (
                  <Field id={id("end-date")} label="End date">
                    <input id={id("end-date")} type="date" min={item.dueDate || undefined} value={item.endDate ?? ""} onChange={(event) => choose({ endDate: event.target.value })} className="mobile-sheet-field" />
                  </Field>
                )}
                <Field id={id("end-time")} label="End time">
                  <input id={id("end-time")} type="time" value={item.endTime ?? ""} onChange={(event) => choose({ endTime: event.target.value })} className="mobile-sheet-field" />
                </Field>
              </div>

              <Field id={id("repeat")} label="Repeat">
                {/* The same drawn chevron as the edit sheet's selects */}
                <div className="relative">
                  <select id={id("repeat")} value={item.repeat} onChange={(event) => choose({ repeat: event.target.value })} className="mobile-sheet-field appearance-none truncate pr-10!">
                    {REPEAT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400">
                    <path d="M5 6.5l3 3 3-3" />
                  </svg>
                </div>
              </Field>

              {item.repeat === "weekly" && (
                <div>
                  <p id={id("days")} className="mb-1.5 text-subhead font-medium text-slate-500">Repeats on</p>
                  {/* Two rows on the narrowest phones, where seven 44px days don't fit in one */}
                  <div role="group" aria-labelledby={id("days")} className="grid grid-cols-4 justify-items-center gap-y-2 min-[360px]:flex min-[360px]:justify-between">
                    {DAYS.map((day, index) => {
                      const on = selectedDays.includes(day);
                      return (
                        <button key={day} type="button" aria-pressed={on} aria-label={dayName(index, "long")} onClick={() => toggleDay(day)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-semibold ${on ? "bg-[var(--tint)] text-white" : "bg-slate-100 text-slate-600"}`}>
                          {dayName(index, "narrow")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {item.repeat !== "none" && (
                <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
                  <Field id={id("until")} label="Repeat until">
                    <input id={id("until")} type="date" min={item.dueDate || undefined} value={item.repeatUntil ?? ""} onChange={(event) => choose({ repeatUntil: event.target.value })} className="mobile-sheet-field" />
                  </Field>
                  <Field id={id("count")} label={`Stop after (${REPEAT_UNITS[item.repeat]})`}>
                    <input id={id("count")} type="number" min="1" inputMode="numeric" value={item.repeatCount ?? ""} onChange={(event) => choose({ repeatCount: event.target.value })} className="mobile-sheet-field" />
                  </Field>
                </div>
              )}

              <Field id={id("notes")} label="Notes">
                <textarea id={id("notes")} rows={2} value={choices.notes ?? item.description ?? ""} onChange={(event) => choose({ notes: event.target.value })} placeholder="Optional" className="mobile-sheet-field resize-none leading-snug" />
              </Field>
            </div>
          </Collapsible>

          <div className="mobile-sheet-footer">
            <button type="submit" disabled={!item.title} className="mobile-add-submit">Add</button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
