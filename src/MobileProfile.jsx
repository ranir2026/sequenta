import { useState } from "react";
import { createPortal } from "react-dom";
import ActivityHeatmap from "./ActivityHeatmap";
import { CanvasMobileRow } from "./CanvasUI";
import { BookIcon, ShieldIcon } from "./icons";
import MobileCategorySheet from "./MobileCategorySheet";
import MobileDateLine from "./MobileDateLine";
import MobileHeader from "./MobileHeader";
import MobileLinksSheet from "./MobileLinksSheet";
import ProfileRow from "./ProfileRow";
import SignOutNotice from "./SignOutNotice";
import StatsBar from "./StatsBar";

// The phone's Profile tab. `categoriesRequest` is null or { at }, a new object each time something
// asks for the new-category field.
export default function MobileProfile({ email, signedIn, syncStatus, signOutFlow, todos, openCounts, courses, quickLinks, canvasPanel, categoriesRequest, onShowDue, onAddCategory, onRenameCategory, onRecolorCategory, onArchiveCategory, onDeleteCategory, canRemoveCategory, onRemoveQuickLink, onAddQuickLink, onOpenGuide, onOpenPrivacy }) {
  // The sheet that's open ("categories" or "links"), and whether it opened for the new-category field
  const [sheet, setSheet] = useState(null);
  const [focusNew, setFocusNew] = useState(false);
  const [seenRequest, setSeenRequest] = useState(null);

  if (categoriesRequest && categoriesRequest !== seenRequest) {
    setSeenRequest(categoriesRequest);
    setFocusNew(true);
    setSheet("categories");
  }

  function openSheet(name) {
    setFocusNew(false);
    setSheet(name);
  }

  return (
    <>
      <MobileHeader title="Profile" subtitle={<MobileDateLine />} />
      <div className="mobile-screen-body">
        <section className="mobile-profile">
          <div className="mobile-account">
            <div className="min-w-0 flex-1"><p className="mobile-email-heading">{email || "Local account"}</p><p className="mobile-account-status">{syncStatus}</p></div>
            {signedIn && <button type="button" onClick={signOutFlow.signOut} aria-disabled={signOutFlow.status === "saving"} className="profile-signout aria-disabled:opacity-60">{signOutFlow.status === "saving" ? "Signing out…" : "Sign out"}</button>}
          </div>
          {signOutFlow.status === "unsaved" && <SignOutNotice className="mt-3 text-subhead" onRetry={signOutFlow.signOut} onSignOutAnyway={signOutFlow.signOutAnyway} />}
          <h2 className="mobile-group-title">Overview</h2>
          <div className="space-y-3">
            <StatsBar todos={todos} onShowDue={onShowDue} touch />
            <ActivityHeatmap todos={todos} fit />
          </div>
          <h2 className="mobile-group-title">Manage</h2>
          <ul className="profile-list">
            <ProfileRow icon={<TagIcon />} label="Categories" value={courses.length} onClick={() => openSheet("categories")} />
            <ProfileRow icon={<LinkIcon />} label="Quick links" value={quickLinks.length} onClick={() => openSheet("links")} />
            {canvasPanel && <CanvasMobileRow {...canvasPanel} />}
            <ProfileRow icon={<BookIcon className="h-5 w-5" />} label="User Guide" onClick={onOpenGuide} />
            {onOpenPrivacy && <ProfileRow icon={<ShieldIcon className="h-5 w-5" />} label="Privacy and your data" onClick={onOpenPrivacy} />}
          </ul>
        </section>
      </div>
      {/* Outside the tab panel, whose slide would otherwise hold a fixed sheet inside it */}
      {createPortal(
        <>
          <MobileCategorySheet
            open={sheet === "categories"}
            focusNew={focusNew}
            onClose={() => setSheet(null)}
            courses={courses}
            todos={todos}
            openCounts={openCounts}
            canRemoveCategory={canRemoveCategory}
            onAdd={onAddCategory}
            onRename={onRenameCategory}
            onRecolor={onRecolorCategory}
            onArchive={onArchiveCategory}
            onDelete={onDeleteCategory}
          />
          <MobileLinksSheet open={sheet === "links"} onClose={() => setSheet(null)} links={quickLinks} onRemove={onRemoveQuickLink} onAdd={onAddQuickLink} />
        </>,
        document.body,
      )}
    </>
  );
}

// Drawn like the icons in icons.jsx
function TagIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M2.5 7.6V3.5a1 1 0 0 1 1-1h4.1a1 1 0 0 1 .7.3l5 5a1 1 0 0 1 0 1.4l-4.1 4.1a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1-.3-.7z" />
      <path d="M5.5 5.5h.01" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M6.75 9.25a3 3 0 0 0 4.25 0l2-2a3 3 0 0 0-4.25-4.25l-.75.75" />
      <path d="M9.25 6.75a3 3 0 0 0-4.25 0l-2 2a3 3 0 0 0 4.25 4.25l.75-.75" />
    </svg>
  );
}
