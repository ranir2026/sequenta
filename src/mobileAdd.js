import { parseQuickAdd } from "./quickAdd";

// The phone's add sheet: one field that reads typed words, and buttons for the same things. These are
// the rules for putting the two together.
//
// `choices` holds only what was set with a button or a field. A key that's there wins over the typed
// word, even when its value is empty (cleared), so typing on never undoes or brings back a choice. A
// key that isn't there follows the typing.
export function mergeAdd(text, choices, courses, defaultDate = null) {
  const typed = parseQuickAdd(text, courses);
  const chosen = (key, fallback) => (key in choices ? choices[key] : fallback);

  // Neither tk nor ev is needed here: it's a task unless the words or the Type control say otherwise
  const type = chosen("type", typed.typeExplicit ? typed.type : "task");
  const dueDate = chosen("date", typed.dueDate ?? defaultDate) || null;
  // Several typed days only stand while the date is still the typed one
  const fromWords = !("date" in choices) && Boolean(typed.dueDate);
  const endDate = type === "event" ? chosen("endDate", null) || null : null;
  const dueDates = fromWords && !endDate ? typed.dueDates : dueDate ? [dueDate] : [];
  const startTime = chosen("time", typed.startTime) || null;
  // A typed range's end belongs to its typed start
  const endTime = chosen("endTime", "time" in choices ? null : typed.endTime) || null;
  const repeat = chosen("repeat", typed.repeat);
  const repeatDays = repeat === "weekly" ? chosen("repeatDays", fromWords ? typed.repeatDays : []) : [];
  const courseId = chosen("courseId", typed.courseId) || null;

  return {
    type,
    title: typed.title,
    courseId: courses.some((course) => course.id === courseId) ? courseId : null,
    dueDate,
    endDate,
    startTime,
    endTime,
    priority: chosen("urgent", typed.priority === "urgent") ? "urgent" : "normal",
    description: chosen("notes", typed.description ?? "").trim() || null,
    repeat,
    repeatDays,
    repeatUntil: repeat !== "none" ? chosen("repeatUntil", "") || null : null,
    repeatCount: repeat !== "none" ? chosen("repeatCount", "") || null : null,
    dueDates,
  };
}

// Categories that fit an "@" being typed at the end of the text. It reads the "@" the way quickAdd.js
// does: it starts a word, so an email address offers nothing, and names may contain spaces.
export function mentionSuggestions(text, courses) {
  const mention = text.match(/(?<!\S)@([^@]*)$/);
  if (!mention) return [];
  const query = mention[1].toLowerCase().replace(/\s+/g, " ");
  return courses
    .filter((course) => course.name.toLowerCase().startsWith(query) && course.name.toLowerCase() !== query.trimEnd())
    .slice(0, 8)
    .map((course) => ({ course, text: `${text.slice(0, mention.index)}@${course.name} ` }));
}
