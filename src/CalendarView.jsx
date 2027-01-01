import { formatDate } from "./dates";
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import SegmentedControl from "./SegmentedControl";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { expandRange, parseDateKey } from "./occurrences";
import { courseChipStyle } from "./courseColors";
import { monthCells, shiftMonth, startOfWeek, toDateKey } from "./calendarDays";
import MobileMonth from "./MobileMonth";

const HOUR_HEIGHT = 44;

function timeToMinutes(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function formatHour(hour) {
  const d = new Date(2000, 0, 1, hour);
  return formatDate(d, { hour: "numeric" });
}

function chipClass(t) {
  if (t.completed) return "bg-slate-100 text-slate-500 line-through";
  return "";
}

// Milestones carry a diamond so they read as deadlines rather than work items
function chipTitle(t) {
  return t.type === "milestone" ? `◆ ${t.title}` : t.title;
}

function weekDays(cursor) {
  const start = startOfWeek(cursor);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });
}

function isMultiDayEvent(item) {
  return item.type === "event" && item.dueDate && item.endDate && item.endDate !== item.dueDate;
}

function dateValue(date) {
  return date.getTime();
}

function getMultiDaySegments(items, dates) {
  const rangeStart = dates[0];
  const rangeEnd = dates[dates.length - 1];
  return items
    .filter(isMultiDayEvent)
    .map((item) => {
      const start = parseDateKey(item.dueDate);
      const end = parseDateKey(item.endDate);
      const visibleStart = dateValue(start) > dateValue(rangeStart) ? start : rangeStart;
      const visibleEnd = dateValue(end) < dateValue(rangeEnd) ? end : rangeEnd;
      if (dateValue(visibleStart) > dateValue(visibleEnd)) return null;
      return { item, start: visibleStart, end: visibleEnd };
    })
    .filter(Boolean);
}

// Give overlapping bars their own visual lane so a week-long event remains one
// uninterrupted bar instead of being obscured by another range.
function withLanes(segments) {
  const laneEnds = [];
  return segments
    .sort((a, b) => dateValue(a.start) - dateValue(b.start) || dateValue(b.end) - dateValue(a.end))
    .map((segment) => {
      let lane = laneEnds.findIndex((end) => dateValue(end) < dateValue(segment.start));
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(segment.end);
      } else {
        laneEnds[lane] = segment.end;
      }
      return { ...segment, lane };
    });
}

const MODE_DEPTH = { month: 0, week: 1, day: 2 };

