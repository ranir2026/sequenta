import { ChevronRightIcon } from "./icons";

// One row of the phone Profile's list: an icon, what it is, a quiet value and a chevron. `detail`
// is a second line under the label, and `children` sit beside the row (a button of their own).
export default function ProfileRow({ icon, label, detail, value, children, ...button }) {
  return (
    <li className="profile-row">
      <button type="button" className="profile-row-main" {...button}>
        <span className="profile-row-icon">{icon}</span>
        <span className="profile-row-text">
          <span className="profile-row-label">{label}</span>
          {detail}
        </span>
        {value != null && <span className="profile-row-value">{value}</span>}
        <ChevronRightIcon className="profile-row-chevron" />
      </button>
      {children}
    </li>
  );
}
