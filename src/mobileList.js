import { completionTimestamps, expandRange, isDueSoon, isOverdue, isRepeating, parseDateKey } from "./occurrences";
import { formatDate, toDateKey } from "./dates";
import { addDays } from "./planner";

export const SECTION_LABELS = { overdue: "Overdue", today: "Today", tomorrow: "Tomorrow", week: "This week", later: "Later", none: "No date", past: "Past", done: "Done" };
const SECTION_ORDER = Object.keys(SECTION_LABELS);
const NO_CATEGORY = { id: "none", name: "No category", color: "#94a3b8" };

const isListed = (item) => ["task", "milestone"].includes(item.type ?? "task");

// Soonest first and undated last; on one day by start time (untimed last), then urgent first
function compareByDate(a, b) {
  const byDate = (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
  if (byDate) return byDate;
  const byTime = (a.startTime || "99").localeCompare(b.startTime || "99");
  if (byTime) return byTime;
  return (b.priority === "urgent") - (a.priority === "urgent");
}

const finishedAt = (item) => completionTimestamps(item).sort().at(-1) ?? item.completedAt ?? "";

// What the phone's list shows: tasks and milestones (events live on the calendar), by date.
// `due` is null, "soon" or "overdue".
export function visibleMobileTasks(tasks, { courseId = "all", showCompleted = false, due = null, now = new Date() } = {}) {
  return tasks
    .filter((task) => (
      (showCompleted || !task.completed) &&
      isListed(task) &&
      (courseId === "all" || task.courseId === courseId) &&
      (!due || (due === "soon" ? isDueSoon(task, now) : isOverdue(task, now)))
    ))
    .sort(compareByDate);
}

// Which date section an item belongs in. Local date keys compare as plain strings, so no date is
// ever parsed as UTC and shifted a day.
export function sectionOf(item, now = new Date()) {
  const today = toDateKey(now);
  if (item.type === "event") {
    const last = item.repeat && item.repeat !== "none" ? item.dueDate : item.endDate || item.dueDate;
    if (!item.dueDate) return "none";
    if (last < today) return "past";
  } else {
    if (item.completed) return "done";
    if (!item.dueDate) return "none";
    if (isOverdue(item, now)) return "overdue";
  }
  if (item.dueDate <= today) return "today";
  if (item.dueDate === addDays(today, 1)) return "tomorrow";
  return item.dueDate <= addDays(today, 7) ? "week" : "later";
}

// Items in the order given, with each milestone's tasks gathered into one block where the first of
// them stands. `joins` says which tasks go into a card. A listed milestone with a card becomes its
// header instead of a row of its own.
function milestoneBlocks(items, milestones, joins = () => true) {
  const milestoneById = Object.fromEntries(milestones.map((milestone) => [milestone.id, milestone]));
  const inCard = (task) => task.type !== "milestone" && Boolean(milestoneById[task.milestoneId]) && joins(task);
  const headed = new Set(items.filter(inCard).map((task) => task.milestoneId));
  const byMilestone = new Map();
  const blocks = [];
  for (const task of items) {
    if (task.type === "milestone" && headed.has(task.id)) continue;
    if (!inCard(task)) {
      blocks.push({ key: task.id, task });
      continue;
    }
    let block = byMilestone.get(task.milestoneId);
    if (!block) {
      block = { key: `milestone:${task.milestoneId}`, milestone: milestoneById[task.milestoneId], tasks: [] };
      byMilestone.set(task.milestoneId, block);
      blocks.push(block);
    }
    block.tasks.push(task);
  }
  return blocks;
}

const tasksOf = (block) => block.tasks ?? [block.task];

// The sections that have something in them, in reading order. Nothing is left out: however far off
// a task is, it lands in Later. A milestone's open tasks stay together in its card, which goes where
// the earliest of them belongs, as the list on a computer orders it; finished ones go to Done.
export function groupByDate(items, now = new Date(), milestones = []) {
  const bySection = {};
  const blocks = milestoneBlocks([...items].sort(compareByDate), milestones, (task) => !task.completed);
  for (const block of blocks) (bySection[sectionOf(tasksOf(block)[0], now)] ??= []).push(block);
  bySection.done?.sort((a, b) => finishedAt(b.task).localeCompare(finishedAt(a.task)));
  bySection.past?.sort((a, b) => compareByDate(b.task, a.task));
  return SECTION_ORDER.filter((id) => bySection[id]).map((id) => ({
    id,
    label: SECTION_LABELS[id],
    blocks: bySection[id],
    items: bySection[id].flatMap(tasksOf),
  }));
}

// A repeating event is found on its next date, not the one it started on
function nextEvent(event, now) {
  if (!isRepeating(event)) return event;
  const first = parseDateKey(toDateKey(now));
  const last = new Date(first.getFullYear() + 1, first.getMonth() + 2, first.getDate());
  const next = Object.keys(expandRange([event], first, last)).sort()[0];
  return next ? { ...event, dueDate: next, occurrenceDate: next } : { ...event, repeat: "none" };
}

// Search looks through everything (events and finished items too), whatever the list is filtered to
export function searchItems(items, query, now = new Date()) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const found = items
    .filter((item) => `${item.title} ${item.description ?? ""}`.toLowerCase().includes(needle))
    .map((item) => (item.type === "event" ? nextEvent(item, now) : item));
  return groupByDate(found, now);
}

