// The valley follows the editorial calendar in Catalonia, including daylight-saving changes.
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });
export const editorialDay = (now: Date) => calendar.format(now);

export function isReleased(date: string | undefined, day: string) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > day) return false;
  const stamp = Date.parse(date);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date;
}

type Entry = { path: string; canonicalPath?: string | null; publishedAt?: string | null; };

export function publishedPaths(entries: Entry[], day: string) {
  const paths = new Map<string, string>();
  for (const entry of entries) {
    const path = entry.canonicalPath || entry.path;
    const date = entry.publishedAt;
    if (!date || !isReleased(date, day)) continue;
    // Publishing another translation does not create another collectible.
    if (!paths.has(path) || date < paths.get(path)!) paths.set(path, date);
  }
  return [...paths].sort(([a, x], [b, y]) => y.localeCompare(x) || a.localeCompare(b))
    .map(([path, date]) => ({ path, date }));
}

export function recentRelease(date: string, day: string) {
  return isReleased(date, day) && Date.parse(day) - Date.parse(date) < 7 * 86400000;
}

// Only announce confirmed dates. A future translation of an existing
// article must not announce an extra release or leak a draft title.
export function releaseCalendar(entries:Entry[], day:string) {
  const all=publishedPaths(entries,"9999-12-31");
  const articles=all.filter(entry=>entry.date<=day);
  const upcoming=[...new Set(all.filter(entry=>entry.date>day).map(entry=>entry.date))].sort().slice(0,4);
  return {day,articles,upcoming};
}
