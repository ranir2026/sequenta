import { createPortal } from "react-dom";
import BottomSheet from "./BottomSheet";
import { CheckIcon } from "./icons";
import SwitchRow from "./SwitchRow";

const GROUPINGS = [{ value: "date", label: "Date" }, { value: "category", label: "Category" }];

function Options({ groupBy, onGroupBy, showCompleted, onShowCompleted }) {
  return (
    <div className="mobile-list-options">
      <fieldset>
        <legend>Group by</legend>
        <div className="mobile-option-group">
          {GROUPINGS.map((option) => (
            <label key={option.value} className="mobile-option">
              <input type="radio" name="mobile-group-by" value={option.value} checked={groupBy === option.value} onChange={() => onGroupBy(option.value)} />
              <span>{option.label}</span>
              <CheckIcon className="h-5 w-5" />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mobile-option-group mobile-option-switch">
        <SwitchRow label="Show completed" checked={showCompleted} onChange={onShowCompleted} />
      </div>
    </div>
  );
}

// The sheet behind the header's "List options" button. Outside the tab's panel, whose entrance
// animation would otherwise hold the fixed sheet inside it, under the dock.
export default function MobileListOptions({ open, onClose, ...props }) {
  return createPortal(
    <BottomSheet open={open} onClose={onClose} label="List options" title="List options">
      {() => <Options {...props} />}
    </BottomSheet>,
    document.body,
  );
}
