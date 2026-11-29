import { createElement, useEffect, useSyncExternalStore } from "react";

// A part of the app that isn't on screen when it starts, like a dialog or the planner. Its code is a
// download of its own, so the first screen doesn't wait for it. It's fetched once the page has loaded
// and the browser is idle, or at once if it's needed before then (`isNeeded(props)`, like a dialog's
// `open`). Until it arrives it renders nothing; after that it's the component itself, always mounted,
// so it keeps its state and its closing animation like any other.
export function deferred(load, isNeeded) {
  let Loaded = null;
  let loading = null;
  const listeners = new Set();
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const getLoaded = () => Loaded;

  function preload() {
    loading ??= load().then(
      (module) => {
        Loaded = module.default;
        for (const listener of listeners) listener();
      },
      (error) => {
        // Try again the next time it's wanted
        loading = null;
        throw error;
      },
    );
    return loading;
  }

  function Deferred(props) {
    const Component = useSyncExternalStore(subscribe, getLoaded);
    const needed = Boolean(isNeeded(props));
    useEffect(() => {
      if (Component) return undefined;
      if (needed) {
        preload().catch(reloadIfReplaced);
        return undefined;
      }
      return afterLoadWhenIdle(() => preload().catch(() => {}));
    }, [Component, needed]);
    return Component ? createElement(Component, props) : null;
  }
  Deferred.preload = preload;
  return Deferred;
}

// A download that fails while online is most likely a file a newer deploy replaced: reload into it,
// as src/main.jsx does when the app comes back to the foreground. Offline, there's nothing to reload.
function reloadIfReplaced() {
  if (navigator.onLine) window.location.reload();
}

// After the page's own files have finished and the browser has a moment, so this never competes with
// the first screen
function afterLoadWhenIdle(run) {
  let cancel = () => {};
  const idle = () => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 500);
      cancel = () => window.clearTimeout(id);
    }
  };
  if (document.readyState === "complete") idle();
  else {
    window.addEventListener("load", idle, { once: true });
    cancel = () => window.removeEventListener("load", idle);
  }
  return () => cancel();
}
