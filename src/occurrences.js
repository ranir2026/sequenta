import { toDateKey } from "./dates";

export const REPEAT_OPTIONS = [
  { value: "none", label: "Doesn't repeat" },
  { value: "daily", label: "Repeats daily" },
  { value: "weekly", label: "Repeats weekly" },
  { value: "monthly", label: "Repeats monthly" },
];

const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

// Parses a "YYYY-MM-DD" string as a local date (avoids the day-shift that
// `new Date("YYYY-MM-DD")` causes by parsing it as UTC).
export function parseDateKey(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Exact deadline for a task: its start time on the due date, or end of that day if untimed.
export function getDueMoment(todo) {
  const due = parseDateKey(todo.dueDate);
  if (todo.startTime) {
    const [hours, minutes] = todo.startTime.split(":").map(Number);
    due.setHours(hours, minutes, 0, 0);
  } else {
    due.setHours(23, 59, 59, 999);
  }
  return due;
}

export function isOverdue(todo, now = new Date()) {
  if (todo.completed || todo.type === "event" || !todo.dueDate) return false;
  return getDueMoment(todo) < now;
}

// "Due soon": open, dated, not an event, and due within the next 48 hours. The stats card counts
// these and the list's due filter shows them, so a count and the list it opens always agree.
export function isDueSoon(todo, now = new Date()) {
  if (todo.completed || todo.type === "event" || !todo.dueDate) return false;
  const hoursUntil = (getDueMoment(todo) - now) / 36e5;
  return hoursUntil >= 0 && hoursUntil <= 48;
}

// Which repeat of a series a day falls in, counting from 0. Days for daily, weeks for weekly and
// months otherwise, so it never goes down as the days go on.
function repeatIndex(item, due, cursor) {
  // Both are local midnights, so rounding counts calendar days even across a 23- or 25-hour day
  const dayDifference = Math.round((cursor - due) / 86400000);
  if (item.repeat === "daily") return dayDifference;
  if (item.repeat === "weekly") return Math.floor(dayDifference / 7);
  return (cursor.getFullYear() - due.getFullYear()) * 12 + cursor.getMonth() - due.getMonth();
}

// `key` is the cursor's date key, and `until` the parsed repeatUntil, both worked out once by the caller
function matchesRepeat(item, due, cursor, key, until) {
  if (item.skipDates?.includes(key)) return false;
  if (item.repeat !== "none") {
    if (cursor < due) return false;
    if (until && cursor > until) return false;

    if (item.repeatCount && repeatIndex(item, due, cursor) >= Number(item.repeatCount)) return false;

    if (item.repeat === "daily") return true;
    if (item.repeat === "weekly") {
      // No days picked: the due date's weekday
      const repeatDays = item.repeatDays?.length ? item.repeatDays : [DOW[due.getDay()]];
      return repeatDays.includes(DOW[cursor.getDay()]);
    }
    return cursor.getDate() === due.getDate();
  }

  if (item.type === "event" && item.endDate) {
    const end = parseDateKey(item.endDate);
    return cursor >= due && cursor <= end;
  }
  return key === toDateKey(due);
}

// The index of the first of `days` (in order) that isn't before `date`
function firstDayFrom(days, date) {
  let low = 0;
  let high = days.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (days[middle].date < date) low = middle + 1;
    else high = middle;
  }
  return low;
}