// toolbarStart: something to lead the desktop toolbar with (the dashboard's list/calendar switch).
// compact is the phone, which draws its own header (MobileCalendar) and hears the day on screen
// through onCursorChange.
const CalendarView = forwardRef(function CalendarView({ todos, courseMap, mode, compact = false, onModeChange, onEdit, onQuickAdd, onCursorChange, toolbarStart }, ref) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [now, setNow] = useState(new Date());
  const [pageDirection, setPageDirection] = useState(0);
  // Changing view is a change of zoom, not of page: deeper views (month → week → day) zoom in,
  // shallower ones zoom out.
  const [shownMode, setShownMode] = useState(mode);
  const [zoom, setZoom] = useState(0);
  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  if (mode !== shownMode) {
    setShownMode(mode);
    setZoom(Math.sign(MODE_DEPTH[mode] - MODE_DEPTH[shownMode]));
  }

  function moveCursor(delta) {
    setZoom(0);
    setPageDirection(Math.sign(delta));
    setCursor((current) => {
      if (compact && mode === "month") return shiftMonth(current, delta, new Date());
      const next = new Date(current);
      if (mode === "month") next.setMonth(next.getMonth() + delta);
      else if (mode === "week") next.setDate(next.getDate() + delta * 7);
      else next.setDate(next.getDate() + delta);
      return next;
    });
  }

  useImperativeHandle(ref, () => ({
    shift: moveCursor,
    today: goToToday,
  }));

  useLayoutEffect(() => {
    onCursorChange?.(cursor);
  }, [cursor, onCursorChange]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  // The first day of what's on screen. Everything below is worked out from it, so picking another day
  // in the same month (or week) redoes none of it.
  const anchor = toDateKey(mode === "month" ? new Date(cursor.getFullYear(), cursor.getMonth(), 1) : mode === "week" ? startOfWeek(cursor) : cursor);
  // The phone's month works out its own days (MobileMonth)
  const ownsMonth = !(compact && mode === "month");
  const cells = useMemo(() => (mode === "month" && ownsMonth ? monthCells(parseDateKey(anchor)) : null), [anchor, mode, ownsMonth]);
  const days = useMemo(() => (mode === "week" ? weekDays(parseDateKey(anchor)) : mode === "day" ? [parseDateKey(anchor)] : null), [anchor, mode]);

  const occByDay = useMemo(() => {
    const shown = days ?? cells?.filter(Boolean);
    return shown ? expandRange(todos, shown[0], shown[shown.length - 1]) : {};
  }, [todos, days, cells]);

  // Only the desktop toolbar shows these: the phone has its own header
  const title = compact ? "" :
    mode === "month"
      ? formatDate(cursor, { month: "long", year: "numeric" })
      : mode === "week"
      ? (() => {
          const start = startOfWeek(cursor);
          const end = new Date(start);
          end.setDate(end.getDate() + 6);
          return `${formatDate(start, { month: "short", day: "numeric" })} – ${formatDate(end, { month: "short", day: "numeric", year: "numeric" })}`;
        })()
      : formatDate(cursor, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  // For a narrow card (the dashboard with the Today panel open), so the title stays on one line beside the view switch
  const shortTitle = compact ? "" :
    mode === "month"
      ? formatDate(cursor, { month: "short", year: "numeric" })
      : mode === "week"
      ? (() => {
          const start = startOfWeek(cursor);
          const end = new Date(start);
          end.setDate(end.getDate() + 6);
          return `${formatDate(start, { month: "short", day: "numeric" })} – ${formatDate(end, { month: "short", day: "numeric" })}`;
        })()
      : formatDate(cursor, { weekday: "short", month: "short", day: "numeric" });

  function handleTouchStart(event) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX.current;
    const verticalDelta = event.changedTouches[0]?.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    if (Math.abs(delta) >= 96 && Math.abs(delta) > Math.abs(verticalDelta) * 1.35) {
      moveCursor(delta < 0 ? 1 : -1);
    }
  }

  function goToToday() {
    const today = new Date(new Date().setHours(0, 0, 0, 0));
    setZoom(0);
    setPageDirection(Math.sign(today - cursor));
    setCursor(today);
  }

  const modeSwitch = <SegmentedControl label="Calendar view" className="inline-grid shrink-0" segmentClassName="px-3" options={["month", "week", "day"]} value={mode} onChange={onModeChange} />;

  // An empty calendar says what lands on it and how to put something there
  const nothingDated = !todos.some((todo) => todo.dueDate);
  const emptyNote = nothingDated && (
    <div role="note" className={`mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-course-100 bg-course-50 text-slate-700 ${compact ? "mx-4 mt-3 px-3.5 py-2.5 text-subhead" : "px-3 py-2 text-xs"}`}>
      <p className="min-w-0 flex-1 leading-snug">
        Anything with a date lands here: tasks on the day they're due, events at their time.
        {compact ? " Add one with the + button." : " In Month, hover a day and click + to add straight onto it."}
      </p>
      {!compact && mode !== "month" && (
        <button type="button" onClick={() => onModeChange("month")} className="shrink-0 font-semibold text-course-600 hover:text-course-700">Show month</button>
      )}
    </div>
  );

  const zoomClass = zoom > 0 ? "calendar-zoom-in" : zoom < 0 ? "calendar-zoom-out" : "";

  const page = (
    <div
      key={compact ? `${mode}:${anchor}` : undefined}
      className={`min-h-0 flex-1 ${compact ? zoomClass || "calendar-page-enter" : ""}`}
      style={compact ? { "--page-shift": `${pageDirection * 72}px`, transformOrigin: "50% 0" } : undefined}
    >
      {mode === "month" && (
        <MonthGrid cells={cells} todos={todos} occByDay={occByDay} courseMap={courseMap} onEdit={onEdit} onQuickAdd={onQuickAdd} />
      )}
      {mode !== "month" && <TimeGrid days={days} todos={todos} courseMap={courseMap} occByDay={occByDay} onEdit={onEdit} now={now} compact={compact} />}
    </div>
  );

  if (compact) {
    return (
      <div className="mobile-calendar-shell calendar-phone flex h-full flex-col">
        {mode === "month" ? (
          <div key="month" className={`calendar-phone-body ${zoomClass}`}>
            <MobileMonth cursor={cursor} todos={todos} courseMap={courseMap} onSelect={setCursor} onShift={moveCursor} onEdit={onEdit} />
          </div>
        ) : (
          <div className="calendar-phone-body" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            {emptyNote}
            {page}
          </div>
        )}
      </div>
    );
  }

  // Dashboard: the toolbar sits on the page above the card, laid out like the task list's, so the
  // list/calendar switch that leads it (toolbarStart) is in the same place in both views. Month /
  // Week / Day always stays on the first line, at the right. As the Today panel narrows the column,
  // the title shortens (and truncates before it would push anything over); once even the short one
  // doesn't fit, the arrows and title move to a line of their own below.
  const navButton = "grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700";
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        {toolbarStart}
        {/* Takes what's left of the line (basis 0, so it never wraps the line by itself), or all of the second */}
        <div className="flex flex-1 basis-0 items-center gap-2 @max-[33rem]:order-last @max-[33rem]:basis-full">
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => ref.current?.shift(-1)} className={navButton} aria-label="Previous"><ChevronLeftIcon className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={goToToday} className="h-7 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300">Today</button>
            <button type="button" onClick={() => ref.current?.shift(1)} className={navButton} aria-label="Next"><ChevronRightIcon className="h-3.5 w-3.5" /></button>
          </div>
          <h2 className="min-w-0 truncate px-1 text-sm font-semibold whitespace-nowrap text-slate-800" title={title}>
            <span className="@max-[39rem]:hidden">{title}</span>
            <span className="hidden @max-[39rem]:inline">{shortTitle}</span>
          </h2>
        </div>
        <div className="ml-auto shrink-0">{modeSwitch}</div>
      </div>
      <div className="mobile-calendar-shell flex min-h-0 flex-1 flex-col rounded-sheet border border-slate-200 bg-white p-4 shadow-sm" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        {emptyNote}
        {page}
      </div>
    </div>
  );
});

