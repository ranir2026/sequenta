// Which days the calendar shows and what is on them. Dates here are local midnights and days are
// "YYYY-MM-DD" keys, so nothing shifts with the time zone or the clock change.
import { formatDate, toDateKey } from "./dates";
import { getCourseColor } from "./courseColors";
import { expandRange } from "./occurrences";

export { toDateKey };

export function startOfWeek(d) {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - date.getDay());
  return date;
}

// The month's days in weeks from Sunday, with null before the 1st and after the last
export function monthCells(cursor) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const list = [];
  for (let i = 0; i < startOffset; i++) list.push(null);
  for (let day = 1; day <= daysInMonth; day++) list.push(new Date(year, month, day));
  while (list.length % 7 !== 0) list.push(null);
  return list;
}

// The day selected after moving `delta` months: today in the current month, otherwise the same day
// number, or the month's last day when it is shorter (Jan 31 goes to Feb 28)
export function shiftMonth(date, delta, today) {
  const year = date.getFullYear();
  const month = date.getMonth() + delta;
  const first = new Date(year, month, 1);
  if (first.getFullYear() === today.getFullYear() && first.getMonth() === today.getMonth()) {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  }
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(date.getDate(), last));
}

// Untimed items lead, milestones first among them, then the day in order
function compareItems(a, b) {
  const timeA = a.startTime ?? "";
  const timeB = b.startTime ?? "";
  if (timeA !== timeB) return timeA < timeB ? -1 : 1;
  return Number(b.type === "milestone") - Number(a.type === "milestone");
}

// Everything on each day from `first` to `last`: tasks on the day they're due, events on every day
// they cover, and milestones
export function itemsByDay(todos, first, last) {
  const map = expandRange(todos, first, last);
  for (const items of Object.values(map)) items.sort(compareItems);
  return map;
}

// Up to three dots for a day's cell, in category colors. Open items come first, so finished work
// never hides what is still to do.
export function dayDots(items, courseMap) {
  return [...items]
    .sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)))
    .slice(0, 3)
    .map((item) => ({ id: item.id, color: getCourseColor(courseMap[item.courseId]), done: Boolean(item.completed) }));
}

function clock(time) {
  const [h, m] = time.split(":").map(Number);
  return formatDate(new Date(2000, 0, 1, h, m), { hour: "numeric", minute: "2-digit" });
}

// What the list says beside an item on one of its days: a time, and sometimes a second, quieter one
export function timeLabel(item, dateKey) {
  const spans = item.type === "event" && item.endDate && item.endDate !== item.dueDate && (item.repeat ?? "none") === "none";
  if (spans && dateKey !== item.dueDate) {
    return dateKey === item.endDate && item.endTime ? { main: clock(item.endTime), sub: "Ends" } : { main: "All day" };
  }
  if (!item.startTime) return { main: !item.type || item.type === "task" ? "Due" : "All day" };
  return { main: clock(item.startTime), sub: item.endTime && !spans ? clock(item.endTime) : null };
}

// The phone header's title, short enough for a 320px screen. The year shows only when it isn't
// this one.
export function calendarTitle(mode, cursor, today) {
  const otherYear = cursor.getFullYear() !== today.getFullYear();
  if (mode === "month") {
    return formatDate(cursor, otherYear ? { month: "short", year: "numeric" } : { month: "long" });
  }
  if (mode === "day") {
    return formatDate(cursor, { month: "short", day: "numeric", ...(otherYear ? { year: "numeric" } : { weekday: "short" }) });
  }
  const start = startOfWeek(cursor);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const from = formatDate(start, { month: "short", day: "numeric" });
  const to = formatDate(end, start.getMonth() === end.getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" });
  return `${from}–${to}`;
}

// Whether the Today button would change nothing
export function showsToday(mode, cursor, today) {
  if (mode === "week") return toDateKey(startOfWeek(cursor)) === toDateKey(startOfWeek(today));
  return toDateKey(cursor) === toDateKey(today);
}
