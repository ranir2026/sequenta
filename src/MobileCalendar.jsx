import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { calendarTitle, showsToday, toDateKey } from "./calendarDays";
import CalendarView from "./CalendarView";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import MobileHeader from "./MobileHeader";
import SegmentedControl from "./SegmentedControl";
import { useMediaQuery } from "./useMediaQuery";

// The phone's Calendar tab. `onSelectedDateChange` reports the day new items should land on: the
// selected day in Month, the day on screen in Day, and null in Week.
export default function MobileCalendar({ todos, courseMap, calendarRef, onEdit, onSelectedDateChange }) {
  const [mode, setMode] = useState("month");
  const [cursor, setCursor] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)));
  const viewRef = useRef(null);
  const phone = useMediaQuery("(max-width: 767px)");

  // The desktop calendar stays mounted beside this one, so the shortcut ref is only taken on a phone
  useImperativeHandle(phone ? calendarRef : null, () => ({ shift: (delta) => viewRef.current?.shift(delta) }));

  const cursorKey = toDateKey(cursor);
  useEffect(() => {
    onSelectedDateChange(mode === "week" ? null : cursorKey);
  }, [mode, cursorKey, onSelectedDateChange]);

  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const onToday = showsToday(mode, cursor, today);

  return (
    <section className="mobile-calendar-section">
      <MobileHeader
        collapses={false}
        title={calendarTitle(mode, cursor, today)}
        trailing={
          <div className="calendar-nav">
            <button type="button" onClick={() => viewRef.current?.shift(-1)} aria-label="Previous"><ChevronLeftIcon className="h-5 w-5" /></button>
            <button type="button" onClick={() => viewRef.current?.today()} disabled={onToday}>Today</button>
            <button type="button" onClick={() => viewRef.current?.shift(1)} aria-label="Next"><ChevronRightIcon className="h-5 w-5" /></button>
          </div>
        }
      >
        <SegmentedControl label="Calendar view" className="calendar-modes grid" options={["month", "week", "day"]} value={mode} onChange={setMode} />
      </MobileHeader>
      <CalendarView ref={viewRef} todos={todos} courseMap={courseMap} mode={mode} compact onEdit={onEdit} onCursorChange={setCursor} />
    </section>
  );
}
