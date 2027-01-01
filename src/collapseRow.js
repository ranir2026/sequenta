// Folds a phone row away before it leaves the list. A block the row was the last thing in (a date
// section, a category, a milestone's card) folds with it, so nothing jumps when the list updates.
// Blocks are marked data-collapse and rows data-row. Returns a function that puts it all back.
export function collapseRow(row, onDone) {
  if (!row?.animate) {
    onDone();
    return () => {};
  }
  row.setAttribute("data-collapsing", "");
  let target = row;
  for (let block = row.parentElement?.closest("[data-collapse]"); block; block = block.parentElement?.closest("[data-collapse]")) {
    if (block.querySelector("[data-row]:not([data-collapsing])")) break;
    target = block;
  }
  const { marginTop, marginBottom } = getComputedStyle(target);
  target.style.overflow = "hidden";
  const animation = target.animate(
    [
      { height: `${target.offsetHeight}px`, opacity: 1, marginTop, marginBottom },
      { height: "0px", opacity: 0, marginTop: "0px", marginBottom: "0px" },
    ],
    { duration: 240, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
  );
  animation.onfinish = onDone;
  return () => {
    animation.cancel();
    row.removeAttribute("data-collapsing");
    target.style.overflow = "";
  };
}
