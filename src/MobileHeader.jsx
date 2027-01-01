import { useEffect, useRef } from "react";

// How far a screen scrolls while its large title shrinks into the compact bar
const COLLAPSE_DISTANCE = 40;

// The header each phone screen renders for itself, as a direct child of its tab panel so it can stick
// for the whole of it. `trailing` is the buttons at the right, `overlay` something that can take over
// the title's row (a search field) and `children` a row under the title.
// The shrinking is CSS driven by --collapse (see mobile.css), written here as the window scrolls, so
// scrolling never re-renders React.
export default function MobileHeader({ title, subtitle, collapses = true, trailing, overlay, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const header = ref.current;
    let frame = 0;
    function update() {
      frame = 0;
      // The window's scroll belongs to the tab on screen. A hidden or leaving tab keeps what it had,
      // which matches the scroll position it will come back to.
      if (header.closest("[hidden], .is-leaving")) return;
      const progress = Math.min(Math.max(window.scrollY / COLLAPSE_DISTANCE, 0), 1);
      header.style.setProperty("--edge", progress);
      header.style.setProperty("--collapse", collapses ? progress : 0);
    }
    function onScroll() {
      frame ||= requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [collapses]);

  return (
    <header ref={ref} className="mobile-header">
      <div className="mobile-header-bg" aria-hidden="true" />
      <div className="mobile-header-bar">
        <h1 className="mobile-title">{title}</h1>
        {subtitle && <p className="mobile-date">{subtitle}</p>}
        {trailing && <div className="mobile-header-trailing">{trailing}</div>}
        {overlay}
      </div>
      {children && <div className="mobile-header-extra">{children}</div>}
    </header>
  );
}
