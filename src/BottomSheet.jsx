import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloseIcon } from "./icons";
import { animateSpring, projectMomentum, rubberband } from "./spring";

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Fields whose own text a finger can move through or select
const TEXT_FIELD = "textarea, input:not([type]), input[type=text], input[type=url], input[type=email], input[type=password], input[type=search], input[type=number]";
const FIELD = "input, textarea, select";
// How far a finger moves before it counts as a drag rather than a tap
const SLOP = 6;

// Open sheets, oldest first. The page stays put while there's any, and only the top one answers the
// keyboard.
const stack = [];

function lockPage(entry) {
  stack.push(entry);
  document.documentElement.classList.add("sheet-open");
  return () => {
    stack.splice(stack.indexOf(entry), 1);
    if (!stack.length) document.documentElement.classList.remove("sheet-open");
  };
}

// What scrolls between the touched element and the sheet, the sheet included
function scrollersFrom(target, sheet) {
  // Asked once for each gesture: it reads styles all the way up
  const found = [];
  for (let node = target; node instanceof Element; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) found.push(node);
    if (node === sheet) break;
  }
  return found;
}

const canScrollBack = (nodes) => nodes.some((node) => node.scrollTop > 0.5);
const canScrollOn = (nodes) => nodes.some((node) => node.scrollTop + node.clientHeight < node.scrollHeight - 1);

function focusables(container) {
  const selector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
  return [...container.querySelectorAll(selector)].filter((element) => !element.closest("[inert]") && element.getClientRects().length > 0);
}

