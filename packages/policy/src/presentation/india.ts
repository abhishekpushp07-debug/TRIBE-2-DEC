// JRN-1312. Stored values are instants. Convert only at input and display.
const india = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  calendar: "gregory",
  numberingSystem: "latn",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function minute(instant: Date): string {
  const fields = Object.fromEntries(
    india.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  function part(name: string): string {
    const value = fields[name];
    if (value === undefined) throw new RangeError("Invalid instant");
    return value;
  }
  return (
    [part("year"), part("month"), part("day")].join("-") + " " + part("hour") + ":" + part("minute")
  );
}

export function formatIST(instant: Date): string {
  if (!Number.isFinite(instant.getTime())) throw new RangeError("Invalid instant");
  return minute(instant) + " IST";
}

/** A modern Indian wall minute, with no caller-selected offset or seconds. */
export function fromIST(input: unknown): Date {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/u.test(input)) {
    const instant = new Date(input.replace(" ", "T") + ":00+05:30");
    // Date permits some nonexistent days and 24:00. Require a lossless trip through the zone.
    if (Number.isFinite(instant.getTime()) && minute(instant) === input) return instant;
  }
  throw new RangeError("Invalid Indian calendar minute");
}
