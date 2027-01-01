import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

// The phone's floating dock: Add, and the tabs. A press is answered here before the screen changes,
// so the highlight never waits for the arriving screen to be drawn: the tab lights up, that frame is
// painted, and only then is App asked to switch. `tab` is the screen on show.
function MobileDock({ tabs, tab, onSelect, onAdd }) {
  const [highlighted, setHighlighted] = useState(tab);
  const [seenTab, setSeenTab] = useState(tab);
  // The switch still waiting for its frame: { id, frame, timer }
  const pending = useRef(null);

  // The app changed the tab itself, or our own switch arrived
  if (tab !== seenTab) {
    setSeenTab(tab);
    setHighlighted(tab);
  }

  function cancel() {
    if (!pending.current) return;
    cancelAnimationFrame(pending.current.frame);
    clearTimeout(pending.current.timer);
    pending.current = null;
  }

  // A switch the app made itself wins over a press still waiting
  useLayoutEffect(() => cancel(), [tab]);
  useEffect(() => cancel, []);

  // Called on pointerdown, and again by the click that follows it, which then has nothing to do.
  // A keyboard or a screen reader only clicks.
  function press(id) {
    if (id === (pending.current?.id ?? tab)) return;
    cancel();
    flushSync(() => setHighlighted(id));
    if (id === tab) return;
    const next = { id };
    // The frame callback runs before the paint, so the timer it sets runs after it
    next.frame = requestAnimationFrame(() => {
      next.timer = setTimeout(() => {
        pending.current = null;
        // Committed at once, so a press that comes next sees the screen it's really on
        flushSync(() => onSelect(id));
      }, 0);
    });
    pending.current = next;
  }

  return (
    <div className="mobile-dock">
      <button type="button" onClick={onAdd} className="mobile-add-fab" aria-label="Add task or event"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      <nav className="mobile-bottom-nav" aria-label="Primary navigation">
        <span aria-hidden="true" className="mobile-nav-indicator" style={{ transform: `translateX(${tabs.findIndex((item) => item.id === highlighted) * 100}%)` }} />
        {tabs.map((item) => (
          <button
            type="button"
            key={item.id}
            onPointerDown={(event) => event.isPrimary && event.button === 0 && press(item.id)}
            onClick={() => press(item.id)}
            aria-current={tab === item.id ? "page" : undefined}
            className={highlighted === item.id ? "mobile-nav-active" : ""}
          >
            {item.icon}{item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default memo(MobileDock);
