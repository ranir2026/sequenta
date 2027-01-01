import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toDateKey } from "./dates";
import { completionTimestamps } from "./occurrences";

const WEEKS = 13;
// Where the grid fills its width (`fit`), days stay about this big and the number of weeks follows
const CELL = 13.5;
const GAP = 3;
// Made once: setting up a formatter is the slow part of formatting a date, and the grid has 91 of them
const DAY_TITLE = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

// A shade for each task finished that day, up to 9 or more (heat-0 to heat-9 in index.css)
const MAX_LEVEL = 9;
function levelClass(count) {
  return `heat-${Math.max(0, Math.min(count, MAX_LEVEL))}`;
}
// The legend samples the ramp rather than showing all nine
const LEGEND_LEVELS = [0, 1, 3, 6, 9];

// Tasks finished per day, and the last `weekCount` weeks as columns of days
function heatmap(todos, todayKey, weekCount) {
  const [year, month, day] = todayKey.split("-").map(Number);
  const today = new Date(year, month - 1, day);

  const countsByDay = {};
  for (const t of todos) {
    // Milestones complete with their tasks, which are already counted
    if (t.type === "event" || t.type === "milestone") continue;
    for (const completedAt of completionTimestamps(t)) {
      const key = toDateKey(new Date(completedAt));
      countsByDay[key] = (countsByDay[key] || 0) + 1;
    }
  }

  const start = new Date(today);
  start.setDate(start.getDate() - today.getDay() - (weekCount - 1) * 7);

  const weeks = [];
  const cursor = new Date(start);
  for (let w = 0; w < weekCount; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      days.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(days);
  }
  return { today, countsByDay, weeks };
}

// `fit` (the phone): as many weeks as fill the width with square days, instead of a set 13
function useWeekCount(fit) {
  const gridRef = useRef(null);
  const [weekCount, setWeekCount] = useState(fit ? 20 : WEEKS);
  useLayoutEffect(() => {
    if (!fit) return undefined;
    const grid = gridRef.current;
    // A hidden tab has no width; it's measured once it shows
    const measure = () => grid.clientWidth && setWeekCount(Math.round((grid.clientWidth + GAP) / (CELL + GAP)));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [fit]);
  return [gridRef, weekCount];
}

export default function ActivityHeatmap({ todos, fit = false }) {
  const [gridRef, weekCount] = useWeekCount(fit);
  // The app re-renders often (syncing, the clock): only new tasks or a new day change the grid
  const todayKey = toDateKey(new Date());
  const { today, countsByDay, weeks } = useMemo(() => heatmap(todos, todayKey, weekCount), [todos, todayKey, weekCount]);

  return (
    <div className="activity-heatmap rounded-card border border-slate-200 bg-white p-3 shadow-sm">
      <p className="mb-2 text-xs font-semibold text-slate-700">Activity</p>
      {Object.keys(countsByDay).length === 0 && <p className="mb-2 text-caption text-slate-400">Finished tasks show up here</p>}
      <div ref={gridRef} className="heatmap-mobile-grid" aria-label="Activity heatmap">
        {Array.from({ length: 7 }, (_, dayIndex) => (
          <div key={dayIndex} className="heatmap-mobile-row" style={fit ? { gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))` } : undefined}>
            {weeks.map((week, weekIndex) => {
              const date = week[dayIndex];
              const key = toDateKey(date);
              const isFuture = date > today;
              const count = countsByDay[key] || 0;
              return <div key={weekIndex} title={`${DAY_TITLE.format(date)}: ${count} completed`} className={`heatmap-mobile-cell ${isFuture ? "heatmap-future" : levelClass(count)}`} />;
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-caption text-slate-400">
        <span>Less</span>
        {LEGEND_LEVELS.map((level) => <div key={level} className={`heatmap-legend-cell ${levelClass(level)}`} />)}
        <span>More</span>
      </div>
    </div>
  );
}