// Mobile bottom sheet: springs in, follows the finger when pulled down from anywhere in it while its
// content is at the top, and dismisses on a downward flick (momentum-projected). The page behind
// doesn't scroll, and the sheet stays above the on-screen keyboard. children(dismiss) renders the
// body. canDismiss, when given, can refuse a close the user starts (backdrop, drag, close button,
// Escape), for example to ask about unsaved changes first; the sheet then settles back open.
// closeButton is off for a sheet whose footer already has Cancel.
export default function BottomSheet({ open, onClose, label, title, className = "", canDismiss, closeButton = true, children }) {
  const [mounted, setMounted] = useState(open);
  // What had focus before the sheet, to hand it back on close. Read while rendering, ahead of any
  // field in the sheet taking focus.
  const [opener, setOpener] = useState(() => (open && typeof document !== "undefined" ? document.activeElement : null));
  const [scrolled, setScrolled] = useState(false);
  const sheetRef = useRef(null);
  const backdropRef = useRef(null);
  const yRef = useRef(0);
  const velocityRef = useRef(0);
  const cancelRef = useRef(null);
  // The animation in flight: where it's headed and what happens when it gets there
  const motionRef = useRef(null);
  const gestureRef = useRef(null);
  const handlersRef = useRef(null);

  if (open && !mounted) {
    setMounted(true);
    setOpener(document.activeElement);
    setScrolled(false);
  }

  // How far down the sheet has to go to be off the screen, above a keyboard or not
  const travel = () => (sheetRef.current?.offsetHeight || 600) + (parseFloat(sheetRef.current?.style.bottom) || 0);

  function setY(y, velocity = 0) {
    yRef.current = y;
    velocityRef.current = velocity;
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transform = `translateY(${y}px)`;
    const progress = 1 - Math.min(Math.max(y, 0) / travel(), 1);
    if (backdropRef.current) backdropRef.current.style.opacity = String(progress);
  }

  function stop() {
    cancelRef.current?.();
    cancelRef.current = null;
    motionRef.current = null;
  }

  function springTo(target, velocity = velocityRef.current, onComplete, response = 0.35) {
    stop();
    if (prefersReducedMotion()) {
      setY(target);
      onComplete?.();
      return;
    }
    // Bounce only when a flick carried momentum into the release
    const damping = Math.abs(velocity) > 300 && target === 0 ? 0.85 : 1;
    motionRef.current = { target, onComplete };
    cancelRef.current = animateSpring({
      from: yRef.current, to: target, velocity, damping, response, onUpdate: setY,
      onComplete: () => {
        motionRef.current = null;
        onComplete?.();
      },
    });
  }

  function dismiss(velocity, after = onClose) {
    springTo(travel(), velocity, () => {
      setMounted(false);
      after();
    });
  }

  function requestDismiss(velocity) {
    if (canDismiss && !canDismiss()) springTo(0, velocity);
    else dismiss(velocity);
  }

  // Lets go of a drag: a flick or a pull past halfway closes, anything else settles back open
  function release(time) {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture || gesture.mode !== "drag") return false;
    if (!gesture.moved) {
      // Caught in flight and let go without moving: carry on to where it was going
      if (gesture.caught) springTo(gesture.caught.target, 0, gesture.caught.onComplete);
      else springTo(0, 0);
      return false;
    }
    const recent = gesture.samples.filter((sample) => time - sample.t <= 100);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const elapsed = first ? (last.t - first.t) / 1000 : 0;
    const velocity = elapsed > 0 ? (last.y - first.y) / elapsed : 0;
    if (yRef.current > 0 && yRef.current + projectMomentum(velocity) > sheetRef.current.offsetHeight * 0.5) requestDismiss(velocity);
    else springTo(0, velocity);
    return true;
  }

  function startDrag(gesture, y, time) {
    stop();
    gesture.mode = "drag";
    gesture.anchor = y;
    gesture.base = yRef.current;
    gesture.samples = [{ y, t: time }];
  }

  function drag(gesture, y, time) {
    const raw = gesture.base + y - gesture.anchor;
    if (Math.abs(y - gesture.anchor) > 1) gesture.moved = true;
    setY(raw < 0 ? rubberband(raw, sheetRef.current.offsetHeight) : raw);
    gesture.samples = [...gesture.samples, { y, t: time }].slice(-12);
  }

  function onTouchStart(event) {
    if (event.touches.length > 1) {
      release(event.timeStamp);
      return;
    }
    // Closed from outside, it's on its way out for good
    if (!open) return;
    const { target, touches: [touch] } = event;
    const textField = target.closest(TEXT_FIELD);
    const gesture = {
      x: touch.clientX, y: touch.clientY, lastY: touch.clientY, mode: "pending", target,
      // A slider, the field being typed in and a box with its own scrolling keep the gesture
      noDrag: Boolean(target.closest("input[type=range]"))
        || Boolean(textField && (textField === document.activeElement || textField.scrollHeight > textField.clientHeight + 1)),
    };
    gestureRef.current = gesture;
    if (motionRef.current) {
      gesture.caught = motionRef.current;
      startDrag(gesture, touch.clientY, event.timeStamp);
    }
  }

  function onTouchMove(event) {
    const gesture = gestureRef.current;
    const block = () => { if (event.cancelable) event.preventDefault(); };
    if (!gesture || event.touches.length > 1) return;
    const [touch] = event.touches;
    const y = touch.clientY;
    const down = y > gesture.lastY;
    const up = y < gesture.lastY;
    gesture.lastY = y;

    if (gesture.mode === "drag") {
      block();
      // A drag taken over from scrolling gives the gesture back once it returns to where it began
      if (gesture.fromScroll && y < gesture.anchor) {
        setY(0);
        gesture.mode = "scroll";
      } else drag(gesture, y, event.timeStamp);
      return;
    }

    const dx = touch.clientX - gesture.x;
    const dy = y - gesture.y;
    const nodes = gesture.scrollers ??= scrollersFrom(gesture.target, sheetRef.current);

    if (gesture.mode === "scroll") {
      if (down && !canScrollBack(nodes)) {
        block();
        if (!gesture.noDrag) {
          gesture.fromScroll = true;
          startDrag(gesture, y, event.timeStamp);
        }
      } else if (up && !canScrollOn(nodes)) block();
      return;
    }

    if (gesture.mode === "ignore") {
      if (!gesture.sideways && (dy > 0 ? !canScrollBack(nodes) : !canScrollOn(nodes))) block();
      return;
    }

    // Still deciding what this finger is doing
    if (!dx && !dy) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      // Sideways belongs to the content: the caret, a row of chips
      if (Math.abs(dx) > SLOP) Object.assign(gesture, { mode: "ignore", sideways: true });
      return;
    }
    if (dy > 0 ? canScrollBack(nodes) : canScrollOn(nodes)) {
      gesture.mode = "scroll";
      return;
    }
    // Nothing in the sheet can take it, so it mustn't reach the page
    block();
    if (Math.abs(dy) < SLOP) return;
    // Upward, only a sheet with nothing to scroll stretches
    if (gesture.noDrag || (dy < 0 && canScrollBack(nodes))) gesture.mode = "ignore";
    else startDrag(gesture, y, event.timeStamp);
  }

  function onTouchEnd(event) {
    // A drag isn't also a tap on whatever it started on
    if (release(event.timeStamp) && event.cancelable) event.preventDefault();
  }

  // A mouse drags it by the header
  function onPointerDown(event) {
    if (event.pointerType !== "mouse" || event.button !== 0 || !open || event.target.closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const gesture = { mode: "pending" };
    gestureRef.current = gesture;
    startDrag(gesture, event.clientY, event.timeStamp);
  }

  function onPointerMove(event) {
    if (event.pointerType === "mouse" && gestureRef.current?.mode === "drag") drag(gestureRef.current, event.clientY, event.timeStamp);
  }

  function onPointerUp(event) {
    if (event.pointerType === "mouse") release(event.timeStamp);
  }

  // The listeners below are attached once, so they reach this render's functions through a ref
  useLayoutEffect(() => {
    handlersRef.current = { onTouchStart, onTouchMove, onTouchEnd, requestDismiss, open };
  });

  // Enter: rise from below the screen. The first frame is drawn in place but unseen, so a field
  // focused by the tap that opened the sheet is already where it will be and nothing scrolls to it.
  useLayoutEffect(() => {
    if (!mounted || !sheetRef.current) return;
    sheetRef.current.style.opacity = "0";
    const frame = requestAnimationFrame(() => {
      if (!sheetRef.current) return;
      // The first frame drawn already shows its top edge coming in, so the tap is answered at once
      setY(travel() * 0.9);
      sheetRef.current.style.opacity = "";
      // Quicker in than out: the tap is waiting on it
      springTo(0, 0, undefined, 0.28);
    });
    cancelRef.current = () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // Closed from outside (e.g. after submitting): animate out too. Reopened on the way: come back.
  useEffect(() => {
    if (!mounted) return;
    if (!open) dismiss(undefined, () => {});
    else if (motionRef.current && motionRef.current.target !== 0) springTo(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => cancelRef.current?.(), []);

  // The page holds still for as long as the sheet is on screen
  useEffect(() => {
    if (!mounted) return undefined;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    const unlock = lockPage(sheet);
    const start = (event) => handlersRef.current.onTouchStart(event);
    const move = (event) => handlersRef.current.onTouchMove(event);
    const end = (event) => handlersRef.current.onTouchEnd(event);
    const hold = (event) => { if (event.cancelable) event.preventDefault(); };
    sheet.addEventListener("touchstart", start, { passive: true });
    sheet.addEventListener("touchmove", move, { passive: false });
    sheet.addEventListener("touchend", end);
    sheet.addEventListener("touchcancel", end);
    backdrop.addEventListener("touchmove", hold, { passive: false });
    return () => {
      sheet.removeEventListener("touchstart", start);
      sheet.removeEventListener("touchmove", move);
      sheet.removeEventListener("touchend", end);
      sheet.removeEventListener("touchcancel", end);
      backdrop.removeEventListener("touchmove", hold);
      unlock();
    };
  }, [mounted]);

  // Focus moves in, Tab stays in, Escape closes, and closing hands focus back
  const active = open && mounted;
  useEffect(() => {
    if (!active) return undefined;
    const sheet = sheetRef.current;
    // After the content's own effects, so a field that asked for focus keeps it
    const timer = setTimeout(() => {
      if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    });
    function onKeyDown(event) {
      if (stack[stack.length - 1] !== sheet) return;
      if (event.key === "Escape") {
        // Let content that handles Escape itself go first
        setTimeout(() => {
          if (!event.defaultPrevented && handlersRef.current.open) handlersRef.current.requestDismiss();
        });
        return;
      }
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const items = focusables(sheet);
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      let next = null;
      if (!sheet.contains(current)) next = first;
      else if (event.shiftKey && (current === first || current === sheet)) next = last;
      else if (!event.shiftKey && current === last) next = first;
      if (next) {
        event.preventDefault();
        next.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      const current = document.activeElement;
      const held = !current || current === document.body || sheet.contains(current);
      if (held && opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
      else if (held && sheet.contains(current)) current.blur();
    };
  }, [active, opener]);

  // The on-screen keyboard: iOS lays it over the page rather than resizing it, so the sheet is lifted
  // by however much of the screen is covered. Where the page does resize (Android), nothing is
  // covered and nothing is added.
  useEffect(() => {
    if (!mounted) return undefined;
    const sheet = sheetRef.current;
    const viewport = window.visualViewport;

    // The field being typed in stays between the title and the pinned footer
    function reveal() {
      const field = document.activeElement;
      if (!sheet.contains(field) || !field.matches(FIELD) || field.closest(".mobile-sheet-footer, .mobile-sheet-head")) return;
      const box = field.getBoundingClientRect();
      const top = sheet.querySelector(".mobile-sheet-head").getBoundingClientRect().bottom;
      const footer = sheet.querySelector(".mobile-sheet-footer");
      const bottom = footer ? footer.getBoundingClientRect().top : sheet.getBoundingClientRect().bottom;
      if (box.bottom > bottom) sheet.scrollTop += Math.min(box.bottom - bottom + 8, box.top - top);
      else if (box.top < top) sheet.scrollTop -= top - box.top + 8;
    }

    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reveal);
    };

    function fit() {
      // A pinch zoom also shrinks what's visible, and isn't a keyboard
      const zoomed = !viewport || viewport.scale > 1.01;
      const covered = zoomed ? 0 : Math.max(0, Math.round(backdropRef.current.getBoundingClientRect().bottom - viewport.offsetTop - viewport.height));
      sheet.style.bottom = covered ? `${covered}px` : "";
      sheet.toggleAttribute("data-lifted", covered > 0);
      if (covered) sheet.style.setProperty("--sheet-visible", `${Math.round(viewport.height)}px`);
      else sheet.style.removeProperty("--sheet-visible");
      later();
    }

    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    sheet.addEventListener("focusin", later);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      sheet.removeEventListener("focusin", later);
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <>
      <div ref={backdropRef} className="mobile-sheet-backdrop" style={{ opacity: 0 }} onClick={() => open && requestDismiss()} />
      <section
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={`mobile-add-sheet ${scrolled ? "is-scrolled" : ""} ${className}`}
        aria-label={label}
        onScroll={(event) => { if (event.target === event.currentTarget) setScrolled(event.currentTarget.scrollTop > 0); }}
      >
        <div className="mobile-sheet-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="mobile-sheet-handle" />
          <div className="mobile-sheet-titlebar">
            <h2 className="mobile-sheet-title">{title}</h2>
            {closeButton && (
              <button type="button" onClick={() => requestDismiss()} className="mobile-sheet-close" aria-label={`Close ${label}`}>
                <CloseIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        {children(dismiss)}
      </section>
    </>
  );
}