export default CalendarView;

function MonthGrid({ cells, todos, occByDay, courseMap, onEdit, onQuickAdd }) {
  const [addingKey, setAddingKey] = useState(null);
  const [draftTitle, setDraftTitle] = useState("");
  const rows = cells.length / 7;
  const todayKey = toDateKey(new Date());

  function submitQuickAdd(key) {
    if (draftTitle.trim()) onQuickAdd(draftTitle.trim(), key);
    setDraftTitle("");
    setAddingKey(null);
  }

  return (
    <div className="mobile-month-grid flex h-full flex-col">
      <div className="grid shrink-0 grid-cols-7 gap-1 text-center text-xs font-medium text-slate-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>

      <div className="month-rows mt-1 flex min-h-0 flex-1 flex-col gap-1">
        {Array.from({ length: rows }, (_, row) => {
          const week = cells.slice(row * 7, row * 7 + 7);
          const weekDates = week.filter(Boolean);
          const segments = withLanes(getMultiDaySegments(todos, [
            weekDates[0] ?? new Date(),
            weekDates[weekDates.length - 1] ?? new Date(),
          ]));
          return (
            <div key={row} className="mobile-month-row relative min-h-0 flex-1 overflow-hidden">
              <div className="grid h-full grid-cols-7 gap-1">
        {week.map((date, dayIndex) => {
          const i = row * 7 + dayIndex;
          if (!date) return <div key={i} />;
          const key = toDateKey(date);
          const dayItems = (occByDay[key] || []).filter((item) => !isMultiDayEvent(item));
          const visibleItems = dayItems.slice(0, 4);
          const hiddenItemCount = dayItems.length - visibleItems.length;
          const isToday = key === todayKey;
          const isAdding = addingKey === key;

          return (
            <div
              key={key}
              className={`mobile-month-day ${isToday ? "is-today" : ""} relative z-0 flex h-full min-h-0 flex-col overflow-hidden rounded-lg border p-1.5 pb-6 text-left align-top ${
                isToday ? "border-todo-400 bg-todo-50/40" : "border-slate-100"
              }`}
            >
              <button onClick={() => setAddingKey(isAdding ? null : key)} className="month-quick-add absolute right-1.5 top-1 rounded px-1 text-xs text-slate-400 hover:text-todo-600" aria-label="Quick add">
                +
              </button>
              <span className={`month-day-number absolute bottom-1 right-1.5 text-xs ${isToday ? "font-semibold text-todo-700" : "text-slate-500"}`}>{date.getDate()}</span>

              <div
                className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-hidden"
                style={segments.length ? { paddingTop: 24 + (Math.max(...segments.map((segment) => segment.lane), 0) + 1) * 20 } : undefined}
              >
                {visibleItems.map((t) => (
                  <button
                    key={t.id}
                    onClick={(event) => { event.stopPropagation(); onEdit(t); }}
                    className={`block w-full truncate rounded px-1 py-0.5 text-left text-caption ${chipClass(t)}`}
                    style={courseChipStyle(courseMap[t.courseId], t.completed)}
                    title={courseMap[t.courseId]?.name ? `${t.title} (${courseMap[t.courseId].name})` : t.title}
                    aria-label={t.title}
                  >
                    {chipTitle(t)}
                  </button>
                ))}
                {hiddenItemCount > 0 && <p className="px-1 text-[10px] text-slate-400">+{hiddenItemCount} more</p>}
              </div>

              {isAdding && (
                <input
                  autoFocus
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitQuickAdd(key);
                    if (e.key === "Escape") setAddingKey(null);
                  }}
                  onBlur={() => submitQuickAdd(key)}
                  placeholder="Task"
                  className="mt-1 w-full shrink-0 rounded border border-todo-300 px-1 py-0.5 text-caption outline-none"
                />
              )}
            </div>
          );
        })}
              </div>
              <div className="pointer-events-none absolute inset-0 grid grid-cols-7 gap-1">
                {segments.map(({ item, start, end, lane }) => {
                  const startIndex = week.findIndex((date) => date && toDateKey(date) === toDateKey(start));
                  const endIndex = week.findIndex((date) => date && toDateKey(date) === toDateKey(end));
                  return (
                    <button
                      key={`${item.id}-${toDateKey(start)}`}
                      onClick={() => onEdit(item)}
                      className={`pointer-events-auto z-10 mx-0.5 h-5 min-w-0 self-start overflow-hidden truncate rounded px-1 text-left text-caption shadow-sm ${chipClass(item)}`}
                      style={{ ...courseChipStyle(courseMap[item.courseId], item.completed), gridColumn: `${startIndex + 1} / ${endIndex + 2}`, gridRow: 1, transform: `translateY(${24 + lane * 20}px)` }}
                      title={item.title}
                      aria-label={item.title}
                    >
                      {item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ days, todos, courseMap, occByDay, onEdit, now, compact }) {
  const [fitted, setFitted] = useState(20);
  const hourHeight = compact ? fitted : HOUR_HEIGHT;
  const hoursRef = useRef(null);
  const todayKey = toDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const scrollAnchorRef = useRef(null);
  const containerRef = useRef(null);

  const colStyle = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };

  const hasAnyAllDay = days.some((day) =>
    (occByDay[toDateKey(day)] || []).some((t) => !t.startTime && !isMultiDayEvent(t))
  );

  // The phone stretches the hours to the space above the dock, and scrolls when 20px an hour won't fit
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!compact || !window.ResizeObserver) return undefined;
    const fit = () => {
      const space = container.clientHeight - hoursRef.current.offsetTop - parseFloat(getComputedStyle(container).paddingBottom);
      setFitted(Math.max(20, Math.floor(space / 24)));
    };
    const observer = new ResizeObserver(fit);
    // The rows above the hours change height with what is on the days shown
    observer.observe(container);
    observer.observe(hoursRef.current.previousElementSibling);
    return () => observer.disconnect();
  }, [compact, hasAnyAllDay]);

  useEffect(() => {
    // Only auto-scroll to the current time on desktop; mobile stays at the top
    if (compact || window.matchMedia?.("(max-width: 767px)").matches) return;
    if (scrollAnchorRef.current && containerRef.current) {
      scrollAnchorRef.current.scrollIntoView({ block: "center" });
    } else if (containerRef.current) {
      containerRef.current.scrollTop = Math.max(0, (9 / 24) * containerRef.current.scrollHeight - 100);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]?.toDateString()]);

  return (
    <div ref={containerRef} className={compact ? "calendar-time-scroll h-full overflow-auto" : "h-full overflow-auto"}>
      <div style={{ minWidth: compact ? 0 : days.length > 1 ? 640 : 320 }}>

        {/* ── Sticky day-name header ─────────────────────────────────────────
            Includes a blank gutter cell (w-14) so it stays flush with the
            hour-label column below without any padding tricks. */}
        <div className="sticky top-0 z-10 flex h-6 border-b border-slate-100 bg-white text-center text-xs font-medium">
          <div className="w-14 shrink-0" />
          <div className="grid min-w-0 flex-1" style={colStyle}>
            {days.map((day) => (
              <span key={toDateKey(day)} className="min-w-0 truncate text-slate-500">
                {formatDate(day, compact ? { weekday: "short" } : { weekday: "short", day: "numeric" })}
              </span>
            ))}
          </div>
        </div>

        {/* ── Multi-day event bar ────────────────────────────────────────────
            Also includes a gutter spacer so column widths stay aligned. */}
        <div className="flex border-b border-slate-100" style={{ minHeight: 28 }}>
          <div className="w-14 shrink-0" />
          <div className="grid min-w-0 flex-1 gap-0.5 p-1" style={colStyle}>
            {withLanes(getMultiDaySegments(todos, days)).map(({ item, start, end, lane }) => {
              const startIndex = days.findIndex((day) => toDateKey(day) === toDateKey(start));
              const endIndex = days.findIndex((day) => toDateKey(day) === toDateKey(end));
              return (
                <button
                  key={`${item.id}-${toDateKey(start)}`}
                  onClick={() => onEdit(item)}
                  className={`z-10 truncate rounded px-1 py-0.5 text-left text-caption shadow-sm ${chipClass(item)}`}
                  style={{ ...courseChipStyle(courseMap[item.courseId], item.completed), gridColumn: `${startIndex + 1} / ${endIndex + 2}`, gridRow: lane + 1 }}
                  title={item.title}
                >
                  {item.title}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── All-day items ──────────────────────────────────────────────────
            One shared sticky row so every day column's timed grid starts at
            the same Y — keeping the hour-label sidebar perfectly in sync. */}
        {hasAnyAllDay && (
          <div className="sticky top-6 z-10 flex border-b border-slate-100 bg-white">
            <div className="w-14 shrink-0" />
            <div className="grid min-w-0 flex-1" style={colStyle}>
              {days.map((day) => {
                const key = toDateKey(day);
                const allDayItems = (occByDay[key] || []).filter((t) => !t.startTime && !isMultiDayEvent(t));
                return (
                  <div key={key} className="space-y-0.5 border-l border-slate-100 p-1 first:border-l-0">
                    {allDayItems.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => onEdit(t)}
                        className={`block w-full truncate rounded px-1 py-0.5 text-left text-caption ${chipClass(t)}`}
                        style={courseChipStyle(courseMap[t.courseId], t.completed)}
                      >
                        {chipTitle(t)}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Timed grid ────────────────────────────────────────────────────
            The hour-label column lives HERE, directly beside the event rows.
            No padding offset needed — they're siblings at the same flex level,
            so row 0 of the hour labels always lines up with 12 AM in the grid. */}
        <div ref={hoursRef} className="flex">
          <div className="w-14 shrink-0 text-right text-[10px] text-slate-400">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} style={{ height: hourHeight }} className="pr-2">
                {formatHour(h)}
              </div>
            ))}
          </div>

          <div className="min-w-0 flex-1 flex">
            {days.map((day) => {
              const key = toDateKey(day);
              const dayItems = (occByDay[key] || []).filter((t) => t.startTime && !isMultiDayEvent(t));
              const isToday = key === todayKey;

              return (
                <div key={key} className="min-w-0 flex-1 border-l border-slate-100">
                  <div className="relative" style={{ height: hourHeight * 24 }}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <div key={h} className="border-b border-slate-50" style={{ height: hourHeight }} />
                    ))}

                    {dayItems.map((t) => {
                      const start = timeToMinutes(t.startTime);
                      const end = t.endTime ? timeToMinutes(t.endTime) : start + 30;
                      const top = (start / 60) * hourHeight;
                      const height = Math.max(((end - start) / 60) * hourHeight, 18);
                      return (
                        <button
                          key={t.id}
                          onClick={() => onEdit(t)}
                          className={`absolute left-0.5 right-0.5 overflow-hidden rounded px-1 py-0.5 text-left text-caption shadow-sm ${chipClass(t)}`}
                          style={{ ...courseChipStyle(courseMap[t.courseId], t.completed), top, height }}
                          title={t.title}
                        >
                          {t.title}
                        </button>
                      );
                    })}

                    {isToday && (
                      <div
                        ref={scrollAnchorRef}
                        className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                        style={{ top: (nowMinutes / 60) * hourHeight }}
                      >
                        <div className="h-1.5 w-1.5 -translate-x-0.5 rounded-full bg-danger-500" />
                        <div className="h-px flex-1 bg-danger-500" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
