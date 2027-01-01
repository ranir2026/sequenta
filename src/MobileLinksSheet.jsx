// The phone's quick links: each opens in a new tab, and can be removed
import BottomSheet from "./BottomSheet";
import { CloseIcon, ExternalLinkIcon, PlusIcon } from "./icons";

export default function MobileLinksSheet({ open, onClose, links, onRemove, onAdd }) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Quick links" title="Quick links">
      {(dismiss) => (
        <>
          {links.length ? (
            <ul className="profile-sheet-list">
              {links.map((link) => (
                <li key={link.id} className="flex items-center gap-1">
                  <a href={link.url} target="_blank" rel="noreferrer" className="profile-sheet-row min-w-0 flex-1 text-course-600">
                    <ExternalLinkIcon className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{link.label}</span>
                  </a>
                  <button type="button" onClick={() => onRemove(link.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-100" aria-label={`Remove ${link.label}`}>
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="profile-note py-4">Add the links you use most.</p>
          )}
          {/* This sheet leaves first, so the add sheet isn't opened underneath it */}
          <button type="button" onClick={() => dismiss(0, () => { onClose(); onAdd(); })} className="mobile-sheet-secondary mt-3 flex items-center justify-center gap-2">
            <PlusIcon className="h-4 w-4" />Add link
          </button>
        </>
      )}
    </BottomSheet>
  );
}
