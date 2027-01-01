import { whenLabel } from "./mobileList";

const REPEAT_WORDS = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

function Glyph({ children }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

// The one quiet line under a phone row's title. It truncates rather than wraps, and leaves out what
// its heading already says. `section` is the date heading the row sits under, or "card" inside a
// milestone's card; without one (category view, the editor's preview) `due` is the row's own due
// text. `milestone` is named where the row has one and isn't in its card (search, Done).
export default function MobileRowDetails({ todo, course, project, section, due, time, hideCourse, milestone }) {
  const isEvent = todo.type === "event";
  const isMilestone = todo.type === "milestone";
  const when = section
    ? whenLabel(todo, section, time)
    : todo.completed ? null : {
      text: [due?.text, time].filter(Boolean).join(" "),
      tone: due?.text === "Overdue" ? "danger" : due?.text.startsWith("Due") ? "soon" : undefined,
    };
  const category = course && !hideCourse && !(isMilestone && project);
  const repeat = REPEAT_WORDS[todo.repeat];
  const progress = isMilestone && todo.progress;
  const urgent = todo.priority === "urgent" && !todo.completed;
  if (!(isEvent || isMilestone || when?.text || urgent || milestone || category || project || repeat || todo.description)) return null;

  return (
    <span className="task-meta">
      {isEvent && <span className="task-meta-item">Event</span>}
      {isMilestone && <span className="sr-only">Milestone </span>}
      {when?.text && <span className={`task-meta-item ${when.tone ? `task-meta-${when.tone}` : ""}`}>{when.text}</span>}
      {urgent && <span className="task-meta-item task-meta-urgent"><Glyph><path d="M4 14V2.5h8L10 5.75 12 9H4" /></Glyph>Urgent</span>}
      {milestone && <span className="task-meta-item"><Glyph><path d="M8 2.5 13.5 8 8 13.5 2.5 8Z" /></Glyph><span className="sr-only">Milestone </span>{milestone.title}</span>}
      {category && <span className="task-meta-item"><i style={{ backgroundColor: course.color }} />{course.name}</span>}
      {project && <span className="task-meta-item">{project.name}</span>}
      {progress && <span className="task-meta-item">{progress.total ? `${progress.done} of ${progress.total}` : "No tasks"}</span>}
      {repeat && <span className="task-meta-item"><Glyph><path d="M3 7.5v-1A2.5 2.5 0 0 1 5.5 4H13M11 2l2 2-2 2M13 8.5v1a2.5 2.5 0 0 1-2.5 2.5H3M5 14l-2-2 2-2" /></Glyph>{repeat}</span>}
      {todo.description && <span className="task-meta-item" title="Has notes"><Glyph><path d="M3.5 4h9M3.5 8h9M3.5 12h5" /></Glyph><span className="sr-only">Has notes</span></span>}
    </span>
  );
}
