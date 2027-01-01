// Dates as keys and as words, without toLocaleDateString: in Safari each call to it sets up a new
// formatter, about 0.2ms, and a calendar makes thousands of them per tap. That froze an iPhone for
// seconds.

const pad = (number) => String(number).padStart(2, "0");

// "2026-11-29", in local time
export function toDateKey(date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const formatters = new Map();

// What toLocaleDateString(undefined, options) or toLocaleTimeString(undefined, options) gives, from a
// formatter made once for each set of options. The date's local parts are read as UTC, so a formatter
// kept while the phone changes time zone still says the right day and hour.
export function formatDate(date, options) {
  // The formatter would throw where toLocaleDateString only says so
  if (Number.isNaN(date.getTime())) return "Invalid Date";
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" });
    formatters.set(key, formatter);
  }
  return formatter.format(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()));
}
