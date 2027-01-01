// The phone's month: a small grid of days with dots, and the selected day's items under it.
import { formatDate } from "./dates";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dayDots, itemsByDay, monthCells, timeLabel, toDateKey } from "./calendarDays";
import { getCourseColor } from "./courseColors";
import { parseDateKey } from "./occurrences";
import { animateSpring, projectMomentum } from "./spring";

const PANELS = [-1, 0, 1];
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// `cursor` is the selected day, and the month shown is its month. The months either side are drawn
// off screen, so a swipe shows where it is going.
export default function MobileMonth({ cursor, todos, courseMap, onSelect, onShift, onEdit }) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthIndex = year * 12 + month;
  const todayKey = toDateKey(new Date());
  const selectedKey = toDateKey(cursor);

  const items = useMemo(() => {
    const day = parseDateKey(selectedKey);
    return itemsByDay(todos, day, day)[selectedKey] ?? [];
  }, [todos, selectedKey]);
  // Which way the day's list comes in: from the side of the day picked
  const [shownDay, setShownDay] = useState({ key: selectedKey, direction: 0 });
  if (shownDay.key !== selectedKey) setShownDay({ key: selectedKey, direction: selectedKey > shownDay.key ? 1 : -1 });

  const viewRef = useRef(null);
  const trackRef = useRef(null);
  const xRef = useRef(0);
  const velocityRef = useRef(0);
  const cancelRef = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const shownMonth = useRef(monthIndex);

  function setX(x) {
    xRef.current = x;
    if (trackRef.current) trackRef.current.style.transform = x ? `translateX(${x}px)` : "";
  }

  function settle(velocity = 0) {
    cancelRef.current?.();
    if (reducedMotion()) return setX(0);
    cancelRef.current = animateSpring({ from: xRef.current, to: 0, velocity, response: 0.32, onUpdate: setX });
  }

  // A new month, from a swipe or a button: start where the old one was and slide it away
  useLayoutEffect(() => {
    const direction = Math.sign(monthIndex - shownMonth.current);
    shownMonth.current = monthIndex;
    if (!direction) return;
    if (reducedMotion()) {
      setX(0);
      trackRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], 150);
      return;
    }
    // Never further than the month beside it: taps in quick succession would run past what's drawn
    const width = viewRef.current?.offsetWidth ?? 0;
    setX(Math.max(-width, Math.min(width, xRef.current + direction * width)));
    settle(velocityRef.current);
    velocityRef.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthIndex]);

  useLayoutEffect(() => () => cancelRef.current?.(), []);

  function onPointerDown(event) {
    if (!event.isPrimary || event.button > 0) return;
    cancelRef.current?.();
    draggedRef.current = false;
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: xRef.current, active: false, samples: [] };
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      drag.active = true;
      draggedRef.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    const width = viewRef.current.offsetWidth;
    setX(Math.max(-width, Math.min(width, drag.from + dx)));
    drag.samples = [...drag.samples, { x: event.clientX, t: event.timeStamp }].slice(-5);
  }

  function onPointerEnd(event) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active || event.type === "pointercancel") return settle();
    const [first, last] = [drag.samples[0], drag.samples.at(-1)];
    const elapsed = (last.t - first.t) / 1000;
    const velocity = elapsed > 0 ? (last.x - first.x) / elapsed : 0;
    const projected = xRef.current + projectMomentum(velocity, 0.99);
    if (Math.abs(projected) > viewRef.current.offsetWidth / 3 && Math.sign(projected) === Math.sign(xRef.current)) {
      velocityRef.current = velocity;
      onShift(projected < 0 ? 1 : -1);
    } else settle(velocity);
  }

  const rows = monthCells(cursor).length / 7;
  const heading = formatDate(cursor, { weekday: "long", month: "short", day: "numeric", ...(year !== new Date().getFullYear() && { year: "numeric" }) });

  return (
    <div className="phone-month">
      <div className="phone-weekdays" aria-hidden="true">
        {["S", "M", "T", "W", "T", "F", "S"].map((letter, index) => <span key={index}>{letter}</span>)}
      </div>
      <div
        ref={viewRef}
        className="phone-month-pager"
        style={{ "--weeks": rows }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => { if (draggedRef.current && event.detail) event.stopPropagation(); }}
      >
        <div ref={trackRef} className="phone-month-track">
          {PANELS.map((offset) => (
            <MonthPanel
              key={monthIndex + offset}
              monthIndex={monthIndex + offset}
              offset={offset}
              todos={todos}
              courseMap={courseMap}
              todayKey={todayKey}
              selectedKey={offset === 0 ? selectedKey : null}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <div className="phone-day-list">
        <h2 aria-live="polite">{heading}</h2>
        {/* The class goes once it has played, so coming back to this tab doesn't play it again */}
        <div key={selectedKey} className={`phone-day-scroll ${shownDay.direction ? "phone-day-enter" : ""}`} style={{ "--page-shift": `${shownDay.direction * 28}px` }} onAnimationEnd={(event) => event.target === event.currentTarget && event.currentTarget.classList.remove("phone-day-enter")}>
          {items.length ? (
            <ul>
              {items.map((item) => <DayRow key={item.id} item={item} dateKey={selectedKey} course={courseMap[item.courseId]} onEdit={onEdit} />)}
            </ul>
          ) : (
            <div className="phone-day-empty">
              <p>Nothing on this day. Tap + to add something.</p>
              {!todos.some((todo) => todo.dueDate) && <p>Anything with a date lands here: tasks on the day they&apos;re due, events at their time.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// One month's grid. A swipe or an arrow reuses the two it already has and works out only the new one,
// and picking a day redraws only the day left and the day picked.
const MonthPanel = memo(function MonthPanel({ monthIndex, offset, todos, courseMap, todayKey, selectedKey, onSelect }) {
  const cells = useMemo(() => {
    const first = new Date(Math.floor(monthIndex / 12), monthIndex % 12, 1);
    const byDay = itemsByDay(todos, first, new Date(first.getFullYear(), first.getMonth() + 1, 0));
    return monthCells(first).map((date) => {
      if (!date) return null;
      const key = toDateKey(date);
      const onDay = byDay[key] ?? [];
      const count = onDay.length;
      const label = `${formatDate(date, { weekday: "long", month: "long", day: "numeric" })}, ${count === 1 ? "1 item" : `${count || "no"} items`}`;
      return { key, date, label, dots: dayDots(onDay, courseMap) };
    });
  }, [monthIndex, todos, courseMap]);

  return (
    <div className="phone-month-grid" style={{ transform: `translateX(${offset * 100}%)` }} inert={offset !== 0} aria-hidden={offset !== 0 || undefined}>
      {cells.map((cell, index) => (cell
        ? <Day key={cell.key} cell={cell} today={cell.key === todayKey} selected={cell.key === selectedKey} onSelect={onSelect} />
        : <span key={index} />))}
    </div>
  );
});

const Day = memo(function Day({ cell, today, selected, onSelect }) {
  return (
    <button
      type="button"
      className={`phone-day ${today ? "is-today" : ""}`}
      aria-pressed={selected}
      aria-current={today ? "date" : undefined}
      aria-label={cell.label}
      onClick={() => onSelect(cell.date)}
    >
      <span className="phone-day-number">{cell.date.getDate()}</span>
      <span className="phone-dots">
        {cell.dots.map((dot) => <i key={dot.id} className={dot.done ? "is-done" : undefined} style={{ backgroundColor: dot.color }} />)}
      </span>
    </button>
  );
});

function DayRow({ item, dateKey, course, onEdit }) {
  const time = timeLabel(item, dateKey);
  const milestone = item.type === "milestone";
  return (
    <li>
      <button type="button" className={`phone-day-row ${item.completed ? "is-done" : ""}`} onClick={() => onEdit(item)}>
        <span className="phone-day-time">
          {time.sub === "Ends" ? <><small>Ends</small>{time.main}</> : <>{time.main}{time.sub && <small>{time.sub}</small>}</>}
        </span>
        <span className="phone-day-text">
          <span className="phone-day-title">
            {milestone && <svg viewBox="0 0 12 12" aria-hidden="true" className="phone-diamond" style={{ color: getCourseColor(course) }}><path d="M6 1l5 5-5 5-5-5z" /></svg>}
            <span>{item.title}</span>
          </span>
          <span className="phone-day-meta">
            <i style={{ backgroundColor: getCourseColor(course) }} />
            <span>{course?.name ?? "No category"}</span>
            {milestone && <span className="sr-only">, milestone</span>}
            {item.completed && <span className="sr-only">, done</span>}
          </span>
        </span>
      </button>
    </li>
  );
}
