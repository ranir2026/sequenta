import { BookIcon, ChevronRightIcon, KeyboardIcon, ShieldIcon, SignOutIcon } from "./icons";

// The foot of the two side columns: help on the left, your account on the right.

const CARD = "shrink-0 overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm";
const QUIET = "press-tint group flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700";
const QUIET_ICON = "h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-600";

// Help stays quiet: two plain buttons with no surface until the pointer is on one, so they don't
// compete with the cards above. Each has its own icon and a highlight the size of its own label, so
// they read as two buttons rather than one line of text. px-3 lines the icons up with what's inside
// the cards above.
export function HelpButtons({ onOpenGuide, onOpenKeybinds, keybindsKey }) {
  return (
    <div role="group" aria-label="Help" className="mt-auto flex shrink-0 items-center justify-between gap-1">
      <button type="button" onClick={onOpenGuide} className={QUIET}>
        <BookIcon className={QUIET_ICON} />
        User Guide
      </button>
      <button type="button" onClick={onOpenKeybinds} title="See or change the keybinds" className={QUIET}>
        <KeyboardIcon className={QUIET_ICON} />
        Keybinds
        <kbd className="-my-0.5 ml-0.5 rounded bg-slate-900/5 px-1.5 py-0.5 font-mono">{keybindsKey}</kbd>
      </button>
    </div>
  );
}

// The account is a card like the others, with rows like a grouped list in Settings: an icon, a
// label, and a › where the row opens a sheet.

function Row({ icon, label, trailing, onClick, title, disabled = false }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-disabled={disabled || undefined}
        className="side-row press-tint flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-course-300 aria-disabled:pointer-events-none aria-disabled:text-slate-500"
      >
        <span className="text-slate-500">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {trailing}
      </button>
    </li>
  );
}

// Nudges toward where the row goes, on hover
const toSheet = <ChevronRightIcon className="side-row-chevron h-3.5 w-3.5 shrink-0 text-slate-300" />;

export function AccountCard({ email, syncStatus, signingOut, onSignOut, onOpenPrivacy }) {
  return (
    <section aria-label="Account" className={CARD}>
      <div className="px-3 py-2">
        <p className="truncate text-xs font-semibold text-slate-700" title={email}>{email}</p>
        <p className="mt-0.5 truncate text-caption text-slate-500">{syncStatus}</p>
      </div>
      <ul className="side-list border-t border-slate-100">
        <Row icon={<ShieldIcon className="h-3.5 w-3.5" />} label="Privacy and your data" trailing={toSheet} onClick={onOpenPrivacy} />
        <Row icon={<SignOutIcon className="h-3.5 w-3.5" />} label={signingOut ? "Signing out…" : "Sign out"} onClick={onSignOut} disabled={signingOut} />
      </ul>
    </section>
  );
}
