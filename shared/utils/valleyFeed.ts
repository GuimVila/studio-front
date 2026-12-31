import { publishedPaths } from "./valley";
type Entry = { path: string; publishedAt: string; title?: string };
const xml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
export function valleyFeed(calendar: Entry[], day: string) {
  const articles = publishedPaths(calendar, day).slice(0, 40);
  const items = articles.map(({ path, date }) => {
    const url = xml("https://www.guillemvila.com" + path);
    const title =
      calendar.find((c) => c.path === path && c.publishedAt === date && c.title)
        ?.title || path.split("/").pop()!.replaceAll("-", " ");
    // Madrid midnight is always before 00:00 UTC. Keep the date legible
    // without advertising a precise publication instant to the reader.
    return `<item><title>${xml(title)}</title><link>${url}</link><guid>${url}</guid><description>Descoberta del ${date} · Montseny</description></item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>El Montseny · Noves descobertes</title><link>https://www.guillemvila.com/resources/joc</link><language>ca</language><description>Articles i objectes nous al paisatge</description>${items.join("")}</channel></rss>`;
}
