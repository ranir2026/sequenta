// Today, under a screen's title
import { formatDate } from "./dates";
export default function MobileDateLine() {
  const now = new Date();
  return (
    <>
      {formatDate(now, { month: "short", day: "numeric" })} <span aria-hidden="true" /> {formatDate(now, { weekday: "long" })}
    </>
  );
}
