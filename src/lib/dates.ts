// Due-date PREVIEW for the submit form. The database is the source of truth
// (compute_due_at in the integrity migration): 17:00 ET on the business day before launch,
// or 3 business days after submission with no launch date. Weekends skipped, no holidays.
// 17:00 ET is approximated as 22:00 UTC (exact in winter, an hour off in summer).

const DUE_HOUR_UTC = 22;

function isWeekend(d: Date) {
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

export function addBusinessDays(from: Date, n: number): Date {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const step = n >= 0 ? 1 : -1;
  let left = Math.abs(n);
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + step);
    if (!isWeekend(d)) left--;
  }
  return d;
}

/** launchDate is "YYYY-MM-DD" or null. Can be in the past (the ad is then overdue). */
export function computeDueAt(launchDate: string | null | undefined, now: Date): Date {
  let due: Date;
  if (launchDate) {
    const [y, m, d] = launchDate.split("-").map(Number);
    due = addBusinessDays(new Date(Date.UTC(y, m - 1, d)), -1);
  } else {
    due = addBusinessDays(now, 3);
  }
  due.setUTCHours(DUE_HOUR_UTC, 0, 0, 0);
  return due;
}