// Expands items (tasks/events) into per-day occurrences within [startDate, endDate] (inclusive),
// accounting for recurrence. Returns a map of dateKey -> items (with an `occurrenceDate` field).
// An item that doesn't repeat goes straight to its day or days, and only a repeating one is tried
// against the days from its start on: a calendar asks this of every item on every tap.
export function expandRange(items, startDate, endDate) {
  const cursor = new Date(startDate);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  const days = [];
  const indexByKey = new Map();
  while (cursor <= end) {
    const key = toDateKey(cursor);
    indexByKey.set(key, days.length);
    days.push({ key, date: new Date(cursor), items: null });
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!days.length) return {};

  for (const item of items) {
    if (!item.dueDate) continue;
    const due = parseDateKey(item.dueDate);
    const repeats = item.repeat !== "none";
    const spans = !repeats && item.type === "event" && item.endDate;
    // One day that doesn't repeat is looked up rather than searched for
    let index = repeats || spans ? firstDayFrom(days, due) : indexByKey.get(toDateKey(due)) ?? days.length;
    const until = repeats && item.repeatUntil ? parseDateKey(item.repeatUntil) : null;
    const last = spans ? parseDateKey(item.endDate) : until;
    for (; index < days.length; index++) {
      const day = days[index];
      if (last && day.date > last) break;
      if (matchesRepeat(item, due, day.date, day.key, until)) {
        const occurrence = { ...item, occurrenceDate: day.key };
        if (isRepeating(item)) occurrence.completed = isOccurrenceCompleted(item, day.key);
        (day.items ??= []).push(occurrence);
      }
      if (!repeats && !spans) break;
    }
  }

  const map = {};
  for (const day of days) if (day.items) map[day.key] = day.items;
  return map;
}

const MAX_LOOKAHEAD_DAYS = 3 * 366;

export function isRepeating(item) {
  return Boolean(item.dueDate) && (item.repeat ?? "none") !== "none";
}

// Map of occurrence dateKey -> ISO completion timestamp for a repeating item.
export function completionMap(item) {
  if (item.completions) return item.completions;
  // Legacy: before per-occurrence tracking, checking off a repeating task marked the whole
  // series completed. Treat that as having completed only the first occurrence.
  return item.completed ? { [item.dueDate]: item.completedAt ?? null } : {};
}

export function isOccurrenceCompleted(item, dateKey) {
  return isRepeating(item) ? dateKey in completionMap(item) : Boolean(item.completed);
}

// ISO timestamps of every completion of this item (one per checked-off occurrence for repeating tasks).
export function completionTimestamps(item) {
  if (isRepeating(item)) return Object.values(completionMap(item)).filter(Boolean);
  return item.completed && item.completedAt ? [item.completedAt] : [];
}

// First occurrence after the most recently completed one, or null once the series has ended.
export function currentOccurrence(item) {
  const due = parseDateKey(item.dueDate);
  const lastDone = Object.keys(completionMap(item)).sort().at(-1);
  const cursor = lastDone ? parseDateKey(lastDone) : new Date(due);
  if (lastDone) cursor.setDate(cursor.getDate() + 1);
  const until = item.repeatUntil ? parseDateKey(item.repeatUntil) : null;
  for (let i = 0; i < MAX_LOOKAHEAD_DAYS; i++) {
    if (until && cursor > until) return null;
    // A series that has used up its count has no later day to find
    if (item.repeat !== "none" && item.repeatCount && cursor >= due && repeatIndex(item, due, cursor) >= Number(item.repeatCount)) return null;
    const key = toDateKey(cursor);
    if (matchesRepeat(item, due, cursor, key, until)) return key;
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}

// A repeating task is presented as its current occurrence; it only reads as completed once
// every occurrence is done.
export function resolveTask(item) {
  if (!isRepeating(item)) return item;
  const next = currentOccurrence(item);
  return next
    ? { ...item, dueDate: next, occurrenceDate: next, completed: false, completedAt: null }
    : { ...item, completed: true };
}

// Toggles one occurrence of a repeating item (the current one when no date is given).
export function toggleOccurrence(item, dateKey, now = new Date()) {
  const completions = { ...completionMap(item) };
  const key = dateKey ?? currentOccurrence(item);
  if (key && !(key in completions)) completions[key] = now.toISOString();
  else delete completions[key ?? Object.keys(completions).sort().at(-1)];
  return { ...item, completions, completed: false, completedAt: null };
}