// What a row under a date heading still has to say about when: the time, or the date where the
// heading covers more than one. A row in a milestone's card ("card") has no heading to lean on, so it
// always says its day. `time` is the row's formatted start and end, if it has one.
export function whenLabel(item, section, time, now = new Date()) {
  const { dueDate, endDate } = item;
  const inCard = section === "card";
  if (inCard && item.completed) return null;
  if (inCard && !dueDate) return { text: "No date" };
  if (!dueDate || section === "done") return null;
  const today = toDateKey(now);
  const format = (key, options) => formatDate(parseDateKey(key), options);
  const year = dueDate.slice(0, 4) !== today.slice(0, 4) && Math.abs(parseDateKey(dueDate) - now) > 300 * 86400000;
  const date = format(dueDate, { month: "short", day: "numeric", ...(year && { year: "numeric" }) });
  const join = (...parts) => parts.filter(Boolean).join(" ") || null;

  if (inCard) {
    if (isOverdue(item, now)) return { text: join("Overdue", dueDate === today && time), tone: "danger" };
    const day = dueDate === today ? "Today"
      : dueDate === addDays(today, 1) ? "Tomorrow"
      : dueDate <= addDays(today, 7) ? format(dueDate, { weekday: "short" }) : date;
    return { text: join(day, time) };
  }

  if (item.type === "event" && endDate && endDate > dueDate && !isRepeating(item)) {
    return { text: join(`${date} – ${format(endDate, { month: "short", day: "numeric" })}`, time) };
  }
  if (section === "overdue") {
    const day = dueDate === today ? "Today" : dueDate === addDays(today, -1) ? "Yesterday" : date;
    return { text: join(day, dueDate === today && time), tone: "danger" };
  }
  if (section === "today" || section === "tomorrow") return time ? { text: time } : null;
  return { text: join(section === "week" ? format(dueDate, { weekday: "short" }) : date, time) };
}

// Grouped by category, each list by date. A milestone's tasks share one card headed by the
// milestone, so a project reads as a single block.
export function groupByCategory(courses, visible, milestones) {
  const known = new Set(courses.map((course) => course.id));
  return [...courses, NO_CATEGORY]
    .map((course) => {
      const tasks = visible.filter((task) => (course === NO_CATEGORY ? !known.has(task.courseId) : task.courseId === course.id));
      return { course, tasks, blocks: milestoneBlocks(tasks, milestones) };
    })
    .filter((group) => group.tasks.length > 0);
}
