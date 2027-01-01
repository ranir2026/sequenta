import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import MobileDateLine from "./MobileDateLine";
import MobileHeader from "./MobileHeader";
import MobileListOptions from "./MobileListOptions";
import TodoItem, { MilestoneCard } from "./TodoItem";
import { CloseIcon } from "./icons";
import { groupByCategory, groupByDate, searchItems, visibleMobileTasks } from "./mobileList";
import { useLocalStorage } from "./useLocalStorage";

const DUE_LABELS = { soon: "Due soon", overdue: "Overdue" };

// Neighbouring plain rows share a panel; a milestone's card stands on its own. A panel is keyed by
// the card it follows, not its first row, so checking that row off doesn't remount the rest.
function panels(blocks) {
  const result = [];
  let after = "start";
  for (const block of blocks) {
    const last = result[result.length - 1];
    if (block.milestone) {
      result.push(block);
      after = block.key;
    } else if (last?.rows) last.rows.push(block.task);
    else result.push({ key: `rows:${after}`, rows: [block.task] });
  }
  return result;
}

// Marks which ends of the pill row have more to scroll to, so they can fade
function markFades(row) {
  if (!row) return;
  row.toggleAttribute("data-fade-start", row.scrollLeft > 1);
  row.toggleAttribute("data-fade-end", row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
}

// The phone's Tasks tab. Its search, category filter and "show completed" are its own, not shared with
// the desktop list. `dueRequest` is null or { kind: "soon" | "overdue", at }, a new object each time
// Profile asks for those tasks. `willComplete(task)` says whether checking it off completes it.
// `gettingStarted`: the checklist is in `intro`, so a brand-new list doesn't also say it's empty.
// Memoized, so coming back to the tab doesn't redraw every row. App passes a `clock` that changes
// when time alone would change what a row says.
function MobileTasks({ courses, courseMap, projectMap, tasks, selectedId, intro, notices, gettingStarted = false, dueRequest, onToggle, onDelete, onEdit, willComplete }) {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [groupBy, setGroupBy] = useLocalStorage("mobileGroupBy", "date");
  const [due, setDue] = useState(null);
  const [seenRequest, setSeenRequest] = useState(null);
  const searchRef = useRef(null);
  const pillsRef = useRef(null);
  const scrollBefore = useRef(0);
  const bodyRef = useRef(null);

  // Show just what was asked for, with nothing else narrowing it, so the list matches the count
  if (dueRequest && dueRequest !== seenRequest) {
    setSeenRequest(dueRequest);
    setDue(dueRequest.kind);
    setCategoryId("all");
    setSearch("");
    setSearchOpen(false);
    setShowCompleted(false);
  }

  const searching = searchOpen && Boolean(search.trim());

  // Results start at the top; closing the search goes back to where the list was
  useLayoutEffect(() => {
    if (!searching) return undefined;
    const body = bodyRef.current;
    scrollBefore.current = window.scrollY;
    if (window.scrollY) window.scrollTo(0, 0);
    return () => {
      if (!scrollBefore.current) return;
      // The rows come back new, without the heights that off-screen rows are counted at (see
      // mobile-tasks.css). Every row is laid out for two frames, so the old position is the old place.
      body.setAttribute("data-measure", "");
      window.scrollTo(0, scrollBefore.current);
      requestAnimationFrame(() => requestAnimationFrame(() => body.removeAttribute("data-measure")));
    };
  }, [searching]);

  // The field stays mounted so it can animate out as well as in. Opening commits synchronously so the
  // field is no longer inert when it's focused inside the tap, which is what lets iOS raise the keyboard.
  function openSearch() {
    flushSync(() => setSearchOpen(true));
    searchRef.current?.focus({ preventScroll: true });
  }

  function closeSearch() {
    searchRef.current?.blur();
    setSearchOpen(false);
    setSearch("");
  }

  const listed = tasks.filter((task) => (task.type ?? "task") !== "event");
  // An archived category is offered only while something in it is still open
  const pills = courses.filter((course) => !course.archived || listed.some((task) => task.courseId === course.id && !task.completed));
  const showPills = pills.length > 1 || Boolean(due);
  // A category deleted elsewhere (or with no pill left to turn it off) no longer filters anything
  const courseId = showPills && pills.some((course) => course.id === categoryId) ? categoryId : "all";

  // The chosen pill is brought into view, and the row's faded ends follow what's off screen
  useEffect(() => {
    const row = pillsRef.current;
    const pill = row?.querySelector('[aria-pressed="true"]');
    if (!pill) return;
    const start = pill.offsetLeft - 32;
    const end = pill.offsetLeft + pill.offsetWidth + 32;
    if (due) row.scrollTo?.({ left: 0, behavior: "smooth" });
    else if (start < row.scrollLeft || end > row.scrollLeft + row.clientWidth) {
      row.scrollTo?.({ left: pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2, behavior: "smooth" });
    }
  }, [courseId, due]);

  // Measured when the pills or their widths change (and on scroll), not on every redraw. The observer
  // reports once layout is done, so reading it costs no extra layout.
  const pillKey = showPills && !searching ? `${due}:${pills.map((course) => course.id).join()}` : "";
  useEffect(() => {
    const row = pillsRef.current;
    if (!row || !window.ResizeObserver) return undefined;
    const observer = new ResizeObserver(() => markFades(row));
    for (const element of [row, ...row.children]) observer.observe(element);
    return () => observer.disconnect();
  }, [pillKey]);

  // Taken from `tasks`, which only changes when the tasks do, and carries each one's progress
  const milestones = useMemo(() => tasks.filter((task) => task.type === "milestone"), [tasks]);
  const milestoneById = useMemo(() => Object.fromEntries(milestones.map((milestone) => [milestone.id, milestone])), [milestones]);

  // Sorting and grouping are redone only when something they read changes. The minute is one of them:
  // a task turns overdue as its time passes.
  const minute = Math.floor(new Date().getTime() / 60000);
  const visible = useMemo(() => visibleMobileTasks(tasks, { courseId, showCompleted, due, now: new Date(minute * 60000) }), [tasks, courseId, showCompleted, due, minute]);
  const query = searching ? search : "";
  const sections = useMemo(
    () => (query ? searchItems(tasks, query) : groupBy === "category" ? [] : groupByDate(visible, new Date(), milestones)),
    [tasks, query, groupBy, visible, milestones],
  );
  const groups = useMemo(() => (groupBy === "category" ? groupByCategory(courses, visible, milestones) : []), [groupBy, courses, visible, milestones]);

  const leaves = (task) => !showCompleted && willComplete(task);
  const rowProps = { mobile: true, onToggle, onDelete, onEdit };
  const row = (task, extra) => (
    <TodoItem key={task.id} {...rowProps} todo={task} course={courseMap[task.courseId]} project={projectMap[task.projectId]} milestone={task.type === "milestone" ? undefined : milestoneById[task.milestoneId]} selected={task.id === selectedId} {...extra} />
  );

  // One section's or category's panels. `category` is the one heading them, if any.
  const panelList = (blocks, rowExtra, leavesList, category) => (
    <div className="mobile-panels">
      {panels(blocks).map((panel) => {
        if (panel.rows) {
          return (
            <ul key={panel.key} className="mobile-list" data-collapse>
              {panel.rows.map((task) => row(task, { ...rowExtra, leavesOnComplete: leavesList(task) }))}
            </ul>
          );
        }
        const course = category ?? courseMap[panel.milestone.courseId] ?? courseMap[panel.tasks[0].courseId];
        return (
          <ul key={panel.key} data-collapse>
            <MilestoneCard {...rowProps} milestone={panel.milestone} tasks={panel.tasks} course={course} courseMap={courseMap} hideCourse={Boolean(category) || courseId !== "all"} project={projectMap[panel.milestone.projectId]} leavesOnComplete={leavesList} selectedId={selectedId} />
          </ul>
        );
      })}
    </div>
  );

  // A repeating task checked off under a date heading usually moves to another one, so it folds too
  const dateSections = (leavesList) => sections.map((section) => (
    <div key={section.id} className="mobile-section" data-collapse>
      <h2 className={`mobile-group-label ${section.id === "overdue" ? "is-overdue" : ""}`}>{section.label}</h2>
      {panelList(section.blocks, { section: section.id, hideCourse: !searching && courseId !== "all" }, leavesList)}
    </div>
  ));

  const categorySections = () => groups.map((group) => (
    <div key={group.course.id} className="mobile-section" data-collapse>
      <h2 className="mobile-group-label"><span style={{ backgroundColor: group.course.color }} />{group.course.name}</h2>
      {panelList(group.blocks, { hideCourse: true }, leaves, courseMap[group.course.id] ?? group.course)}
    </div>
  ));

  const hasCompleted = listed.some((task) => task.completed && !due && (courseId === "all" || task.courseId === courseId));

  function emptyState() {
    const way = (label, onClick) => <button type="button" onClick={onClick} className="mobile-empty-action mobile-hit">{label}</button>;
    let title;
    let action;
    if (due) {
      title = due === "soon" ? "Nothing due soon" : "Nothing overdue";
      action = way("Show all", () => setDue(null));
    } else if (courseId !== "all") {
      title = `Nothing in ${courseMap[courseId]?.name}`;
      action = way("Show all", () => setCategoryId("all"));
    } else if (!listed.length) {
      if (gettingStarted) return null;
      title = "Nothing here yet. Tap + to add a task.";
    } else {
      title = "All caught up";
      action = way("Show completed", () => setShowCompleted(true));
    }
    return <div className="mobile-tasks-empty"><p>{title}</p>{action}</div>;
  }

  function list() {
    if (searching) {
      if (!sections.length) return <div className="mobile-tasks-empty" role="status"><p>Nothing matches “{search.trim()}”</p></div>;
      return dateSections((task) => willComplete(task));
    }
    const allDone = !visible.length && !due && courseId === "all" && listed.length > 0;
    return (
      <>
        {visible.length === 0 ? emptyState() : groupBy === "category" ? categorySections() : dateSections((task) => !showCompleted || !willComplete(task))}
        {hasCompleted && !allDone && <button type="button" onClick={() => setShowCompleted((value) => !value)} className="mobile-show-completed mobile-hit">{showCompleted ? "Hide completed" : "Show completed"}</button>}
      </>
    );
  }

  return (
    <>
      <MobileHeader
        title="Tasks"
        subtitle={<MobileDateLine />}
        trailing={
          <>
            <button type="button" onClick={openSearch} className="mobile-icon-button mobile-hit" aria-label="Search tasks" aria-expanded={searchOpen}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></svg></button>
            <button type="button" onClick={() => setOptionsOpen(true)} className="mobile-icon-button mobile-hit" aria-label="List options" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg></button>
          </>
        }
        overlay={
          <div className={`mobile-search ${searchOpen ? "is-open" : ""}`} inert={!searchOpen}>
            <div className="mobile-search-field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></svg>
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeSearch();
                  else if (event.key === "Enter") event.currentTarget.blur();
                }}
                placeholder="Search"
                aria-label="Search tasks and events"
                enterKeyHint="search"
                autoComplete="off"
              />
              {search && (
                <button type="button" onClick={() => { setSearch(""); searchRef.current?.focus({ preventScroll: true }); }} className="mobile-search-clear mobile-hit" aria-label="Clear search"><CloseIcon className="h-3 w-3" /></button>
              )}
            </div>
            <button type="button" onClick={closeSearch} className="mobile-search-cancel mobile-hit">Cancel</button>
          </div>
        }
      />
      <div ref={bodyRef} className="mobile-screen-body mobile-tasks-body">
        <section>
          {showPills && !searching && (
            <div ref={pillsRef} onScroll={(event) => markFades(event.currentTarget)} className="mobile-category-row">
              {due && <button type="button" onClick={() => setDue(null)} className="mobile-category-pill mobile-hit mobile-category-active" aria-label={`Stop showing only ${DUE_LABELS[due].toLowerCase()}`}>{DUE_LABELS[due]}<CloseIcon className="h-3 w-3" /></button>}
              <button type="button" onClick={() => setCategoryId("all")} aria-pressed={courseId === "all"} className={`mobile-category-pill mobile-hit ${courseId === "all" ? "mobile-category-active" : ""}`}>All</button>
              {pills.map((course) => (
                <button type="button" key={course.id} onClick={() => setCategoryId(course.id)} aria-pressed={courseId === course.id} className={`mobile-category-pill mobile-hit ${courseId === course.id ? "mobile-category-active" : ""}`}><i style={{ backgroundColor: course.color }} /><span>{course.name}</span></button>
              ))}
            </div>
          )}
          {!searching && intro}
          {!searching && notices}
          {list()}
        </section>
      </div>
      <MobileListOptions open={optionsOpen} onClose={() => setOptionsOpen(false)} groupBy={groupBy} onGroupBy={setGroupBy} showCompleted={showCompleted} onShowCompleted={setShowCompleted} />
    </>
  );
}

export default memo(MobileTasks);
