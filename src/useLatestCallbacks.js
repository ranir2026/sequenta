import { useLayoutEffect, useRef, useState } from "react";

// The same functions on every render, each calling the latest version of the handler of its name, so
// a memoized screen isn't redrawn just because App was. Only for events: while rendering, they'd
// still be calling the last committed version.
export function useLatestCallbacks(handlers) {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const [stable] = useState(() => Object.fromEntries(Object.keys(handlers).map((name) => [name, (...args) => latest.current[name]?.(...args)])));
  return stable;
}
