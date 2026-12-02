import { useCallback, useSyncExternalStore } from "react";

// Whether a CSS media query matches, kept current as the window is resized. `fallback` is the answer
// where there's no window to ask (tests, or a browser without matchMedia).
export function useMediaQuery(query, fallback = true) {
  const subscribe = useCallback((onChange) => {
    const list = window.matchMedia?.(query);
    list?.addEventListener("change", onChange);
    return () => list?.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(query).matches ?? fallback,
    () => fallback,
  );
}
